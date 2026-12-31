import { RISK_METADATA, type RiskLevel } from "@repo/shared";

import { Badge, type BadgeProps } from "@/components/ui/badge";

const RISK_TO_VARIANT: Record<RiskLevel, BadgeProps["variant"]> = {
  low: "success",
  moderate: "warning",
  high: "high",
  severe: "severe",
  no_travel: "noTravel",
};

export interface RiskBadgeProps {
  level: RiskLevel;
  className?: string;
}

export function RiskBadge({ level, className }: RiskBadgeProps) {
  return (
    <Badge variant={RISK_TO_VARIANT[level]} className={className}>
      <span
        className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: RISK_METADATA[level].color }}
      />
      {RISK_METADATA[level].label}
    </Badge>
  );
}
