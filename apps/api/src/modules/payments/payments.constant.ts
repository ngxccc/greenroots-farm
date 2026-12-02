import { UserRole } from "@greenroots/shared";

export const PAYMENTS_ALLOWED_ROLES = Object.freeze([
  UserRole.SALES,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
] as const);

export const PAYMENT_DRIVER_TOKEN = Symbol("PAYMENT_DRIVER_TOKEN");

export const PAYOS_API_BASE_URL = "https://api-merchant.payos.vn";

export const PAYOS_REQUEST_TIMEOUT_MS = 10_000;

export const PAYOS_DESCRIPTION_MAX_LENGTH = 25;

export const PAYMENT_ORDER_CODE_UIDX = "payments_order_code_uidx";

export const PAYOS_CANCEL_LINK_CONCURRENCY = 5;
