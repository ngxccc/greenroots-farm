import { SeasonStatus, type UserRole } from "@greenroots/shared";
import type { components } from "@/types/api-schema";

export type PlotDto = components["schemas"]["PlotDto"];
export type CreatePlotDto = components["schemas"]["CreatePlotDto"];
export type UpdatePlotDto = components["schemas"]["UpdatePlotDto"];
export type SeasonDto = components["schemas"]["SeasonDto"];
export type CreateSeasonDto = components["schemas"]["CreateSeasonDto"];
export type UpdateSeasonDto = components["schemas"]["UpdateSeasonDto"];
export type SoilTestResult = NonNullable<PlotDto["soilTestResult"]>;
export type WaterTestResult = NonNullable<PlotDto["waterTestResult"]>;

export interface SoilTestDraft {
  readonly ph: number | null;
  readonly nitrogen_ppm: number | null;
  readonly phosphorus_ppm: number | null;
  readonly potassium_ppm: number | null;
  readonly heavy_metals: {
    readonly lead_ppm: number | null;
    readonly cadmium_ppm: number | null;
    readonly pass: boolean;
  };
  readonly tested_at: string;
  readonly certificate_url?: string;
}

export interface WaterTestDraft {
  readonly ph: number | null;
  readonly ec_ms_cm: number | null;
  readonly dissolved_oxygen_ppm: number | null;
  readonly e_coli_cfu_100ml: number | null;
  readonly heavy_metals_pass: boolean;
  readonly tested_at: string;
  readonly certificate_url?: string;
}

const LINEAR_SEASON_TRANSITIONS: Record<SeasonStatus, SeasonStatus | null> = {
  [SeasonStatus.PLANNING]: SeasonStatus.ACTIVE,
  [SeasonStatus.ACTIVE]: SeasonStatus.HARVESTED,
  [SeasonStatus.HARVESTED]: SeasonStatus.COMPLETED,
  [SeasonStatus.COMPLETED]: null,
};

export interface SeasonStatusMeta {
  readonly label: string;
  readonly nextActionLabel: string | null;
  readonly badgeClassName: string;
}

export const SEASON_STATUS_META: Record<SeasonStatus, SeasonStatusMeta> = {
  [SeasonStatus.PLANNING]: {
    label: "Lập kế hoạch",
    nextActionLabel: "Bắt đầu canh tác",
    badgeClassName: "border-border-subtle bg-gray-100 text-gray-800",
  },
  [SeasonStatus.ACTIVE]: {
    label: "Đang canh tác",
    nextActionLabel: "Đánh dấu thu hoạch",
    badgeClassName: "border-emerald-200 bg-emerald-50 text-brand-dark",
  },
  [SeasonStatus.HARVESTED]: {
    label: "Đã thu hoạch",
    nextActionLabel: "Hoàn tất mùa vụ",
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
  },
  [SeasonStatus.COMPLETED]: {
    label: "Hoàn tất",
    nextActionLabel: null,
    badgeClassName: "border-border-subtle bg-gray-100 text-gray-600",
  },
};

export interface PlotDeleteGuardResult {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly error: string | null;
}

export function canDeletePlotOrSeason(role: UserRole | undefined): boolean {
  return role === "admin" || role === "super_admin";
}

export function getNextSeasonStatus(
  current: SeasonStatus,
): SeasonStatus | null {
  return LINEAR_SEASON_TRANSITIONS[current] ?? null;
}

export function canTransitionSeasonStatus(
  from: SeasonStatus,
  to: SeasonStatus,
): boolean {
  return getNextSeasonStatus(from) === to;
}

export function canDeletePlot(
  plotId: string,
  seasons: readonly Pick<SeasonDto, "plotId" | "status" | "seasonName">[],
): PlotDeleteGuardResult {
  const blockingSeason = seasons.find(
    (season) =>
      season.plotId === plotId &&
      (season.status === SeasonStatus.ACTIVE ||
        season.status === SeasonStatus.PLANNING),
  );

  if (blockingSeason) {
    return {
      allowed: false,
      reason: `Không thể xóa lô đất vì đang có mùa vụ "${blockingSeason.seasonName}" (${SEASON_STATUS_META[blockingSeason.status].label}).`,
    };
  }

  return { allowed: true, reason: null };
}

