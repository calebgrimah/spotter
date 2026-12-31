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
  activeColorClass: string;
}> = [
  {
    id: "risk",
    label: "Risk",
    icon: Flame,
    title: "Show combined weather & load risk heatmap",
    activeColorClass: "text-amber-700 dark:text-amber-400",
  },
  {
    id: "wind",
    label: "Wind",
    icon: Wind,
    title: "Show wind speed (mph) heatmap",
    activeColorClass: "text-teal-700 dark:text-teal-400",
  },
  {
    id: "rain",
    label: "Rain",
    icon: CloudRain,
    title: "Show rainfall rate (in/hr) heatmap",
    activeColorClass: "text-blue-700 dark:text-sky-400",
  },
  {
    id: "snow",
    label: "Snow",
    icon: CloudSnow,
    title: "Show snowfall rate (in/hr) heatmap",
    activeColorClass: "text-purple-700 dark:text-purple-400",
  },
];

const METRIC_LEGENDS: Record<
  HeatmapMetric,
  {
    title: string;
    gradient: string;
    stops: Array<{ color: string; label: string }>;
  }
> = {
  risk: {
    title: "Risk Layer",
    gradient: "linear-gradient(90deg, #10b981, #f59e0b, #f97316, #ef4444, #7f1d1d)",
    stops: [
      { color: "#10b981", label: "Low" },
      { color: "#f59e0b", label: "Moderate" },
      { color: "#f97316", label: "High" },
      { color: "#ef4444", label: "Severe" },
      { color: "#7f1d1d", label: "No Travel" },
    ],
  },
  wind: {
    title: "Wind (mph)",
    gradient: "linear-gradient(90deg, #14b8a6, #06b6d4, #3b82f6, #6366f1, #4c1d95)",
    stops: [
      { color: "#14b8a6", label: "<25" },
      { color: "#06b6d4", label: "25–34" },
      { color: "#3b82f6", label: "35–44" },
      { color: "#6366f1", label: "45–54" },
      { color: "#4c1d95", label: "≥55" },
    ],
  },
  rain: {
    title: "Rain (in/hr)",
    gradient: "linear-gradient(90deg, #38bdf8, #0ea5e9, #2563eb, #1d4ed8, #1e3a8a)",
    stops: [
      { color: "#38bdf8", label: "<0.10" },
      { color: "#0ea5e9", label: "0.10–0.25" },
      { color: "#2563eb", label: "0.25–0.50" },
      { color: "#1d4ed8", label: "0.50–1.00" },
      { color: "#1e3a8a", label: ">1.00" },
    ],
  },
  snow: {
    title: "Snow (in/hr)",
    gradient: "linear-gradient(90deg, #67e8f9, #818cf8, #a855f7, #7e22ce, #581c87)",
    stops: [
      { color: "#67e8f9", label: "<0.5" },
      { color: "#818cf8", label: "0.5–1.0" },
      { color: "#a855f7", label: "1.0–2.0" },
      { color: "#7e22ce", label: "2.0–3.0" },
      { color: "#581c87", label: ">3.0" },
    ],
  },
};

function getPeakSummary(frame: HeatmapFrame, metric: HeatmapMetric): {
  text: string;
  isClear: boolean;
} {
  if (frame.cells.length === 0) return { text: "No corridor data", isClear: true };

  switch (metric) {
    case "wind": {
      const peak = Math.max(...frame.cells.map((c) => c.wind_mph));
      return { text: `Peak wind: ${peak.toFixed(0)} mph`, isClear: peak < 25 };
    }
    case "rain": {
      const peak = Math.max(...frame.cells.map((c) => c.rain_in_hr));
      return peak <= 0.005
        ? { text: "No rain forecast (0.00\"/hr)", isClear: true }
        : { text: `Peak rain: ${peak.toFixed(2)}"/hr`, isClear: false };
    }
    case "snow": {
      const peak = Math.max(...frame.cells.map((c) => c.snow_in_hr));
      return peak <= 0.005
        ? { text: "No snow forecast (0.00\"/hr)", isClear: true }
        : { text: `Peak snow: ${peak.toFixed(2)}"/hr`, isClear: false };
    }
    case "risk":
    default: {
      const maxCell = frame.cells.reduce((best, cur) =>
        cur.risk_score > best.risk_score ? cur : best,
      );
      const level = maxCell.risk_level as RiskLevel;
      const label = RISK_METADATA[level].label;
      return {
        text: `Peak: ${level === "no_travel" ? label : `${label} Risk`}`,
        isClear: level === "low",
      };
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

  const activeIndex = Math.max(
    0,
    METRIC_OPTIONS.findIndex((opt) => opt.id === metric),
  );
  const legend = METRIC_LEGENDS[metric];
  const peak = getPeakSummary(frame, metric);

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
              {formattedTime} ·{" "}
              <span
                key={`${metric}-${hourOffset}`}
                className="animate-panel-enter inline-block font-semibold text-foreground"
              >
                {peak.text}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Smooth sliding segmented control for heatmap metric */}
          <div
            className="relative grid grid-cols-4 rounded-lg border border-border bg-muted p-0.5"
            role="group"
            aria-label="Weather heatmap layer"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/4)] rounded-[6px] bg-card shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {METRIC_OPTIONS.map(({ id, label, icon: Icon, title, activeColorClass }) => {
              const active = metric === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={title}
                  aria-pressed={active}
                  onClick={() => onMetricChange(id)}
                  className={`relative z-10 inline-flex items-center justify-center gap-1 rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                    active ? activeColorClass : "text-muted-foreground hover:text-foreground"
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
            className={`h-7 px-2.5 text-[11px] transition-all duration-150 ${
              showHeatmap
                ? "border-primary/35 bg-accent/80 text-primary hover:bg-accent"
                : "border-border bg-muted/60 text-muted-foreground"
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
          aria-valuetext={`+${hourOffset} hours, ${formattedTime}, ${peak.text}`}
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

      <div
        key={`${metric}-${showHeatmap ? "on" : "off"}`}
        className="animate-panel-enter mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-[10px] text-muted-foreground"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground/85">
            {showHeatmap ? `${legend.title}:` : "Heatmap Off"}
          </span>
          {showHeatmap && (
            <span
              aria-hidden="true"
              className="hidden h-1.5 w-16 rounded-full sm:inline-block"
              style={{ background: legend.gradient }}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
          {legend.stops.map((stop) => (
            <span
              key={stop.label}
              className={`inline-flex items-center gap-1 transition-opacity duration-150 ${
                showHeatmap ? "opacity-100" : "opacity-40"
              }`}
            >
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
