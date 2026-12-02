import type {
  RecentTraceBatchItem,
  TraceRecord,
} from "@/features/traceability/types/trace.types";

export function toRecentTracePreview(
  record: TraceRecord,
): RecentTraceBatchItem {
  return {
    batchCode: record.batch.batchCode,
    harvestDate: record.batch.harvestDate,
    status: record.batch.status,
    product: {
      name: record.product.name,
      unit: record.product.unit,
      imageUrls: record.product.imageUrls,
    },
    plot: {
      plotCode: record.plot.plotCode,
      name: record.plot.name,
    },
  };
}

export function isSafeExternalCertUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
