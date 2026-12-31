import {
  extractApiErrorMessage,
  type GeocodePlace,
  type RoutePlanRequest,
  type RoutePlanResponse,
} from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { apiClient } from "@/api/client";

export function useRoutePlanner() {
  return useMutation<RoutePlanResponse, Error, RoutePlanRequest>({
    mutationFn: (payload) => apiClient.planRoutes(payload),
    onSuccess: (data) => {
      const rec = data.routes.find((r) => r.is_recommended);
      toast.success(
        rec
          ? `3 routes analyzed — Recommended: ${rec.name}`
          : "Routes analyzed successfully",
      );
    },
    onError: (error) => {
      toast.error(extractApiErrorMessage(error));
    },
  });
}

export function useGeocodeSearch(query: string, enabled: boolean) {
  const trimmed = query.trim();
  return useQuery<GeocodePlace[]>({
    queryKey: ["geocode", trimmed],
    queryFn: () => apiClient.geocode(trimmed, 5),
    enabled: enabled && trimmed.length >= 3,
    staleTime: 5 * 60 * 1000,
  });
}
