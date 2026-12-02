export function buildProductSearchHref(rawQuery: string): string {
  const trimmed = rawQuery.trim();
  return trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : "/products";
}

export function buildTraceDetailHref(rawCode: string): string | null {
  const normalized = rawCode.trim().toUpperCase();
  return normalized ? `/trace/${encodeURIComponent(normalized)}` : null;
}
