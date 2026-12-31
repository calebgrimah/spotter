import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from "axios";

import {
  ApiErrorSchema,
  AuthTokensSchema,
  GeocodeResponseSchema,
  HealthStatusSchema,
  RoutePlanResponseSchema,
  type AuthTokens,
  type GeocodePlace,
  type HealthStatus,
  type RoutePlanRequest,
  type RoutePlanResponse,
} from "../schemas";

export interface ApiClientConfig {
  baseURL: string;
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onTokensRefreshed: (tokens: AuthTokens) => void;
  onUnauthorized: () => void;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export interface SpotterApiClient {
  http: AxiosInstance;
  getHealth: () => Promise<HealthStatus>;
  geocode: (query: string, limit?: number) => Promise<GeocodePlace[]>;
  planRoutes: (payload: RoutePlanRequest) => Promise<RoutePlanResponse>;
}

export function extractApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const parsed = ApiErrorSchema.safeParse(error.response?.data);
    if (parsed.success) {
      return parsed.data.error.message;
    }
    if (error.message) {
      return error.message;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected error occurred.";
}

/**
 * Cross-platform Axios API client factory with automatic 401 token refresh queueing.
 * Uses Dependency Inversion so React Web and React Native inject their own token storage.
 */
export function createApiClient(config: ApiClientConfig): SpotterApiClient {
  const http = axios.create({
    baseURL: config.baseURL.replace(/\/$/, ""),
    headers: {
      "Content-Type": "application/json",
    },
    timeout: 45_000,
  });

  let isRefreshing = false;
  let pendingQueue: Array<{
    resolve: (token: string) => void;
    reject: (err: unknown) => void;
  }> = [];

  const flushQueue = (error: unknown, token: string | null = null): void => {
    for (const entry of pendingQueue) {
      if (error || !token) {
        entry.reject(error);
      } else {
        entry.resolve(token);
      }
    }
    pendingQueue = [];
  };

  http.interceptors.request.use((requestConfig: InternalAxiosRequestConfig) => {
    const accessToken = config.getAccessToken();
    if (accessToken) {
      requestConfig.headers.Authorization = `Bearer ${accessToken}`;
    }
    return requestConfig;
  });

  http.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const originalRequest = error.config as RetryableRequestConfig | undefined;
      if (
        !originalRequest ||
        error.response?.status !== 401 ||
        originalRequest._retry ||
        originalRequest.url?.includes("/api/token/")
      ) {
        return Promise.reject(error);
      }

      const refreshToken = config.getRefreshToken();
      if (!refreshToken) {
        config.onUnauthorized();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (newToken: string) => {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              resolve(http(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshResponse = await axios.post(
          `${config.baseURL.replace(/\/$/, "")}/api/token/refresh/`,
          { refresh: refreshToken },
        );
        const parsedTokens = AuthTokensSchema.parse({
          access: refreshResponse.data.access,
          refresh: refreshResponse.data.refresh ?? refreshToken,
        });
        config.onTokensRefreshed(parsedTokens);
        flushQueue(null, parsedTokens.access);
        originalRequest.headers.Authorization = `Bearer ${parsedTokens.access}`;
        return http(originalRequest);
      } catch (refreshError) {
        flushQueue(refreshError, null);
        config.onUnauthorized();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    },
  );

  return {
    http,
    async getHealth(): Promise<HealthStatus> {
      const { data } = await http.get("/api/health/");
      return HealthStatusSchema.parse(data);
    },
    async geocode(query: string, limit = 5): Promise<GeocodePlace[]> {
      const { data } = await http.get("/api/geocode/", { params: { q: query, limit } });
      return GeocodeResponseSchema.parse(data).results;
    },
    async planRoutes(payload: RoutePlanRequest): Promise<RoutePlanResponse> {
      const { data } = await http.post("/api/routes/plan/", payload);
      return RoutePlanResponseSchema.parse(data);
    },
  };
}
