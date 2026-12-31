import { RISK_METADATA, type HeatmapFrame, type RiskLevel } from "@repo/shared";
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  CloudSnow,
  Eye,
  EyeOff,
  Flame,
  Pause,
  Play,
  Wind,
} from "lucide-react";

import { Button } from "@/components/ui/button";

export type HeatmapMetric = "risk" | "wind" | "rain" | "snow";

export interface ForecastSliderBarProps {
  hourOffset: number;
  maxHours: number;
  frame: HeatmapFrame;
  isPlaying: boolean;
  showHeatmap: boolean;
  metric: HeatmapMetric;
  onHourChange: (hour: number) => void;
  onTogglePlay: () => void;
  onToggleHeatmap: () => void;
  onMetricChange: (metric: HeatmapMetric) => void;
}

const METRIC_OPTIONS: Array<{
  id: HeatmapMetric;
  label: string;
  icon: typeof Flame;
  title: string;
}> = [
  { id: "risk", label: "Risk", icon: Flame, title: "Show combined weather & load risk heatmap" },
  { id: "wind", label: "Wind", icon: Wind, title: "Show wind speed (mph) heatmap" },
  { id: "rain", label: "Rain", icon: CloudRain, title: "Show rainfall rate (in/hr) heatmap" },
  { id: "snow", label: "Snow", icon: CloudSnow, title: "Show snowfall rate (in/hr) heatmap" },
];

const METRIC_LEGENDS: Record<
  HeatmapMetric,
  { title: string; stops: Array<{ color: string; label: string }> }
> = {
  risk: {
    title: "Risk Layer",
    stops: [
      { color: "#10b981", label: "Low" },
      { color: "#f59e0b", label: "Moderate" },
      { color: "#f97316", label: "High" },
      { color: "#ef4444", label: "Severe" },
      { color: "#991b1b", label: "No Travel" },
    ],
  },
  wind: {
    title: "Wind (mph)",
    stops: [
      { color: "#10b981", label: "<25" },
      { color: "#f59e0b", label: "25–34" },
      { color: "#f97316", label: "35–44" },
      { color: "#ef4444", label: "45–54" },
      { color: "#991b1b", label: "≥55" },
    ],
  },
  rain: {
    title: "Rain (in/hr)",
    stops: [
      { color: "#10b981", label: "<0.10" },
      { color: "#f59e0b", label: "0.10–0.25" },
      { color: "#f97316", label: "0.25–0.50" },
      { color: "#ef4444", label: "0.50–1.00" },
      { color: "#991b1b", label: ">1.00" },
    ],
  },
  snow: {
    title: "Snow (in/hr)",
    stops: [
      { color: "#10b981", label: "<0.5" },
      { color: "#f59e0b", label: "0.5–1.0" },
      { color: "#f97316", label: "1.0–2.0" },
      { color: "#ef4444", label: "2.0–3.0" },
      { color: "#991b1b", label: ">3.0" },
    ],
  },
};

function getPeakSummary(frame: HeatmapFrame, metric: HeatmapMetric): string {
  if (frame.cells.length === 0) return "No corridor data";

  switch (metric) {
    case "wind": {
      const peak = Math.max(...frame.cells.map((c) => c.wind_mph));
      return `Corridor peak: ${peak.toFixed(0)} mph`;
    }
    case "rain": {
      const peak = Math.max(...frame.cells.map((c) => c.rain_in_hr));
      return peak <= 0.005 ? "Corridor peak: Dry (0.00\"/hr)" : `Corridor peak: ${peak.toFixed(2)}"/hr`;
    }
    case "snow": {
      const peak = Math.max(...frame.cells.map((c) => c.snow_in_hr));
      return peak <= 0.005 ? "Corridor peak: No snow" : `Corridor peak: ${peak.toFixed(2)}"/hr`;
    }
    case "risk":
    default: {
      const maxCell = frame.cells.reduce((best, cur) =>
        cur.risk_score > best.risk_score ? cur : best,
      );
      const level = maxCell.risk_level as RiskLevel;
      const label = RISK_METADATA[level].label;
      return `Corridor peak: ${level === "no_travel" ? label : `${label} Risk`}`;
    }
  }
}

