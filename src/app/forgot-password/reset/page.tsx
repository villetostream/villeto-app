"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { VilletoLogo } from "@/components/ui/villeto-logo";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";
import { passwordSchema } from "@/lib/validation/common";
import { recoveryFeedback } from "@/features/auth/password-recovery";
import { toast } from "sonner";

const inputClass =
  "h-[56px] rounded-[10px] border-black/[0.1] bg-white pl-12 pr-4 text-[14px] shadow-[0_4px_16px_rgba(14,28,23,0.04)] placeholder:text-[#98a09c] focus-visible:border-[#0ea894] focus-visible:ring-[#0ea894]/15";

const passwordInputClass =
  "h-[56px] rounded-[10px] border-black/[0.1] bg-white px-4 pr-12 text-[14px] shadow-[0_4px_16px_rgba(14,28,23,0.04)] placeholder:text-[#98a09c] focus-visible:border-[#0ea894] focus-visible:ring-[#0ea894]/15";

function getPasswordStrength(password: string): number {
  let score = 0;
  if (password.length >= 8 && password.length <= 100) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;
  return score;
}

function ValidationBadge({ label, met }: { label: string; met: boolean }) {
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
        met
          ? "bg-[#e7f6f2] text-[#087f70]"
          : "border border-black/[0.1] bg-white text-[#98a09c]"
      }`}
    >
      {label}
    </span>
  );
}

export default function ResetPassword() {
  const params = useSearchParams();
  const router = useRouter();
  const api = useAxios();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [grantExpiresAt, setGrantExpiresAt] = useState(0);
  const [retryAt, setRetryAt] = useState(() => Date.now() + 60_000);
  const [now, setNow] = useState(Date.now);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const verified = grantExpiresAt > now;
  const blockedSeconds = Math.max(0, Math.ceil((blockedUntil - now) / 1000));
  const retrySeconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const grantRemainingSeconds = Math.max(
    0,
    Math.ceil((grantExpiresAt - now) / 1000),
  );

  const hasMinLength = password.length >= 8 && password.length <= 100;
  const hasNumber = /[0-9]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasSpecialChar = /[^a-zA-Z0-9]/.test(password);
  const passwordsMatch = password === confirmation && password.length > 0;
  const strength = getPasswordStrength(password);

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
    <div className="flex h-full flex-col bg-white overflow-hidden">
      {/* Fixed Header */}
      <header className="shrink-0 flex items-center justify-between px-6 py-5 sm:px-10 sm:py-7 xl:px-14">
        <Link href="/" aria-label="Villeto home">
          <VilletoLogo />
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#f5f7f6] px-3 py-1.5 text-[10px] font-semibold text-[#303834] hover:bg-[#eaedeb] transition-colors"
          >
            <ArrowLeft className="size-3" /> Back to login
          </Link>
        </div>
      </header>

      {/* Scrollable Main Content */}
      <div className="flex-1 overflow-y-auto">
        <section
          aria-label="Password recovery"
          className="mx-auto w-full max-w-[560px] px-6 pb-10 pt-2 sm:px-10 sm:pt-4"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-[#e7f6f2] px-3 py-1.5 text-[11px] font-semibold text-[#087f70]">
            {verified ? (
              <ShieldCheck className="size-3.5" />
            ) : (
              <Lock className="size-3.5" />
            )}
            Password recovery
          </span>

          <h1 className="mt-6 text-[clamp(2.1rem,4vw,3rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-[#0b100e]">
            {verified ? "Create new password" : "Verify recovery code"}
          </h1>
          <p className="mt-4 max-w-[44ch] text-[14px] leading-6 text-[#66706b] sm:text-[15px]">
            {verified
              ? "Your code is verified. Enter and confirm your new password."
              : "Enter the six-digit code from your recovery email."}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="space-y-2.5">
              <Label
                htmlFor="recovery-email"
                className="text-[13px] font-semibold !normal-case text-[#202723]"
              >
                Email address
              </Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#84908a]"
                  strokeWidth={1.7}
                />
                <Input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@company.com"
                  value={email}
                  disabled={pending || verified}
                  onChange={(event) => setEmail(event.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {verified ? (
              <>
                <div className="flex items-center gap-2 rounded-[10px] border border-[#c8ece4] bg-[#f0faf8] px-3.5 py-2.5 text-[12px] font-medium text-[#087f70]">
                  <Clock className="size-4 shrink-0" />
                  <span>
                    Password setup expires in {grantRemainingSeconds} seconds.
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="new-password"
                      className="text-[13px] font-semibold !normal-case text-[#202723]"
                    >
                      New password
                    </Label>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-[#98a09c] mr-1">
                        Security
                      </span>
                      {[1, 2, 3].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1.5 w-6 rounded-full transition-colors ${
                            strength >= seg + 1
                              ? strength === 4
                                ? "bg-[#0ea894]"
                                : strength === 3
                                  ? "bg-amber-400"
                                  : "bg-red-400"
                              : "bg-black/[0.08]"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      placeholder="••••••••"
                      value={password}
                      disabled={pending}
                      onChange={(event) => setPassword(event.target.value)}
                      className={passwordInputClass}
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#84908a] hover:text-[#303834] transition-colors"
                    >
                      {showPassword ? (
                        <Eye className="size-[18px]" strokeWidth={1.7} />
                      ) : (
                        <EyeOff className="size-[18px]" strokeWidth={1.7} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label
                    htmlFor="confirm-password"
                    className="text-[13px] font-semibold !normal-case text-[#202723]"
                  >
                    Confirm password
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirm-password"
                      type={showConfirmation ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      placeholder="••••••••"
                      value={confirmation}
                      disabled={pending}
                      onChange={(event) => setConfirmation(event.target.value)}
                      className={`${passwordInputClass} ${
                        confirmation && !passwordsMatch
                          ? "border-red-400 focus-visible:border-red-500 focus-visible:ring-red-400/15"
                          : ""
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={
                        showConfirmation
                          ? "Hide confirm password"
                          : "Show confirm password"
                      }
                      onClick={() => setShowConfirmation((prev) => !prev)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#84908a] hover:text-[#303834] transition-colors"
                    >
                      {showConfirmation ? (
                        <Eye className="size-[18px]" strokeWidth={1.7} />
                      ) : (
                        <EyeOff className="size-[18px]" strokeWidth={1.7} />
                      )}
                    </button>
                  </div>
                  {confirmation && !passwordsMatch && (
                    <p className="text-[11px] font-medium text-red-500">
                      Passwords do not match
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <ValidationBadge label="8+ characters" met={hasMinLength} />
                    <ValidationBadge label="Number" met={hasNumber} />
                    <ValidationBadge label="Uppercase Letter" met={hasUpper} />
                    <ValidationBadge label="Lowercase Letter" met={hasLower} />
                    <ValidationBadge
                      label="Special Character"
                      met={hasSpecialChar}
                    />
                  </div>
                  <p className="text-[12px] text-[#66706b]">
                    Use at least eight characters with uppercase and lowercase
                    letters, a number, and a symbol.
                  </p>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <Label
                  htmlFor="recovery-code"
                  className="text-[13px] font-semibold !normal-case text-[#202723]"
                >
                  Recovery code
                </Label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#84908a]"
                    strokeWidth={1.7}
                  />
                  <Input
                    id="recovery-code"
                    type="password"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    value={code}
                    disabled={pending}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    className={`${inputClass} tracking-[0.2em]`}
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-800"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              disabled={pending || blockedSeconds > 0}
              className="h-[54px] w-full rounded-[10px] bg-[#0ea894] text-[14px] font-semibold text-white shadow-[0_12px_26px_-14px_rgba(14,168,148,0.8)] hover:translate-y-[-1px] hover:bg-[#0c9785] disabled:translate-y-0 transition-all"
            >
              {pending ? (
                <>
                  Please wait…
                  <Loader2 className="ml-2 size-4 animate-spin" />
                </>
              ) : blockedSeconds > 0 ? (
                "Try again in " + blockedSeconds + "s"
              ) : verified ? (
                "Reset password"
              ) : (
                "Verify code"
              )}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between text-[12px] text-[#68726d]">
            <span>Didn&apos;t receive a code?</span>
            <Button
              type="button"
              variant="ghost"
              disabled={pending || retrySeconds > 0 || !email.trim()}
              onClick={resend}
              className="h-auto px-2 py-1 text-[12px] font-semibold text-[#087f70] hover:bg-[#e7f6f2]/60 hover:text-[#065f55] disabled:text-[#98a09c]"
            >
              {retrySeconds > 0
                ? "Request another code in " + retrySeconds + "s"
                : "Send a new code"}
            </Button>
          </div>
        </section>
      </div>

      {/* Fixed Footer */}
      <footer className="shrink-0 bg-white border-t border-black/[0.04] px-20 py-4 text-center text-[9px] leading-4 text-[#9aa29e] sm:px-10 sm:text-left sm:text-[10px] xl:px-14">
        Having trouble? Contact support at support@villeto.com.
      </footer>
    </div>
  );
}
