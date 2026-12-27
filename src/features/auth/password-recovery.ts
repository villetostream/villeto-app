import axios from "axios";

export function recoveryFeedback(error: unknown) {
  const response = axios.isAxiosError(error) ? error.response : undefined;
  const payload = response?.data;
  const details = payload?.data ?? payload;
  const retry = Number(
    response?.headers?.["retry-after"] ?? details?.retryAfterSeconds,
  );
  return {
    retryAfterSeconds:
      Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : 0,
    verificationRequired: details?.code === "RESET_VERIFICATION_REQUIRED",
    message:
      typeof details?.message === "string"
        ? details.message
        : response
          ? "Password recovery could not be completed. Please try again."
          : "The request could not be confirmed. Check your connection. If you submitted a new password, try signing in with it.",
  };
}
