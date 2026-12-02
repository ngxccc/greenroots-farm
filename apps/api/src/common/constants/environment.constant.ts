export const NODE_ENVIRONMENTS = ["development", "production", "test"] as const;

export type NodeEnvironment = (typeof NODE_ENVIRONMENTS)[number];

export const LOG_LEVELS = [
  "fatal",
  "error",
  "warn",
  "log",
  "debug",
  "verbose",
] as const;

export type ApiLogLevel = (typeof LOG_LEVELS)[number];

export const MAIL_DRIVERS = ["resend", "mock"] as const;

export type MailDriver = (typeof MAIL_DRIVERS)[number];

export const PAYMENT_DRIVERS = ["payos", "mock"] as const;

export type PaymentDriverKind = (typeof PAYMENT_DRIVERS)[number];

export const SHIPPING_DRIVERS = ["haversine", "goong", "vietmap"] as const;

export type ShippingDriverKind = (typeof SHIPPING_DRIVERS)[number];

export const GEOCODING_DRIVERS = ["mock", "goong", "vietmap"] as const;

export type GeocodingDriverKind = (typeof GEOCODING_DRIVERS)[number];

export const MEDIA_DRIVERS = ["cloudinary", "mock"] as const;

export type MediaDriver = (typeof MEDIA_DRIVERS)[number];

export function resolveLogLevels(level: ApiLogLevel): ApiLogLevel[] {
  const index = LOG_LEVELS.indexOf(level);
  if (index === -1) {
    return ["fatal", "error", "warn", "log", "debug"];
  }
  return LOG_LEVELS.slice(0, index + 1);
}
