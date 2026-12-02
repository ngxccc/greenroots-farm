import type { z } from "zod";
import {
  ANALYTICS_DAY_MS,
  ANALYTICS_MAX_RANGE_DAYS,
  ANALYTICS_TIMEZONE_OFFSET_MS,
  type AnalyticsGranularity,
} from "./analytics.constant";

export function parseIsoDateToUtcMs(dateStr: string): number {
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  return Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
}

export function formatUtcMsToIsoDate(utcMs: number): string {
  const d = new Date(utcMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayInHoChiMinh(now: Date = new Date()): string {
  return formatUtcMsToIsoDate(now.getTime() + ANALYTICS_TIMEZONE_OFFSET_MS);
}

export function addDaysToIsoDate(dateStr: string, days: number): string {
  return formatUtcMsToIsoDate(
    parseIsoDateToUtcMs(dateStr) + days * ANALYTICS_DAY_MS,
  );
}

export function getInclusiveDaySpan(from: string, to: string): number {
  const diffDays = Math.round(
    (parseIsoDateToUtcMs(to) - parseIsoDateToUtcMs(from)) / ANALYTICS_DAY_MS,
  );
  return diffDays + 1;
}

export function hoChiMinhStartOfDayUtc(dateStr: string): Date {
  return new Date(parseIsoDateToUtcMs(dateStr) - ANALYTICS_TIMEZONE_OFFSET_MS);
}

export function getIsoWeekMonday(dateStr: string): string {
  const utcMs = parseIsoDateToUtcMs(dateStr);
  const dayOfWeek = new Date(utcMs).getUTCDay();
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return formatUtcMsToIsoDate(utcMs + offsetToMonday * ANALYTICS_DAY_MS);
}

export function generateContiguousBuckets(
  from: string,
  to: string,
  granularity: AnalyticsGranularity,
): string[] {
  const buckets: string[] = [];

  if (granularity === "day") {
    let current = parseIsoDateToUtcMs(from);
    const end = parseIsoDateToUtcMs(to);
    while (current <= end) {
      buckets.push(formatUtcMsToIsoDate(current));
      current += ANALYTICS_DAY_MS;
    }
    return buckets;
  }

  if (granularity === "week") {
    let current = parseIsoDateToUtcMs(getIsoWeekMonday(from));
    const end = parseIsoDateToUtcMs(getIsoWeekMonday(to));
    while (current <= end) {
      buckets.push(formatUtcMsToIsoDate(current));
      current += 7 * ANALYTICS_DAY_MS;
    }
    return buckets;
  }

  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  let year = fromYear!;
  let month = fromMonth!;

  while (year < toYear! || (year === toYear! && month <= toMonth!)) {
    buckets.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return buckets;
}

export function roundQuantity2dp(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeWasteRatio(
  discardedQuantity: number,
  initialQuantity: number,
): number {
  if (initialQuantity <= 0) {
    return 0;
  }
  const ratio = discardedQuantity / initialQuantity;
  const clamped = Math.min(1, Math.max(0, ratio));
  return Math.round(clamped * 10000) / 10000;
}

export function refineAnalyticsDateRange(
  data: { from?: string; to?: string },
  ctx: z.RefinementCtx,
): void {
  if (data.from === undefined) {
    return;
  }

  const effectiveTo = data.to ?? getTodayInHoChiMinh();
  if (data.from > effectiveTo) {
    ctx.addIssue({
      code: "custom",
      path: ["to"],
      message: "from must be less than or equal to to.",
    });
    return;
  }

  if (getInclusiveDaySpan(data.from, effectiveTo) > ANALYTICS_MAX_RANGE_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["to"],
      message: `Date range must not exceed ${ANALYTICS_MAX_RANGE_DAYS} days.`,
    });
  }
}
