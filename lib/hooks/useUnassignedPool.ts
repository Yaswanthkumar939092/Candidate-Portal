import { useMutation, useQuery } from "@tanstack/react-query";
import { unassignedPoolService } from "../services/unassigned-pool";

export const POOL_CONFIG_KEY = ["unassigned-pool-config"];

/** The page's switch, consent notice and limits. A failed request reads as "not available", never as on. */
export function useUnassignedPoolConfig() {
  return useQuery({
    queryKey: POOL_CONFIG_KEY,
    queryFn: unassignedPoolService.getConfig,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useSubmitPoolResume() {
  return useMutation({
    mutationFn: ({ file, consent }: { file: File; consent: boolean }) =>
      unassignedPoolService.submitResume(file, consent),
  });
}
