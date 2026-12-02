import {
  BadGatewayException,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import {
  API_ERROR_CODES,
  BUSINESS_RULES,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentTransactionType,
} from "@greenroots/shared";
import { env } from "@/common/config/env.config";
import { PG_ERROR_CODE } from "@/common/constants/error.constant";
import { MESSAGES } from "@/common/constants/messages.constant";
import { extractDatabaseErrorDetails } from "@/common/utils/error.util";
import type { DrizzleTx } from "@/database/database.module";
import { orderItems, orders, payments, users } from "@/database/schemas";
import { PAYMENT_ORDER_CODE_UIDX } from "@/modules/payments/payments.constant";
import { generatePayosOrderCode } from "@/modules/payments/payos.util";
import type { ShippingQuote } from "@/modules/shipping/dto";
import type {
  CheckoutRequestInput,
  OrderItemProjection,
  OrderProjection,
  ValidateCartRequestInput,
  ValidateCartResponse,
  ValidatedCartItem,
} from "../dto";
import {
  applyFefoAllocations,
  buildOrderCode,
  formatOrderCalendarDateVn,
  isOrderCodeUniqueViolation,
  lockCandidateSellableBatches,
  planFefoAllocations,
  queryCandidateSellableBatches,
  resolveBatchUnitPriceVnd,
  type FefoAllocationPlan,
} from "../fefo-allocation.util";
import { ORDER_CODE_MAX_GENERATION_ATTEMPTS } from "../orders.constant";
import type { NormalizedCartItem } from "../orders.interface";
import {
  planFefoAllocationsOrThrow,
  resolveHoursThreshold,
} from "./fefo-inventory";
import { cancelOrderWithinTx, lockOrderForUpdate } from "./order-lifecycle";
import {
  assertCheckoutItemsValid,
  computeOrderTotals,
  evaluateCartItems,
  normalizeCartItems,
  splitEvaluatedItemsByFefoPricing,
} from "./order-pricing";
import {
  loadActiveCustomer,
  loadCatalogProductsWithStock,
  mapOrderRowToProjection,
} from "./order-queries";
import {
  ORDER_COLUMNS,
  type CatalogProductStockRow,
  type ComputedOrderTotals,
  type EvaluatedCartItem,
  type OrdersModuleDeps,
} from "./order-types";

interface CheckoutContext {
  readonly normalizedItems: readonly NormalizedCartItem[];
  readonly shippingFeeVnd: number;
  readonly receiverName: string;
  readonly receiverPhone: string;
  readonly shippingAddress: string;
  readonly shippingDistanceKm: number;
  readonly shippingDistanceKmStr: string;
  readonly yyyymmdd: string;
}

interface ReservationTxResult {
  readonly projection: OrderProjection;
  readonly paymentId: string;
  readonly paymentOrderCode: number | null;
  readonly reservationExpiresAt: Date;
}

export async function validateCart(
  deps: OrdersModuleDeps,
  sub: string,
  input: ValidateCartRequestInput,
): Promise<ValidateCartResponse> {
  const normalizedItems = normalizeCartItems(input.items);
  const activeCustomer = await loadActiveCustomer(deps.db, sub, false);
  const shipping = await resolveCartValidationShipping(deps, sub, input);
  const productRows = await loadCatalogProductsWithStock(
    deps.db,
    normalizedItems.map((item) => item.productId),
  );
  const baseEvaluated = evaluateCartItems(normalizedItems, productRows);
  const availableInputs = baseEvaluated
    .filter((item) => item.isAvailable)
    .map((item) => ({
      productId: item.normalized.productId,
      quantityCents: item.normalized.quantityCents,
    }));

  let evaluated = baseEvaluated;
  if (availableInputs.length > 0) {
    const candidateBatches = await queryCandidateSellableBatches(
      deps.db,
      availableInputs.map((item) => item.productId),
      new Date(),
    );
    const fefoOutcome = planFefoAllocations(availableInputs, candidateBatches);
    const plannedAllocations = fefoOutcome.ok
      ? fefoOutcome.plan.allocations
      : fefoOutcome.allocations;
    evaluated = splitEvaluatedItemsByFefoPricing(
      baseEvaluated,
      plannedAllocations,
    );
  }

  const totals = computeOrderTotals({
    evaluated,
    requestedLoyaltyPoints: input.loyaltyPoints,
    availableRewardPoints: activeCustomer.rewardPoints,
    shippingFeeVnd: shipping?.feeVnd ?? 0,
  });
  logClientTotalMismatchIfAny(
    deps,
    input.clientTotalVnd,
    totals.totalAmountVnd,
  );

  const items: ValidatedCartItem[] = evaluated.map((item) => {
    const visibleRow = item.row?.deletedAt === null ? item.row : undefined;
    return {
      productId: item.normalized.productId,
      name: visibleRow?.name ?? null,
      slug: visibleRow?.slug ?? null,
      unit: visibleRow?.unit ?? null,
      requestedQuantity: item.normalized.quantity,
      availableQuantity: item.availableQuantity,
      unitPriceVnd: item.unitPriceVnd,
      lineTotalVnd: item.lineTotalVnd,
      isAvailable: item.isAvailable,
      issue: item.issue,
    };
  });

  const meetsMinOrderValue =
    totals.subtotalVnd >= BUSINESS_RULES.MIN_ORDER_VALUE_VND;
  const allItemsAvailable = items.every((item) => item.isAvailable);
  const isDeliverable = shipping?.isDeliverable ?? false;

  return {
    isValid: allItemsAvailable && meetsMinOrderValue && isDeliverable,
    meetsMinOrderValue,
    minOrderValueVnd: BUSINESS_RULES.MIN_ORDER_VALUE_VND,
    items,
    subtotalVnd: totals.subtotalVnd,
    shipping,
    requestedLoyaltyPoints: input.loyaltyPoints,
    appliedLoyaltyPoints: totals.loyaltyPointsUsed,
    availableLoyaltyPoints: activeCustomer.rewardPoints,
    discountAmountVnd: totals.discountAmountVnd,
    totalAmountVnd: totals.totalAmountVnd,
  };
}

export async function executeCheckout(
  deps: OrdersModuleDeps,
  sub: string,
  input: CheckoutRequestInput,
): Promise<OrderProjection> {
  if (input.paymentMethod === PaymentMethod.PAYOS) {
    return checkoutPayos(deps, sub, input);
  }
  return checkoutCod(deps, sub, input);
}

async function checkoutCod(
  deps: OrdersModuleDeps,
  sub: string,
  input: CheckoutRequestInput,
): Promise<OrderProjection> {
  const normalizedInput: CheckoutRequestInput = {
    ...input,
    paymentMethod: PaymentMethod.COD,
  };
  const context = await prepareCheckoutContext(
    deps,
    sub,
    normalizedInput,
    PaymentMethod.COD,
  );
  const result = await runCheckoutReservationWithRetry(
    deps,
    sub,
    normalizedInput,
    context,
    PaymentMethod.COD,
  );
  return result.projection;
}

// Two-phase PayOS checkout (ADR-0042): TX1 reserves stock, PayOS link creation runs outside any DB tx, and TX2 saves URL or compensates with FAILED.
async function checkoutPayos(
  deps: OrdersModuleDeps,
  sub: string,
  input: CheckoutRequestInput,
): Promise<OrderProjection> {
  const context = await prepareCheckoutContext(
    deps,
    sub,
    input,
    PaymentMethod.PAYOS,
  );
  const tx1 = await runCheckoutReservationWithRetry(
    deps,
    sub,
    input,
    context,
    PaymentMethod.PAYOS,
  );

  const storefrontOrigin = env.STOREFRONT_URL;
  const returnUrl = `${storefrontOrigin}/orders/${tx1.projection.id}?payment=success`;
  const cancelUrl = `${storefrontOrigin}/orders/${tx1.projection.id}?payment=cancelled`;
  const expiredAt = Math.floor(tx1.reservationExpiresAt.getTime() / 1000);

  try {
    const link = await deps.paymentDriver.createPaymentLink({
      orderCode: tx1.paymentOrderCode!,
      amountVnd: tx1.projection.totalAmountVnd,
      description: tx1.projection.orderCode,
      returnUrl,
      cancelUrl,
      expiredAt,
    });

    await deps.db
      .update(payments)
      .set({
        paymentUrl: link.checkoutUrl,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, tx1.paymentId));

    return {
      ...tx1.projection,
      paymentUrl: link.checkoutUrl,
    };
  } catch (error) {
    deps.logger.error(
      `PayOS createPaymentLink failed for orderId=${tx1.projection.id}: ${error instanceof Error ? error.message : String(error)}`,
    );
    await compensateFailedPayosCheckout(deps, tx1.projection.id);
    throw new BadGatewayException({
      code: API_ERROR_CODES.PAYMENT_GATEWAY_ERROR,
      detail: MESSAGES.PAYMENTS.GATEWAY_ERROR,
    });
  }
}

async function compensateFailedPayosCheckout(
  deps: OrdersModuleDeps,
  orderId: string,
): Promise<void> {
  const hoursThreshold = await resolveHoursThreshold(
    deps.farmSettingsService,
    deps.logger,
  );
  await deps.db.transaction(async (tx) => {
    const orderRow = await lockOrderForUpdate(tx, orderId);
    if (orderRow.orderStatus === OrderStatus.CANCELLED) {
      return;
    }
    await cancelOrderWithinTx(
      tx,
      orderRow,
      hoursThreshold,
      new Date(),
      PaymentStatus.FAILED,
    );
  });
}

async function prepareCheckoutContext(
  deps: OrdersModuleDeps,
  sub: string,
  input: CheckoutRequestInput,
  paymentMethod: CheckoutRequestInput["paymentMethod"],
): Promise<CheckoutContext> {
  const normalizedItems = normalizeCartItems(input.items);

  const settings = await deps.farmSettingsService.getSettings();
  if (paymentMethod === PaymentMethod.PAYOS && !settings.isPayosEnabled) {
    throw new UnprocessableEntityException({
      code: API_ERROR_CODES.ORDER_PAYOS_DISABLED,
      detail: MESSAGES.ORDERS.PAYOS_DISABLED,
    });
  }
  if (paymentMethod === PaymentMethod.COD && !settings.isCodEnabled) {
    throw new UnprocessableEntityException({
      code: API_ERROR_CODES.ORDER_COD_DISABLED,
      detail: MESSAGES.ORDERS.COD_DISABLED,
    });
  }

  const resolvedAddress = await deps.addressService.resolveAddressForQuote(
    sub,
    input.addressId,
  );
  const shippingQuote = await deps.shippingService.quoteForCoordinates(
    {
      latitude: resolvedAddress.latitude,
      longitude: resolvedAddress.longitude,
    },
    { isSubscription: false },
  );

  if (!shippingQuote.isDeliverable || shippingQuote.feeVnd === null) {
    throw new UnprocessableEntityException({
      code: API_ERROR_CODES.OUT_OF_DELIVERY_RADIUS,
      detail: MESSAGES.ORDERS.OUT_OF_DELIVERY_RADIUS,
      invalidParams: [
        {
          name: "addressId",
          code: API_ERROR_CODES.OUT_OF_DELIVERY_RADIUS,
          reason: MESSAGES.ORDERS.OUT_OF_DELIVERY_RADIUS,
          params: {
            maxRadiusKm: shippingQuote.maxRadiusKm,
            roadDistanceKm: shippingQuote.roadDistanceKm,
          },
        },
      ],
    });
  }

  return {
    normalizedItems,
    shippingFeeVnd: shippingQuote.feeVnd,
    receiverName: resolvedAddress.receiverName,
    receiverPhone: resolvedAddress.phoneNumber,
    shippingAddress: resolvedAddress.formattedAddress,
    shippingDistanceKm: shippingQuote.roadDistanceKm,
    shippingDistanceKmStr: shippingQuote.roadDistanceKm.toFixed(2),
    yyyymmdd: formatOrderCalendarDateVn(new Date()),
  };
}

async function runCheckoutReservationWithRetry(
  deps: OrdersModuleDeps,
  sub: string,
  input: CheckoutRequestInput,
  context: CheckoutContext,
  paymentMethod: CheckoutRequestInput["paymentMethod"],
): Promise<ReservationTxResult> {
  for (
    let attempt = 1;
    attempt <= ORDER_CODE_MAX_GENERATION_ATTEMPTS;
    attempt += 1
  ) {
    try {
      return await executeCheckoutTransaction(deps, sub, input, {
        ...context,
        paymentMethod,
      });
    } catch (error) {
      if (
        isOrderCodeUniqueViolation(error) ||
        (paymentMethod === PaymentMethod.PAYOS &&
          isPaymentOrderCodeUniqueViolation(error))
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new ConflictException({
    code: API_ERROR_CODES.CONFLICT_RECORD,
    detail:
      paymentMethod === PaymentMethod.PAYOS
        ? MESSAGES.PAYMENTS.ORDER_CODE_GENERATION_EXHAUSTED
        : MESSAGES.ORDERS.CODE_GENERATION_EXHAUSTED,
  });
}

async function executeCheckoutTransaction(
  deps: OrdersModuleDeps,
  sub: string,
  input: CheckoutRequestInput,
  params: CheckoutContext & {
    readonly paymentMethod: CheckoutRequestInput["paymentMethod"];
  },
): Promise<ReservationTxResult> {
  // Fail fast on missing or suspended customer before opening a DB transaction or taking row locks.
  await loadActiveCustomer(deps.db, sub, false);

  return deps.db.transaction(async (tx) => {
    const now = new Date();
    const productIds = params.normalizedItems.map((item) => item.productId);
    const productRows = await loadCatalogProductsWithStock(tx, productIds);
    const baseEvaluated = evaluateCartItems(
      params.normalizedItems,
      productRows,
    );

    assertCheckoutItemsValid(baseEvaluated);

    // Enforce global lock order `batches (id ASC) -> users` to prevent deadlocks with cancel/expiry sweeps (`INV-ORD-19`).
    const candidateBatches = await lockCandidateSellableBatches(
      tx,
      productIds,
      now,
    );
    const fefoPlan = planFefoAllocationsOrThrow(
      params.normalizedItems,
      candidateBatches,
    );
    const evaluated = splitEvaluatedItemsByFefoPricing(
      baseEvaluated,
      fefoPlan.allocations,
    );

    const subtotalVnd = evaluated.reduce(
      (sum, item) => sum + item.lineTotalVnd,
      0,
    );
    if (subtotalVnd < BUSINESS_RULES.MIN_ORDER_VALUE_VND) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODES.ORDER_BELOW_MINIMUM_VALUE,
        detail: MESSAGES.ORDERS.BELOW_MINIMUM_VALUE,
        invalidParams: [
          {
            name: "items",
            code: API_ERROR_CODES.ORDER_BELOW_MINIMUM_VALUE,
            reason: MESSAGES.ORDERS.BELOW_MINIMUM_VALUE,
            params: {
              minOrderValueVnd: BUSINESS_RULES.MIN_ORDER_VALUE_VND,
              currentSubtotalVnd: subtotalVnd,
            },
          },
        ],
      });
    }

    // Lock customer unconditionally (even when loyaltyPoints === 0) to serialize pending order cap checks (`INV-ORD-20`).
    const lockedCustomer = await loadActiveCustomer(tx, sub, true);

    const isPayos = params.paymentMethod === PaymentMethod.PAYOS;
    const pendingStatus = isPayos
      ? OrderStatus.PENDING_PAYMENT
      : OrderStatus.PENDING_CONFIRMATION;
    const maxPending = isPayos
      ? BUSINESS_RULES.MAX_PENDING_PAYOS_ORDERS_PER_CUSTOMER
      : BUSINESS_RULES.MAX_PENDING_COD_ORDERS_PER_CUSTOMER;
    const limitCode = isPayos
      ? API_ERROR_CODES.ORDER_PAYOS_PENDING_LIMIT_EXCEEDED
      : API_ERROR_CODES.ORDER_PENDING_LIMIT_EXCEEDED;
    const limitDetail = isPayos
      ? MESSAGES.ORDERS.PAYOS_PENDING_LIMIT_EXCEEDED
      : MESSAGES.ORDERS.PENDING_LIMIT_EXCEEDED;

    const [pendingCountRow] = await tx
      .select({ total: count() })
      .from(orders)
      .where(
        and(
          eq(orders.customerId, sub),
          eq(orders.orderStatus, pendingStatus),
          eq(orders.paymentMethod, params.paymentMethod),
        ),
      );
    const pendingCount = Number(pendingCountRow?.total ?? 0);

    if (pendingCount >= maxPending) {
      throw new UnprocessableEntityException({
        code: limitCode,
        detail: limitDetail,
        invalidParams: [
          {
            name: "customerId",
            code: limitCode,
            reason: limitDetail,
            params: {
              maxPendingOrders: maxPending,
              currentPendingOrders: pendingCount,
            },
          },
        ],
      });
    }

    const totals = computeOrderTotals({
      evaluated,
      requestedLoyaltyPoints: input.loyaltyPoints,
      availableRewardPoints: lockedCustomer.rewardPoints,
      shippingFeeVnd: params.shippingFeeVnd,
    });
    logClientTotalMismatchIfAny(
      deps,
      input.clientTotalVnd,
      totals.totalAmountVnd,
    );

    if (isPayos && totals.totalAmountVnd <= 0) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODES.ORDER_PAYOS_ZERO_AMOUNT,
        detail: MESSAGES.ORDERS.PAYOS_ZERO_AMOUNT,
      });
    }

    if (totals.loyaltyPointsUsed > 0) {
      await tx
        .update(users)
        .set({
          rewardPoints: sql`${users.rewardPoints} - ${totals.loyaltyPointsUsed}`,
        })
        .where(and(eq(users.id, sub), isNull(users.deletedAt)));
    }

    const timeoutMinutes = isPayos
      ? BUSINESS_RULES.ORDER_PAYMENT_TIMEOUT_MINUTES
      : BUSINESS_RULES.COD_CONFIRMATION_TIMEOUT_MINUTES;
    const reservationExpiresAt = new Date(
      now.getTime() + timeoutMinutes * 60_000,
    );
    const paymentOrderCode = isPayos ? generatePayosOrderCode(now) : null;

    return insertOrderAndPaymentRecords(tx, {
      customerId: sub,
      context: params,
      evaluated,
      productRows,
      totals,
      fefoPlan,
      now,
      reservationExpiresAt,
      paymentMethod: params.paymentMethod,
      orderStatus: pendingStatus,
      paymentOrderCode,
    });
  });
}

