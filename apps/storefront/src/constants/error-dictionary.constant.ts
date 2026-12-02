import {
  API_ERROR_DICTIONARY,
  resolveSharedApiErrorMessage,
} from "@greenroots/shared";
import type { ApiProblemDetails } from "@/types/api";

export { API_ERROR_DICTIONARY };

export function resolveApiErrorMessage(problem?: ApiProblemDetails): string {
  return resolveSharedApiErrorMessage(problem?.code, problem?.detail);
}
