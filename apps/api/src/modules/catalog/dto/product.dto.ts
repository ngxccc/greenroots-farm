import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zUuidV7 } from "@/common/schemas/zod-primitives";
import { SELLABLE_BATCH_STATUSES } from "../catalog.constant";

export const productCategorySummarySchema = z.object({
  id: zUuidV7(),
  name: z.string(),
  slug: z.string(),
  parentId: zUuidV7().nullable(),
});

export const productSchema = z.object({
  id: zUuidV7(),
  categoryId: zUuidV7(),
  category: productCategorySummarySchema,
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  storageInstructions: z.string().nullable(),
  basePriceVnd: z.number().int(),
  salePriceVnd: z.number().int().nullable(),
  availableQuantity: z.number().nonnegative(),
  unit: z.string(),
  imageUrls: z.array(z.string()),
  isVietGap: z.boolean(),
  isUsda: z.boolean(),
  isSubscriptionEligible: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const activeBatchTraceSchema = z.object({
  batchCode: z.string(),
  harvestDate: z.iso.datetime(),
  expirationDate: z.iso.datetime(),
  status: z.enum(SELLABLE_BATCH_STATUSES),
  plotCode: z.string(),
  plotName: z.string(),
});

export const rescueProgressSchema = z.object({
  expiresAt: z.iso.datetime(),
  claimedPercent: z.number().int().min(0).max(100),
});

export const productDetailSchema = productSchema.extend({
  activeBatchTrace: activeBatchTraceSchema.nullable(),
  rescueProgress: rescueProgressSchema.nullable(),
});

export type ProductCategorySummary = z.infer<
  typeof productCategorySummarySchema
>;

export type ProductProjection = z.infer<typeof productSchema>;

export type ActiveBatchTrace = z.infer<typeof activeBatchTraceSchema>;

export type RescueProgress = z.infer<typeof rescueProgressSchema>;

export type ProductDetailProjection = z.infer<typeof productDetailSchema>;

export class ProductDto extends createZodDto(productSchema) {
  public static readonly zodSchema = productSchema;
}

export class ProductDetailDto extends createZodDto(productDetailSchema) {
  public static readonly zodSchema = productDetailSchema;
}
