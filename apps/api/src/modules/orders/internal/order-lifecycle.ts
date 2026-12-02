import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import {
  API_ERROR_CODES,
  BUSINESS_RULES,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentTransactionType,
} from "@greenroots/shared";
import { MESSAGES } from "@/common/constants/messages.constant";
import type { DrizzleDB, DrizzleTx } from "@/database/database.module";
import {
  batchAllocations,
  orderItems,
  orders,
  payments,
  users,
} from "@/database/schemas";
import {
  cancelPaymentLinksBestEffort,
  type PayosLinkCancelTarget,
} from "@/modules/payments/payos.util";
import type { OrderProjection, StaffOrderProjection } from "../dto";
import {
  ALLOCATED_CANCELLABLE_STATUSES,
  EXPIRY_SWEEP_BATCH_SIZE,
  ORDER_STATUS_TRANSITIONS,
} from "../orders.constant";
import {
  releaseOrderAllocations,
  resolveHoursThreshold,
} from "./fefo-inventory";
import {
  fetchOrderItemsWithProduct,
  hydrateStaffOrderProjection,
  mapOrderItemProjection,
  mapOrderRowToProjection,
} from "./order-queries";
import {
  ORDER_COLUMNS,
  type OrderRow,
  type OrdersModuleDeps,
} from "./order-types";

export async function lockOrderForUpdate(
  tx: DrizzleTx,
  orderId: string,
): Promise<OrderRow> {
  const [orderRow] = await tx
    .select(ORDER_COLUMNS)
    .from(orders)
    .where(eq(orders.id, orderId))
    .for("update");

  if (!orderRow) {
    throw new NotFoundException({
      code: API_ERROR_CODES.ORDER_NOT_FOUND,
      detail: MESSAGES.ORDERS.NOT_FOUND,
    });
  }

  return orderRow;
}

export async function cancelOrderWithinTx(
  tx: DrizzleTx,
  orderRow: OrderRow,
  hoursThreshold: number,
  now: Date,
  terminalPaymentStatus: PaymentStatus = PaymentStatus.CANCELLED,
): Promise<{
  cancelledOrder: OrderRow;
  cancelledPayosOrderCode: number | null;
}> {
  assertOrderCancellablePayment(orderRow);

  if (ALLOCATED_CANCELLABLE_STATUSES.includes(orderRow.orderStatus)) {
    await releaseOrderAllocations(tx, orderRow.id, hoursThreshold, now);
  }

  if (orderRow.loyaltyPointsUsed > 0) {
    await refundLoyaltyPoints(
      tx,
      orderRow.customerId,
      orderRow.loyaltyPointsUsed,
    );
  }

  const [cancelledOrder] = await tx
    .update(orders)
    .set({
      orderStatus: OrderStatus.CANCELLED,
      paymentStatus: terminalPaymentStatus,
      reservationExpiresAt: null,
      updatedAt: now,
    })
    .where(eq(orders.id, orderRow.id))
    .returning(ORDER_COLUMNS);

  if (!cancelledOrder) {
    throw new Error("Failed to cancel order record.");
  }

  const paymentWhere = and(
    eq(payments.orderId, orderRow.id),
    eq(payments.status, PaymentStatus.PENDING),
    eq(payments.transactionType, PaymentTransactionType.PAYMENT),
  );

  const paymentUpdate = tx
    .update(payments)
    .set({
      status: terminalPaymentStatus,
      updatedAt: now,
    })
    .where(paymentWhere);

  let cancelledPayosOrderCode: number | null = null;
  if (
    orderRow.paymentMethod === PaymentMethod.PAYOS &&
    terminalPaymentStatus === PaymentStatus.CANCELLED
  ) {
    const cancelledPayments = await paymentUpdate.returning({
      orderCode: payments.orderCode,
    });

    cancelledPayosOrderCode =
      cancelledPayments.find((row) => row.orderCode !== null)?.orderCode ??
      null;
  } else {
    await paymentUpdate;
  }

  return { cancelledOrder, cancelledPayosOrderCode };
}

