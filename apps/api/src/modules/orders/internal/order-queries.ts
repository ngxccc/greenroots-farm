import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
} from "drizzle-orm";
import {
  API_ERROR_CODES,
  type BatchStatus,
  OrderStatus,
  PaymentMethod,
  PaymentTransactionType,
  UserStatus,
} from "@greenroots/shared";
import { MESSAGES } from "@/common/constants/messages.constant";
import type { PaginationMetaDto } from "@/common/dto/api-response.dto";
import { buildPaginationMeta } from "@/common/utils/api-response.util";
import { escapeLikePattern } from "@/common/utils/query.util";
import type { DrizzleDB, DrizzleTx } from "@/database/database.module";
import {
  batchAllocations,
  batches,
  categories,
  orderItems,
  orders,
  payments,
  products,
  users,
} from "@/database/schemas";
import { LIVE_AVAILABLE_QUANTITY_EXPR } from "@/modules/catalog/products.service";
import type {
  BatchAllocationSummaryProjection,
  ListMyOrdersQuery,
  ListStaffOrdersQuery,
  OrderItemProjection,
  OrderPickListProjection,
  OrderProjection,
  PickListBatchItemProjection,
  StaffOrderItemProjection,
  StaffOrderProjection,
} from "../dto";
import { toQuantityCents } from "../fefo-allocation.util";
import {
  PICK_LIST_ALLOWED_STATUSES,
  type OrderSortOption,
  type PickListOrderStatus,
} from "../orders.constant";
import { computeLineTotalVnd } from "./order-pricing";
import {
  ORDER_COLUMNS,
  type CatalogProductStockRow,
  type OrderItemWithProductRow,
  type OrderRow,
} from "./order-types";

const ORDER_SORT_EXPRESSIONS = new Map<OrderSortOption, SQL[]>([
  ["createdAt:desc", [desc(orders.createdAt), desc(orders.id)]],
  ["createdAt:asc", [asc(orders.createdAt), desc(orders.id)]],
  ["totalAmount:desc", [desc(orders.totalAmount), desc(orders.id)]],
  ["totalAmount:asc", [asc(orders.totalAmount), desc(orders.id)]],
]);

export async function loadActiveCustomer(
  executor: DrizzleDB | DrizzleTx,
  sub: string,
  lockForUpdate: boolean,
): Promise<{ id: string; rewardPoints: number }> {
  const query = executor
    .select({
      id: users.id,
      status: users.status,
      rewardPoints: users.rewardPoints,
    })
    .from(users)
    .where(and(eq(users.id, sub), isNull(users.deletedAt)));

  const [user] = lockForUpdate
    ? await query.for("update")
    : await query.limit(1);

  if (!user) {
    throw new UnauthorizedException({
      code: API_ERROR_CODES.AUTH_TOKEN_INVALID_OR_EXPIRED,
      detail: MESSAGES.AUTH.TOKEN_INVALID_OR_EXPIRED,
    });
  }

  if (user.status !== UserStatus.ACTIVE) {
    throw new ForbiddenException({
      code: API_ERROR_CODES.AUTH_ACCOUNT_SUSPENDED,
      detail: MESSAGES.AUTH.ACCOUNT_SUSPENDED,
    });
  }

  return { id: user.id, rewardPoints: user.rewardPoints };
}

export async function loadCatalogProductsWithStock(
  executor: DrizzleDB | DrizzleTx,
  productIds: readonly string[],
): Promise<Map<string, CatalogProductStockRow>> {
  const rows = await executor
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      imageUrls: products.imageUrls,
      unit: products.unit,
      basePrice: products.basePrice,
      salePrice: products.salePrice,
      isActive: products.isActive,
      deletedAt: products.deletedAt,
      categoryIsActive: categories.isActive,
      categoryDeletedAt: categories.deletedAt,
      availableQuantity: LIVE_AVAILABLE_QUANTITY_EXPR,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(inArray(products.id, [...productIds]));

  return new Map(rows.map((row) => [row.id, row]));
}

