import { useMutation, useQuery } from "@tanstack/react-query";
import { resumeMatchService } from "../services/resumeMatch";

/** Whether Open Jobs offers the resume drop (Recruitment Settings > Resume Job Match). */
export function useResumeMatchConfig() {
  return useQuery({
    queryKey: ["resume-match-config"],
    queryFn: resumeMatchService.getConfig,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useMatchResume() {
  return useMutation({
    mutationKey: ["resume-match"],
    mutationFn: (file: File) => resumeMatchService.match(file),
  });
}
