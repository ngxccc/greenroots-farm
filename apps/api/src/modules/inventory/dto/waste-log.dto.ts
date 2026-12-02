import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { BatchStatus, WasteLogStatus } from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const wasteLogBatchSummarySchema = z.object({
  id: zUuidV7(),
  batchCode: z.string(),
  productId: zUuidV7(),
  productName: z.string(),
  unit: z.string(),
  status: z.enum(BatchStatus),
  availableQuantity: z.number(),
});

export const wasteLogUserSummarySchema = z.object({
  id: zUuidV7(),
  fullName: z.string(),
});

export const wasteLogSchema = z.object({
  id: zUuidV7(),
  batchId: zUuidV7(),
  batch: wasteLogBatchSummarySchema,
  reporter: wasteLogUserSummarySchema,
  reviewer: wasteLogUserSummarySchema.nullable(),
  discardedQuantity: z.number(),
  reason: z.string(),
  rejectionReason: z.string().nullable(),
  mediaUrls: z.array(z.string()),
  status: z.enum(WasteLogStatus),
  reviewedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type WasteLogBatchSummary = z.infer<typeof wasteLogBatchSummarySchema>;

export type WasteLogUserSummary = z.infer<typeof wasteLogUserSummarySchema>;

export type WasteLogProjection = z.infer<typeof wasteLogSchema>;

export class WasteLogDto extends createZodDto(wasteLogSchema) {
  public static readonly zodSchema = wasteLogSchema;
}
