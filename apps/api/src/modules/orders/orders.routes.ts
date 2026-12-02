export const ORDERS_ROUTES = Object.freeze({
  TAG: "orders",
  BASE: "orders",
  VALIDATE_CART: "validate-cart",
  CHECKOUT: "checkout",
  ME: "me",
  BY_ID: ":id",
  CANCEL: ":id/cancel",
  CONFIRM: ":id/confirm",
  STATUS: ":id/status",
  PICK_LIST: ":id/pick-list",
} as const);