async function insertOrderAndPaymentRecords(
  tx: DrizzleTx,
  params: {
    readonly customerId: string;
    readonly context: CheckoutContext;
    readonly evaluated: readonly EvaluatedCartItem[];
    readonly productRows: ReadonlyMap<string, CatalogProductStockRow>;
    readonly totals: ComputedOrderTotals;
    readonly fefoPlan: FefoAllocationPlan;
    readonly now: Date;
    readonly reservationExpiresAt: Date;
    readonly paymentMethod: CheckoutRequestInput["paymentMethod"];
    readonly orderStatus: OrderStatus;
    readonly paymentOrderCode: number | null;
  },
): Promise<ReservationTxResult> {
  const orderCode = buildOrderCode(params.context.yyyymmdd);
  const [createdOrder] = await tx
    .insert(orders)
    .values({
      orderCode,
      customerId: params.customerId,
      receiverName: params.context.receiverName,
      receiverPhone: params.context.receiverPhone,
      shippingAddress: params.context.shippingAddress,
      shippingDistanceKm: params.context.shippingDistanceKmStr,
      shippingFee: params.context.shippingFeeVnd,
      subtotal: params.totals.subtotalVnd,
      discountAmount: params.totals.discountAmountVnd,
      loyaltyPointsUsed: params.totals.loyaltyPointsUsed,
      totalAmount: params.totals.totalAmountVnd,
      paymentMethod: params.paymentMethod,
      paymentStatus: PaymentStatus.PENDING,
      orderStatus: params.orderStatus,
      reservationExpiresAt: params.reservationExpiresAt,
    })
    .returning(ORDER_COLUMNS);

  if (!createdOrder) {
    throw new Error("Failed to insert order record.");
  }

  const insertedItems = await tx
    .insert(orderItems)
    .values(
      params.evaluated.map((item) => ({
        orderId: createdOrder.id,
        productId: item.normalized.productId,
        quantity: item.normalized.quantityFormatted,
        unitPrice: item.unitPriceVnd,
      })),
    )
    .returning({
      id: orderItems.id,
      productId: orderItems.productId,
      unitPrice: orderItems.unitPrice,
    });

  const insertedItemIdByKey = new Map(
    insertedItems.map((row) => [`${row.productId}:${row.unitPrice}`, row.id]),
  );

  await applyFefoAllocations(
    tx,
    params.fefoPlan,
    insertedItemIdByKey,
    params.now,
    (allocation) => {
      const productRow = params.productRows.get(allocation.productId);
      if (!productRow) {
        throw new Error(
          `Missing product pricing row for ${allocation.productId}.`,
        );
      }
      const unitPriceVnd = resolveBatchUnitPriceVnd(productRow, allocation);
      return `${allocation.productId}:${unitPriceVnd}`;
    },
  );

  const [createdPayment] = await tx
    .insert(payments)
    .values({
      orderId: createdOrder.id,
      amount: params.totals.totalAmountVnd,
      paymentMethod: params.paymentMethod,
      status: PaymentStatus.PENDING,
      transactionType: PaymentTransactionType.PAYMENT,
      orderCode: params.paymentOrderCode,
    })
    .returning({ id: payments.id });

  if (params.paymentMethod === PaymentMethod.PAYOS && !createdPayment) {
    throw new Error("Failed to insert payment record.");
  }
  const paymentId = createdPayment?.id ?? "";

  const projectedItems: OrderItemProjection[] = params.evaluated.map(
    (item) => ({
      id:
        insertedItemIdByKey.get(
          `${item.normalized.productId}:${item.unitPriceVnd}`,
        ) ?? "",
      productId: item.normalized.productId,
      productName: item.row?.name ?? "",
      productSlug: item.row?.slug ?? "",
      productImageUrl: item.row?.imageUrls?.[0] ?? null,
      unit: item.row?.unit ?? "",
      quantity: item.normalized.quantity,
      unitPriceVnd: item.unitPriceVnd,
      lineTotalVnd: item.lineTotalVnd,
    }),
  );

  return {
    projection: mapOrderRowToProjection(createdOrder, projectedItems),
    paymentId,
    paymentOrderCode: params.paymentOrderCode,
    reservationExpiresAt: params.reservationExpiresAt,
  };
}

