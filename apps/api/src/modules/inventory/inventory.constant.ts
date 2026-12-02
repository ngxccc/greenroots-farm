import { BatchStatus, SeasonStatus } from "@greenroots/shared";
import { TIME_IN_MS } from "@/common/constants/time.constant";

export const BATCH_EXPIRY_SWEEP_INTERVAL_MS = 5 * TIME_IN_MS.MINUTE;

export const BATCH_EXPIRY_SWEEP_BATCH_SIZE = 500;

export const BATCH_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "expirationDate:asc",
  "expirationDate:desc",
  "harvestDate:desc",
  "harvestDate:asc",
] as const;

export type BatchSortOption = (typeof BATCH_SORT_OPTIONS)[number];

export const WASTE_LOG_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "discardedQuantity:desc",
  "discardedQuantity:asc",
] as const;

export type WasteLogSortOption = (typeof WASTE_LOG_SORT_OPTIONS)[number];

export const ALLOWED_BATCH_INTAKE_SEASON_STATUSES: readonly SeasonStatus[] =
  Object.freeze([SeasonStatus.ACTIVE, SeasonStatus.HARVESTED]);

export const ELIGIBLE_WASTE_BATCH_STATUSES: readonly BatchStatus[] =
  Object.freeze([
    BatchStatus.IN_STOCK,
    BatchStatus.NEAR_EXPIRY,
    BatchStatus.EXPIRED,
  ]);

export const WASTE_LOG_MIN_MEDIA_ITEMS = 1;

export const WASTE_LOG_MAX_MEDIA_ITEMS = 3;

export const WASTE_LOG_REASON_MAX_LENGTH = 255;

export const WASTE_LOG_REJECTION_REASON_MAX_LENGTH = 500;

export const BATCH_CODE_MAX_GENERATION_ATTEMPTS = 3;

export const BATCH_MAX_SHELF_LIFE_DAYS = 3650;

export const BATCH_MAX_QUANTITY = 99_999_999.99;

export const BATCH_MIN_QUANTITY = 0.01;

export const BATCH_CODE_RANDOM_LENGTH = 6;

export const FLASH_SALE_DISCOUNT_MIN = 1;

export const FLASH_SALE_DISCOUNT_MAX = 99;
