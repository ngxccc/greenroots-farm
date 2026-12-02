import { FarmingActionType, SeasonStatus } from "@greenroots/shared";

export const FARM_SETTINGS_CACHE_KEY = "farm:settings:v1";

export const FARM_SETTINGS_INVALIDATED_AT_KEY = "farm:settings:invalidated_at";

export const FARM_SETTINGS_CACHE_TTL_SECONDS = 86_400;

export const FARM_SETTINGS_INVALIDATION_MARKER_TTL_SECONDS = 60;

export const PLOT_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "plotCode:asc",
  "plotCode:desc",
  "areaSqm:asc",
  "areaSqm:desc",
] as const;

export type PlotSortOption = (typeof PLOT_SORT_OPTIONS)[number];

export const SEASON_SORT_OPTIONS = [
  "createdAt:desc",
  "createdAt:asc",
  "startDate:desc",
  "startDate:asc",
  "expectedHarvestDate:asc",
  "expectedHarvestDate:desc",
] as const;

export type SeasonSortOption = (typeof SEASON_SORT_OPTIONS)[number];

export const SEASON_ALLOWED_TRANSITIONS: Record<
  SeasonStatus,
  readonly SeasonStatus[]
> = Object.freeze({
  [SeasonStatus.PLANNING]: [SeasonStatus.ACTIVE],
  [SeasonStatus.ACTIVE]: [SeasonStatus.HARVESTED],
  [SeasonStatus.HARVESTED]: [SeasonStatus.COMPLETED],
  [SeasonStatus.COMPLETED]: [],
});

export const FARMING_LOG_SORT_OPTIONS = [
  "loggedAt:desc",
  "loggedAt:asc",
] as const;

export type FarmingLogSortOption = (typeof FARMING_LOG_SORT_OPTIONS)[number];

const ALL_FARMING_ACTION_TYPES: readonly FarmingActionType[] =
  Object.values(FarmingActionType);

export const SEASON_ALLOWED_FARMING_ACTIONS: Record<
  SeasonStatus,
  readonly FarmingActionType[]
> = Object.freeze({
  [SeasonStatus.PLANNING]: [
    FarmingActionType.SOIL_TESTING,
    FarmingActionType.CORRECTION,
  ],
  [SeasonStatus.ACTIVE]: ALL_FARMING_ACTION_TYPES,
  [SeasonStatus.HARVESTED]: ALL_FARMING_ACTION_TYPES,
  [SeasonStatus.COMPLETED]: [FarmingActionType.CORRECTION],
});

export const TRACE_CACHE_PREFIX = "trace:batch:v1:";

export const TRACE_MISS_CACHE_PREFIX = "trace:batch:miss:v1:";

export const TRACE_INVALIDATED_AT_PREFIX = "trace:batch:invalidated_at:";

export const TRACE_FARM_VERSION_KEY = "trace:farm_ver:v1";

export const TRACE_CACHE_TTL_SECONDS = 900;

export const TRACE_MISS_TTL_SECONDS = 30;

export const TRACE_INVALIDATION_MARKER_TTL_SECONDS = 60;

export const TRACE_RECENT_CACHE_PREFIX = "trace:recent:v1:";

export const TRACE_RECENT_CACHE_TTL_SECONDS = 60;

export const TRACE_RECENT_DEFAULT_LIMIT = 4;

export const TRACE_RECENT_MAX_LIMIT = 12;

export const TRACE_MAX_FARMING_LOGS = 200;

export const BATCH_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,99}$/;
