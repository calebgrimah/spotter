import React, { useEffect, useState } from "react";
import type { GeocodePlace, RoutePlanRequest, SamplingInterval } from "@repo/shared";
import {
  ArrowUpDown,
  CalendarClock,
  Loader2,
  MapPin,
  Navigation,
  Scale,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGeocodeSearch } from "@/hooks/useRoutePlanner";

const PRESET_CORRIDORS: Array<{
  label: string;
  origin: GeocodePlace;
  destination: GeocodePlace;
  loadWeight: number;
}> = [
  {
    label: "Chicago → Denver",
    origin: { label: "Chicago, IL", lat: 41.8781, lon: -87.6298 },
    destination: { label: "Denver, CO", lat: 39.7392, lon: -104.9903 },
    loadWeight: 42000,
  },
  {
    label: "Seattle → Salt Lake",
    origin: { label: "Seattle, WA", lat: 47.6062, lon: -122.3321 },
    destination: { label: "Salt Lake City, UT", lat: 40.7608, lon: -111.891 },
    loadWeight: 36000,
  },
  {
    label: "Minneapolis → Omaha",
    origin: { label: "Minneapolis, MN", lat: 44.9778, lon: -93.265 },
    destination: { label: "Omaha, NE", lat: 41.2565, lon: -95.9345 },
    loadWeight: 45000,
  },
];

const SAMPLING_INTERVALS: SamplingInterval[] = [10, 25, 50];

function defaultDepartureLocal(): string {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

interface LocationFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (text: string, place?: GeocodePlace) => void;
  icon: React.ReactNode;
}

