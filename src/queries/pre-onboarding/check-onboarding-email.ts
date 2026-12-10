import type { z } from "zod";
import { type UseMutationResult, useMutation } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";
import { emailSchema } from "@/lib/schemas/schemas";

export interface OnboardingEmailCheckResult {
  available: boolean;
  nextAction: string;
  verificationRequired?: boolean;
  message?: string;
}

type Payload = z.infer<typeof emailSchema>;

export const useCheckOnboardingEmailApi = (): UseMutationResult<
  OnboardingEmailCheckResult,
  Error,
  Payload
> => {
  const axiosInstance = useAxios();

  return useMutation<OnboardingEmailCheckResult, Error, Payload>({
    retry: false,
    mutationFn: async (payload: Payload) => {
      const res = await axiosInstance.post(
        API_KEYS.ONBOARDING.EMAIL_CHECK,
        { email: payload.email.trim() },
        { _skipErrorToast: true },
      );
      const body = res.data;
      return (
        body && typeof body === "object" && "data" in body ? body.data : body
      ) as OnboardingEmailCheckResult;
    },
  });
};