export async function fetchOrderItemsWithProduct(
  executor: DrizzleDB | DrizzleTx,
  orderIds: readonly string[],
): Promise<OrderItemWithProductRow[]> {
  return (
    executor
      .select({
        id: orderItems.id,
        orderId: orderItems.orderId,
        productId: orderItems.productId,
        quantity: orderItems.quantity,
        unitPrice: orderItems.unitPrice,
        productName: products.name,
        productSlug: products.slug,
        productImageUrls: products.imageUrls,
        unit: products.unit,
      })
      .from(orderItems)
      // Preserve historical order line items even if a product was later deactivated or soft-deleted.
      .innerJoin(products, eq(orderItems.productId, products.id))
      .where(inArray(orderItems.orderId, [...orderIds]))
      .orderBy(asc(orderItems.id))
  );
}

export function mapOrderItemProjection(
  row: OrderItemWithProductRow,
): OrderItemProjection {
  const quantity = Number(row.quantity);
  const quantityCents = toQuantityCents(quantity);

  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    productSlug: row.productSlug,
    productImageUrl: row.productImageUrls?.[0] ?? null,
    unit: row.unit,
    quantity,
    unitPriceVnd: row.unitPrice,
    lineTotalVnd: computeLineTotalVnd(quantityCents, row.unitPrice),
  };
}