function LocationField({
  id,
  label,
  placeholder,
  value,
  onChange,
  icon,
}: LocationFieldProps) {
  const [focused, setFocused] = useState(false);
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), 320);
    return () => window.clearTimeout(timer);
  }, [value]);

  const { data: suggestions, isFetching } = useGeocodeSearch(debounced, focused);
  const showDropdown = focused && Boolean(suggestions && suggestions.length > 0);
  const listId = `${id}-suggestions`;

  return (
    <div className="relative space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2">
          {icon}
        </span>
        <Input
          id={id}
          value={value}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listId}
          aria-autocomplete="list"
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 180)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setFocused(false);
            }
          }}
          onChange={(e) => onChange(e.target.value, undefined)}
          className="pl-8 pr-7"
          autoComplete="off"
          required
        />
        {isFetching && focused && (
          <Loader2
            size={15}
            strokeWidth={2}
            absoluteStrokeWidth
            className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground"
          />
        )}
      </div>

      {showDropdown && suggestions && (
        <ul
          id={listId}
          role="listbox"
          className="surface-floating animate-dropdown-enter absolute z-30 mt-1 max-h-48 w-full overflow-y-auto overscroll-contain rounded-xl bg-popover p-1"
        >
          {suggestions.map((place) => (
            <li key={`${place.lat}-${place.lon}-${place.label}`} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-foreground transition-colors duration-150 hover:bg-accent hover:text-accent-foreground cursor-pointer"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(place.label, place);
                  setFocused(false);
                }}
              >
                <MapPin
                  size={14}
                  strokeWidth={1.5}
                  absoluteStrokeWidth
                  className="mt-0.5 shrink-0 text-muted-foreground"
                />
                <span className="line-clamp-2">{place.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface TripPlannerFormProps {
  isLoading: boolean;
  onSubmit: (request: RoutePlanRequest) => void;
}

export function TripPlannerForm({ isLoading, onSubmit }: TripPlannerFormProps) {
  const [originText, setOriginText] = useState("Chicago, IL");
  const [originCoords, setOriginCoords] = useState<{ lat: number; lon: number } | null>({
    lat: 41.8781,
    lon: -87.6298,
  });

  const [destText, setDestText] = useState("Denver, CO");
  const [destCoords, setDestCoords] = useState<{ lat: number; lon: number } | null>({
    lat: 39.7392,
    lon: -104.9903,
  });

  const [departureLocal, setDepartureLocal] = useState(defaultDepartureLocal);
  const [loadWeight, setLoadWeight] = useState(42000);
  const [intervalMiles, setIntervalMiles] = useState<SamplingInterval>(25);

  const handleSwap = () => {
    setOriginText(destText);
    setDestText(originText);
    setOriginCoords(destCoords);
    setDestCoords(originCoords);
  };

  const handlePreset = (preset: (typeof PRESET_CORRIDORS)[number]) => {
    setOriginText(preset.origin.label);
    setOriginCoords({ lat: preset.origin.lat, lon: preset.origin.lon });
    setDestText(preset.destination.label);
    setDestCoords({ lat: preset.destination.lat, lon: preset.destination.lon });
    setLoadWeight(preset.loadWeight);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isoDeparture = new Date(departureLocal).toISOString();
    onSubmit({
      origin: originText.trim(),
      destination: destText.trim(),
      departure_time: isoDeparture,
      load_weight_lbs: loadWeight,
      sampling_interval_miles: intervalMiles,
      origin_lat: originCoords?.lat ?? null,
      origin_lon: originCoords?.lon ?? null,
      destination_lat: destCoords?.lat ?? null,
      destination_lon: destCoords?.lon ?? null,
    });
  };

  const loadRuleMeta =
    loadWeight > 40000
      ? {
          tone: "bg-red-50/80 border-red-200/80 text-red-900 dark:bg-red-950/50 dark:border-red-900/70 dark:text-red-200",
          text: "Heavy Load (>40k lb): 35–44 mph wind → Severe; 45–54 mph → No Travel",
        }
      : loadWeight > 30000
        ? {
            tone: "bg-amber-50/80 border-amber-200/80 text-amber-950 dark:bg-amber-950/50 dark:border-amber-900/70 dark:text-amber-200",
            text: "Medium-Heavy (>30k lb): 45–54 mph wind → No Travel",
          }
        : {
            tone: "bg-muted border-border text-muted-foreground",
            text: "Standard Load (≤30k lb): Base wind thresholds apply (≥55 mph → No Travel)",
          };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-muted-foreground">Quick corridors</span>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_CORRIDORS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handlePreset(preset)}
              className="rounded-md border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors duration-150 hover:border-primary/35 hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <LocationField
          id="origin-input"
          label="Origin"
          placeholder="e.g., Chicago, IL"
          value={originText}
          icon={
            <Navigation
              size={14}
              strokeWidth={2}
              absoluteStrokeWidth
              className="text-emerald-600"
            />
          }
          onChange={(text, place) => {
            setOriginText(text);
            setOriginCoords(place ? { lat: place.lat, lon: place.lon } : null);
          }}
        />

        <div className="flex justify-end -my-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSwap}
            className="h-6 px-2 text-[11px] text-muted-foreground"
            aria-label="Swap origin and destination"
          >
            <ArrowUpDown size={12} strokeWidth={1.75} absoluteStrokeWidth />
            Swap
          </Button>
        </div>

        <LocationField
          id="destination-input"
          label="Destination"
          placeholder="e.g., Denver, CO"
          value={destText}
          icon={
            <MapPin size={14} strokeWidth={2} absoluteStrokeWidth className="text-red-600" />
          }
          onChange={(text, place) => {
            setDestText(text);
            setDestCoords(place ? { lat: place.lat, lon: place.lon } : null);
          }}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="departure-input" className="flex items-center gap-1.5">
          <CalendarClock
            size={14}
            strokeWidth={1.75}
            absoluteStrokeWidth
            className="text-muted-foreground"
          />
          Departure Date &amp; Time
        </Label>
        <Input
          id="departure-input"
          type="datetime-local"
          value={departureLocal}
          onChange={(e) => setDepartureLocal(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="load-weight-input" className="flex items-center gap-1.5">
            <Scale
              size={14}
              strokeWidth={1.75}
              absoluteStrokeWidth
              className="text-muted-foreground"
            />
            Load Weight (lbs)
          </Label>
          <span className="text-xs font-semibold tabular-nums text-primary">
            {loadWeight.toLocaleString()} lb
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <input
            aria-label="Load weight slider"
            aria-valuetext={`${loadWeight.toLocaleString()} pounds`}
            type="range"
            min={0}
            max={80000}
            step={1000}
            value={Math.min(80000, loadWeight)}
            onChange={(e) => setLoadWeight(Number(e.target.value))}
            className="h-2 flex-1 cursor-pointer accent-primary"
          />
          <Input
            id="load-weight-input"
            type="number"
            min={0}
            max={200000}
            step={500}
            value={loadWeight}
            onChange={(e) => setLoadWeight(Math.max(0, Number(e.target.value) || 0))}
            className="w-24 text-right tabular-nums"
          />
        </div>
        <p
          className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug transition-colors duration-150 ${loadRuleMeta.tone}`}
        >
          {loadRuleMeta.text}
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>Weather Sampling Interval</Label>
        {/* Concentric segmented control: outer 10px - 4px pad = 6px inner */}
        <div
          className="grid grid-cols-3 gap-1 rounded-[10px] border border-border bg-muted p-1"
          role="radiogroup"
          aria-label="Weather sampling interval"
        >
          {SAMPLING_INTERVALS.map((interval) => {
            const active = intervalMiles === interval;
            return (
              <button
                key={interval}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setIntervalMiles(interval)}
                className={`rounded-[6px] px-2 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                  active
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Every {interval} mi
              </button>
            );
          })}
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? (
          <>
            <Loader2 size={16} strokeWidth={2} absoluteStrokeWidth className="animate-spin" />
            Analyzing 3 Routes &amp; Weather…
          </>
        ) : (
          <>
            <Search size={16} strokeWidth={2} absoluteStrokeWidth />
            Analyze Safest Routes
          </>
        )}
      </Button>
    </form>
  );
}
