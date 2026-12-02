import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Skeleton } from "@greenroots/ui";
import { sanitizeRedirectPath } from "@/features/auth/services/cookies";
import { getServerSession } from "@/features/auth/services/session.server";
import type { StorefrontSessionUser } from "@/features/auth/types/auth.types";

export interface AuthSearchParams {
  readonly redirect?: string | string[];
  readonly loggedOutAll?: string | string[];
}

interface AuthRedirectGateProps {
  readonly searchParams: Promise<AuthSearchParams>;
  readonly renderForm: (
    redirectTo: string,
    resolvedParams?: AuthSearchParams,
  ) => ReactNode;
  readonly deps?: AuthRedirectGateDeps;
}

export interface AuthRedirectGateDeps {
  readonly readSession?: () => Promise<StorefrontSessionUser | null>;
  readonly onRedirect?: (target: string) => never;
}

export function resolveRedirectCandidate(
  param: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(param)) {
    return param[0];
  }
  return param;
}

export async function resolveAuthRedirectGate(
  searchParams: Promise<AuthSearchParams>,
  renderForm: (
    redirectTo: string,
    resolvedParams?: AuthSearchParams,
  ) => ReactNode,
  deps?: AuthRedirectGateDeps,
): Promise<ReactNode> {
  const readSession = deps?.readSession ?? getServerSession;
  const [session, resolvedParams] = await Promise.all([
    readSession(),
    searchParams,
  ]);
  const safeRedirect = sanitizeRedirectPath(
    resolveRedirectCandidate(resolvedParams.redirect),
  );

  if (session) {
    return (deps?.onRedirect ?? redirect)(safeRedirect);
  }

  return renderForm(safeRedirect, resolvedParams);
}

export async function AuthRedirectGate({
  searchParams,
  renderForm,
  deps,
}: AuthRedirectGateProps) {
  if (!deps?.readSession) {
    await connection();
  }
  return resolveAuthRedirectGate(searchParams, renderForm, deps);
}

export function AuthFormSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-4 w-72 rounded" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}