async function resolveCartValidationShipping(
  deps: OrdersModuleDeps,
  sub: string,
  input: ValidateCartRequestInput,
): Promise<ShippingQuote | null> {
  if (input.addressId !== undefined || input.placeId !== undefined) {
    return deps.shippingService.quoteForCustomer(sub, {
      addressId: input.addressId,
      placeId: input.placeId,
      isSubscription: false,
    });
  }

  const defaultAddress =
    await deps.addressService.resolveOptionalDefaultAddressForQuote(sub);

  if (!defaultAddress) {
    return null;
  }

  return deps.shippingService.quoteForCoordinates(
    {
      latitude: defaultAddress.latitude,
      longitude: defaultAddress.longitude,
    },
    { isSubscription: false },
  );
}

function logClientTotalMismatchIfAny(
  deps: OrdersModuleDeps,
  clientTotalVnd: number | undefined,
  serverTotalVnd: number,
): void {
  if (clientTotalVnd !== undefined && clientTotalVnd !== serverTotalVnd) {
    deps.logger.debug(
      `${MESSAGES.ORDERS.CLIENT_TOTAL_MISMATCH_PREFIX} server=${serverTotalVnd} client=${clientTotalVnd}`,
    );
  }
}

function isPaymentOrderCodeUniqueViolation(error: unknown): boolean {
  const details = extractDatabaseErrorDetails(error);
  return (
    details.isDatabaseError &&
    details.code === PG_ERROR_CODE.UNIQUE_VIOLATION &&
    details.constraint === PAYMENT_ORDER_CODE_UIDX
  );
}
