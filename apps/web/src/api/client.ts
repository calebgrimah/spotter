import { createApiClient } from "@repo/shared";

import { useAuthStore } from "@/store/authStore";

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:8000";

export const apiClient = createApiClient({
  baseURL: API_BASE_URL,
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  onTokensRefreshed: (tokens) => useAuthStore.getState().setTokens(tokens),
  onUnauthorized: () => useAuthStore.getState().clearAuth(),
});
