import { describe, it, expect } from "vitest";
import { AxiosError } from "axios";
import { recoveryFeedback } from "./password-recovery";

describe("password recovery feedback", () => {
  it("uses server retry timing from the error envelope", () => {
    const error = new AxiosError("limited", undefined, undefined, undefined, {
      status: 429,
      headers: { "retry-after": "42" },
      statusText: "Too Many Requests",
      config: {} as never,
      data: {
        status: 429,
        data: {
          code: "RECOVERY_RATE_LIMIT",
          message: "Please wait.",
          retryAfterSeconds: 42,
        },
      },
    });
    expect(recoveryFeedback(error)).toEqual({
      retryAfterSeconds: 42,
      verificationRequired: false,
      message: "Please wait.",
    });
  });
  it("recognizes an expired grant and gives actionable guidance for an uncertain request", () => {
    const error = new AxiosError("expired", undefined, undefined, undefined, {
      status: 400,
      headers: {},
      statusText: "Bad Request",
      config: {} as never,
      data: {
        data: {
          code: "RESET_VERIFICATION_REQUIRED",
          message: "Verify a fresh recovery code.",
        },
      },
    });
    expect(recoveryFeedback(error).verificationRequired).toBe(true);
    expect(recoveryFeedback(new Error("network")).message).toContain(
      "try signing in",
    );
  });
});