// Reconcile pending PayOS orders against the gateway on read so local dev and delayed webhooks settle; fail open on gateway errors.
export async function reconcilePendingPayosOrder(
  deps: OrdersModuleDeps,
  orderRow: OrderRow,
): Promise<OrderRow> {
  const [pendingPayment] = await deps.db
    .select({
      id: payments.id,
      orderCode: payments.orderCode,
      amount: payments.amount,
    })
    .from(payments)
    .where(
      and(
        eq(payments.orderId, orderRow.id),
        eq(payments.status, PaymentStatus.PENDING),
        eq(payments.transactionType, PaymentTransactionType.PAYMENT),
      ),
    )
    .limit(1);

  if (!pendingPayment?.orderCode) {
    return orderRow;
  }

  let info;
  try {
    info = await deps.paymentDriver.getPaymentLinkInfo(
      pendingPayment.orderCode,
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown error";
    deps.logger.warn(
      `Active PayOS status check failed for orderId=${orderRow.id} orderCode=${pendingPayment.orderCode}: ${detail}`,
    );
    return orderRow;
  }

  const normalizedStatus = info.status.toUpperCase();
  const now = new Date();

  if (
    normalizedStatus === "PAID" &&
    info.amountPaidVnd >= pendingPayment.amount
  ) {
    return deps.db.transaction(async (tx) => {
      const lockedOrder = await lockOrderForUpdate(tx, orderRow.id);
      if (lockedOrder.orderStatus !== OrderStatus.PENDING_PAYMENT) {
        return lockedOrder;
      }

      const [lockedPayment] = await tx
        .select({
          id: payments.id,
          status: payments.status,
        })
        .from(payments)
        .where(eq(payments.id, pendingPayment.id))
        .for("update");

      if (!lockedPayment || lockedPayment.status === PaymentStatus.PAID) {
        return lockedOrder;
      }

      const firstTx = info.transactions[0];
      const reference =
        firstTx && typeof firstTx["reference"] === "string"
          ? firstTx["reference"]
          : null;

      await tx
        .update(payments)
        .set({
          status: PaymentStatus.PAID,
          referenceCode: reference ?? (info.paymentLinkId || null),
          rawPayload:
            info.rawPayload as (typeof payments.$inferInsert)["rawPayload"],
          paidAt: now,
          updatedAt: now,
        })
        .where(eq(payments.id, lockedPayment.id));

      const [updatedOrder] = await tx
        .update(orders)
        .set({
          paymentStatus: PaymentStatus.PAID,
          orderStatus: OrderStatus.CONFIRMED,
          reservationExpiresAt: null,
          updatedAt: now,
        })
        .where(eq(orders.id, lockedOrder.id))
        .returning(ORDER_COLUMNS);

      return updatedOrder ?? lockedOrder;
    });
  }

  if (normalizedStatus === "CANCELLED") {
    const hoursThreshold = await resolveHoursThreshold(
      deps.farmSettingsService,
      deps.logger,
    );
    return deps.db.transaction(async (tx) => {
      const lockedOrder = await lockOrderForUpdate(tx, orderRow.id);
      if (lockedOrder.orderStatus !== OrderStatus.PENDING_PAYMENT) {
        return lockedOrder;
      }

      const { cancelledOrder } = await cancelOrderWithinTx(
        tx,
        lockedOrder,
        hoursThreshold,
        now,
        PaymentStatus.CANCELLED,
      );
      return cancelledOrder;
    });
  }

  return orderRow;
}

export async function cancelMyOrder(
  deps: OrdersModuleDeps,
  sub: string,
  orderId: string,
): Promise<OrderProjection> {
  const hoursThreshold = await resolveHoursThreshold(
    deps.farmSettingsService,
    deps.logger,
  );

  const { projection, cancelledPayosOrderCode } = await deps.db.transaction(
    async (tx) => {
      const orderRow = await lockOrderForUpdate(tx, orderId);

      if (orderRow.customerId !== sub) {
        throw new NotFoundException({
          code: API_ERROR_CODES.ORDER_NOT_FOUND,
          detail: MESSAGES.ORDERS.NOT_FOUND,
        });
      }

      assertOrderCancellablePayment(orderRow);

      if (
        orderRow.orderStatus !== OrderStatus.PENDING_PAYMENT &&
        orderRow.orderStatus !== OrderStatus.PENDING_CONFIRMATION
      ) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODES.ORDER_INVALID_STATUS_TRANSITION,
          detail: MESSAGES.ORDERS.INVALID_STATUS_TRANSITION,
        });
      }

      const { cancelledOrder, cancelledPayosOrderCode } =
        await cancelOrderWithinTx(tx, orderRow, hoursThreshold, new Date());

      const itemRows = await fetchOrderItemsWithProduct(tx, [
        cancelledOrder.id,
      ]);

      return {
        projection: mapOrderRowToProjection(
          cancelledOrder,
          itemRows.map((row) => mapOrderItemProjection(row)),
        ),
        cancelledPayosOrderCode,
      };
    },
  );

  if (cancelledPayosOrderCode !== null) {
    await cancelPaymentLinksBestEffort(
      deps.paymentDriver,
      deps.logger,
      [{ orderCode: cancelledPayosOrderCode, referenceId: orderId }],
      "Customer cancelled order",
    );
  }

  return projection;
}

