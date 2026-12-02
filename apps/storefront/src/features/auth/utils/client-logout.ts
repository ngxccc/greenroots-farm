"use client";

import { clearShippingQuoteCache } from "@/features/shipping/hooks/use-shipping-quote";
import { broadcastAuthEvent, useAuthStore } from "@/stores/auth.store";
import { useDeliveryAddressStore } from "@/stores/delivery-address.store";

export type ClientLogoutResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

export interface ClientLogoutDeps {
  readonly fetcher?: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  readonly clearSession?: () => void;
  readonly broadcastLogout?: () => void;
}

function resetClientAuthStores(): void {
  clearShippingQuoteCache();
  useAuthStore.getState().clearSession();
  useDeliveryAddressStore.getState().clearDeliveryState();
}

export function invalidateStorefrontClientSession(): void {
  resetClientAuthStores();
  broadcastAuthEvent("LOGOUT");
}

export async function performStorefrontLogout(
  deps?: ClientLogoutDeps,
): Promise<ClientLogoutResult> {
  const fetcher = deps?.fetcher ?? fetch;
  const clearSession = deps?.clearSession ?? resetClientAuthStores;
  const broadcastLogout =
    deps?.broadcastLogout ?? (() => broadcastAuthEvent("LOGOUT"));

  try {
    const response = await fetcher("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });

    if (!response.ok) {
      return {
        ok: false,
        message: "Không thể đăng xuất, vui lòng thử lại.",
      };
    }

    clearSession();
    broadcastLogout();
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "Không thể kết nối máy chủ để đăng xuất.",
    };
  }
}
