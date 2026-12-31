import type { HealthStatus } from "@repo/shared";
import { Activity, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface HealthStatusCardProps {
  data?: HealthStatus;
  isLoading: boolean;
  isError: boolean;
  onRefresh: () => void;
}

/**
 * Pure presentational component displaying live backend API & DB health.
 */
export function HealthStatusCard({
  data,
  isLoading,
  isError,
  onRefresh,
}: HealthStatusCardProps) {
  const isHealthy = data?.status === "healthy";

  return (
    <div className="surface-card flex items-center justify-between gap-2.5 rounded-lg bg-card px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <Activity
          size={14}
          strokeWidth={2}
          absoluteStrokeWidth
          className="text-muted-foreground"
        />
        <span className="text-xs font-medium text-foreground">API</span>
        {isLoading ? (
          <Badge variant="secondary">Checking…</Badge>
        ) : isError ? (
          <Badge variant="destructive">Offline</Badge>
        ) : (
          <Badge variant={isHealthy ? "success" : "warning"} className="gap-1.5">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                isHealthy ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
              }`}
            />
            {isHealthy ? "Healthy" : "Degraded"}
          </Badge>
        )}
        {data && (
          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            DB: {data.database}
          </span>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6 rounded-md"
        onClick={onRefresh}
        aria-label="Refresh API health"
      >
        <RefreshCw
          size={13}
          strokeWidth={1.75}
          absoluteStrokeWidth
          className={isLoading ? "animate-spin" : ""}
        />
      </Button>
    </div>
  );
}
