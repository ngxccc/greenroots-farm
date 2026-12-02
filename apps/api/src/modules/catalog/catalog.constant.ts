import { BatchStatus } from "@greenroots/shared";

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SELLABLE_BATCH_STATUSES = [
  BatchStatus.IN_STOCK,
  BatchStatus.NEAR_EXPIRY,
] as const;

export type SellableBatchStatus = (typeof SELLABLE_BATCH_STATUSES)[number];

export const MAX_PRODUCT_IMAGES = 5;

export const MAX_CATALOG_DESCRIPTION_LENGTH = 5000;

export const MAX_STORAGE_INSTRUCTIONS_LENGTH = 1000;

export const CATEGORY_SORT_OPTIONS = [
  "sortOrder:asc",
  "sortOrder:desc",
  "name:asc",
  "name:desc",
  "createdAt:desc",
] as const;

export type CategorySortOption = (typeof CATEGORY_SORT_OPTIONS)[number];

export const PRODUCT_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "price:asc",
  "price:desc",
  "name:asc",
  "name:desc",
] as const;

export type ProductSortOption = (typeof PRODUCT_SORT_OPTIONS)[number];
