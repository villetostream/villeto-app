import { type UseMutationResult, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useOnboardingStore } from "@/stores/useVilletoStore";


interface Response {
    data: {
        [key: string]: string | number | boolean;
    };
    error: {
        error: string;
        message?: string;
        success: boolean;
    };
    message: string;
    status: number;
    statusCode: number;
    statusText: string;
}


export type LeaderShipPayload = {
    isUserAnOwner: boolean;
    selfOwnershipPercentage?: number;
    businessOwners: {
        userId?: string;
        firstName: string;
        lastName: string;
        email: string;
        phone?: string | null;
        ownershipPercentage: number;
    }[];
};


export const useUpdateOnboardingLeadersApi = (): UseMutationResult<Response, Error, LeaderShipPayload> => {
    const axiosInstance = useAxios();
    const queryClient = useQueryClient();

    return useMutation<Response, Error, LeaderShipPayload>({
        retry: false,
        onSuccess: () => {
            const { onboardingId } = useOnboardingStore.getState();
            if (onboardingId) {
                void queryClient.invalidateQueries({
                    queryKey: workspaceQueryKey(QUERY_KEYS.onboarding.details(onboardingId)),
                });
            }
        },
        mutationFn: async (payload: LeaderShipPayload) => {
            const { onboardingId } = useOnboardingStore.getState();
            const res = await axiosInstance.patch(API_KEYS.ONBOARDING.ONBOARDING_LEADERS(onboardingId), payload);
            return res.data;
        },
    });
};
