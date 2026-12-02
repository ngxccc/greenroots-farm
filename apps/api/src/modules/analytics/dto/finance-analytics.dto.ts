import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  ANALYTICS_GRANULARITIES,
  ANALYTICS_TIMEZONE,
} from "../analytics.constant";

export const financeAnalyticsPeriodSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  granularity: z.enum(ANALYTICS_GRANULARITIES),
  timezone: z.literal(ANALYTICS_TIMEZONE),
});

export const financeAnalyticsSummarySchema = z.object({
  payosInflowVnd: z.number().int().nonnegative(),
  payosOrderInflowVnd: z.number().int().nonnegative(),
  payosSubscriptionInflowVnd: z.number().int().nonnegative(),
  payosOutflowVnd: z.number().int().nonnegative(),
  payosNetVnd: z.number().int(),
  codInflowVnd: z.number().int().nonnegative(),
  codOutflowVnd: z.number().int().nonnegative(),
  codNetVnd: z.number().int(),
  totalInflowVnd: z.number().int().nonnegative(),
  totalOutflowVnd: z.number().int().nonnegative(),
  netCashflowVnd: z.number().int(),
  pendingCodReceivableVnd: z.number().int().nonnegative(),
});

export const cashflowSeriesPointSchema = z.object({
  bucket: z.string(),
  payosInflowVnd: z.number().int().nonnegative(),
  payosOutflowVnd: z.number().int().nonnegative(),
  payosNetVnd: z.number().int(),
  codInflowVnd: z.number().int().nonnegative(),
  codOutflowVnd: z.number().int().nonnegative(),
  codNetVnd: z.number().int(),
  netCashflowVnd: z.number().int(),
});

export const financeAnalyticsSchema = z.object({
  period: financeAnalyticsPeriodSchema,
  summary: financeAnalyticsSummarySchema,
  cashflowSeries: z.array(cashflowSeriesPointSchema),
});

export type FinanceAnalytics = z.infer<typeof financeAnalyticsSchema>;

export class FinanceAnalyticsDto extends createZodDto(financeAnalyticsSchema) {
  public static readonly zodSchema = financeAnalyticsSchema;
}
