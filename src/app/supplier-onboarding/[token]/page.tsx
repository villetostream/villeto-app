"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEMO_NIGERIAN_BANKS,
  DEMO_TEST_ACCOUNTS,
  verifyDemoBankAccount,
  type BankVerificationResult,
} from "@/features/bill-pay/demo/bank-verification";
import { maskAccountNumber } from "@/features/bill-pay/demo/demo-data";
import {
  EXTERNAL_SUPPLIERS_STORAGE_KEY,
  useBillPayDemoStore,
} from "@/features/bill-pay/demo/useBillPayDemoStore";

export default function ExternalSupplierOnboardingPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";

  const {
    vendors,
    syncExternalSuppliersFromStorage,
    submitExternalSupplierLinkDetails,
    requestNewExpiredLink,
  } = useBillPayDemoStore();

  const [hydrated, setHydrated] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [newLinkRequested, setNewLinkRequested] = useState(false);

  // Form state — Business & Bank Details
  const [contactName, setContactName] = useState("");
  const [businessRegNumber, setBusinessRegNumber] = useState("");
  const [businessTaxId, setBusinessTaxId] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [bankName, setBankName] = useState(DEMO_NIGERIAN_BANKS[1].name);
  const [accountNumber, setAccountNumber] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationResult, setVerificationResult] = useState<BankVerificationResult | null>(
    null,
  );

  // Sync from localStorage on mount + cross-tab storage updates + live countdown ticker
  useEffect(() => {
    syncExternalSuppliersFromStorage();
    setHydrated(true);
    setNowMs(Date.now());

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    function handleStorage(event: StorageEvent) {
      if (event.key === EXTERNAL_SUPPLIERS_STORAGE_KEY) {
        syncExternalSuppliersFromStorage();
      }
    }
    window.addEventListener("storage", handleStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", handleStorage);
    };
  }, [syncExternalSuppliersFromStorage]);

  const supplier = useMemo(() => {
    return vendors.find((v) => v.secureLinkToken === token) || null;
  }, [vendors, token]);

  useEffect(() => {
    if (supplier?.taxId && !businessTaxId) {
      setBusinessTaxId(supplier.taxId);
    }
  }, [supplier?.taxId, businessTaxId]);

  const latestRejection = supplier?.rejectionHistory?.[0] || null;
  const onboardingStatus = supplier?.externalOnboardingStatus || "pending_payment_details";
  const isBankChange =
    supplier?.secureLinkPurpose === "bank_account_change" &&
    Boolean(supplier?.verifiedBankName && supplier?.verifiedAccountNumber);

  const remainingExpiry = useMemo(() => {
    const expiresAtMs = supplier?.secureLinkExpiresAtMs;
    if (!expiresAtMs) {
      return { expired: false, label: "Expires in 71h 59m", expiredAgo: "" };
    }
    const diffMs = expiresAtMs - nowMs;
    if (diffMs <= 0) {
      const elapsedMinutes = Math.max(1, Math.floor(Math.abs(diffMs) / 60000));
      const elapsedHours = Math.floor(elapsedMinutes / 60);
      const expiredAgo =
        elapsedHours >= 24
          ? `${Math.floor(elapsedHours / 24)} day(s) ago`
          : elapsedHours > 0
          ? `${elapsedHours} hour${elapsedHours === 1 ? "" : "s"} ago`
          : `${elapsedMinutes} minute${elapsedMinutes === 1 ? "" : "s"} ago`;
      return { expired: true, label: "Expired", expiredAgo };
    }
    const totalMinutes = Math.floor(diffMs / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0) {
      return { expired: false, label: `Expires in ${hours}h ${minutes}m`, expiredAgo: "" };
    }
    return { expired: false, label: `Expires in ${Math.max(1, minutes)}m`, expiredAgo: "" };
  }, [supplier?.secureLinkExpiresAtMs, nowMs]);

  function handleVerifyAccount() {
    if (!supplier) return;
    if (accountNumber.length !== 10) {
      toast.error("Please enter a valid 10-digit NUBAN account number.");
      return;
    }

    setIsVerifying(true);
    setVerificationResult(null);

    setTimeout(() => {
      const result = verifyDemoBankAccount({
        bankName,
        accountNumber,
        expectedSupplierName: supplier.name,
      });
      setVerificationResult(result);
      setIsVerifying(false);

      if (result.ok) {
        toast.success(`Account verified: ${result.resolvedAccountName}`);
      } else {
        toast.error(result.errorTitle || "Bank account verification failed.");
      }
    }, 850);
  }

  function handleSubmitDetails() {
    if (!supplier || !verificationResult?.ok || !verificationResult.resolvedAccountName) {
      toast.error("Please verify your bank account details before submitting.");
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const res = submitExternalSupplierLinkDetails(token, {
        bankName: verificationResult.bankName,
        bankCode: verificationResult.bankCode,
        accountNumber: verificationResult.accountNumber,
        resolvedAccountName: verificationResult.resolvedAccountName!,
        nibssReference: verificationResult.nibssReference || "NIBSS-NE-VERIFIED",
        nameMatchScore: verificationResult.nameMatchScore || 98,
        verifiedAt: verificationResult.verifiedAt || "Just now",
        submittedByName: contactName.trim() || `${supplier.name} Finance`,
        submittedByEmail: supplier.contactEmail || "",
        businessRegNumber: businessRegNumber.trim() || undefined,
        businessTaxId: businessTaxId.trim() || undefined,
        businessAddress: businessAddress.trim() || undefined,
      });

      setIsSubmitting(false);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Bank details verified & submitted! Villeto Nigeria Ltd has been notified.");
    }, 500);
  }

  return (
    <div className="min-h-screen bg-[#f5f8f7] text-[#10231d] flex flex-col">
      {/* ── Standalone External Trust Header (No Internal Dashboard Nav) ── */}
      <header className="bg-white border-b border-black/[0.06] sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#087f70] text-white font-extrabold text-sm flex items-center justify-center shadow-xs">
              V
            </div>
            <div>
              <p className="text-sm font-bold text-[#10231d] leading-tight">Villeto</p>
              <p className="text-[11px] text-[#68726d] leading-tight">
                Secure Supplier Payout Onboarding
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f0faf8] border border-[#c8ece4] text-[11px] font-semibold text-[#087f70]">
              <Lock className="w-3 h-3" /> 256-bit Encrypted · NIBSS Verified
            </span>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {!hydrated ? (
          <div className="bg-white rounded-2xl border border-black/[0.06] p-12 flex flex-col items-center justify-center gap-3 text-xs text-[#68726d]">
            <Loader2 className="w-6 h-6 animate-spin text-[#087f70]" />
            <p>Validating your secure onboarding link…</p>
          </div>
        ) : !supplier ? (
          <div className="bg-white rounded-2xl border border-black/[0.06] p-8 text-center space-y-4 shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h1 className="text-lg font-bold text-[#10231d]">
                Secure Link Invalid or Expired
              </h1>
              <p className="text-xs text-[#68726d] leading-relaxed">
                This external supplier onboarding link (<span className="font-mono">{token}</span>)
                could not be found. Please ask the requesting organization to resend a fresh link.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/bill-pay/demo/vendors"
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Return to Bill Pay Demo
              </Link>
            </div>
          </div>
        ) : onboardingStatus === "active" ? (
          /* ── STATE 4: ALREADY APPROVED & ACTIVE ── */
          <div className="bg-white rounded-2xl border border-emerald-200 p-8 shadow-2xs space-y-6">
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                Active External Supplier
              </span>
              <h1 className="text-xl font-bold text-[#10231d]">
                Your Payout Account Is Approved &amp; Active
              </h1>
              <p className="text-xs text-[#68726d] max-w-lg leading-relaxed">
                <strong>Villeto Nigeria Ltd</strong> has reviewed and approved your verified bank
                account details. You are now active for bill selection and payouts.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#f0faf8] border border-[#c8ece4] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-[11px] text-[#68726d]">Supplier Entity</p>
                <p className="font-bold text-[#10231d]">{supplier.name}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#68726d]">Verified Settlement Bank</p>
                <p className="font-bold text-[#10231d]">{supplier.verifiedBankName}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#68726d]">Verified Account</p>
                <p className="font-mono font-bold text-[#087f70]">
                  {maskAccountNumber(supplier.verifiedAccountNumber)}
                </p>
              </div>
            </div>

            <div className="flex justify-center pt-2">
              <Link
                href="/bill-pay/demo/vendors?tab=external"
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl border border-black/[0.08] bg-white hover:bg-gray-50 text-[#10231d] text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Return to Organization View (Demo)
              </Link>
            </div>
          </div>
        ) : onboardingStatus === "pending_org_approval" && supplier.submittedBankDetails ? (
          /* ── STATE 3: SUBMITTED -> PENDING ORGANIZATION APPROVAL ── */
          <div className="bg-white rounded-2xl border border-black/[0.06] p-7 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div className="w-14 h-14 rounded-2xl bg-[#e7f6f2] text-[#087f70] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Pending Organization Approval
              </span>
              <h1 className="text-xl font-bold text-[#10231d]">
                Verified Payment Details Submitted
              </h1>
              <p className="text-xs text-[#68726d] max-w-lg leading-relaxed">
                Thank you, <strong>{supplier.name}</strong>. Your bank account passed Villeto NIBSS
                verification and has been submitted to <strong>Villeto Nigeria Ltd</strong>. Their
                finance team has been notified for final approval.
              </p>
            </div>

            {/* 4-Step Progress Tracker */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              {[
                { label: "Link Opened", done: true },
                { label: "NIBSS Verified", done: true },
                { label: "Org Notified", done: true },
                { label: "Org Approval", done: false },
              ].map((stepItem, idx) => (
                <div
                  key={stepItem.label}
                  className={`p-3 rounded-xl border text-center space-y-1 ${
                    stepItem.done
                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                      : "bg-amber-50/70 border-amber-200 text-amber-900"
                  }`}
                >
                  <div className="flex justify-center">
                    {stepItem.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-600" />
                    )}
                  </div>
                  <p className="font-bold">
                    {idx + 1}. {stepItem.label}
                  </p>
                </div>
              ))}
            </div>

            {/* Submitted Account Summary */}
            <div className="p-4 rounded-xl bg-[#fbfcfb] border border-black/[0.06] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#10231d]">Submitted Settlement Account</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {supplier.submittedBankDetails.nameMatchScore}% Name Match · Verified
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-[#68726d]">Bank Name</p>
                  <p className="font-bold text-[#10231d]">
                    {supplier.submittedBankDetails.bankName}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#68726d]">Account Number (Masked)</p>
                  <p className="font-mono font-bold text-[#087f70]">
                    {maskAccountNumber(supplier.submittedBankDetails.accountNumber)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#68726d]">Verified Account Name</p>
                  <p className="font-bold text-[#10231d]">
                    {supplier.submittedBankDetails.resolvedAccountName}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#68726d]">NIBSS Reference</p>
                  <p className="font-mono text-[#10231d]">
                    {supplier.submittedBankDetails.nibssReference}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#f0faf8] border border-[#c8ece4] flex flex-wrap items-center justify-between gap-3 text-xs">
              <p className="text-[#065f55]">
                <strong>Demo Handoff:</strong> Switch back to the Organization tab (already synced)
                or open Vendors to approve/reject these details.
              </p>
              <Link
                href="/bill-pay/demo/vendors?tab=external"
                className="inline-flex items-center gap-1.5 px-3.5 h-8.5 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold shrink-0"
              >
                Review as Organization &rarr;
              </Link>
            </div>
          </div>
        ) : remainingExpiry.expired &&
          (onboardingStatus === "pending_payment_details" ||
            onboardingStatus === "correction_requested") ? (
          <div className="bg-white rounded-2xl border border-amber-200 p-7 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <Clock className="w-7 h-7" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                Link Expired &middot; {remainingExpiry.expiredAgo}
              </span>
              <h1 className="text-xl font-bold text-[#10231d]">
                This Secure Onboarding Link Has Expired
              </h1>
              <p className="text-xs text-[#68726d] max-w-lg leading-relaxed">
                For your security, payout onboarding links from{" "}
                <strong>Villeto Nigeria Ltd</strong> expire automatically after 72 hours. This link
                can no longer be used to submit bank details.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#fbfcfb] border border-black/[0.06] text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#68726d]">
                  Supplier Entity
                </p>
                <p className="font-bold text-[#10231d] mt-0.5">{supplier.name}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#68726d]">
                  Original Invitation Sent
                </p>
                <p className="font-semibold text-[#10231d] mt-0.5">
                  {supplier.secureLinkSentAt || "Over 72 hours ago"} ({supplier.contactEmail})
                </p>
              </div>
            </div>

            {newLinkRequested ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-xs text-emerald-950">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Fresh Link Requested — Organization Notified</p>
                  <p className="text-[11px] text-emerald-800">
                    <strong>Villeto Nigeria Ltd</strong> has been notified to resend a new 72-hour
                    secure link to <strong>{supplier.contactEmail}</strong>. Once resent, this page
                    will unlock automatically.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Button
                  type="button"
                  onClick={() => {
                    const res = requestNewExpiredLink(token);
                    if (res.ok) {
                      setNewLinkRequested(true);
                      toast.success(res.message);
                    }
                  }}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-10 px-5 gap-1.5 shadow-sm"
                >
                  <Mail className="w-4 h-4" /> Request New 72-Hour Secure Link
                </Button>
                <Link
                  href="/bill-pay/demo/vendors?tab=external"
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-black/[0.08] bg-white hover:bg-gray-50 text-[#10231d] text-xs font-semibold"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Return to Organization View (Demo)
                </Link>
              </div>
            )}

            {newLinkRequested && (
              <div className="flex justify-center">
                <Link
                  href="/bill-pay/demo/vendors?tab=external"
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  Open Organization View to Resend Link &rarr;
                </Link>
              </div>
            )}
          </div>
        ) : (
          /* ── STATE 2: ENTER & VERIFY BANK DETAILS FORM ── */
          <>
            {/* Organization Request Context Banner */}
            <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[#f0faf8] border border-[#c8ece4] flex items-center justify-center text-[#087f70] font-bold text-base shrink-0">
                    VL
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#087f70]">
                      {isBankChange ? "Bank Account Update Request" : "Payout Details Request"}
                    </p>
                    <h1 className="text-lg font-bold text-[#10231d] leading-snug">
                      {isBankChange
                        ? "Villeto Nigeria Ltd sent a link to update your payout bank account"
                        : "Villeto Nigeria Ltd requested your bank account details"}
                    </h1>
                    <p className="text-xs text-[#68726d] mt-0.5">
                      {isBankChange
                        ? "Enter and verify your new corporate settlement account below. Your existing verified account stays protected until approved."
                        : "Submit your corporate settlement account below. Villeto verifies your account instantly via NIBSS before sending it for organization approval."}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 shrink-0 whitespace-nowrap">
                  <Clock className="w-3 h-3" /> {remainingExpiry.label}
                </span>
              </div>

              {/* Current Verified Account on File (only when updating an already-approved supplier) */}
              {isBankChange && (
                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      Current Verified Account on File (To Be Replaced)
                    </p>
                    <p className="font-bold text-amber-950 mt-0.5">
                      {supplier.verifiedBankName} &middot;{" "}
                      <span className="font-mono">
                        {maskAccountNumber(supplier.verifiedAccountNumber)}
                      </span>
                    </p>
                  </div>
                  {supplier.bankChangeReason && (
                    <span className="text-[11px] text-amber-900 italic">
                      Note: {supplier.bankChangeReason}
                    </span>
                  )}
                </div>
              )}

              {/* Supplier Identity Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#fbfcfb] border border-black/[0.06] text-xs">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#087f70] shrink-0" />
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#68726d] font-semibold">
                      External Supplier
                    </p>
                    <p className="font-bold text-[#10231d]">{supplier.name}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#087f70] shrink-0" />
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#68726d] font-semibold">
                      Verified Recipient Email
                    </p>
                    <p className="font-semibold text-[#10231d]">
                      {supplier.contactEmail || "billing@supplier.ng"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Correction Requested Alert (If Org Rejected Previous Submission) */}
              {onboardingStatus === "correction_requested" && latestRejection && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-rose-900">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    Correction Requested by Villeto Nigeria Ltd
                  </div>
                  <p className="text-rose-800 leading-relaxed">
                    Your previous submission ({latestRejection.previousBankName}{" "}
                    {latestRejection.previousAccountMasked}) was returned for correction:
                  </p>
                  <p className="p-2.5 rounded-lg bg-white border border-rose-200/80 font-medium text-rose-950">
                    &ldquo;{latestRejection.reason}&rdquo;
                  </p>
                  <p className="text-[11px] text-rose-700">
                    Please enter your corrected corporate bank account below and re-verify.
                  </p>
                </div>
              )}
            </div>

            {/* Bank Details + Live Villeto NIBSS Verification Card */}
            <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/[0.06]">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4.5 h-4.5 text-[#087f70]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#10231d]">
                      Enter Business &amp; Bank Details
                    </h2>
                    <p className="text-[11px] text-[#68726d]">
                      Confirm your business identity and verify your corporate settlement account before submitting.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#f0faf8] text-[#087f70] border border-[#c8ece4]">
                  <ShieldCheck className="w-3 h-3" /> Real-time NIBSS Check
                </span>
              </div>

              {/* Demo Quick-Test Pills */}
              <div className="p-3 rounded-xl bg-[#fbfcfb] border border-dashed border-gray-200 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#68726d] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#087f70]" /> Demo Validation Test Accounts (Click to Fill)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO_TEST_ACCOUNTS.map((sample) => (
                    <button
                      key={sample.accountNumber}
                      type="button"
                      onClick={() => {
                        setBankName(sample.bankName);
                        setAccountNumber(sample.accountNumber);
                        setVerificationResult(null);
                      }}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                        sample.outcome === "pass"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
                      }`}
                    >
                      {sample.label} ({sample.accountNumber.slice(-4)})
                    </button>
                  ))}
                </div>
              </div>

              {/* Form Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="font-semibold text-[#10231d] inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#68726d]" /> Your Name / Finance Contact
                  </label>
                  <Input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Musa Ibrahim (Accounts Receivable)"
                    className="h-10 rounded-xl text-xs"
                  />
                </div>

                {!isBankChange && (
                  <>
                    <div className="space-y-1.5">
                      <label className="font-semibold text-[#10231d]">
                        Business Registration / RC Number
                      </label>
                      <Input
                        value={businessRegNumber}
                        onChange={(e) => setBusinessRegNumber(e.target.value)}
                        placeholder="e.g. RC-1849201"
                        className="h-10 rounded-xl text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-[#10231d]">
                        Federal Tax ID (TIN)
                      </label>
                      <Input
                        value={businessTaxId}
                        onChange={(e) => setBusinessTaxId(e.target.value)}
                        placeholder="e.g. 44291082-0001"
                        className="h-10 rounded-xl text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="font-semibold text-[#10231d]">
                        Registered Business Address
                      </label>
                      <Input
                        value={businessAddress}
                        onChange={(e) => setBusinessAddress(e.target.value)}
                        placeholder="e.g. 14 Adeola Odeku Street, Victoria Island, Lagos"
                        className="h-10 rounded-xl text-xs"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <label className="font-semibold text-[#10231d]">Settlement Bank *</label>
                  <Select
                    value={bankName}
                    onValueChange={(val) => {
                      setBankName(val);
                      setVerificationResult(null);
                    }}
                  >
                    <SelectTrigger className="w-full h-10 rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      {DEMO_NIGERIAN_BANKS.map((b) => (
                        <SelectItem key={b.code} value={b.name} className="text-xs">
                          {b.name} (CBN {b.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-[#10231d]">
                      10-Digit NUBAN Account Number *
                    </label>
                    <span className="text-[11px] font-mono text-[#68726d]">
                      {accountNumber.length}/10
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={accountNumber}
                      maxLength={10}
                      onChange={(e) => {
                        setAccountNumber(e.target.value.replace(/\D/g, ""));
                        setVerificationResult(null);
                      }}
                      placeholder="Enter 10-digit NUBAN"
                      className="h-10 rounded-xl text-xs font-mono"
                    />
                    <Button
                      type="button"
                      onClick={handleVerifyAccount}
                      disabled={isVerifying || accountNumber.length !== 10}
                      className="h-10 px-4 rounded-xl bg-[#10231d] hover:bg-[#1b3a30] text-white text-xs font-semibold shrink-0 gap-1.5"
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying…
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" /> Verify Account
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Verifying Spinner */}
              {isVerifying && (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center gap-3 text-blue-950">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600 shrink-0" />
                  <div>
                    <p className="font-bold">Villeto is verifying your payment details…</p>
                    <p className="text-[11px] text-blue-800">
                      Querying NIBSS NIP Name Enquiry to confirm account validity and business name match.
                    </p>
                  </div>
                </div>
              )}

              {/* Verification FAILED -> Show verification error & allow correction */}
              {verificationResult && !verificationResult.ok && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-rose-900">
                        Verification Error: {verificationResult.errorTitle}
                      </p>
                      <p className="text-xs text-rose-800 leading-relaxed">
                        {verificationResult.errorMessage}
                      </p>
                      {verificationResult.suggestedFix && (
                        <p className="text-[11px] font-semibold text-rose-900 pt-1">
                          How to fix: {verificationResult.suggestedFix}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Verification SUCCEEDED -> Unlock Submit */}
              {verificationResult && verificationResult.ok && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-bold text-sm text-emerald-900">
                      <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600" />
                      Bank Account Verified Successfully
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200/70 text-emerald-900">
                      {verificationResult.nameMatchScore}% Legal Name Match
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white/80 rounded-xl p-3 border border-emerald-200/70">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">
                        Verified Account Name
                      </p>
                      <p className="font-bold text-emerald-950 mt-0.5">
                        {verificationResult.resolvedAccountName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">
                        Settlement Bank
                      </p>
                      <p className="font-bold text-emerald-950 mt-0.5">
                        {verificationResult.bankName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">
                        NIBSS Reference
                      </p>
                      <p className="font-mono font-semibold text-emerald-900 mt-0.5">
                        {verificationResult.nibssReference}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Submit Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/[0.06]">
                <p className="text-[11px] text-[#68726d] inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#087f70]" />
                  Encrypted in transit. Masked on read after submission.
                </p>
                <Button
                  type="button"
                  disabled={!verificationResult?.ok || isSubmitting}
                  onClick={handleSubmitDetails}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-10 px-6 gap-1.5 shadow-sm"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Submitting…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Submit Verified Payment Details
                    </>
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Subtle Footer */}
      <footer className="py-5 text-center text-[11px] text-[#68726d]">
        Powered by <strong className="text-[#10231d]">Villeto</strong> Corporate AP &amp; Treasury
        Security &middot; NIBSS Automated Account Verification
      </footer>
    </div>
  );
}
