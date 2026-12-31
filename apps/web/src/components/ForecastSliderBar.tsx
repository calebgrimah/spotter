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
  timestampIso: string;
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
}> = [
  { id: "risk", label: "Risk", icon: Flame },
  { id: "wind", label: "Wind", icon: Wind },
  { id: "rain", label: "Rain", icon: CloudRain },
  { id: "snow", label: "Snow", icon: CloudSnow },
];

export function ForecastSliderBar({
  hourOffset,
  maxHours,
  timestampIso,
  isPlaying,
  showHeatmap,
  metric,
  onHourChange,
  onTogglePlay,
  onToggleHeatmap,
  onMetricChange,
}: ForecastSliderBarProps) {
  const formattedTime = new Date(timestampIso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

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
            <p className="text-[11px] text-muted-foreground tabular-nums">{formattedTime}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Concentric metric switcher: outer 8px - 2px pad = 6px inner */}
          <div className="flex rounded-lg border border-border bg-muted p-0.5">
            {METRIC_OPTIONS.map(({ id, label, icon: Icon }) => {
              const active = metric === id;
              return (
                <button
                  key={id}
                  type="button"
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
            className="h-7 px-2 text-[11px]"
            aria-pressed={showHeatmap}
            onClick={onToggleHeatmap}
            aria-label={showHeatmap ? "Hide weather heatmap" : "Show weather heatmap"}
          >
            {showHeatmap ? (
              <Eye size={13} strokeWidth={1.75} absoluteStrokeWidth />
            ) : (
              <EyeOff size={13} strokeWidth={1.75} absoluteStrokeWidth />
            )}
            <span className="hidden sm:inline">{showHeatmap ? "Heatmap" : "Hidden"}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        <input
          aria-label="0 to 48 hour weather forecast slider"
          aria-valuetext={`+${hourOffset} hours, ${formattedTime}`}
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
        <span className="font-medium">Heatmap Scale:</span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Low
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Moderate
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-orange-500" /> High
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-500" /> Severe
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-950" /> No Travel
          </span>
        </div>
      </div>
    </div>
  );
}
