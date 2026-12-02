import type { UserRole } from "@greenroots/shared";
import { create } from "zustand";

export interface BackofficeUser {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: UserRole;
}

interface AuthState {
  accessToken: string | null;
  user: BackofficeUser | null;
  setSession: (accessToken: string, user: BackofficeUser) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  accessToken: null,
  user: null,
  setSession: (accessToken, user) => set({ accessToken, user }),
  clearSession: () => set({ accessToken: null, user: null }),
}));

export function getDefaultRouteForRole(role: UserRole): string {
  if (role === "farm_staff") return "/farming/logs";
  return "/orders";
}
