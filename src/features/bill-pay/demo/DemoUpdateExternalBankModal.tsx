"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Landmark,
  Loader2,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
} from "./bank-verification";
import { maskAccountNumber, type DemoVendor } from "./demo-data";
import { useBillPayDemoStore } from "./useBillPayDemoStore";

interface DemoUpdateExternalBankModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendor: DemoVendor | null;
}

export function DemoUpdateExternalBankModal({
  open,
  onOpenChange,
  vendor,
}: DemoUpdateExternalBankModalProps) {
  const { initiateExternalBankChangeWithLink, initiateExternalBankChangeManual } =
    useBillPayDemoStore();

  const [method, setMethod] = useState<"secure_link" | "manual">("secure_link");
  const [reason, setReason] = useState("");
  const [bankName, setBankName] = useState(DEMO_NIGERIAN_BANKS[0].name);
  const [accountNumber, setAccountNumber] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<BankVerificationResult | null>(
    null,
  );
  const [sentLinkPath, setSentLinkPath] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setMethod("secure_link");
      setReason("");
      setBankName(DEMO_NIGERIAN_BANKS[0].name);
      setAccountNumber("");
      setVerificationResult(null);
      setSentLinkPath(null);
      setCopied(false);
    }
  }, [open]);

  if (!vendor) return null;

  function handleVerify() {
    if (!vendor) return;
    if (accountNumber.length !== 10) {
      toast.error("Enter a valid 10-digit NUBAN account number.");
      return;
    }
    setIsVerifying(true);
    setVerificationResult(null);
    setTimeout(() => {
      const res = verifyDemoBankAccount({
        bankName,
        accountNumber,
        expectedSupplierName: vendor.name,
      });
      setVerificationResult(res);
      setIsVerifying(false);
      if (res.ok) {
        toast.success(`Verified with NIBSS: ${res.resolvedAccountName}`);
      } else {
        toast.error(res.errorTitle || "Bank account verification failed.");
      }
    }, 750);
  }

  function handleSendUpdateLink() {
    if (!vendor) return;
    const res = initiateExternalBankChangeWithLink(
      vendor.id,
      reason.trim() || "Supplier requested corporate settlement bank update",
    );
    if (res.ok && res.linkPath) {
      setSentLinkPath(res.linkPath);
      toast.success(res.message);
    }
  }

  function handleSubmitManualChange() {
    if (!vendor || !verificationResult?.ok || !verificationResult.resolvedAccountName) {
      toast.error("Verify the new bank account with Villeto NIBSS first.");
      return;
    }
    const res = initiateExternalBankChangeManual(vendor.id, {
      bankName: verificationResult.bankName,
      bankCode: verificationResult.bankCode,
      accountNumber: verificationResult.accountNumber,
      resolvedAccountName: verificationResult.resolvedAccountName,
      nibssReference: verificationResult.nibssReference || "NIBSS-NE-VERIFIED",
      nameMatchScore: verificationResult.nameMatchScore || 98,
      verifiedAt: verificationResult.verifiedAt || "Just now",
      reason: reason.trim() || "Manual settlement bank update",
    });
    if (res.ok) {
      toast.success(res.message);
      onOpenChange(false);
    }
  }

  function getFullUrl(path: string) {
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl w-[95vw] rounded-2xl p-0 overflow-hidden">
        <div className="p-6 max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
          <DialogHeader className="pb-3 border-b border-black/[0.06] pr-8">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Landmark className="w-4.5 h-4.5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  Update Payment Details — {vendor.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d]">
                  Existing verified account is preserved and payouts are paused until the new account is NIBSS-verified and approved.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {sentLinkPath ? (
            <div className="space-y-4 py-4 text-xs">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-sm text-emerald-950">
                    Secure Bank-Update Link Emailed to Supplier
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    Sent to <strong>{vendor.contactEmail || "supplier email on file"}</strong>. Your
                    existing verified account ({vendor.verifiedBankName}{" "}
                    {maskAccountNumber(vendor.verifiedAccountNumber)}) remains protected until you
                    approve the replacement.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#fbfcfb] border border-gray-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <KeyRound className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                  <span className="font-mono text-[11px] text-[#087f70] truncate">
                    {getFullUrl(sentLinkPath)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(getFullUrl(sentLinkPath)).catch(() => {});
                    setCopied(true);
                    toast.success("Secure update link copied.");
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="h-7.5 px-2.5 rounded-lg text-[11px] gap-1 shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy Link
                    </>
                  )}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.06]">
                <a
                  href={sentLinkPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Supplier Update Link (New Tab)
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="rounded-xl text-xs h-9 px-5"
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 py-4 text-xs">
              {/* Current Verified Account Banner */}
              <div className="p-3.5 rounded-xl bg-[#fbfcfb] border border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-[#68726d]">
                    Current Verified Account (Protected Until Approved)
                  </p>
                  <p className="font-bold text-[#10231d] mt-0.5">
                    {vendor.verifiedBankName} &middot;{" "}
                    <span className="font-mono text-[#087f70]">
                      {maskAccountNumber(vendor.verifiedAccountNumber)}
                    </span>
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" /> Dual-Control Protected
                </span>
              </div>

              {/* Reason */}
              <div className="space-y-1">
                <label className="font-semibold text-[#10231d]">
                  Reason for Bank Account Change
                </label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Supplier migrated corporate treasury account to Zenith Bank"
                  className="h-9.5 rounded-xl text-xs"
                />
              </div>

              {/* Method Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMethod("secure_link")}
                  className={`p-3.5 rounded-xl border text-left transition-all space-y-1 ${
                    method === "secure_link"
                      ? "bg-[#f0faf8] border-[#087f70] ring-1 ring-[#087f70]/20"
                      : "bg-white border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#10231d] inline-flex items-center gap-1.5">
                      <Send className="w-3.5 h-3.5 text-[#087f70]" /> Send Secure Update Link
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e7f6f2] text-[#087f70]">
                      Recommended
                    </span>
                  </div>
                  <p className="text-[11px] text-[#68726d]">
                    Emails a 72-hour link to <strong>{vendor.contactEmail || "supplier email"}</strong> to submit &amp; NIBSS-verify the new account.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMethod("manual")}
                  className={`p-3.5 rounded-xl border text-left transition-all space-y-1 ${
                    method === "manual"
                      ? "bg-[#f0faf8] border-[#087f70] ring-1 ring-[#087f70]/20"
                      : "bg-white border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#10231d] inline-flex items-center gap-1.5">
                      <Landmark className="w-3.5 h-3.5 text-[#087f70]" /> Enter Manually
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      2nd Approval Req.
                    </span>
                  </div>
                  <p className="text-[11px] text-[#68726d]">
                    Enter &amp; verify via NIBSS now. Always routes to 2nd-person organization approval before replacing the old account.
                  </p>
                </button>
              </div>

              {method === "secure_link" ? (
                <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/80 flex items-start gap-2.5 text-[11px] text-indigo-950">
                  <Mail className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    The secure link will be sent only to the supplier&apos;s verified email on file (
                    <strong>{vendor.contactEmail || "billing@supplier.ng"}</strong>). Payouts will be
                    paused until the supplier verifies the new account and your organization approves
                    the side-by-side comparison.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 p-4 rounded-xl bg-[#fbfcfb] border border-black/[0.08]">
                  <div className="p-2.5 rounded-lg bg-white border border-dashed border-gray-200 space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#68726d]">
                      Demo Quick-Test Scenarios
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
                          className={`text-[10px] px-2 py-1 rounded-lg border font-medium ${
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-[#10231d]">New Settlement Bank *</label>
                      <Select
                        value={bankName}
                        onValueChange={(val) => {
                          setBankName(val);
                          setVerificationResult(null);
                        }}
                      >
                        <SelectTrigger className="w-full h-9.5 rounded-xl text-xs bg-white">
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

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-[#10231d]">
                          New 10-Digit NUBAN *
                        </label>
                        <span className="text-[10px] font-mono text-[#68726d]">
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
                          placeholder="10-digit NUBAN"
                          className="h-9.5 rounded-xl text-xs font-mono bg-white"
                        />
                        <Button
                          type="button"
                          onClick={handleVerify}
                          disabled={isVerifying || accountNumber.length !== 10}
                          className="h-9.5 px-3.5 rounded-xl bg-[#10231d] hover:bg-[#1a382f] text-white text-xs font-semibold shrink-0 gap-1.5"
                        >
                          {isVerifying ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          )}
                          {isVerifying ? "Verifying…" : "Verify"}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {verificationResult && !verificationResult.ok && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-rose-900">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">{verificationResult.errorTitle}</p>
                        <p className="text-[11px] text-rose-800">{verificationResult.errorMessage}</p>
                      </div>
                    </div>
                  )}

                  {verificationResult && verificationResult.ok && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1 text-emerald-950">
                      <div className="flex items-center justify-between">
                        <span className="font-bold inline-flex items-center gap-1.5 text-emerald-900">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          NIBSS Verified: {verificationResult.resolvedAccountName}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900">
                          {verificationResult.nameMatchScore}% Match
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-800">
                        Ref: <span className="font-mono">{verificationResult.nibssReference}</span> ·
                        Submitting will route this bank change for 2nd-person organization approval.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="rounded-xl text-xs h-9"
                >
                  Cancel
                </Button>
                {method === "secure_link" ? (
                  <Button
                    type="button"
                    onClick={handleSendUpdateLink}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Email Secure Update Link
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={!verificationResult?.ok}
                    onClick={handleSubmitManualChange}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Submit Bank Change for Approval
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

