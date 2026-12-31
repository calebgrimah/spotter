import { HealthStatusSchema, type HealthStatus } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/api/client";

export function useHealthCheck() {
  return useQuery<HealthStatus>({
    queryKey: ["health"],
    queryFn: async () => {
      const data = await apiClient.getHealth();
      return HealthStatusSchema.parse(data);
    },
    refetchInterval: 60_000,
    retry: 1,
  });
}
