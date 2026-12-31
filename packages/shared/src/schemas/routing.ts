import { z } from "zod";

export const RiskLevelSchema = z.enum(["low", "moderate", "high", "severe", "no_travel"]);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const SamplingIntervalSchema = z.union([z.literal(10), z.literal(25), z.literal(50)]);
export type SamplingInterval = z.infer<typeof SamplingIntervalSchema>;

export const GeocodePlaceSchema = z.object({
  label: z.string(),
  lat: z.number(),
  lon: z.number(),
});
export type GeocodePlace = z.infer<typeof GeocodePlaceSchema>;

export const GeocodeResponseSchema = z.object({
  results: z.array(GeocodePlaceSchema),
});
export type GeocodeResponse = z.infer<typeof GeocodeResponseSchema>;

export const RoutePlanRequestSchema = z.object({
  origin: z.string().min(2, "Origin is required"),
  destination: z.string().min(2, "Destination is required"),
  departure_time: z.string().min(1, "Departure time is required"),
  load_weight_lbs: z.number().int().min(0).max(200_000),
  sampling_interval_miles: SamplingIntervalSchema,
  origin_lat: z.number().min(-90).max(90).nullable().optional(),
  origin_lon: z.number().min(-180).max(180).nullable().optional(),
  destination_lat: z.number().min(-90).max(90).nullable().optional(),
  destination_lon: z.number().min(-180).max(180).nullable().optional(),
});
export type RoutePlanRequest = z.infer<typeof RoutePlanRequestSchema>;

export const CheckpointWeatherSchema = z.object({
  wind_mph: z.number(),
  rain_in_hr: z.number(),
  snow_in_hr: z.number(),
  temperature_f: z.number().nullable(),
  weather_code: z.number().int().nullable(),
});
export type CheckpointWeather = z.infer<typeof CheckpointWeatherSchema>;

export const CheckpointRiskSchema = z.object({
  overall: RiskLevelSchema,
  overall_label: z.string(),
  score: z.number().int().min(0).max(4),
  wind: RiskLevelSchema,
  rain: RiskLevelSchema,
  snow: RiskLevelSchema,
  load_rule_applied: z.string().nullable(),
  reasons: z.array(z.string()),
});
export type CheckpointRisk = z.infer<typeof CheckpointRiskSchema>;

export const CheckpointSchema = z.object({
  index: z.number().int(),
  lat: z.number(),
  lon: z.number(),
  distance_from_origin_miles: z.number(),
  segment_miles: z.number(),
  eta: z.string(),
  weather: CheckpointWeatherSchema,
  risk: CheckpointRiskSchema,
});
export type Checkpoint = z.infer<typeof CheckpointSchema>;

export const RouteSummarySchema = z.object({
  total_distance_miles: z.number(),
  duration_seconds: z.number(),
  no_travel_miles: z.number(),
  severe_miles: z.number(),
  high_miles: z.number(),
  moderate_miles: z.number(),
  low_miles: z.number(),
  average_risk_score: z.number(),
  max_risk_level: RiskLevelSchema,
});
export type RouteSummary = z.infer<typeof RouteSummarySchema>;

export const RouteGeometrySchema = z.object({
  type: z.literal("LineString"),
  coordinates: z.array(z.tuple([z.number(), z.number()])),
});
export type RouteGeometry = z.infer<typeof RouteGeometrySchema>;

export const RouteOptionSchema = z.object({
  route_id: z.string(),
  rank: z.number().int(),
  is_recommended: z.boolean(),
  name: z.string(),
  eta: z.string(),
  summary: RouteSummarySchema,
  geometry: RouteGeometrySchema,
  checkpoints: z.array(CheckpointSchema),
});
export type RouteOption = z.infer<typeof RouteOptionSchema>;

export const HeatmapPointSchema = z.object({
  lat: z.number(),
  lon: z.number(),
});
export type HeatmapPoint = z.infer<typeof HeatmapPointSchema>;

export const HeatmapCellSchema = z.object({
  risk_level: RiskLevelSchema,
  risk_score: z.number().int().min(0).max(4),
  wind_mph: z.number(),
  rain_in_hr: z.number(),
  snow_in_hr: z.number(),
});
export type HeatmapCell = z.infer<typeof HeatmapCellSchema>;

export const HeatmapFrameSchema = z.object({
  hour_offset: z.number().int(),
  timestamp: z.string(),
  cells: z.array(HeatmapCellSchema),
});
export type HeatmapFrame = z.infer<typeof HeatmapFrameSchema>;

export const WeatherHeatmapSchema = z.object({
  points: z.array(HeatmapPointSchema),
  frames: z.array(HeatmapFrameSchema),
});
export type WeatherHeatmap = z.infer<typeof WeatherHeatmapSchema>;

export const RoutePlanResponseSchema = z.object({
  analysis_id: z.string().nullable(),
  origin: GeocodePlaceSchema,
  destination: GeocodePlaceSchema,
  departure_time: z.string(),
  load_weight_lbs: z.number().int(),
  sampling_interval_miles: SamplingIntervalSchema,
  recommended_route_id: z.string(),
  recommendation_rationale: z.string(),
  routes: z.array(RouteOptionSchema),
  heatmap: WeatherHeatmapSchema,
});
export type RoutePlanResponse = z.infer<typeof RoutePlanResponseSchema>;

export const RouteHistoryItemSchema = z.object({
  id: z.string(),
  origin_label: z.string(),
  destination_label: z.string(),
  departure_time: z.string(),
  load_weight_lbs: z.number().int(),
  sampling_interval_miles: SamplingIntervalSchema,
  recommended_route_name: z.string(),
  recommended_average_risk: z.number(),
  created_at: z.string(),
});
export type RouteHistoryItem = z.infer<typeof RouteHistoryItemSchema>;

export const RISK_METADATA: Record<
  RiskLevel,
  { label: string; color: string; bgHex: string; score: number }
> = {
  low: { label: "Low", color: "#10b981", bgHex: "#ecfdf5", score: 0 },
  moderate: { label: "Moderate", color: "#f59e0b", bgHex: "#fffbeb", score: 1 },
  high: { label: "High", color: "#f97316", bgHex: "#fff7ed", score: 2 },
  severe: { label: "Severe", color: "#ef4444", bgHex: "#fef2f2", score: 3 },
  no_travel: { label: "No Travel", color: "#991b1b", bgHex: "#450a0a", score: 4 },
};

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}