export async function confirmOrder(
  db: DrizzleDB,
  orderId: string,
): Promise<StaffOrderProjection> {
  return db.transaction(async (tx) => {
    const orderRow = await lockOrderForUpdate(tx, orderId);

    if (orderRow.orderStatus === OrderStatus.CONFIRMED) {
      return hydrateStaffOrderProjection(tx, orderRow, "active");
    }

    if (orderRow.orderStatus !== OrderStatus.PENDING_CONFIRMATION) {
      throw new ConflictException({
        code: API_ERROR_CODES.ORDER_INVALID_STATUS_TRANSITION,
        detail: MESSAGES.ORDERS.INVALID_STATUS_TRANSITION,
      });
    }

    const [activeAllocation] = await tx
      .select({ id: batchAllocations.id })
      .from(batchAllocations)
      .innerJoin(orderItems, eq(batchAllocations.orderItemId, orderItems.id))
      .where(
        and(
          eq(orderItems.orderId, orderRow.id),
          isNull(batchAllocations.releasedAt),
        ),
      )
      .limit(1);

    if (!activeAllocation) {
      throw new ConflictException({
        code: API_ERROR_CODES.ORDER_INVALID_STATUS_TRANSITION,
        detail: MESSAGES.ORDERS.ACTIVE_ALLOCATIONS_MISSING,
      });
    }

    const now = new Date();
    const [updatedOrder] = await tx
      .update(orders)
      .set({
        orderStatus: OrderStatus.CONFIRMED,
        reservationExpiresAt: null,
        updatedAt: now,
      })
      .where(eq(orders.id, orderRow.id))
      .returning(ORDER_COLUMNS);

    if (!updatedOrder) {
      throw new Error("Failed to update confirmed order status.");
    }

    return hydrateStaffOrderProjection(tx, updatedOrder, "active");
  });
}

export async function updateOrderStatus(
  deps: OrdersModuleDeps,
  orderId: string,
  targetStatus: OrderStatus,
): Promise<StaffOrderProjection> {
  const hoursThreshold =
    targetStatus === OrderStatus.CANCELLED
      ? await resolveHoursThreshold(deps.farmSettingsService, deps.logger)
      : null;

  const { projection, cancelledPayosOrderCode } = await deps.db.transaction(
    async (tx) => {
      const orderRow = await lockOrderForUpdate(tx, orderId);
      const allowedNext =
        ORDER_STATUS_TRANSITIONS.get(orderRow.orderStatus) ?? [];

      if (!allowedNext.includes(targetStatus)) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODES.ORDER_INVALID_STATUS_TRANSITION,
          detail: MESSAGES.ORDERS.INVALID_STATUS_TRANSITION,
        });
      }

      if (
        targetStatus === OrderStatus.COMPLETED &&
        orderRow.paymentStatus !== PaymentStatus.PAID
      ) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODES.ORDER_PAYMENT_REQUIRED,
          detail: MESSAGES.ORDERS.PAYMENT_REQUIRED,
        });
      }

      const now = new Date();

      if (targetStatus === OrderStatus.CANCELLED) {
        const { cancelledOrder, cancelledPayosOrderCode } =
          await cancelOrderWithinTx(
            tx,
            orderRow,
            hoursThreshold ?? BUSINESS_RULES.FLASH_SALE_HOURS_THRESHOLD,
            now,
          );

        return {
          projection: await hydrateStaffOrderProjection(
            tx,
            cancelledOrder,
            "released",
          ),
          cancelledPayosOrderCode,
        };
      }

      const [updatedOrder] = await tx
        .update(orders)
        .set({
          orderStatus: targetStatus,
          ...(targetStatus === OrderStatus.DELIVERED
            ? { deliveredAt: now }
            : {}),
          updatedAt: now,
        })
        .where(eq(orders.id, orderRow.id))
        .returning(ORDER_COLUMNS);

      if (!updatedOrder) {
        throw new Error("Failed to update order status.");
      }

      return {
        projection: await hydrateStaffOrderProjection(
          tx,
          updatedOrder,
          "active",
        ),
        cancelledPayosOrderCode: null,
      };
    },
  );

  if (cancelledPayosOrderCode !== null) {
    await cancelPaymentLinksBestEffort(
      deps.paymentDriver,
      deps.logger,
      [{ orderCode: cancelledPayosOrderCode, referenceId: orderId }],
      "Staff cancelled order",
    );
  }

  return projection;
}

