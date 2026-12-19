
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@/types";
import { AUTH_STORAGE_KEY } from "@/services/api";

interface AuthState {
  token: string | null;
  user: User | null;
  hydrated: boolean;
  setSession: (token: string, user: User) => void;
  setUser: (user: User) => void;
  logout: () => void;
  setHydrated: () => void;
}
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null, user: null, hydrated: false,
      setSession: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
      setHydrated: () => set({ hydrated: true }),
    }),
    { name: AUTH_STORAGE_KEY, partialize: (s) => ({ token: s.token, user: s.user }),
      onRehydrateStorage: () => (state) => { state?.setHydrated(); } },
  ),
);
export function isAdminRole(role: string | undefined): boolean { return role === "owner" || role === "office_staff"; }