export function ForecastSliderBar({
  hourOffset,
  maxHours,
  frame,
  isPlaying,
  showHeatmap,
  metric,
  onHourChange,
  onTogglePlay,
  onToggleHeatmap,
  onMetricChange,
}: ForecastSliderBarProps) {
  const formattedTime = new Date(frame.timestamp).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  const legend = METRIC_LEGENDS[metric];
  const peakSummary = getPeakSummary(frame, metric);

  return (
    <div className="surface-floating animate-panel-enter pointer-events-auto w-full max-w-2xl rounded-2xl bg-card/96 p-3 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 rounded-full"
              disabled={hourOffset <= 0}
              onClick={() => onHourChange(Math.max(0, hourOffset - 1))}
              aria-label="Previous hour"
            >
              <ChevronLeft size={15} strokeWidth={2} absoluteStrokeWidth />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="default"
              className="h-8 w-8 rounded-full"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pause forecast playback" : "Play forecast playback"}
            >
              {isPlaying ? (
                <Pause size={14} strokeWidth={2.25} absoluteStrokeWidth />
              ) : (
                /* Better-UI optical alignment: nudge play triangle toward its point */
                <Play
                  size={14}
                  strokeWidth={2.25}
                  absoluteStrokeWidth
                  className="translate-x-[1.5px]"
                />
              )}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 rounded-full"
              disabled={hourOffset >= maxHours}
              onClick={() => onHourChange(Math.min(maxHours, hourOffset + 1))}
              aria-label="Next hour"
            >
              <ChevronRight size={15} strokeWidth={2} absoluteStrokeWidth />
            </Button>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">
                Corridor Forecast
              </span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold tabular-nums text-primary">
                +{hourOffset}h
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {formattedTime} · <span className="font-medium text-foreground/85">{peakSummary}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Concentric metric switcher: outer 8px - 2px pad = 6px inner */}
          <div
            className="flex rounded-lg border border-border bg-muted p-0.5"
            role="group"
            aria-label="Weather heatmap layer"
          >
            {METRIC_OPTIONS.map(({ id, label, icon: Icon, title }) => {
              const active = metric === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={title}
                  aria-pressed={active}
                  onClick={() => onMetricChange(id)}
                  className={`inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                    active
                      ? "bg-card text-primary shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon size={12} strokeWidth={2} absoluteStrokeWidth />
                  {label}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-7 px-2 text-[11px] ${
              showHeatmap
                ? "border-primary/35 bg-accent/70 text-primary hover:bg-accent"
                : "text-muted-foreground"
            }`}
            aria-pressed={showHeatmap}
            onClick={onToggleHeatmap}
            aria-label={showHeatmap ? "Hide weather heatmap overlay" : "Show weather heatmap overlay"}
            title={showHeatmap ? "Click to hide map heatmap overlay" : "Click to show map heatmap overlay"}
          >
            {showHeatmap ? (
              <Eye size={13} strokeWidth={1.75} absoluteStrokeWidth />
            ) : (
              <EyeOff size={13} strokeWidth={1.75} absoluteStrokeWidth />
            )}
            <span className="hidden sm:inline">{showHeatmap ? "Heatmap On" : "Heatmap Off"}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        <input
          aria-label="0 to 48 hour weather forecast slider"
          aria-valuetext={`+${hourOffset} hours, ${formattedTime}, ${peakSummary}`}
          type="range"
          min={0}
          max={maxHours}
          step={1}
          value={hourOffset}
          onChange={(e) => onHourChange(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-primary"
        />
        <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground tabular-nums">
          <span>0h (Departure)</span>
          <span>+12h</span>
          <span>+24h</span>
          <span>+36h</span>
          <span>+48h</span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-1.5 text-[10px] text-muted-foreground">
        <span className="font-semibold text-foreground/80">
          {showHeatmap ? `${legend.title} Scale:` : "Heatmap Hidden"}
        </span>
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          {legend.stops.map((stop) => (
            <span key={stop.label} className="inline-flex items-center gap-1">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: stop.color }}
              />
              {stop.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