export function canDeleteSeason(season: Pick<SeasonDto, "status">): boolean {
  return season.status === SeasonStatus.PLANNING;
}

export function getActiveSeasonForPlot(
  plotId: string,
  seasons: readonly SeasonDto[],
): SeasonDto | null {
  const plotSeasons = seasons.filter((season) => season.plotId === plotId);
  return (
    plotSeasons.find((season) => season.status === SeasonStatus.ACTIVE) ??
    plotSeasons.find((season) => season.status === SeasonStatus.PLANNING) ??
    null
  );
}

function isValidNonNegativeNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0;
}

export function validatePlotInput(input: {
  readonly plotCode: string;
  readonly name: string;
  readonly areaSqm: number;
  readonly soilTestResult?: SoilTestDraft | null;
  readonly waterTestResult?: WaterTestDraft | null;
}): ValidationResult {
  if (!input.plotCode.trim()) {
    return { valid: false, error: "Vui lòng nhập mã lô đất." };
  }
  if (!input.name.trim()) {
    return { valid: false, error: "Vui lòng nhập tên lô đất." };
  }
  if (!Number.isFinite(input.areaSqm) || input.areaSqm <= 0) {
    return { valid: false, error: "Diện tích (m²) phải lớn hơn 0." };
  }

  if (input.soilTestResult) {
    const soil = input.soilTestResult;
    if (
      !isValidNonNegativeNumber(soil.ph) ||
      soil.ph > 14 ||
      !isValidNonNegativeNumber(soil.nitrogen_ppm) ||
      !isValidNonNegativeNumber(soil.phosphorus_ppm) ||
      !isValidNonNegativeNumber(soil.potassium_ppm) ||
      !isValidNonNegativeNumber(soil.heavy_metals.lead_ppm) ||
      !isValidNonNegativeNumber(soil.heavy_metals.cadmium_ppm) ||
      !soil.tested_at.trim()
    ) {
      return {
        valid: false,
        error:
          "Vui lòng nhập đầy đủ chỉ số xét nghiệm đất hợp lệ (pH 0–14, NPK, kim loại nặng và ngày xét nghiệm).",
      };
    }
  }

  if (input.waterTestResult) {
    const water = input.waterTestResult;
    if (
      !isValidNonNegativeNumber(water.ph) ||
      water.ph > 14 ||
      !isValidNonNegativeNumber(water.ec_ms_cm) ||
      !isValidNonNegativeNumber(water.dissolved_oxygen_ppm) ||
      !isValidNonNegativeNumber(water.e_coli_cfu_100ml) ||
      !water.tested_at.trim()
    ) {
      return {
        valid: false,
        error:
          "Vui lòng nhập đầy đủ chỉ số xét nghiệm nước hợp lệ (pH 0–14, EC, DO, E.coli và ngày xét nghiệm).",
      };
    }
  }

  return { valid: true, error: null };
}

export function validateSeasonInput(input: {
  readonly plotId: string;
  readonly seasonName: string;
  readonly startDate: string;
  readonly expectedHarvestDate: string;
}): ValidationResult {
  if (!input.plotId.trim()) {
    return { valid: false, error: "Vui lòng chọn lô đất cho mùa vụ." };
  }
  if (!input.seasonName.trim()) {
    return { valid: false, error: "Vui lòng nhập tên mùa vụ." };
  }
  if (!input.startDate || !input.expectedHarvestDate) {
    return {
      valid: false,
      error: "Vui lòng chọn ngày bắt đầu và ngày dự kiến thu hoạch.",
    };
  }
  if (input.startDate > input.expectedHarvestDate) {
    return {
      valid: false,
      error: "Ngày dự kiến thu hoạch phải sau hoặc bằng ngày bắt đầu.",
    };
  }
  return { valid: true, error: null };
}

export function formatDisplayDate(isoDate: string): string {
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split("-");
  if (parts.length !== 3) {
    return isoDate;
  }
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}
