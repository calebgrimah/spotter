import { useState } from "react";
import {
  RISK_METADATA,
  formatDuration,
  type Checkpoint,
  type RouteOption,
  type RoutePlanResponse,
} from "@repo/shared";
import {
  Award,
  ChevronDown,
  Clock,
  CloudRain,
  CloudSnow,
  Route,
  ShieldAlert,
  Wind,
} from "lucide-react";

import { RiskBadge } from "@/components/RiskBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export interface RouteComparisonPanelProps {
  plan: RoutePlanResponse;
  selectedRouteId: string;
  onSelectRoute: (routeId: string) => void;
  onFocusCheckpoint: (checkpoint: Checkpoint) => void;
}

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function RiskDistributionBar({ route }: { route: RouteOption }) {
  const total = Math.max(1, route.summary.total_distance_miles);
  const segments = [
    { key: "low", miles: route.summary.low_miles, color: RISK_METADATA.low.color },
    { key: "moderate", miles: route.summary.moderate_miles, color: RISK_METADATA.moderate.color },
    { key: "high", miles: route.summary.high_miles, color: RISK_METADATA.high.color },
    { key: "severe", miles: route.summary.severe_miles, color: RISK_METADATA.severe.color },
    { key: "no_travel", miles: route.summary.no_travel_miles, color: RISK_METADATA.no_travel.color },
  ].filter((s) => s.miles > 0);

  return (
    <div
      className="animate-bar-grow flex h-2 w-full overflow-hidden rounded-full bg-muted"
      aria-label="Route risk distribution by mileage"
    >
      {segments.map((seg) => (
        <div
          key={seg.key}
          style={{
            width: `${(seg.miles / total) * 100}%`,
            backgroundColor: seg.color,
          }}
          title={`${seg.key}: ${seg.miles.toFixed(1)} mi`}
        />
      ))}
    </div>
  );
}

export function RouteComparisonSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading route analysis" aria-busy="true">
      <div className="h-16 animate-pulse rounded-xl bg-emerald-100/70" />
      {[1, 2, 3].map((idx) => (
        <Card key={idx} className="p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-44 animate-pulse rounded bg-muted" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
          <div className="grid grid-cols-4 gap-2">
            {[0, 1, 2, 3].map((cell) => (
              <div key={cell} className="h-10 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function RouteComparisonPanel({
  plan,
  selectedRouteId,
  onSelectRoute,
  onFocusCheckpoint,
}: RouteComparisonPanelProps) {
  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(
    plan.recommended_route_id,
  );

  return (
    <div className="space-y-3">
      <div className="animate-panel-enter rounded-xl border border-emerald-200/90 bg-emerald-50/80 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/45">
        <div className="flex items-start gap-2.5">
          <Award
            size={16}
            strokeWidth={2}
            absoluteStrokeWidth
            className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400"
          />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-200">
              Recommended Route Rationale
            </p>
            <p className="text-xs leading-relaxed text-emerald-900/85 dark:text-emerald-300/90">
              {plan.recommendation_rationale}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {plan.routes.map((route, idx) => {
          const isSelected = route.route_id === selectedRouteId;
          const isExpanded = expandedRouteId === route.route_id;
          const { summary } = route;

          return (
            <Card
              key={route.route_id}
              style={{ animationDelay: `${idx * 45}ms` }}
              className={`surface-card-interactive animate-panel-enter ${
                isSelected ? "!border-primary ring-2 ring-primary/15" : ""
              }`}
            >
              <CardContent className="p-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() => onSelectRoute(route.route_id)}
                  className="w-full text-left space-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                            isSelected
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-secondary-foreground"
                          }`}
                        >
                          {route.rank}
                        </span>
                        <span className="truncate text-sm font-semibold text-foreground">
                          {route.name}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Route size={13} strokeWidth={1.5} absoluteStrokeWidth />
                          {summary.total_distance_miles.toFixed(1)} mi
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={13} strokeWidth={1.5} absoluteStrokeWidth />
                          {formatDuration(summary.duration_seconds)}
                        </span>
                        <span>ETA {formatShortTime(route.eta)}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {route.is_recommended && (
                        <Badge variant="default" className="text-[10px]">
                          Recommended
                        </Badge>
                      )}
                      <RiskBadge level={summary.max_risk_level} />
                    </div>
                  </div>

                  <RiskDistributionBar route={route} />

                  <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-muted/75 p-2 text-center">
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground">No Travel</div>
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          summary.no_travel_miles > 0 ? "text-red-900" : "text-foreground"
                        }`}
                      >
                        {summary.no_travel_miles.toFixed(0)} mi
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground">Severe</div>
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          summary.severe_miles > 0 ? "text-red-600" : "text-foreground"
                        }`}
                      >
                        {summary.severe_miles.toFixed(0)} mi
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground">High</div>
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          summary.high_miles > 0 ? "text-orange-600" : "text-foreground"
                        }`}
                      >
                        {summary.high_miles.toFixed(0)} mi
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground">Avg Risk</div>
                      <div className="text-xs font-bold tabular-nums text-foreground">
                        {summary.average_risk_score.toFixed(2)}
                        <span className="text-[10px] font-normal text-muted-foreground">/4</span>
                      </div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedRouteId(isExpanded ? null : route.route_id)}
                  className="flex w-full items-center justify-between border-t border-border/70 pt-2 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer"
                >
                  <span>
                    Checkpoints ({route.checkpoints.length} every {plan.sampling_interval_miles} mi)
                  </span>
                  <ChevronDown
                    size={14}
                    strokeWidth={2}
                    absoluteStrokeWidth
                    className={`transition-transform duration-200 ease-out ${
                      isExpanded ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="animate-panel-enter max-h-60 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
                    {route.checkpoints.map((cp) => (
                      <button
                        key={cp.index}
                        type="button"
                        onClick={() => {
                          onSelectRoute(route.route_id);
                          onFocusCheckpoint(cp);
                        }}
                        className="w-full rounded-lg border border-border/60 bg-muted/45 p-2 text-left transition-colors duration-150 hover:border-primary/35 hover:bg-accent/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground tabular-nums">
                            Mile {cp.distance_from_origin_miles.toFixed(0)}
                          </span>
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {formatShortTime(cp.eta)}
                          </span>
                          <RiskBadge level={cp.risk.overall} className="text-[10px]" />
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Wind size={12} strokeWidth={1.5} absoluteStrokeWidth />
                            {cp.weather.wind_mph.toFixed(0)} mph
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CloudRain
                              size={12}
                              strokeWidth={1.5}
                              absoluteStrokeWidth
                              className="text-sky-600"
                            />
                            {cp.weather.rain_in_hr.toFixed(2)} in/hr
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CloudSnow
                              size={12}
                              strokeWidth={1.5}
                              absoluteStrokeWidth
                              className="text-indigo-500"
                            />
                            {cp.weather.snow_in_hr.toFixed(2)} in/hr
                          </span>
                        </div>
                        {cp.risk.load_rule_applied && (
                          <p className="mt-1.5 flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-900 dark:bg-red-950/60 dark:text-red-200">
                            <ShieldAlert
                              size={12}
                              strokeWidth={2}
                              absoluteStrokeWidth
                              className="shrink-0 text-red-700 dark:text-red-400"
                            />
                            {cp.risk.load_rule_applied}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
