import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { VerifyEmailPanel } from "@/features/auth/components/verify-email-panel";
import {
  extractFirstQueryValue,
  parsePrefillEmailParam,
  parseRecoveryTokenParam,
} from "@/features/auth/schemas/auth-validation";
import { getServerSession } from "@/features/auth/services/session.server";
import type { StorefrontSessionUser } from "@/features/auth/types/auth.types";

export interface VerifyEmailSearchParams {
  readonly token?: string | string[];
  readonly email?: string | string[];
}

export interface VerifyEmailGateDeps {
  readonly readSession?: () => Promise<StorefrontSessionUser | null>;
  readonly onRedirect?: (target: string) => never;
}

export async function resolveVerifyEmailGate(
  searchParams: Promise<VerifyEmailSearchParams>,
  deps?: VerifyEmailGateDeps,
): Promise<ReactNode> {
  const resolved = await searchParams;
  const hasTokenParam = extractFirstQueryValue(resolved.token) !== undefined;
  const token = parseRecoveryTokenParam(resolved.token);

  // Skip upstream session lookup when a structurally valid token is present so email-link clicks stay fast and accessible.
  if (token === null) {
    const readSession = deps?.readSession ?? getServerSession;
    const session = await readSession();
    if (session) {
      return (deps?.onRedirect ?? redirect)("/");
    }
  }

  const prefillEmail = parsePrefillEmailParam(resolved.email);

  return (
    <VerifyEmailPanel
      key={`${token ?? (hasTokenParam ? "invalid" : "standalone")}:${prefillEmail}`}
      token={token}
      hasTokenParam={hasTokenParam}
      prefillEmail={prefillEmail}
    />
  );
}

export async function VerifyEmailGate({
  searchParams,
  deps,
}: {
  readonly searchParams: Promise<VerifyEmailSearchParams>;
  readonly deps?: VerifyEmailGateDeps;
}) {
  if (!deps?.readSession) {
    await connection();
  }
  return resolveVerifyEmailGate(searchParams, deps);
}
