export function normalizeDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;

  return rawUrl
    .replace("-pooler.", ".")
    .replace(/sslmode=(require|prefer|verify-ca)/gi, "sslmode=verify-full");
}
