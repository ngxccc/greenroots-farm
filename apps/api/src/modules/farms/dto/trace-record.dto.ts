import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  BatchStatus,
  FarmingActionType,
  SeasonStatus,
} from "@greenroots/shared";
import { MESSAGES } from "@/common/constants/messages.constant";
import { zIsoDate, zUuidV7 } from "@/common/schemas/zod-primitives";
import {
  BATCH_CODE_REGEX,
  TRACE_RECENT_DEFAULT_LIMIT,
  TRACE_RECENT_MAX_LIMIT,
} from "../farms.constant";
import { soilTestResultSchema, waterTestResultSchema } from "./plot.dto";

export const batchCodeParamSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(BATCH_CODE_REGEX, {
    message: MESSAGES.VALIDATION.INVALID_BATCH_CODE,
  });

export const traceBatchSummarySchema = z.object({
  id: zUuidV7(),
  batchCode: z.string(),
  harvestDate: z.iso.datetime(),
  expirationDate: z.iso.datetime(),
  status: z.enum(BatchStatus),
});

export const traceProductSummarySchema = z.object({
  id: zUuidV7(),
  name: z.string(),
  slug: z.string(),
  unit: z.string(),
  imageUrls: z.array(z.string()),
});

export const traceFarmSummarySchema = z.object({
  name: z.string(),
  legalName: z.string(),
  tagline: z.string().nullable(),
  address: z.string(),
  certificationUrl: z.string().nullable(),
});

export const tracePlotSummarySchema = z.object({
  plotCode: z.string(),
  name: z.string(),
  areaSqm: z.number(),
  soilTestResult: soilTestResultSchema.nullable(),
  waterTestResult: waterTestResultSchema.nullable(),
});

export const traceSeasonSummarySchema = z.object({
  id: zUuidV7(),
  seasonName: z.string(),
  startDate: zIsoDate(),
  expectedHarvestDate: zIsoDate(),
  status: z.enum(SeasonStatus),
});

export const traceLogTargetSummarySchema = z.object({
  id: zUuidV7(),
  actionType: z.enum(FarmingActionType),
  description: z.string(),
  loggedAt: z.iso.datetime(),
});

export const traceLogCorrectionRefSchema = z.object({
  id: zUuidV7(),
  loggedAt: z.iso.datetime(),
  recordedByName: z.string(),
});

export const traceFarmingLogSchema = z.object({
  id: zUuidV7(),
  actionType: z.enum(FarmingActionType),
  description: z.string(),
  mediaUrls: z.array(z.string()),
  recordedByName: z.string(),
  correctsLogId: zUuidV7().nullable(),
  correctsLog: traceLogTargetSummarySchema.nullable(),
  correctedBy: z.array(traceLogCorrectionRefSchema),
  loggedAt: z.iso.datetime(),
});

export const traceRecordSchema = z.object({
  batch: traceBatchSummarySchema,
  product: traceProductSummarySchema,
  farm: traceFarmSummarySchema,
  plot: tracePlotSummarySchema,
  season: traceSeasonSummarySchema,
  farmingLogs: z.array(traceFarmingLogSchema),
  totalLogCount: z.number().int().nonnegative(),
  logsTruncated: z.boolean(),
});

export type TraceLogTargetSummary = z.infer<typeof traceLogTargetSummarySchema>;

export type TraceLogCorrectionRef = z.infer<typeof traceLogCorrectionRefSchema>;

export type TraceFarmingLogProjection = z.infer<typeof traceFarmingLogSchema>;

export type TraceRecordProjection = z.infer<typeof traceRecordSchema>;

export class TraceRecordDto extends createZodDto(traceRecordSchema) {
  public static readonly zodSchema = traceRecordSchema;
}

export const listRecentTraceQuerySchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(TRACE_RECENT_MAX_LIMIT)
      .default(TRACE_RECENT_DEFAULT_LIMIT),
  })
  .strict();

export class ListRecentTraceQueryDto extends createZodDto(
  listRecentTraceQuerySchema,
) {
  public static readonly zodSchema = listRecentTraceQuerySchema;
}

export const recentTraceBatchItemSchema = z.object({
  batchCode: z.string(),
  harvestDate: z.iso.datetime(),
  status: z.enum(BatchStatus),
  product: z.object({
    name: z.string(),
    unit: z.string(),
    imageUrls: z.array(z.string()),
  }),
  plot: z.object({
    plotCode: z.string(),
    name: z.string(),
  }),
});

export type RecentTraceBatchItemProjection = z.infer<
  typeof recentTraceBatchItemSchema
>;

export class RecentTraceBatchItemDto extends createZodDto(
  recentTraceBatchItemSchema,
) {
  public static readonly zodSchema = recentTraceBatchItemSchema;
}
