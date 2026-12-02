import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { FarmingActionType } from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const farmingLogStaffSummarySchema = z.object({
  id: zUuidV7(),
  fullName: z.string(),
});

export type FarmingLogStaffSummary = z.infer<
  typeof farmingLogStaffSummarySchema
>;

export const farmingLogTargetSummarySchema = z.object({
  id: zUuidV7(),
  actionType: z.enum(FarmingActionType),
  description: z.string(),
  loggedAt: z.iso.datetime(),
});

export type FarmingLogTargetSummary = z.infer<
  typeof farmingLogTargetSummarySchema
>;

export const farmingLogCorrectionRefSchema = z.object({
  id: zUuidV7(),
  loggedAt: z.iso.datetime(),
  staff: farmingLogStaffSummarySchema,
});

export type FarmingLogCorrectionRef = z.infer<
  typeof farmingLogCorrectionRefSchema
>;

export const farmingLogSchema = z.object({
  id: zUuidV7(),
  seasonId: zUuidV7(),
  staffId: zUuidV7(),
  staff: farmingLogStaffSummarySchema,
  actionType: z.enum(FarmingActionType),
  description: z.string(),
  mediaUrls: z.array(z.string()),
  correctsLogId: zUuidV7().nullable(),
  correctsLog: farmingLogTargetSummarySchema.nullable(),
  correctedBy: z.array(farmingLogCorrectionRefSchema),
  loggedAt: z.iso.datetime(),
});

export type FarmingLogProjection = z.infer<typeof farmingLogSchema>;

export class FarmingLogDto extends createZodDto(farmingLogSchema) {
  public static readonly zodSchema = farmingLogSchema;
}
