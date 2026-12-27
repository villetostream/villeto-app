"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";
import { passwordSchema } from "@/lib/validation/common";
import { recoveryFeedback } from "@/features/auth/password-recovery";
import { toast } from "sonner";

export default function ResetPassword() {
  const params = useSearchParams();
  const router = useRouter();
  const api = useAxios();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [grantExpiresAt, setGrantExpiresAt] = useState(0);
  const [retryAt, setRetryAt] = useState(() => Date.now() + 60_000);
  const [now, setNow] = useState(Date.now);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const verified = grantExpiresAt > now;
  const blockedSeconds = Math.max(0, Math.ceil((blockedUntil - now) / 1000));
  const retrySeconds = Math.max(0, Math.ceil((retryAt - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (grantExpiresAt && !verified) {
      setGrantExpiresAt(0);
      setPassword("");
      setConfirmation("");
      setError("Password setup expired. Request a new recovery code.");
    }
  }, [grantExpiresAt, verified]);

  const handleError = (failure: unknown, blockSubmit = true) => {
    const feedback = recoveryFeedback(failure);
    setError(feedback.message);
    if (feedback.retryAfterSeconds) {
      setRetryAt(Date.now() + feedback.retryAfterSeconds * 1000);
      if (blockSubmit)
        setBlockedUntil(Date.now() + feedback.retryAfterSeconds * 1000);
    }
    if (feedback.verificationRequired) {
      setGrantExpiresAt(0);
      setCode("");
      setPassword("");
      setConfirmation("");
    }
  };

  const resend = async () => {
    if (pending || retrySeconds || !email.trim()) return;
    setPending(true);
    setError("");
    try {
      const response = await api.post(
        API_KEYS.AUTH.PASSWORD_RESET_INITIATE,
        { email: email.trim().toLowerCase() },
        { _skipErrorToast: true },
      );
      setRetryAt(
        Date.now() + (response.data?.data?.retryAfterSeconds ?? 60) * 1000,
      );
      setGrantExpiresAt(0);
      setCode("");
      setPassword("");
      setConfirmation("");
      toast.success(
        "If the account is eligible, a recovery code will arrive by email.",
      );
    } catch (failure) {
      handleError(failure, false);
    } finally {
      setPending(false);
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || blockedSeconds > 0) return;
    setError("");
    if (!verified && !/^\d{6}$/.test(code)) {
      setError("Enter the six-digit recovery code.");
      return;
    }
    if (
      verified &&
      (!passwordSchema.safeParse(password).success || password !== confirmation)
    ) {
      setError("Use a strong password and enter the same password twice.");
      return;
    }
    setPending(true);
    try {
      if (!verified) {
        const response = await api.post(
          API_KEYS.AUTH.PASSWORD_RESET_VERIFY,
          { email: email.trim().toLowerCase(), token: code },
          { _skipErrorToast: true },
        );
        setCode("");
        const expires = Date.now() + response.data.data.expiresInSeconds * 1000;
        setNow(Date.now());
        setGrantExpiresAt(expires);
      } else {
        await api.patch(
          API_KEYS.AUTH.PASSWORD_RESET_COMPLETE,
          {
            email: email.trim().toLowerCase(),
            newPassword: password,
            confirmPassword: confirmation,
          },
          { _skipErrorToast: true },
        );
        setPassword("");
        setConfirmation("");
        setGrantExpiresAt(0);
        toast.success("Password reset. Sign in with your new password.");
        router.replace("/login");
      }
    } catch (failure) {
      handleError(failure);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col bg-white">
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <Link href="/" aria-label="Villeto home">
          <Image src="/images/logo.png" alt="Villeto" width={118} height={36} />
        </Link>
        <Link href="/login" className="text-sm text-[#087f70]">
          Back to login
        </Link>
      </header>
      <section
        aria-label="Password recovery"
        className="mx-auto w-full max-w-[560px] px-6 pb-10 pt-8 sm:px-10"
      >
        <h1 className="text-3xl font-semibold tracking-tight text-[#0b100e]">
          {verified ? "Create new password" : "Verify recovery code"}
        </h1>
        <p className="mb-8 mt-4 text-sm leading-6 text-[#66706b]">
          {verified
            ? "Your code is verified. Enter and confirm your new password."
            : "Enter the six-digit code from your recovery email."}
        </p>
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="recovery-email">Email address</Label>
            <Input
              id="recovery-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              disabled={pending || verified}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {verified ? (
            <>
              <p className="text-sm text-[#66706b]">
                Password setup expires in{" "}
                {Math.max(0, Math.ceil((grantExpiresAt - now) / 1000))} seconds.
              </p>
              <div className="space-y-2">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  disabled={pending}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmation}
                  disabled={pending}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
              </div>
              <p className="text-sm text-[#66706b]">
                Use at least eight characters with uppercase and lowercase
                letters, a number, and a symbol.
              </p>
            </>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="recovery-code">Recovery code</Label>
              <Input
                id="recovery-code"
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                disabled={pending}
                onChange={(event) => setCode(event.target.value)}
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={pending || blockedSeconds > 0}
            className="w-full bg-[#087f70] text-white hover:bg-[#066b5f]"
          >
            {pending
              ? "Please wait…"
              : blockedSeconds > 0
                ? "Try again in " + blockedSeconds + "s"
                : verified
                  ? "Reset password"
                  : "Verify code"}
          </Button>
        </form>
        <Button
          type="button"
          variant="ghost"
          disabled={pending || retrySeconds > 0 || !email.trim()}
          onClick={resend}
          className="mt-4 w-full"
        >
          {retrySeconds > 0
            ? "Request another code in " + retrySeconds + "s"
            : "Send a new code"}
        </Button>
      </section>
    </div>
  );
}
