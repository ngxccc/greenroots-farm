import { API_ERROR_CODES, type ApiErrorCode } from "@greenroots/shared";
import type { z } from "zod";
import { resolveApiErrorMessage } from "@/constants/error-dictionary.constant";
import type { ServerActionRefreshOutcome } from "@/features/auth/services/session.server";
import type { ApiProblemDetails } from "@/types/api";

export interface BffActionFailure {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
  readonly invalidParams?: ApiProblemDetails["invalidParams"];
}

export function buildSyntheticProblem(
  code: ApiErrorCode,
  instance: string,
  status = 500,
): ApiProblemDetails {
  return {
    type: "/errors/auth-action",
    title: "Request Error",
    status,
    detail: "",
    instance,
    code,
  };
}

export function extractProblemDetails(
  rawError: unknown,
  fallbackCode: ApiErrorCode,
  instance: string,
): ApiProblemDetails {
  if (typeof rawError !== "object" || rawError === null) {
    return buildSyntheticProblem(fallbackCode, instance);
  }

  const record = rawError as Record<string, unknown>;
  const detail = typeof record.detail === "string" ? record.detail : "";
  const code = typeof record.code === "string" ? record.code : undefined;
  const status = typeof record.status === "number" ? record.status : 500;
  const title = typeof record.title === "string" ? record.title : "Error";
  const type =
    typeof record.type === "string" ? record.type : "/errors/unknown";
  const errorInstance =
    typeof record.instance === "string" ? record.instance : instance;

  if (!code && !detail) {
    return buildSyntheticProblem(fallbackCode, errorInstance, status);
  }

  const invalidParams = Array.isArray(record.invalidParams)
    ? record.invalidParams.filter(
        (item): item is { readonly name: string; readonly reason: string } =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as { name?: unknown }).name === "string" &&
          typeof (item as { reason?: unknown }).reason === "string",
      )
    : undefined;

  return {
    type,
    title,
    status,
    detail,
    instance: errorInstance,
    code: code ?? fallbackCode,
    ...(invalidParams && invalidParams.length > 0 ? { invalidParams } : {}),
  };
}

export function buildValidationFailure(
  error: z.ZodError,
  code: ApiErrorCode,
  instance: string,
): BffActionFailure {
  const firstMessage = error.issues.at(0)?.message;
  return {
    ok: false,
    code,
    message:
      firstMessage ??
      resolveApiErrorMessage(buildSyntheticProblem(code, instance, 400)),
  };
}

export function buildActionFailure(
  rawError: unknown,
  fallbackCode: ApiErrorCode,
  instance: string,
): BffActionFailure {
  const problem = extractProblemDetails(rawError, fallbackCode, instance);
  return {
    ok: false,
    code: problem.code ?? fallbackCode,
    message: resolveApiErrorMessage(problem),
    ...(problem.invalidParams ? { invalidParams: problem.invalidParams } : {}),
  };
}

export function buildNetworkFailure(): BffActionFailure {
  return {
    ok: false,
    code: API_ERROR_CODES.NETWORK_ERROR,
    message: resolveApiErrorMessage(),
  };
}

export function isTransientRefreshFailure(result: {
  readonly response: Response;
  readonly refreshOutcome?: ServerActionRefreshOutcome;
}): boolean {
  return (
    result.response.status === 401 &&
    (result.refreshOutcome === "transient_error" ||
      result.refreshOutcome === "stale_concurrent")
  );
}

export function buildServiceUnavailableFailure(
  instance: string,
): BffActionFailure {
  return {
    ok: false,
    code: API_ERROR_CODES.SERVICE_UNAVAILABLE,
    message: resolveApiErrorMessage(
      buildSyntheticProblem(API_ERROR_CODES.SERVICE_UNAVAILABLE, instance, 503),
    ),
  };
}
