import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import App from "@/App";
import { HealthStatusCard } from "@/components/HealthStatusCard";

// Mock maplibre-gl in jsdom where WebGL is unavailable
vi.mock("maplibre-gl", () => {
  class MockMap {
    addControl = vi.fn();
    on = vi.fn();
    remove = vi.fn();
    getSource = vi.fn();
    getLayer = vi.fn();
    setLayoutProperty = vi.fn();
    setPaintProperty = vi.fn();
    fitBounds = vi.fn();
    flyTo = vi.fn();
    getZoom = vi.fn(() => 5);
    getCanvas = vi.fn(() => ({ style: {} }));
  }
  class MockPopup {
    setLngLat = vi.fn(() => this);
    setHTML = vi.fn(() => this);
    addTo = vi.fn(() => this);
    remove = vi.fn();
  }
  class MockMarker {
    setLngLat = vi.fn(() => this);
    addTo = vi.fn(() => this);
    remove = vi.fn();
  }
  class MockLngLatBounds {
    extend = vi.fn();
    isEmpty = vi.fn(() => false);
  }
  return {
    default: {
      Map: MockMap,
      NavigationControl: vi.fn(),
      Popup: MockPopup,
      Marker: MockMarker,
      LngLatBounds: MockLngLatBounds,
    },
  };
});

describe("Spotter Web App", () => {
  it("renders Spotter header, trip planner form, and risk rules modal", () => {
    render(<App />);

    expect(screen.getByText("Spotter")).toBeInTheDocument();
    expect(screen.getByLabelText("Origin")).toBeInTheDocument();
    expect(screen.getByLabelText("Destination")).toBeInTheDocument();
    expect(screen.getByText("Every 10 mi")).toBeInTheDocument();
    expect(screen.getByText("Every 25 mi")).toBeInTheDocument();
    expect(screen.getByText("Every 50 mi")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Risk Rules/i }));
    expect(screen.getByText("Spotter Weather Risk & Load Rules")).toBeInTheDocument();
  });

  it("renders HealthStatusCard presentational states accurately", () => {
    const onRefresh = vi.fn();
    render(
      <HealthStatusCard
        data={{
          status: "healthy",
          database: "ok",
          version: "1.0.0",
          timestamp: "2026-12-31T00:00:00Z",
        }}
        isLoading={false}
        isError={false}
        onRefresh={onRefresh}
      />,
    );

    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("DB: ok")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh API health" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
