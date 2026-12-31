import { useEffect } from "react";
import { ShieldCheck, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface RiskRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RiskRulesModal({ open, onClose }: RiskRulesModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Spotter Risk and Load Rules"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Card className="surface-floating animate-modal-enter max-h-[85vh] w-full max-w-2xl overflow-y-auto overscroll-contain bg-card">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck
              size={18}
              strokeWidth={2}
              absoluteStrokeWidth
              className="text-primary"
            />
            Spotter Weather Risk &amp; Load Rules
          </CardTitle>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onClose}
            aria-label="Close rules dialog"
          >
            <X size={16} strokeWidth={2} absoluteStrokeWidth />
          </Button>
        </CardHeader>
        <CardContent className="space-y-4 pt-4 text-xs text-foreground/90">
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left tabular-nums">
              <thead className="bg-muted text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Condition</th>
                  <th className="px-3 py-2 text-emerald-700 dark:text-emerald-400">Low</th>
                  <th className="px-3 py-2 text-amber-800 dark:text-amber-400">Moderate</th>
                  <th className="px-3 py-2 text-orange-800 dark:text-orange-400">High</th>
                  <th className="px-3 py-2 text-red-700 dark:text-red-400">Severe</th>
                  <th className="px-3 py-2 text-red-950 dark:text-red-300">No Travel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <td className="px-3 py-2 font-semibold">Wind</td>
                  <td className="px-3 py-2">&lt;25 mph</td>
                  <td className="px-3 py-2">25–34</td>
                  <td className="px-3 py-2">35–44</td>
                  <td className="px-3 py-2">45–54</td>
                  <td className="px-3 py-2 font-semibold">≥55 mph</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold">Rain</td>
                  <td className="px-3 py-2">&lt;0.10 in/hr</td>
                  <td className="px-3 py-2">0.10–0.25</td>
                  <td className="px-3 py-2">0.25–0.50</td>
                  <td className="px-3 py-2">0.50–1.00</td>
                  <td className="px-3 py-2 font-semibold">&gt;1.00</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold">Snow</td>
                  <td className="px-3 py-2">&lt;0.5 in/hr</td>
                  <td className="px-3 py-2">0.5–1.0</td>
                  <td className="px-3 py-2">1.0–2.0</td>
                  <td className="px-3 py-2">2.0–3.0</td>
                  <td className="px-3 py-2 font-semibold">&gt;3.0</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-muted/60 p-3 space-y-1.5">
              <h4 className="font-semibold text-foreground">Load Weight Rules</h4>
              <ul className="list-disc pl-4 space-y-1 text-foreground/85">
                <li>
                  <strong>≥55 mph</strong> → <strong>No Travel</strong> for any load
                </li>
                <li>
                  <strong>45–54 mph + &gt;30,000 lb</strong> → <strong>No Travel</strong>
                </li>
                <li>
                  <strong>35–44 mph + &gt;40,000 lb</strong> → <strong>Severe</strong>
                </li>
              </ul>
            </div>

            <div className="rounded-lg border border-border bg-muted/60 p-3 space-y-1.5">
              <h4 className="font-semibold text-foreground">Route Recommendation Priority</h4>
              <ol className="list-decimal pl-4 space-y-1 text-foreground/85">
                <li>Fewest Severe (and No Travel) miles</li>
                <li>Fewest High miles</li>
                <li>Lowest average risk</li>
                <li>Shortest travel time</li>
              </ol>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
