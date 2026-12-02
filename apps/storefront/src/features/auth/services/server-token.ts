import { AsyncLocalStorage } from "node:async_hooks";
import { cookies, headers } from "next/headers";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESHED_ACCESS_TOKEN_HEADER,
} from "@/features/auth/services/cookies";

export const actionRefreshedTokenStorage = new AsyncLocalStorage<string>();

export async function readServerAccessToken(): Promise<string | undefined> {
  const actionToken = actionRefreshedTokenStorage.getStore();
  if (actionToken) {
    return actionToken;
  }

  const [headerStore, cookieStore] = await Promise.all([headers(), cookies()]);
  return (
    headerStore.get(REFRESHED_ACCESS_TOKEN_HEADER) ??
    cookieStore.get(ACCESS_TOKEN_COOKIE)?.value
  );
}
