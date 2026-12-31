import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

import type { AuthTokens, User } from "../schemas";

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  setTokens: (tokens: AuthTokens) => void;
  setUser: (user: User | null) => void;
  clearAuth: () => void;
}

/**
 * Cross-platform Zustand auth store factory.
 * Web injects `localStorage`; React Native injects `expo-secure-store` or `AsyncStorage`.
 */
export function createAuthStore(storage: StateStorage, storageName = "spotter-auth") {
  return create<AuthState>()(
    persist(
      (set) => ({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        setTokens: (tokens: AuthTokens) =>
          set({
            accessToken: tokens.access,
            refreshToken: tokens.refresh,
            isAuthenticated: true,
          }),
        setUser: (user: User | null) => set({ user }),
        clearAuth: () =>
          set({
            user: null,
            accessToken: null,
            refreshToken: null,
            isAuthenticated: false,
          }),
      }),
      {
        name: storageName,
        storage: createJSONStorage(() => storage),
      },
    ),
  );
}
