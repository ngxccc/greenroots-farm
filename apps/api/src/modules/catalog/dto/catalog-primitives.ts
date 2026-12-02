import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";
import {
  zCloudinaryMediaUrl,
  zSanitizedString,
} from "@/common/schemas/zod-primitives";
import {
  MAX_CATALOG_DESCRIPTION_LENGTH,
  MAX_PRODUCT_IMAGES,
  MAX_STORAGE_INSTRUCTIONS_LENGTH,
  SLUG_REGEX,
} from "../catalog.constant";

export function zCatalogSlug() {
  return z
    .string()
    .min(1, { message: MESSAGES.VALIDATION.REQUIRED })
    .max(255, { message: MESSAGES.VALIDATION.MAX_LENGTH })
    .regex(SLUG_REGEX, { message: MESSAGES.VALIDATION.INVALID_SLUG })
    .meta({ example: "rau-an-la" });
}

function zNullableOptionalSanitizedText(max: number) {
  return z.preprocess(
    (val) => {
      if (typeof val === "string" && val.trim() === "") return null;
      return val;
    },
    zSanitizedString({ min: 1, max }).nullable().optional(),
  );
}

export function zCatalogDescription() {
  return zNullableOptionalSanitizedText(MAX_CATALOG_DESCRIPTION_LENGTH);
}

export function zCatalogStorageInstructions() {
  return zNullableOptionalSanitizedText(MAX_STORAGE_INSTRUCTIONS_LENGTH);
}

export function zProductImageUrls() {
  return z
    .array(
      zCloudinaryMediaUrl({
        resourceTypes: ["image"],
        folder: "products",
      }),
    )
    .max(MAX_PRODUCT_IMAGES)
    .refine((urls) => new Set(urls).size === urls.length, {
      message: MESSAGES.VALIDATION.DUPLICATE_PRODUCT_IMAGE_URL,
    });
}

export function hasAtLeastOneDefinedField(
  data: Record<string, unknown>,
): boolean {
  return Object.values(data).some((value) => value !== undefined);
}
