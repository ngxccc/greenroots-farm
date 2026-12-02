import { UserRole } from "@greenroots/shared";
import type { components, paths } from "@/types/api-schema";

export type OperationsAnalyticsDto =
  components["schemas"]["OperationsAnalyticsDto"];

export type OperationsGranularity =
  OperationsAnalyticsDto["period"]["granularity"];

export type OperationsPeriodPreset = "7d" | "30d" | "90d" | "custom";

export type OperationsAnalyticsQuery = NonNullable<
  paths["/api/v1/analytics/operations"]["get"]["parameters"]["query"]
>;

export const GRANULARITY_LABELS: Record<OperationsGranularity, string> = {
  day: "Theo ngày",
  week: "Theo tuần",
  month: "Theo tháng",
};

export const PERIOD_PRESET_LABELS: Record<OperationsPeriodPreset, string> = {
  "7d": "7 ngày qua",
  "30d": "30 ngày qua",
  "90d": "90 ngày qua",
  custom: "Tùy chọn ngày",
};

const PRESET_DAYS: Record<Exclude<OperationsPeriodPreset, "custom">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export function canAccessOperationsAnalytics(
  role: UserRole | undefined | null,
): boolean {
  return role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
}

export function formatDateIsoLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function resolvePeriodRange(
  preset: Exclude<OperationsPeriodPreset, "custom">,
  referenceDate: Date = new Date(),
): { readonly from: string; readonly to: string } {
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const start = new Date(end);
  start.setDate(start.getDate() - (PRESET_DAYS[preset] - 1));

  return {
    from: formatDateIsoLocal(start),
    to: formatDateIsoLocal(end),
  };
}

export function buildOperationsAnalyticsQuery(params: {
  readonly preset: OperationsPeriodPreset;
  readonly from?: string;
  readonly to?: string;
  readonly granularity: OperationsGranularity;
  readonly topLimit?: number;
  readonly referenceDate?: Date;
}): OperationsAnalyticsQuery {
  const topLimit = params.topLimit ?? 10;

  if (params.preset !== "custom") {
    const range = resolvePeriodRange(params.preset, params.referenceDate);
    return {
      from: range.from,
      to: range.to,
      granularity: params.granularity,
      topLimit,
    };
  }

  const trimmedFrom = params.from?.trim();
  const trimmedTo = params.to?.trim();

  return {
    ...(trimmedFrom ? { from: trimmedFrom } : {}),
    ...(trimmedTo ? { to: trimmedTo } : {}),
    granularity: params.granularity,
    topLimit,
  };
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}đ`;
}

export function formatCompactVnd(amount: number): string {
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const formatted = Number.isInteger(millions)
      ? String(millions)
      : millions.toFixed(1).replace(".", ",");
    return `${formatted} tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${Math.round(amount)}đ`;
}

export function formatInteger(value: number): string {
  return Math.round(value).toLocaleString("vi-VN");
}

export function formatWasteRatioPercent(ratio: number): string {
  const bounded = Math.min(1, Math.max(0, ratio));
  const percent = bounded * 100;
  return `${percent.toLocaleString("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}
