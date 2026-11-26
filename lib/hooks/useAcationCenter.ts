 
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionCenterDataService, ActionCenterMyRequestService, CandidateRaiseRequestService } from "../services/action-center";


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
