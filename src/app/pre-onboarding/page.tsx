"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { isAxiosError } from "axios";
import { AlertCircle, ArrowRight, Loader2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useCheckOnboardingEmailApi } from "@/queries/pre-onboarding/check-onboarding-email";
import { useConfirmationOnboardingApi } from "@/queries/pre-onboarding/confirm-onbarding-status";
import { useOnboardingStore } from "@/stores/useVilletoStore";
import { emailSchema } from "@/lib/schemas/schemas";
import { getApiErrorMessage } from "@/lib/types/api-error";

type EmailForm = z.infer<typeof emailSchema>;

export default function Page() {
  const router = useRouter();
  const onboarding = useOnboardingStore();
  const checkEmail = useCheckOnboardingEmailApi();
  const confirmAccount = useConfirmationOnboardingApi();
  const [emailNotice, setEmailNotice] = useState<{
    message: string;
    showSignIn: boolean;
  } | null>(null);
  const loading = checkEmail.isPending || confirmAccount.isPending;
  const form = useForm<EmailForm>({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });

  const onSubmit = async (data: EmailForm) => {
    const normalizedEmail = data.email.trim();
    const encodedEmail = encodeURIComponent(normalizedEmail);
    setEmailNotice(null);

    try {
      const result = await checkEmail.mutateAsync({ email: normalizedEmail });

      switch (result.nextAction) {
        case "continue_registration":
          onboarding.reset();
          onboarding.setContactEmail(normalizedEmail);
          onboarding.setIsExistingUser(false);
          onboarding.setStoppedAtStep(null);
          router.push(`/pre-onboarding/registration?email=${encodedEmail}`);
          return;

        case "resume_onboarding":
          onboarding.setContactEmail(normalizedEmail);
          onboarding.setIsExistingUser(true);
          try {
            const response = await confirmAccount.mutateAsync({
              email: normalizedEmail,
            });
            if (response?.data?.onboardingId) {
              onboarding.setOnboardingId(response.data.onboardingId);
              onboarding.setStoppedAtStep(response.data.step);
            }
          } catch {
            // Verification screen handles OTP entry and resending.
          }
          router.push(`/pre-onboarding/verify-otp?email=${encodedEmail}`);
          return;

        case "accept_invitation":
          router.push(`/invitation?email=${encodedEmail}`);
          return;

        case "login":
          router.push(`/login?email=${encodedEmail}`);
          return;

        default:
          if (result.available) {
            onboarding.reset();
            onboarding.setContactEmail(normalizedEmail);
            onboarding.setIsExistingUser(false);
            onboarding.setStoppedAtStep(null);
            router.push(`/pre-onboarding/registration?email=${encodedEmail}`);
            return;
          }
          setEmailNotice({
            message:
              result.message ||
              "This email cannot start a new registration. Sign in to your existing account or use a different work email.",
            showSignIn: true,
          });
      }
    } catch (error: unknown) {
      const message = getApiErrorMessage(
        error,
        "Could not verify your email right now. Please try again.",
      );
      if (isAxiosError(error) && error.response?.status === 400) {
        form.setError("email", {
          type: "server",
          message: message || "Please enter a valid email address",
        });
        return;
      }
      setEmailNotice({
        message,
        showSignIn: false,
      });
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <header className="flex items-center justify-between px-6 py-5 sm:px-10 sm:py-7 xl:px-14">
        <Link href="/" aria-label="Villeto home"><Image src="/images/logo.png" alt="Villeto" width={118} height={36} className="h-9 w-[118px] object-cover" priority /></Link>
        <div className="flex items-center gap-3"><span className="hidden text-[11px] font-medium text-[#737d78] sm:inline">Account setup</span><span className="rounded-full border border-black/[0.08] bg-[#f5f7f6] px-3 py-1.5 text-[10px] font-semibold text-[#303834]">1 of 2</span></div>
      </header>

      <div className="mx-auto flex w-full max-w-[560px] flex-1 min-h-0 flex-col justify-center px-6 py-10 sm:px-10 lg:py-14">
        <div className="w-full">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#e7f6f2] px-3 py-1.5 text-[11px] font-semibold text-[#087f70]"><ShieldCheck className="size-3.5" /> Secure account setup</span>
          <h1 className="mt-6 text-[clamp(2.1rem,4vw,3.25rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-[#0b100e]">Start with your work email.</h1>
          <p className="mt-4 max-w-[44ch] text-[14px] leading-6 text-[#66706b] sm:text-[15px]">We&apos;ll find your existing company or help you create a new Villeto account.</p>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="mt-9 space-y-5" noValidate>
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem className="space-y-2.5">
                  <FormLabel className="text-[13px] font-semibold !normal-case text-[#202723]">Work email address</FormLabel>
                  <div className="relative"><Mail className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#84908a]" strokeWidth={1.7} /><FormControl><Input {...field} onChange={(e) => { field.onChange(e); if (emailNotice) setEmailNotice(null); }} type="email" inputMode="email" autoComplete="email" placeholder="you@company.com" disabled={loading} className="h-[56px] rounded-[10px] border-black/[0.1] bg-white pl-12 pr-4 text-[14px] shadow-[0_4px_16px_rgba(14,28,23,0.04)] placeholder:text-[#98a09c] focus-visible:border-[#0ea894] focus-visible:ring-[#0ea894]/15" /></FormControl></div>
                  <FormMessage />
                </FormItem>
              )} />
              {emailNotice && (
                <div role="alert" className="flex items-start gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-[12px] leading-5 text-amber-950">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-700" />
                  <div className="space-y-1.5">
                    <p>{emailNotice.message}</p>
                    {emailNotice.showSignIn && (
                      <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-[#087f70] hover:text-[#065f55]">
                        Go to Sign in <ArrowRight className="size-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              )}
              <Button type="submit" disabled={loading} className="h-[54px] w-full rounded-[10px] bg-[#0ea894] text-[14px] font-semibold text-white shadow-[0_12px_26px_-14px_rgba(14,168,148,0.8)] hover:translate-y-[-1px] hover:bg-[#0c9785]">{loading ? "Checking your workspace..." : "Continue"}{loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}</Button>
            </form>
          </Form>

          <div className="mt-5 flex items-start gap-2 text-[11px] leading-5 text-[#78827d]"><LockKeyhole className="mt-0.5 size-3.5 shrink-0" /><p>We&apos;ll use this email to find or create your Villeto workspace.</p></div>
          <div className="mt-9 border-t border-black/[0.07] pt-6 text-center text-[13px] text-[#69736e]">Already have an account? <Link href="/login" className="font-semibold text-[#087f70] hover:text-[#065f55]">Sign in</Link></div>

        </div>
      </div>
      <footer className="px-20 pb-6 text-center text-[9px] leading-4 text-[#9aa29e] sm:px-10 sm:text-left sm:text-[10px] xl:px-14">By continuing, you agree to Villeto&apos;s Terms and Privacy Policy.</footer>
    </div>
  );
}
