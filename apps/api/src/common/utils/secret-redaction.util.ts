function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Strips sensitive query parameter values and raw secret occurrences from error or log strings (`INV-GEO-2`).
 */
export function redactQueryParamSecret(
  message: string,
  paramName: string,
  secret?: string,
): string {
  const pattern = new RegExp(`([?&]${escapeRegExp(paramName)}=)[^&\\s]+`, "gi");
  let sanitized = message.replace(pattern, "$1[REDACTED]");
  if (secret && secret.length > 0) {
    sanitized = sanitized.split(secret).join("[REDACTED]");
  }
  return sanitized;
}
