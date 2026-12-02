import type { components } from "@/types/api-schema";

export type TraceRecord = components["schemas"]["TraceRecordDto"];

export type TraceFarmingLog = TraceRecord["farmingLogs"][number];

export type RecentTraceBatchItem =
  components["schemas"]["RecentTraceBatchItemDto"];

export type TraceLookupResult =
  | { readonly ok: true; readonly data: TraceRecord }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "error";
      readonly message: string;
    };
