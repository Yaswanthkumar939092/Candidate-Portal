 
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionCenterDataService, ActionCenterMyRequestService, CandidateRaiseRequestService, RaiseRequestTypeService } from "../services/action-center";
import { FALLBACK_REQUEST_TYPES, type RequestTypeOption } from "../action-center-labels";


export function useActionCenter(userEmail: string) {
  return useQuery({
    queryKey: ["action-center", userEmail],
    queryFn: async () => {
      const response = await ActionCenterDataService.getActionCenterData(userEmail);
      return response;
    },
  });
}

export const useActionCenterMyRequest = ({ page, limit, userEmail }: { page: number; limit: number; userEmail: string }) => {
  return useQuery<any>({
    queryKey: ["action-center-my-request", page, limit, userEmail],
    queryFn: () => ActionCenterMyRequestService.getActionCenterMyRequestService(page, limit),
    enabled: !!userEmail,
  });
};


export const useCandidateRaiseRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: CandidateRaiseRequestService.createCandidateRaiseRequest,

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["action-center-my-request"] });
    },
  });
};

/**
 * Request types for the Raise a Request dialog, loaded once the dialog opens and
 * cached for five minutes. If they cannot be loaded (e.g. a backend from before
 * the Candidate Request Type master), the built-in list is offered instead, so
 * the dialog never ends up with nothing to choose.
 */
export const useRaiseRequestTypes = (enabled: boolean): { types: RequestTypeOption[]; isLoading: boolean } => {
  const query = useQuery({
    queryKey: ["raise-request-types"],
    queryFn: RaiseRequestTypeService.getRequestTypes,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  if (query.isError) return { types: FALLBACK_REQUEST_TYPES, isLoading: false };
  return { types: query.data ?? [], isLoading: enabled && query.isPending };
};
