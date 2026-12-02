import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zNumericString } from "@/common/schemas/zod-primitives";
import {
  ANALYTICS_DEFAULT_TOP_LIMIT,
  ANALYTICS_GRANULARITIES,
  ANALYTICS_MAX_TOP_LIMIT,
} from "../analytics.constant";
import { refineAnalyticsDateRange } from "../analytics.util";

export const operationsAnalyticsQuerySchema = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    granularity: z.enum(ANALYTICS_GRANULARITIES).default("day"),
    topLimit: zNumericString({
      integer: true,
      min: 1,
      max: ANALYTICS_MAX_TOP_LIMIT,
    }).default(ANALYTICS_DEFAULT_TOP_LIMIT),
  })
  .strict()
  .superRefine(refineAnalyticsDateRange);

export type OperationsAnalyticsQuery = z.infer<
  typeof operationsAnalyticsQuerySchema
>;

export class OperationsAnalyticsQueryDto extends createZodDto(
  operationsAnalyticsQuerySchema,
) {
  public static readonly zodSchema = operationsAnalyticsQuerySchema;
}
