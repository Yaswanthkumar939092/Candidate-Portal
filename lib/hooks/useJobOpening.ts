 
import { useCallback } from "react";
import { keepPreviousData, QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SubmitApplicationPayload,
  SubmitApplicationResponse,
  ListOpeningsResponse,
  OpenJobFilterOptions,
  OpenJobFilters,
} from "../../types/job";
import {
  JobOpeningService,
  draftJobApplicantService,
  jobApplicationService,
} from "../services/jobOpeningService";

export const useJobOpening = ({
  page,
  limit,
  searchTerm,
  email,
  enabled,
  campusInvite,
  filters,
}: {
  page: number;
  limit: number;
  searchTerm?: string;
  email?: string;
  enabled?: boolean;
  campusInvite?: string | null;
  filters?: OpenJobFilters;
}) => {
  return useQuery<ListOpeningsResponse>({
    queryKey: ["job-opening", page, limit, searchTerm, email, campusInvite, filters ?? null],
    queryFn: async (): Promise<ListOpeningsResponse> => {
      if (campusInvite) {
        const response = await JobOpeningService.getCampusInviteOpenings(campusInvite, email);
        const openings = (response?.data?.openings || response?.openings || []).map((o: any) => ({
          ...o,
          name: o.name || o.job_opening,
        }));
        return {
          columns: [],
          search_filters: [],
          openings,
          pagination: {
            total: openings.length,
            page: 1,
            limit: openings.length || 10,
            total_pages: 1,
            has_more: false,
          },
        };
      }
      return JobOpeningService.getJobOpening(page, limit, searchTerm, email, filters);
    },
    enabled: enabled ?? true,
  });
};

/**
 * The logged-in Open Jobs list read one server page at a time as the candidate scrolls
 * (docs/spec/features/open-jobs-resume-match.md#rm-15). The key starts with "job-opening", so
 * whatever invalidates the paged list (saving a job, applying) refreshes this one too. A new
 * search or filter is a new key, so it starts again from page 1.
 */
export const useInfiniteJobOpenings = ({
  limit,
  searchTerm,
  email,
  enabled,
  filters,
}: {
  limit: number;
  searchTerm?: string;
  email?: string;
  enabled?: boolean;
  filters?: OpenJobFilters;
}) =>
  useInfiniteQuery({
    queryKey: ["job-opening", "infinite", limit, searchTerm, email, filters ?? null],
    queryFn: ({ pageParam }): Promise<ListOpeningsResponse> =>
      JobOpeningService.getJobOpening(pageParam, limit, searchTerm, email, filters),
    initialPageParam: 1,
    getNextPageParam: (last) => (last?.pagination?.has_more ? (last.pagination.page || 0) + 1 : undefined),
    enabled: enabled ?? true,
  });

/**
 * Choices for the Open Jobs Location and Role / Skills filters. The States depend on the chosen
 * country and the Cities on the chosen state, so both are part of the key (PWHR-3057). While the
 * choices for a new key load, the previous ones stay on screen so the filter bar never disappears.
 */
export const useOpenJobFilters = ({
  country,
  state,
  enabled,
}: {
  country?: string;
  state?: string;
  enabled?: boolean;
}) => {
  return useQuery<OpenJobFilterOptions>({
    queryKey: ["open-job-filters", country ?? "", state ?? ""],
    queryFn: () => JobOpeningService.getOpenJobFilters(country, state),
    enabled: enabled ?? true,
    placeholderData: keepPreviousData,
    retry: false,
  });
};

/** Cache key of the candidate's Draft Applications. Home (alert) and My Jobs read it. */
export const DRAFTS_QUERY_KEY = ["all-drafts"] as const;

/**
 * Makes the drafts lists read again after a draft was submitted, saved or discarded (OPS-1112).
 *
 * - A list nobody is showing (Home while the candidate is on the apply page or My Jobs) is removed from
 *   the cache. `invalidateQueries` alone would leave the old list there, refetch nothing, and Home would
 *   draw it on first paint until the reply came back. With no cached list the alert shows nothing while
 *   it loads.
 * - A list on screen (My Jobs) stays visible and is read again in the background.
 */
export const refreshDraftsCache = (queryClient: QueryClient) => {
  queryClient.removeQueries({ queryKey: DRAFTS_QUERY_KEY, type: "inactive" });
  return queryClient.invalidateQueries({ queryKey: DRAFTS_QUERY_KEY });
};

export const useRefreshDrafts = () => {
  const queryClient = useQueryClient();
  return useCallback(() => refreshDraftsCache(queryClient), [queryClient]);
};

/**
 * Whether the signed-in candidate may apply (JAF-8). A failed call means "may apply": the server
 * still refuses at submit, with the reason, so a network blip never blocks the form.
 */
export const useApplyEligibility = (enabled: boolean) => {
  return useQuery({
    queryKey: ["apply-eligibility"],
    queryFn: jobApplicationService.getApplyEligibility,
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
};

export const useCreateJobApplicant = () => {
  const queryClient = useQueryClient();
  return useMutation<SubmitApplicationResponse, Error, SubmitApplicationPayload>({
    mutationFn: jobApplicationService.submitApplication,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-opening"] });
      refreshDraftsCache(queryClient);
    },
    onError: (error: Error) => console.error("❌ Error creating applicant:", error),
  });
};

export const useGetAllDrafts = (email: string) => {
  return useQuery<any>({
    queryKey: [...DRAFTS_QUERY_KEY, email],
    queryFn: () => draftJobApplicantService.getAllDrafts(email),
    enabled: !!email,
    retry: false,
  });
};

export const useDeleteDraftJobApplicant = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: draftJobApplicantService.deleteDraftJobApplicant,
    onSuccess: (data) => {
      refreshDraftsCache(queryClient);
      console.log("✅ Draft Deleted:", data);
    },
    onError: (error: any) => console.error("❌ Error deleting draft:", error),
  });
};

export function useJobApplicationForm(job_opening?: string, form_name?: string, isCampus?: boolean, email?: string, campusInvite?: string) {
  return useQuery({
    queryKey: ["job-application-form", job_opening, form_name, isCampus, email, campusInvite],
    queryFn: async () => {
      const data = await jobApplicationService.getJobApplicationForm(job_opening, isCampus, email, campusInvite);
      return data ?? { fields: [] };
    },
  });
}
