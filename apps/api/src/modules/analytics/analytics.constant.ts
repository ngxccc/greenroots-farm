import { OrderStatus, PaymentMethod, UserRole } from "@greenroots/shared";

export const ANALYTICS_TIMEZONE = "Asia/Ho_Chi_Minh";

export const ANALYTICS_TIMEZONE_OFFSET_MS = 7 * 60 * 60 * 1000;

export const ANALYTICS_DAY_MS = 24 * 60 * 60 * 1000;

export const ANALYTICS_DEFAULT_RANGE_DAYS = 30;

export const ANALYTICS_MAX_RANGE_DAYS = 365;

export const ANALYTICS_DEFAULT_TOP_LIMIT = 5;

export const ANALYTICS_MAX_TOP_LIMIT = 20;

export const ANALYTICS_GRANULARITIES = ["day", "week", "month"] as const;

export type AnalyticsGranularity = (typeof ANALYTICS_GRANULARITIES)[number];

export const ANALYTICS_REVENUE_ORDER_STATUSES = [
  OrderStatus.DELIVERED,
  OrderStatus.COMPLETED,
] as const;

export const ANALYTICS_ALLOWED_ROLES = [
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
] as const;

export const ANALYTICS_FINANCE_ALLOWED_ROLES = [UserRole.SUPER_ADMIN] as const;

export const ANALYTICS_FINANCE_PAYMENT_METHODS = [
  PaymentMethod.PAYOS,
  PaymentMethod.COD,
] as const;

export const ANALYTICS_PENDING_COD_ORDER_STATUSES = [
  OrderStatus.SHIPPING,
  OrderStatus.DELIVERED,
] as const;
