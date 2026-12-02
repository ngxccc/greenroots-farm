"use server";

import { fetchTraceByBatchCode } from "@/features/traceability/services/trace.service";
import type { TraceLookupResult } from "@/features/traceability/types/trace.types";

export async function lookupTraceBatchAction(
  batchCode: string,
): Promise<TraceLookupResult> {
  return fetchTraceByBatchCode(batchCode);
}
