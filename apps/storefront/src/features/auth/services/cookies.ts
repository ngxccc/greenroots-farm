import { env } from "@/env";

export const ACCESS_TOKEN_COOKIE = "accessToken";
export const REFRESH_TOKEN_COOKIE = "refreshToken";
export const REFRESHED_ACCESS_TOKEN_HEADER = "x-gr-refreshed-access-token";

export const AUTH_DEGRADED_HEADER = "x-gr-auth-degraded";

export const ACCESS_TOKEN_MAX_AGE_SECONDS = 900;
export const REFRESH_TOKEN_MAX_AGE_SECONDS = 604_800;
export const DEFAULT_REFRESH_SKEW_SECONDS = 60;

export const PROTECTED_ROUTE_PREFIXES = ["/account", "/orders"] as const;

export interface SessionCookieOptions {
  readonly httpOnly: true;
  readonly sameSite: "lax";
  readonly path: "/";
  readonly secure: boolean;
  readonly maxAge: number;
}

export interface CookieWriter {
  set(name: string, value: string, options: SessionCookieOptions): void;
}

export interface SessionTokenPair {
  readonly accessToken: string;
  readonly refreshToken: string;
}

export function buildSessionCookieOptions(
  kind: "access" | "refresh",
  isSecure = env.NODE_ENV === "production",
  maxAgeOverride?: number,
): SessionCookieOptions {
  const defaultMaxAge =
    kind === "access"
      ? ACCESS_TOKEN_MAX_AGE_SECONDS
      : REFRESH_TOKEN_MAX_AGE_SECONDS;

  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isSecure,
    maxAge: maxAgeOverride ?? defaultMaxAge,
  };
}

export function applySessionCookies(
  writer: CookieWriter,
  tokens: SessionTokenPair,
  isSecure = env.NODE_ENV === "production",
): void {
  writer.set(
    ACCESS_TOKEN_COOKIE,
    tokens.accessToken,
    buildSessionCookieOptions("access", isSecure),
  );
  writer.set(
    REFRESH_TOKEN_COOKIE,
    tokens.refreshToken,
    buildSessionCookieOptions("refresh", isSecure),
  );
}

export function clearSessionCookies(
  writer: CookieWriter,
  isSecure = env.NODE_ENV === "production",
): void {
  writer.set(
    ACCESS_TOKEN_COOKIE,
    "",
    buildSessionCookieOptions("access", isSecure, 0),
  );
  writer.set(
    REFRESH_TOKEN_COOKIE,
    "",
    buildSessionCookieOptions("refresh", isSecure, 0),
  );
}

export function parseJwtExpirySeconds(token: string): number | null {
  const segments = token.split(".");
  if (segments.length !== 3) {
    return null;
  }

  const payloadSegment = segments[1];
  if (!payloadSegment) {
    return null;
  }

  try {
    const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      "=",
    );
    const decodedJson = atob(padded);
    const parsed: unknown = JSON.parse(decodedJson);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "exp" in parsed &&
      typeof parsed.exp === "number" &&
      Number.isFinite(parsed.exp)
    ) {
      return parsed.exp;
    }
    return null;
  } catch {
    return null;
  }
}

export function shouldProactivelyRefresh(
  accessToken: string | undefined,
  refreshToken: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
  skewSeconds = DEFAULT_REFRESH_SKEW_SECONDS,
): boolean {
  if (!refreshToken) {
    return false;
  }

  if (!accessToken) {
    return true;
  }

  const expSeconds = parseJwtExpirySeconds(accessToken);
  if (expSeconds === null) {
    return true;
  }

  return expSeconds - nowSeconds < skewSeconds;
}

export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (!raw) {
    return "/";
  }

  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export function isProtectedStorefrontPath(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