export function mapOrderRowToProjection(
  row: OrderRow,
  items: OrderItemProjection[],
  paymentUrl: string | null = null,
): OrderProjection {
  return {
    id: row.id,
    orderCode: row.orderCode,
    orderStatus: row.orderStatus,
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    receiverName: row.receiverName,
    receiverPhone: row.receiverPhone,
    shippingAddress: row.shippingAddress,
    shippingDistanceKm: Number(row.shippingDistanceKm),
    shippingFeeVnd: row.shippingFee,
    subtotalVnd: row.subtotal,
    discountAmountVnd: row.discountAmount,
    loyaltyPointsUsed: row.loyaltyPointsUsed,
    totalAmountVnd: row.totalAmount,
    paymentUrl:
      row.orderStatus === OrderStatus.PENDING_PAYMENT ? paymentUrl : null,
    reservationExpiresAt: row.reservationExpiresAt
      ? row.reservationExpiresAt.toISOString()
      : null,
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    items,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function hydrateStaffOrderProjection(
  tx: DrizzleDB | DrizzleTx,
  orderRow: OrderRow,
  allocationScope: "active" | "released",
): Promise<StaffOrderProjection> {
  const [projection] = await hydrateStaffOrderProjections(
    tx,
    [orderRow],
    allocationScope,
  );
  if (!projection) {
    throw new Error("Failed to hydrate staff order projection.");
  }
  return projection;
}

async function hydrateStaffOrderProjections(
  tx: DrizzleDB | DrizzleTx,
  orderRows: readonly OrderRow[],
  allocationScope: "active" | "released",
): Promise<StaffOrderProjection[]> {
  if (orderRows.length === 0) {
    return [];
  }

  const itemRows = await fetchOrderItemsWithProduct(
    tx,
    orderRows.map((row) => row.id),
  );
  const itemIds = itemRows.map((item) => item.id);
  const allocationsByItemId = new Map<
    string,
    BatchAllocationSummaryProjection[]
  >();

  if (itemIds.length > 0) {
    const releaseFilter =
      allocationScope === "active"
        ? isNull(batchAllocations.releasedAt)
        : isNotNull(batchAllocations.releasedAt);

    const allocationRows = await tx
      .select({
        id: batchAllocations.id,
        orderItemId: batchAllocations.orderItemId,
        batchId: batchAllocations.batchId,
        batchCode: batches.batchCode,
        expirationDate: batches.expirationDate,
        allocatedQuantity: batchAllocations.allocatedQuantity,
        releasedAt: batchAllocations.releasedAt,
      })
      .from(batchAllocations)
      .innerJoin(batches, eq(batchAllocations.batchId, batches.id))
      .where(and(inArray(batchAllocations.orderItemId, itemIds), releaseFilter))
      .orderBy(asc(batches.expirationDate), asc(batchAllocations.id));

    for (const row of allocationRows) {
      const entry: BatchAllocationSummaryProjection = {
        id: row.id,
        batchId: row.batchId,
        batchCode: row.batchCode,
        expirationDate: row.expirationDate.toISOString(),
        allocatedQuantity: Number(row.allocatedQuantity),
        releasedAt: row.releasedAt ? row.releasedAt.toISOString() : null,
      };

      const existing = allocationsByItemId.get(row.orderItemId);
      if (existing) {
        existing.push(entry);
      } else {
        allocationsByItemId.set(row.orderItemId, [entry]);
      }
    }
  }

  const staffItemsByOrderId = new Map<string, StaffOrderItemProjection[]>();
  for (const row of itemRows) {
    const staffItem: StaffOrderItemProjection = {
      ...mapOrderItemProjection(row),
      allocations: allocationsByItemId.get(row.id) ?? [],
    };
    const existing = staffItemsByOrderId.get(row.orderId);
    if (existing) {
      existing.push(staffItem);
    } else {
      staffItemsByOrderId.set(row.orderId, [staffItem]);
    }
  }

  return orderRows.map((orderRow) => ({
    ...mapOrderRowToProjection(orderRow, []),
    customerId: orderRow.customerId,
    subscriptionId: orderRow.subscriptionId,
    items: staffItemsByOrderId.get(orderRow.id) ?? [],
  }));
}

async function paginateOrderRows(
  db: DrizzleDB,
  whereClause: SQL | undefined,
  page: number,
  limit: number,
  sort: OrderSortOption,
): Promise<{ rows: OrderRow[]; meta: PaginationMetaDto }> {
  const [countRow] = await db
    .select({ total: count() })
    .from(orders)
    .where(whereClause);

  const total = Number(countRow?.total ?? 0);
  const meta = buildPaginationMeta(total, page, limit);
  const offset = (page - 1) * limit;

  if (total === 0 || offset >= total) {
    return { rows: [], meta };
  }

  const orderByClause = ORDER_SORT_EXPRESSIONS.get(sort) ?? [
    desc(orders.createdAt),
    desc(orders.id),
  ];

  const rows = await db
    .select(ORDER_COLUMNS)
    .from(orders)
    .where(whereClause)
    .orderBy(...orderByClause)
    .limit(limit)
    .offset(offset);

  return { rows, meta };
}

export async function listStaffOrders(
  db: DrizzleDB,
  query: ListStaffOrdersQuery,
): Promise<{ items: StaffOrderProjection[]; meta: PaginationMetaDto }> {
  const conditions: SQL[] = [];

  if (query.statuses) {
    conditions.push(inArray(orders.orderStatus, query.statuses));
  } else if (query.status) {
    conditions.push(eq(orders.orderStatus, query.status));
  }

  if (query.isSubscription === true) {
    conditions.push(isNotNull(orders.subscriptionId));
  } else if (query.isSubscription === false) {
    conditions.push(isNull(orders.subscriptionId));
  }

  if (query.search) {
    const pattern = `%${escapeLikePattern(query.search)}%`;
    const searchCond = or(
      ilike(orders.orderCode, pattern),
      ilike(orders.receiverName, pattern),
      ilike(orders.receiverPhone, pattern),
    );
    if (searchCond) {
      conditions.push(searchCond);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const { rows: orderRows, meta } = await paginateOrderRows(
    db,
    whereClause,
    query.page,
    query.limit,
    query.sort,
  );

  if (orderRows.length === 0) {
    return { items: [], meta };
  }

  const items = await hydrateStaffOrderProjections(db, orderRows, "active");
  return { items, meta };
}

export async function listMyOrders(
  db: DrizzleDB,
  sub: string,
  query: ListMyOrdersQuery,
): Promise<{ items: OrderProjection[]; meta: PaginationMetaDto }> {
  await loadActiveCustomer(db, sub, false);

  const statusFilter = query.statuses
    ? inArray(orders.orderStatus, query.statuses)
    : query.status
      ? eq(orders.orderStatus, query.status)
      : undefined;

  const whereClause = statusFilter
    ? and(eq(orders.customerId, sub), statusFilter)
    : eq(orders.customerId, sub);

  const { rows: orderRows, meta } = await paginateOrderRows(
    db,
    whereClause,
    query.page,
    query.limit,
    query.sort,
  );

  if (orderRows.length === 0) {
    return { items: [], meta };
  }

  const itemsByOrderId = await hydrateOrderItemsByOrderIds(
    db,
    orderRows.map((row) => row.id),
  );
  const paymentUrlsByOrderId = await hydratePendingPaymentUrls(db, orderRows);

  return {
    items: orderRows.map((row) =>
      mapOrderRowToProjection(
        row,
        itemsByOrderId.get(row.id) ?? [],
        paymentUrlsByOrderId.get(row.id) ?? null,
      ),
    ),
    meta,
  };
}

export async function getMyOrderById(
  db: DrizzleDB,
  sub: string,
  orderId: string,
  reconcilePendingPayos: (orderRow: OrderRow) => Promise<OrderRow>,
): Promise<OrderProjection> {
  await loadActiveCustomer(db, sub, false);

  const [orderRow] = await db
    .select(ORDER_COLUMNS)
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.customerId, sub)))
    .limit(1);

  if (!orderRow) {
    throw new NotFoundException({
      code: API_ERROR_CODES.ORDER_NOT_FOUND,
      detail: MESSAGES.ORDERS.NOT_FOUND,
    });
  }

  let resolvedOrderRow = orderRow;
  if (
    resolvedOrderRow.orderStatus === OrderStatus.PENDING_PAYMENT &&
    resolvedOrderRow.paymentMethod === PaymentMethod.PAYOS
  ) {
    resolvedOrderRow = await reconcilePendingPayos(resolvedOrderRow);
  }

  const itemsByOrderId = await hydrateOrderItemsByOrderIds(db, [
    resolvedOrderRow.id,
  ]);
  const paymentUrlsByOrderId = await hydratePendingPaymentUrls(db, [
    resolvedOrderRow,
  ]);

  return mapOrderRowToProjection(
    resolvedOrderRow,
    itemsByOrderId.get(resolvedOrderRow.id) ?? [],
    paymentUrlsByOrderId.get(resolvedOrderRow.id) ?? null,
  );
}

export async function getOrderPickList(
  db: DrizzleDB,
  orderId: string,
): Promise<OrderPickListProjection> {
  // Evaluate order status and active allocations in one READ COMMITTED statement to avoid TOCTOU races with concurrent cancellation.
  // Join products without deletedAt/isActive filters so confirmed orders remain pickable even after catalog archival (ADR-0032).
  const rows = await db
    .select({
      orderId: orders.id,
      orderCode: orders.orderCode,
      orderStatus: orders.orderStatus,
      allocationId: batchAllocations.id,
      allocatedQuantity: batchAllocations.allocatedQuantity,
      batchId: batches.id,
      batchCode: batches.batchCode,
      expirationDate: batches.expirationDate,
      batchStatus: batches.status,
      productId: products.id,
      productName: products.name,
      unit: products.unit,
    })
    .from(orders)
    .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
    .leftJoin(
      batchAllocations,
      and(
        eq(batchAllocations.orderItemId, orderItems.id),
        isNull(batchAllocations.releasedAt),
      ),
    )
    .leftJoin(batches, eq(batches.id, batchAllocations.batchId))
    .leftJoin(products, eq(products.id, batches.productId))
    .where(eq(orders.id, orderId))
    .orderBy(
      asc(batches.expirationDate),
      asc(batches.id),
      asc(batchAllocations.id),
    );

  const header = rows[0];
  if (!header) {
    throw new NotFoundException({
      code: API_ERROR_CODES.ORDER_NOT_FOUND,
      detail: MESSAGES.ORDERS.NOT_FOUND,
    });
  }

  if (!isPickListOrderStatus(header.orderStatus)) {
    throw new ConflictException({
      code: API_ERROR_CODES.ORDER_PICK_LIST_STATUS_INVALID,
      detail: MESSAGES.ORDERS.PICK_LIST_STATUS_INVALID,
    });
  }

  const now = new Date();
  const nowMs = now.getTime();
  const groupedBatches = new Map<
    string,
    {
      readonly batchId: string;
      readonly batchCode: string;
      readonly expirationDate: Date;
      readonly batchStatus: BatchStatus;
      readonly productId: string;
      readonly productName: string;
      readonly unit: string;
      allocatedCents: number;
    }
  >();

  for (const row of rows) {
    if (
      !row.allocationId ||
      !row.batchId ||
      !row.batchCode ||
      !row.expirationDate ||
      !row.batchStatus ||
      !row.productId ||
      !row.productName ||
      !row.unit ||
      row.allocatedQuantity === null
    ) {
      continue;
    }

    const deltaCents = toQuantityCents(row.allocatedQuantity);
    const existing = groupedBatches.get(row.batchId);
    if (existing) {
      existing.allocatedCents += deltaCents;
    } else {
      groupedBatches.set(row.batchId, {
        batchId: row.batchId,
        batchCode: row.batchCode,
        expirationDate: row.expirationDate,
        batchStatus: row.batchStatus,
        productId: row.productId,
        productName: row.productName,
        unit: row.unit,
        allocatedCents: deltaCents,
      });
    }
  }

  if (groupedBatches.size === 0) {
    throw new ConflictException({
      code: API_ERROR_CODES.ORDER_ACTIVE_ALLOCATIONS_MISSING,
      detail: MESSAGES.ORDERS.ACTIVE_ALLOCATIONS_MISSING,
    });
  }

  const pickListBatches: PickListBatchItemProjection[] = Array.from(
    groupedBatches.values(),
  ).map((entry) => ({
    batchId: entry.batchId,
    batchCode: entry.batchCode,
    expirationDate: entry.expirationDate.toISOString(),
    batchStatus: entry.batchStatus,
    isExpired: entry.expirationDate.getTime() <= nowMs,
    productId: entry.productId,
    productName: entry.productName,
    unit: entry.unit,
    allocatedQuantity: entry.allocatedCents / 100,
  }));

  return {
    orderId: header.orderId,
    orderCode: header.orderCode,
    orderStatus: header.orderStatus,
    generatedAt: now.toISOString(),
    batches: pickListBatches,
  };
}

async function hydrateOrderItemsByOrderIds(
  db: DrizzleDB,
  orderIds: readonly string[],
): Promise<Map<string, OrderItemProjection[]>> {
  const itemsByOrderId = new Map<string, OrderItemProjection[]>();
  if (orderIds.length === 0) {
    return itemsByOrderId;
  }

  const rows = await fetchOrderItemsWithProduct(db, orderIds);

  for (const row of rows) {
    const item = mapOrderItemProjection(row);
    const existing = itemsByOrderId.get(row.orderId);
    if (existing) {
      existing.push(item);
    } else {
      itemsByOrderId.set(row.orderId, [item]);
    }
  }

  return itemsByOrderId;
}

async function hydratePendingPaymentUrls(
  db: DrizzleDB,
  orderRows: readonly OrderRow[],
): Promise<Map<string, string | null>> {
  const pendingIds = orderRows
    .filter((row) => row.orderStatus === OrderStatus.PENDING_PAYMENT)
    .map((row) => row.id);

  const result = new Map<string, string | null>();
  if (pendingIds.length === 0) {
    return result;
  }

  const paymentRows = await db
    .select({
      orderId: payments.orderId,
      paymentUrl: payments.paymentUrl,
    })
    .from(payments)
    .where(
      and(
        inArray(payments.orderId, pendingIds),
        eq(payments.transactionType, PaymentTransactionType.PAYMENT),
      ),
    );

  for (const row of paymentRows) {
    if (row.orderId) {
      result.set(row.orderId, row.paymentUrl);
    }
  }

  return result;
}

function isPickListOrderStatus(
  status: OrderStatus,
): status is PickListOrderStatus {
  return (PICK_LIST_ALLOWED_STATUSES as readonly OrderStatus[]).includes(
    status,
  );
}