export async function expireStaleReservations(
  deps: OrdersModuleDeps,
  now: Date = new Date(),
): Promise<number> {
  const hoursThreshold = await resolveHoursThreshold(
    deps.farmSettingsService,
    deps.logger,
  );
  let expiredCount = 0;
  const cancelledPayosTargets: PayosLinkCancelTarget[] = [];

  // Claim and cancel one expired order per short transaction so lock order strictly stays orders -> batches (id ASC) -> users across the batch.
  for (let i = 0; i < EXPIRY_SWEEP_BATCH_SIZE; i += 1) {
    const result = await deps.db.transaction(async (tx) => {
      const [orderRow] = await tx
        .select(ORDER_COLUMNS)
        .from(orders)
        .where(
          and(
            inArray(orders.orderStatus, [
              OrderStatus.PENDING_PAYMENT,
              OrderStatus.PENDING_CONFIRMATION,
            ]),
            isNotNull(orders.reservationExpiresAt),
            lte(orders.reservationExpiresAt, now),
          ),
        )
        .orderBy(asc(orders.reservationExpiresAt), asc(orders.id))
        .limit(1)
        .for("update", { skipLocked: true });

      if (!orderRow) {
        return null;
      }

      const { cancelledPayosOrderCode } = await cancelOrderWithinTx(
        tx,
        orderRow,
        hoursThreshold,
        now,
      );
      return {
        orderId: orderRow.id,
        cancelledPayosOrderCode,
      };
    });

    if (!result) {
      break;
    }

    expiredCount += 1;
    if (result.cancelledPayosOrderCode !== null) {
      cancelledPayosTargets.push({
        orderCode: result.cancelledPayosOrderCode,
        referenceId: result.orderId,
      });
    }
  }

  await cancelPaymentLinksBestEffort(
    deps.paymentDriver,
    deps.logger,
    cancelledPayosTargets,
    "Order reservation expired",
  );

  return expiredCount;
}

function assertOrderCancellablePayment(orderRow: OrderRow): void {
  if (
    orderRow.paymentStatus === PaymentStatus.PAID ||
    orderRow.paymentMethod === PaymentMethod.SUBSCRIPTION
  ) {
    throw new UnprocessableEntityException({
      code: API_ERROR_CODES.ORDER_PAID_CANCELLATION_FORBIDDEN,
      detail: MESSAGES.ORDERS.PAID_CANCELLATION_FORBIDDEN,
    });
  }
}

async function refundLoyaltyPoints(
  tx: DrizzleTx,
  customerId: string,
  loyaltyPointsUsed: number,
): Promise<void> {
  await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, customerId), isNull(users.deletedAt)))
    .for("update");

  await tx
    .update(users)
    .set({
      rewardPoints: sql`${users.rewardPoints} + ${loyaltyPointsUsed}`,
    })
    .where(and(eq(users.id, customerId), isNull(users.deletedAt)));
}
