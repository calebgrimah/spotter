import { lazy, Suspense, useEffect, useState } from "react";
import { formatDuration, type Checkpoint, type RoutePlanRequest } from "@repo/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BookOpen,
  Clock,
  Compass,
  Loader2,
  Moon,
  Route as RouteIcon,
  Sun,
} from "lucide-react";
import { BrowserRouter } from "react-router-dom";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ForecastSliderBar, type HeatmapMetric } from "@/components/ForecastSliderBar";
import { HealthStatusCard } from "@/components/HealthStatusCard";
import { RiskBadge } from "@/components/RiskBadge";
import { RiskRulesModal } from "@/components/RiskRulesModal";
import {
  RouteComparisonPanel,
  RouteComparisonSkeleton,
} from "@/components/RouteComparisonPanel";
import { SpotterLogo } from "@/components/SpotterLogo";
import { TripPlannerForm } from "@/components/TripPlannerForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Toaster } from "@/components/ui/sonner";
import { useHealthCheck } from "@/hooks/useHealthCheck";
import { useRoutePlanner } from "@/hooks/useRoutePlanner";
import { useTheme } from "@/hooks/useTheme";

const RouteMap = lazy(() =>
  import("@/components/RouteMap").then((mod) => ({ default: mod.RouteMap })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function SpotterDashboard() {
  const { theme, toggleTheme } = useTheme();
  const healthQuery = useHealthCheck();
  const routePlanner = useRoutePlanner();

  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const [focusedCheckpoint, setFocusedCheckpoint] = useState<Checkpoint | null>(null);
  const [hourOffset, setHourOffset] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetric>("risk");
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);

  const plan = routePlanner.data;
  const maxHours = plan ? Math.max(0, plan.heatmap.frames.length - 1) : 48;

  useEffect(() => {
    if (plan) {
      setSelectedRouteId(plan.recommended_route_id);
      setFocusedCheckpoint(null);
      setHourOffset(0);
      setIsPlaying(false);
    }
  }, [plan]);

  useEffect(() => {
    if (!isPlaying || !plan) return;
    const timer = window.setInterval(() => {
      setHourOffset((prev) => (prev >= maxHours ? 0 : prev + 1));
    }, 450);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxHours, plan]);

  const handlePlanSubmit = (payload: RoutePlanRequest) => {
    routePlanner.mutate(payload);
  };

  const currentFrame = plan?.heatmap.frames[hourOffset] ?? plan?.heatmap.frames[0];
  const activeRoute = plan?.routes.find(
    (r) => r.route_id === (selectedRouteId || plan.recommended_route_id),
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      {/* Top Bar */}
      <header className="z-20 flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <SpotterLogo className="h-9 w-9 shrink-0 drop-shadow-xs" />
          <div>
            <h1 className="text-sm font-bold tracking-[-0.015em] text-foreground sm:text-base">
              Spotter
            </h1>
            <p className="text-[11px] text-muted-foreground">
              Weather-Aware Truck Routing &amp; Corridor Risk Intelligence
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? (
              <Sun size={15} strokeWidth={2} absoluteStrokeWidth className="text-amber-400" />
            ) : (
              <Moon size={15} strokeWidth={2} absoluteStrokeWidth />
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRulesOpen(true)}
          >
            <BookOpen size={14} strokeWidth={1.75} absoluteStrokeWidth />
            <span className="hidden sm:inline">Risk Rules</span>
          </Button>
          <HealthStatusCard
            data={healthQuery.data}
            isLoading={healthQuery.isLoading}
            isError={healthQuery.isError}
            onRefresh={() => {
              void healthQuery.refetch();
            }}
          />
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Control & Results Sidebar */}
        <aside className="flex w-full shrink-0 flex-col overflow-y-auto overscroll-contain border-b border-border bg-background p-3.5 lg:w-[416px] lg:border-b-0 lg:border-r">
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Trip Parameters</CardTitle>
                <CardDescription>
                  Compare 3 routes scored by ETA weather, load weight rules, and travel time.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TripPlannerForm
                  isLoading={routePlanner.isPending}
                  onSubmit={handlePlanSubmit}
                />
              </CardContent>
            </Card>

            {routePlanner.isPending && !plan && <RouteComparisonSkeleton />}

            {plan && (
              <RouteComparisonPanel
                plan={plan}
                selectedRouteId={selectedRouteId || plan.recommended_route_id}
                onSelectRoute={(id) => {
                  setSelectedRouteId(id);
                  setFocusedCheckpoint(null);
                }}
                onFocusCheckpoint={(cp) => setFocusedCheckpoint(cp)}
              />
            )}
          </div>
        </aside>

        {/* Right Full-Bleed Map & Weather Heatmap */}
        <section className="relative flex-1 min-h-[420px] bg-slate-200 dark:bg-slate-900">
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-muted text-xs text-muted-foreground gap-2">
                <Loader2
                  size={16}
                  strokeWidth={2}
                  absoluteStrokeWidth
                  className="animate-spin text-primary"
                />
                Loading interactive weather map…
              </div>
            }
          >
            <RouteMap
              plan={plan}
              selectedRouteId={selectedRouteId || plan?.recommended_route_id || ""}
              focusedCheckpoint={focusedCheckpoint}
              hourOffset={hourOffset}
              showHeatmap={showHeatmap}
              heatmapMetric={heatmapMetric}
              theme={theme}
              onSelectRoute={(id) => setSelectedRouteId(id)}
            />
          </Suspense>

          {activeRoute && (
            <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-md">
              <div
                key={activeRoute.route_id}
                className="surface-floating animate-panel-enter pointer-events-auto rounded-xl bg-card/96 px-3 py-2 backdrop-blur-md"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-foreground">{activeRoute.name}</span>
                  {activeRoute.is_recommended && (
                    <Badge variant="default" className="text-[10px]">
                      Recommended
                    </Badge>
                  )}
                  <RiskBadge level={activeRoute.summary.max_risk_level} className="text-[10px]" />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <RouteIcon size={12} strokeWidth={1.5} absoluteStrokeWidth />
                    {activeRoute.summary.total_distance_miles.toFixed(1)} mi
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} strokeWidth={1.5} absoluteStrokeWidth />
                    {formatDuration(activeRoute.summary.duration_seconds)}
                  </span>
                  <span>Avg Risk: {activeRoute.summary.average_risk_score.toFixed(2)}/4</span>
                </div>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Click any checkpoint dot on the map to inspect its ETA weather &amp; risk.
                </p>
              </div>
            </div>
          )}

          {!plan && (
            <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center px-4">
              <div className="surface-floating rounded-xl bg-card/96 px-4 py-3 text-center backdrop-blur-md">
                <div className="flex items-center justify-center gap-2 text-xs font-semibold text-foreground">
                  <Compass
                    size={15}
                    strokeWidth={2}
                    absoluteStrokeWidth
                    className="text-primary"
                  />
                  Select origin, destination &amp; load weight to evaluate 3 corridors
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Click &ldquo;Analyze Safest Routes&rdquo; to inspect ETA checkpoints, load rules, and the 0–48h weather heatmap.
                </p>
              </div>
            </div>
          )}

          {plan && currentFrame && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
              <ForecastSliderBar
                hourOffset={hourOffset}
                maxHours={maxHours}
                frame={currentFrame}
                isPlaying={isPlaying}
                showHeatmap={showHeatmap}
                metric={heatmapMetric}
                onHourChange={(h) => {
                  setIsPlaying(false);
                  setHourOffset(h);
                }}
                onTogglePlay={() => setIsPlaying((prev) => !prev)}
                onToggleHeatmap={() => setShowHeatmap((prev) => !prev)}
                onMetricChange={(m) => setHeatmapMetric(m)}
              />
            </div>
          )}
        </section>
      </main>

      <RiskRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <Toaster theme={theme} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <SpotterDashboard />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
