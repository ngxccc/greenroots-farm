import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { ANALYTICS_GRANULARITIES } from "../analytics.constant";
import { refineAnalyticsDateRange } from "../analytics.util";

export const financeAnalyticsQuerySchema = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    granularity: z.enum(ANALYTICS_GRANULARITIES).default("day"),
  })
  .strict()
  .superRefine(refineAnalyticsDateRange);

export type FinanceAnalyticsQuery = z.infer<typeof financeAnalyticsQuerySchema>;

export class FinanceAnalyticsQueryDto extends createZodDto(
  financeAnalyticsQuerySchema,
) {
  public static readonly zodSchema = financeAnalyticsQuerySchema;
}
