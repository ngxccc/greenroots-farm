import { OrderStatus, UserRole } from "@greenroots/shared";

export const ORDER_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "totalAmount:desc",
  "totalAmount:asc",
] as const;

export type OrderSortOption = (typeof ORDER_SORT_OPTIONS)[number];

export const ORDER_CODE_PREFIX = "ORD";
export const ORDER_CODE_RANDOM_LENGTH = 6;
export const ORDER_CODE_MAX_GENERATION_ATTEMPTS = 5;
export const ORDER_ITEM_MAX_QUANTITY = 10_000;
export const MAX_CART_LINE_ITEMS = 50;
export const EXPIRY_SWEEP_BATCH_SIZE = 50;
export const EXPIRY_SWEEP_INTERVAL_MS = 60_000;

export const CART_ITEM_ISSUES = [
  "PRODUCT_UNAVAILABLE",
  "INSUFFICIENT_STOCK",
] as const;

export type CartItemIssue = (typeof CART_ITEM_ISSUES)[number];

export const ORDER_STATUS_TRANSITIONS: ReadonlyMap<
  OrderStatus,
  readonly OrderStatus[]
> = new Map<OrderStatus, readonly OrderStatus[]>([
  [OrderStatus.PENDING_PAYMENT, [OrderStatus.CANCELLED]],
  [OrderStatus.PENDING_CONFIRMATION, [OrderStatus.CANCELLED]],
  [OrderStatus.CONFIRMED, [OrderStatus.PACKING, OrderStatus.CANCELLED]],
  [OrderStatus.PACKING, [OrderStatus.SHIPPING, OrderStatus.CANCELLED]],
  [OrderStatus.SHIPPING, [OrderStatus.DELIVERED]],
  [OrderStatus.DELIVERED, [OrderStatus.COMPLETED]],
  [OrderStatus.COMPLETED, []],
  [OrderStatus.CANCELLED, []],
]);

export const ALLOCATED_CANCELLABLE_STATUSES: readonly OrderStatus[] =
  Object.freeze([
    OrderStatus.PENDING_PAYMENT,
    OrderStatus.PENDING_CONFIRMATION,
    OrderStatus.CONFIRMED,
    OrderStatus.PACKING,
  ]);

export const PICK_LIST_ALLOWED_STATUSES = [
  OrderStatus.CONFIRMED,
  OrderStatus.PACKING,
  OrderStatus.SHIPPING,
] as const;

export type PickListOrderStatus = (typeof PICK_LIST_ALLOWED_STATUSES)[number];

export const FULFILLMENT_ALLOWED_ROLES = Object.freeze([
  UserRole.SALES,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
] as const);
