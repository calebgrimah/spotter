import { describe, expect, it } from "vitest";
import type { StateStorage } from "zustand/middleware";

import {
  HealthStatusSchema,
  RoutePlanRequestSchema,
  createAuthStore,
  formatDuration,
} from "../index";

function createMemoryStorage(): StateStorage {
  const map = new Map<string, string>();
  return {
    getItem: (name) => map.get(name) ?? null,
    setItem: (name, value) => {
      map.set(name, value);
    },
    removeItem: (name) => {
      map.delete(name);
    },
  };
}

describe("@repo/shared schemas & utilities", () => {
  it("validates HealthStatusSchema", () => {
    const parsed = HealthStatusSchema.parse({
      status: "healthy",
      database: "ok",
      version: "1.0.0",
      timestamp: "2026-12-31T00:00:00Z",
    });
    expect(parsed.status).toBe("healthy");
  });

  it("validates RoutePlanRequestSchema intervals (10 / 25 / 50)", () => {
    const valid = RoutePlanRequestSchema.safeParse({
      origin: "Chicago, IL",
      destination: "Denver, CO",
      departure_time: "2026-12-31T08:00:00Z",
      load_weight_lbs: 42000,
      sampling_interval_miles: 25,
    });
    expect(valid.success).toBe(true);

    const invalid = RoutePlanRequestSchema.safeParse({
      origin: "Chicago, IL",
      destination: "Denver, CO",
      departure_time: "2026-12-31T08:00:00Z",
      load_weight_lbs: 42000,
      sampling_interval_miles: 15,
    });
    expect(invalid.success).toBe(false);
  });

  it("manages auth state via injected cross-platform StateStorage", () => {
    const store = createAuthStore(createMemoryStorage(), "test-auth");
    expect(store.getState().isAuthenticated).toBe(false);

    store.getState().setTokens({ access: "acc-123", refresh: "ref-456" });
    expect(store.getState().isAuthenticated).toBe(true);
    expect(store.getState().accessToken).toBe("acc-123");

    store.getState().clearAuth();
    expect(store.getState().isAuthenticated).toBe(false);
    expect(store.getState().accessToken).toBeNull();
  });

  it("formats durations cleanly", () => {
    expect(formatDuration(5400)).toBe("1h 30m");
    expect(formatDuration(7200)).toBe("2h");
    expect(formatDuration(2700)).toBe("45m");
  });
});
