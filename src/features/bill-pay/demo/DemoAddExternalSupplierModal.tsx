"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Landmark,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { DEMO_ROLES, maskAccountNumber } from "./demo-data";
import { useBillPayDemoStore } from "./useBillPayDemoStore";

interface DemoAddExternalSupplierModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSupplierName?: string;
  entryContext?: "vendors" | "create_bill";
  onSupplierActivated?: (vendorId: string, vendorName: string) => void;
  onSecureLinkCreated?: (vendorId: string, token: string) => void;
}

export function DemoAddExternalSupplierModal({
  open,
  onOpenChange,
  initialSupplierName = "",
  entryContext = "vendors",
  onSupplierActivated,
  onSecureLinkCreated,
}: DemoAddExternalSupplierModalProps) {
  const {
    currentDemoRole,
    createExternalSupplierManual,
    createExternalSupplierWithSecureLink,
  } = useBillPayDemoStore();

  const [step, setStep] = useState<"details" | "method" | "link_sent">("details");

  // Step 1: Supplier Identity
  const [supplierName, setSupplierName] = useState(initialSupplierName);
  const [supplierEmail, setSupplierEmail] = useState("");
  const [category, setCategory] = useState("External Services");
  const [taxId, setTaxId] = useState("");

  // Step 2: Collection Method
  const [collectionMethod, setCollectionMethod] = useState<"secure_link" | "manual">("secure_link");

  // Manual Entry + Account Validation State
  const [bankName, setBankName] = useState(DEMO_NIGERIAN_BANKS[1].name); // Zenith Bank PLC
  const [accountNumber, setAccountNumber] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<BankVerificationResult | null>(null);
  const [forceOrgApproval, setForceOrgApproval] = useState(false);

  // Secure Link Result
  const [createdLink, setCreatedLink] = useState<{
    vendorId: string;
    token: string;
    linkPath: string;
    supplierName: string;
    supplierEmail: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (open) {
      setSupplierName(initialSupplierName || "");
      setStep("details");
      setCollectionMethod("secure_link");
      setVerificationResult(null);
      setAccountNumber("");
      setCreatedLink(null);
      setCopiedLink(false);
      setForceOrgApproval(false);
    }
  }, [open, initialSupplierName]);

  const currentRoleProfile = DEMO_ROLES.find((r) => r.roleKey === currentDemoRole);
  const roleCanAutoActivate =
    currentDemoRole === "CFO" || currentDemoRole === "FINANCE_CONTROLLER";

  function handleQuickFillIdentity() {
    setSupplierName(initialSupplierName || "Lagos Creative Media Studio Ltd");
    setSupplierEmail("accounts@lagoscreativemedia.ng");
    setCategory("Marketing & Creative");
    setTaxId("28941022-0001");
  }

  function handleContinueToMethod() {
    if (!supplierName.trim()) {
      toast.error("Please enter the external supplier's legal name.");
      return;
    }
    if (!supplierEmail.trim() || !supplierEmail.includes("@")) {
      toast.error("Please enter a valid supplier email address.");
      return;
    }
    setStep("method");
  }

  function handleVerifyManualAccount(overrideBank?: string, overrideAcct?: string) {
    const targetBank = overrideBank ?? bankName;
    const targetAcct = overrideAcct ?? accountNumber;

    if (!targetAcct.trim()) {
      toast.error("Enter a 10-digit NUBAN account number to verify.");
      return;
    }

    setIsVerifying(true);
    setVerificationResult(null);

    setTimeout(() => {
      const result = verifyDemoBankAccount({
        bankName: targetBank,
        accountNumber: targetAcct,
        expectedSupplierName: supplierName,
      });
      setVerificationResult(result);
      setIsVerifying(false);

      if (result.ok) {
        toast.success(`Verified with NIBSS: ${result.resolvedAccountName}`);
      } else {
        toast.error(result.errorTitle || "Bank account verification failed.");
      }
    }, 750);
  }

  function handleSaveManualSupplier() {
    if (!verificationResult || !verificationResult.ok || !verificationResult.resolvedAccountName) {
      toast.error("Bank details must pass Villeto NIBSS verification before saving.");
      return;
    }

    const res = createExternalSupplierManual({
      name: supplierName.trim(),
      contactEmail: supplierEmail.trim(),
      category,
      taxId: taxId.trim() || undefined,
      bankName: verificationResult.bankName,
      bankCode: verificationResult.bankCode,
      accountNumber: verificationResult.accountNumber,
      resolvedAccountName: verificationResult.resolvedAccountName,
      nibssReference: verificationResult.nibssReference || "NIBSS-NE-VERIFIED",
      nameMatchScore: verificationResult.nameMatchScore || 98,
      verifiedAt: verificationResult.verifiedAt || "Just now",
      requireOrgApproval: forceOrgApproval,
    });

    if (res.ok) {
      toast.success(res.message);
      if (res.activated && onSupplierActivated) {
        onSupplierActivated(res.vendorId, supplierName.trim());
      }
      onOpenChange(false);
    }
  }

  function handleSendSecureLink() {
    const res = createExternalSupplierWithSecureLink({
      name: supplierName.trim(),
      contactEmail: supplierEmail.trim(),
      category,
      taxId: taxId.trim() || undefined,
    });

    if (res.ok) {
      setCreatedLink({
        vendorId: res.vendorId,
        token: res.token,
        linkPath: res.linkPath,
        supplierName: supplierName.trim(),
        supplierEmail: supplierEmail.trim(),
      });
      setStep("link_sent");
      toast.success(res.message);
      if (onSecureLinkCreated) {
        onSecureLinkCreated(res.vendorId, res.token);
      }
    }
  }

  function getFullSecureUrl(linkPath: string): string {
    if (typeof window === "undefined") return linkPath;
    return `${window.location.origin}${linkPath}`;
  }

  function handleCopySecureLink() {
    if (!createdLink) return;
    const fullUrl = getFullSecureUrl(createdLink.linkPath);
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedLink(true);
    toast.success("Secure supplier onboarding link copied to clipboard.");
    setTimeout(() => setCopiedLink(false), 2000);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl w-[95vw] rounded-2xl p-0 overflow-hidden">
        <div className="p-6 max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
          <DialogHeader className="pb-3 border-b border-black/[0.06] pr-8">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#087f70]/10 border border-[#c8ece4] flex items-center justify-center text-[#087f70] shrink-0">
                  <Building2 className="w-4.5 h-4.5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-[#10231d]">
                    Add External Supplier
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#68726d]">
                    {entryContext === "create_bill"
                      ? "Supplier not found in directory. Onboard & verify bank details to enable bill selection."
                      : "Register an off-platform supplier via secure self-service link or verified manual entry."}
                  </DialogDescription>
                </div>
              </div>
              {step === "details" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleQuickFillIdentity}
                  className="text-[11px] text-[#087f70] hover:text-[#076a5e] hover:bg-[#087f70]/10 h-7.5 px-2.5 gap-1 shrink-0 rounded-lg"
                >
                  <Sparkles className="w-3 h-3" /> Quick Fill
                </Button>
              )}
            </div>

            {/* Step Indicator */}
            <div className="flex items-center gap-3 pt-3 text-xs">
              {[
                { key: "details", num: 1, label: "Supplier Identity" },
                { key: "method", num: 2, label: "Payment Details & Verification" },
                {
                  key: "link_sent",
                  num: 3,
                  label: collectionMethod === "secure_link" ? "Secure Link Dispatched" : "Activation",
                },
              ].map((s, idx) => {
                const active = step === s.key;
                const completed =
                  (s.key === "details" && (step === "method" || step === "link_sent")) ||
                  (s.key === "method" && step === "link_sent");
                return (
                  <div key={s.key} className="flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        active
                          ? "bg-[#087f70] text-white"
                          : completed
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      {completed ? <Check className="w-3 h-3" /> : s.num}
                    </span>
                    <span
                      className={
                        active
                          ? "font-bold text-[#087f70]"
                          : completed
                          ? "font-medium text-[#10231d]"
                          : "text-gray-400"
                      }
                    >
                      {s.label}
                    </span>
                    {idx < 2 && <span className="text-gray-300">&rsaquo;</span>}
                  </div>
                );
              })}
            </div>
          </DialogHeader>

          {/* ── STEP 1: SUPPLIER NAME & EMAIL ── */}
          {step === "details" && (
            <div className="space-y-4 py-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-[#10231d]">
                    External Supplier Legal Name *
                  </label>
                  <Input
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g. Lagos Creative Media Studio Ltd"
                    className="h-9.5 rounded-xl text-xs"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-[#10231d]">
                    Supplier Official Email *
                  </label>
                  <Input
                    type="email"
                    value={supplierEmail}
                    onChange={(e) => setSupplierEmail(e.target.value)}
                    placeholder="e.g. billing@suppliercompany.ng"
                    className="h-9.5 rounded-xl text-xs"
                  />
                  <p className="text-[11px] text-[#68726d]">
                    Used for emailing the secure payment-details link, remittance advice, and correction requests.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">Category</label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="w-full h-9.5 rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="External Services">External Services</SelectItem>
                      <SelectItem value="Marketing & Creative">Marketing &amp; Creative</SelectItem>
                      <SelectItem value="Logistics & Fleet">Logistics &amp; Fleet</SelectItem>
                      <SelectItem value="Facilities & Energy">Facilities &amp; Energy</SelectItem>
                      <SelectItem value="Industrial Supplies">Industrial Supplies</SelectItem>
                      <SelectItem value="Legal & Professional">Legal &amp; Professional</SelectItem>
                      <SelectItem value="IT Hardware">IT Hardware</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">Tax ID / TIN (Optional)</label>
                  <Input
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="e.g. 28941022-0001"
                    className="h-9.5 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="rounded-xl text-xs h-9"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleContinueToMethod}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-5 gap-1.5"
                >
                  Continue to Payment Details <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* ── STEP 2: PAYMENT DETAILS COLLECTION METHOD ── */}
          {step === "method" && (
            <div className="space-y-4 py-4 text-xs">
              {/* Supplier summary pill */}
              <div className="p-3 rounded-xl bg-[#fbfcfb] border border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#10231d]">{supplierName}</p>
                  <p className="text-[11px] text-[#68726d]">
                    {supplierEmail} &middot; {category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("details")}
                  className="text-[11px] font-semibold text-[#087f70] hover:underline"
                >
                  Edit details
                </button>
              </div>

              {/* Method Selector Cards */}
              <div className="space-y-1.5">
                <label className="font-bold text-[#10231d]">
                  Payment Details Collection Method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setCollectionMethod("secure_link")}
                    className={`p-3.5 rounded-xl border text-left transition-all space-y-1.5 ${
                      collectionMethod === "secure_link"
                        ? "bg-[#f0faf8] border-[#087f70] ring-1 ring-[#087f70]/20"
                        : "bg-white border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#10231d]">
                        <Send className="w-3.5 h-3.5 text-[#087f70]" /> Send Secure Link
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e7f6f2] text-[#087f70]">
                        Recommended
                      </span>
                    </div>
                    <p className="text-[11px] text-[#68726d] leading-relaxed">
                      Email a one-time encrypted link. The supplier enters &amp; verifies their bank account with Villeto, then your organization approves.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCollectionMethod("manual")}
                    className={`p-3.5 rounded-xl border text-left transition-all space-y-1.5 ${
                      collectionMethod === "manual"
                        ? "bg-[#f0faf8] border-[#087f70] ring-1 ring-[#087f70]/20"
                        : "bg-white border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#10231d]">
                        <Landmark className="w-3.5 h-3.5 text-[#087f70]" /> Enter Manually
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                        Instant Verify
                      </span>
                    </div>
                    <p className="text-[11px] text-[#68726d] leading-relaxed">
                      Enter the supplier&apos;s bank details directly. Villeto runs live NIBSS verification and applies your manual-entry approval rule.
                    </p>
                  </button>
                </div>
              </div>

              {/* ── PATH A: SEND SECURE LINK ── */}
              {collectionMethod === "secure_link" && (
                <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-indigo-950">
                        What happens when you send a secure link?
                      </p>
                      <ol className="list-decimal list-inside text-[11px] text-indigo-900/90 space-y-1">
                        <li>
                          Creates supplier record in <strong>Pending Payment Details</strong> status (not yet selectable on bills).
                        </li>
                        <li>
                          Emails a unique 72-hour secure link to <strong>{supplierEmail}</strong>.
                        </li>
                        <li>
                          Supplier opens the link, enters bank details, and <strong>Villeto verifies the account via NIBSS</strong>.
                        </li>
                        <li>
                          Once verified &amp; submitted, your organization is notified to <strong>Approve</strong> or <strong>Reject &amp; Request Correction</strong>.
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              )}

              {/* ── PATH B: ENTER MANUALLY + LIVE ACCOUNT VERIFICATION ── */}
              {collectionMethod === "manual" && (
                <div className="space-y-3.5 p-4 rounded-xl bg-[#fbfcfb] border border-black/[0.08]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[#10231d] inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#087f70]" />
                      Bank &amp; Account Details (NIBSS Verification Required)
                    </p>
                    <span className="text-[10px] font-semibold text-[#087f70] bg-[#e7f6f2] px-2 py-0.5 rounded-full">
                      Live Account Check
                    </span>
                  </div>

                  {/* Quick Demo Test Account Chips */}
                  <div className="p-2.5 rounded-lg bg-white border border-dashed border-gray-200 space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#68726d]">
                      Demo Quick-Test Scenarios (Click to Populate)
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
                          className={`text-[10px] px-2 py-1 rounded-lg border font-medium transition-colors ${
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
                      <label className="font-semibold text-[#10231d]">Settlement Bank *</label>
                      <Select
                        value={bankName}
                        onValueChange={(val) => {
                          setBankName(val);
                          setVerificationResult(null);
                        }}
                      >
                        <SelectTrigger className="h-9.5 rounded-xl text-xs bg-white">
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
                          10-Digit NUBAN Account # *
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
                          placeholder="e.g. 0128491024"
                          className="h-9.5 rounded-xl text-xs font-mono bg-white"
                        />
                        <Button
                          type="button"
                          onClick={() => handleVerifyManualAccount()}
                          disabled={isVerifying || accountNumber.length !== 10}
                          className="h-9.5 px-3.5 rounded-xl bg-[#10231d] hover:bg-[#1a382f] text-white text-xs font-semibold shrink-0 gap-1.5"
                        >
                          {isVerifying ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying…
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" /> Verify
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Verification In Progress */}
                  {isVerifying && (
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center gap-2.5 text-blue-900">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                      <div>
                        <p className="font-semibold">Running Villeto NIBSS Account Inquiry…</p>
                        <p className="text-[11px] text-blue-800">
                          Validating NUBAN checksum, checking account status, and matching legal entity name.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Verification FAILED -> Show error and allow correction */}
                  {verificationResult && !verificationResult.ok && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5 text-rose-950">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-bold text-rose-900">
                            Verification Failed: {verificationResult.errorTitle}
                          </p>
                          <p className="text-[11px] text-rose-800">
                            {verificationResult.errorMessage}
                          </p>
                          {verificationResult.suggestedFix && (
                            <p className="text-[11px] font-medium text-rose-900 pt-0.5">
                              <strong>Action required:</strong> {verificationResult.suggestedFix}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Verification SUCCEEDED -> Show Verified Certificate + Manual-Entry Approval Rule */}
                  {verificationResult && verificationResult.ok && (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Villeto NIBSS Verification Passed
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900">
                            {verificationResult.nameMatchScore}% Name Match
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                          <div>
                            <p className="text-emerald-700">Resolved Account Name</p>
                            <p className="font-bold text-emerald-950">
                              {verificationResult.resolvedAccountName}
                            </p>
                          </div>
                          <div>
                            <p className="text-emerald-700">Bank &amp; NUBAN</p>
                            <p className="font-mono font-bold text-emerald-950">
                              {verificationResult.bankName} · {maskAccountNumber(verificationResult.accountNumber)}
                            </p>
                          </div>
                          <div>
                            <p className="text-emerald-700">NIBSS Inquiry Ref</p>
                            <p className="font-mono font-semibold text-emerald-900">
                              {verificationResult.nibssReference}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Manual-Entry Approval Rule */}
                      <div className="p-3 rounded-xl bg-white border border-black/[0.08] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#10231d]">
                            <UserCheck className="w-3.5 h-3.5 text-[#087f70]" />
                            Manual-Entry Approval Rule
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              roleCanAutoActivate && !forceOrgApproval
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {roleCanAutoActivate && !forceOrgApproval
                              ? "Auto-Activate on Save"
                              : "Routes to Org Approval"}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#68726d]">
                          Acting as <strong>{currentRoleProfile?.name}</strong> ({currentRoleProfile?.title}).{" "}
                          {roleCanAutoActivate && !forceOrgApproval
                            ? "Verified manual entries by Finance Controller / CFO with ≥ 90% NIBSS name match activate immediately for bill selection."
                            : "This entry will be saved as Pending Organization Approval for second-person sign-off before activation."}
                        </p>
                        {roleCanAutoActivate && (
                          <label className="flex items-center gap-2 pt-1 cursor-pointer select-none text-[11px] text-[#10231d]">
                            <Checkbox
                              checked={forceOrgApproval}
                              onCheckedChange={(checked) => setForceOrgApproval(Boolean(checked))}
                              className="h-4 w-4 rounded border-gray-300 data-[state=checked]:!bg-[#087f70] data-[state=checked]:!border-[#087f70]"
                            />
                            <span>Require second-person organization approval instead of auto-activating</span>
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-between pt-3 border-t border-black/[0.06]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep("details")}
                  className="rounded-xl text-xs h-9"
                >
                  Back
                </Button>
                {collectionMethod === "secure_link" ? (
                  <Button
                    type="button"
                    onClick={handleSendSecureLink}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-5 gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Create Supplier &amp; Email Secure Link
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={!verificationResult?.ok}
                    onClick={handleSaveManualSupplier}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-5 gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {roleCanAutoActivate && !forceOrgApproval
                      ? "Save & Activate External Supplier"
                      : "Save & Submit for Org Approval"}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* ── STEP 3: SECURE LINK DISPATCHED CONFIRMATION ── */}
          {step === "link_sent" && createdLink && (
            <div className="space-y-4 py-4 text-xs">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="font-bold text-sm text-emerald-950">
                    Supplier Created &amp; Secure Link Emailed
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    <strong>{createdLink.supplierName}</strong> is now in{" "}
                    <span className="font-semibold underline">Pending Payment Details</span>. Once they submit verified bank details via the link below, your organization will be notified to approve and activate them.
                  </p>
                </div>
              </div>

              {/* Simulated Email Dispatch Preview */}
              <div className="rounded-xl border border-black/[0.08] overflow-hidden bg-white">
                <div className="bg-gray-50 px-4 py-2.5 border-b border-black/[0.06] flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#10231d] inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#087f70]" /> Simulated Email Sent to Supplier
                  </span>
                  <span className="text-[#68726d]">Expires in 72 hours</span>
                </div>
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-[#68726d]">To: </span>
                      <span className="font-semibold text-[#10231d]">{createdLink.supplierEmail}</span>
                    </div>
                    <div>
                      <span className="text-[#68726d]">Subject: </span>
                      <span className="font-semibold text-[#10231d]">
                        Action Required: Submit Payout Bank Details for Villeto Nigeria Ltd
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[#fbfcfb] border border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <KeyRound className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                      <span className="font-mono text-[11px] text-[#087f70] truncate">
                        {getFullSecureUrl(createdLink.linkPath)}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopySecureLink}
                      className="h-7.5 px-2.5 rounded-lg text-[11px] gap-1 shrink-0"
                    >
                      {copiedLink ? (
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

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={createdLink.linkPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open External Supplier Link (New Tab)
                    </a>
                    <span className="text-[11px] text-[#68726d]">
                      Demo tip: Submit bank details in the new tab — this page syncs automatically!
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-black/[0.06]">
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
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
