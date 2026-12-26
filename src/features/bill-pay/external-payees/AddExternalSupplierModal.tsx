"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { asRecord, getApiErrorMessage, getApiErrorResponseData } from "@/lib/types/api-error";
import {
  DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
  EXTERNAL_SUPPLIER_CATEGORIES,
} from "../shared/external-supplier-categories";
import {
  useCreateExternalPayee,
  useSendExternalSupplierInvitation,
  type ExternalPayeeOption,
} from "./queries";

interface AddExternalSupplierModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  legalEntityId: string;
  initialSupplierName?: string;
  source?: "vendors" | "create_bill";
  onSupplierCreated?: (payee: ExternalPayeeOption) => void;
}

type ModalStep = "details" | "method" | "link_sent";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatExpiry(raw?: string): string | null {
  if (!raw) return null;
  const parsed = parseISO(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return format(parsed, "dd MMM yyyy, h:mm a");
}

export function AddExternalSupplierModal({
  open,
  onOpenChange,
  legalEntityId,
  initialSupplierName = "",
  source = "vendors",
  onSupplierCreated,
}: AddExternalSupplierModalProps) {
  const { billPay } = useAuthorizationPolicies();
  const createPayee = useCreateExternalPayee();
  const sendInvitation = useSendExternalSupplierInvitation();

  const [step, setStep] = useState<ModalStep>("details");
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [contactEmail, setContactEmail] = useState("");
  const [category, setCategory] = useState<string>(
    DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
  );
  const [taxId, setTaxId] = useState("");
  const [matches, setMatches] = useState<{ vendorId: string; legalName: string }[]>([]);
  const [masterChoice, setMasterChoice] = useState("");
  const needsMasterChoice = matches.length > 0 && !masterChoice;
  const [createdPayee, setCreatedPayee] = useState<ExternalPayeeOption | null>(
    null,
  );
  const [invitationSent, setInvitationSent] = useState(false);
  const [invitationExpiresAt, setInvitationExpiresAt] = useState<string | null>(
    null,
  );
  const [invitationNotice, setInvitationNotice] = useState<string | null>(null);

  const name = nameDraft ?? initialSupplierName;
  const isSubmitting = createPayee.isPending || sendInvitation.isPending;

  function resetState() {
    setStep("details");
    setNameDraft(null);
    setMatches([]);
    setMasterChoice("");
    setContactEmail("");
    setCategory(DEFAULT_EXTERNAL_SUPPLIER_CATEGORY);
    setTaxId("");
    setCreatedPayee(null);
    setInvitationSent(false);
    setInvitationExpiresAt(null);
    setInvitationNotice(null);
    createPayee.reset();
    sendInvitation.reset();
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSubmitting) return;
    if (!nextOpen) {
      resetState();
    }
    onOpenChange(nextOpen);
  }

  function handleContinueToMethod() {
    if (!name.trim()) {
      toast.error("Please enter the supplier's legal name.");
      return;
    }
    if (!EMAIL_PATTERN.test(contactEmail.trim())) {
      toast.error("Please enter a valid supplier email address.");
      return;
    }
    setStep("method");
  }

  async function handleCreateAndSendLink(sendLinkNow: boolean) {
    if (!legalEntityId || legalEntityId === "all") {
      toast.error("Select an active legal entity before adding a supplier.");
      return;
    }
    if (isSubmitting) return;

    try {
      const payee = await createPayee.mutateAsync({
        legalEntityId,
        name: name.trim(),
        contactEmail: contactEmail.trim(),
        category,
        taxId: taxId.trim() || undefined,
        sendInvitation: false,
        ...(masterChoice === "distinct"
          ? { createDistinctVendor: true }
          : masterChoice ? { vendorId: masterChoice } : {}),
      });

      setCreatedPayee(payee);
      onSupplierCreated?.(payee);

      if (sendLinkNow && billPay.canEditInvoice) {
        try {
          const inviteResult = await sendInvitation.mutateAsync({
            legalEntityId,
            externalPayeeId: payee.externalPayeeId,
          });
          setInvitationSent(true);
          setInvitationExpiresAt(inviteResult.expiresAt ?? null);
          setInvitationNotice(null);
          toast.success("External supplier added and secure link emailed.");
        } catch (inviteError) {
          setInvitationSent(false);
          setInvitationExpiresAt(null);
          const msg = getApiErrorMessage(
            inviteError,
            "Supplier was created, but the secure link could not be emailed right now.",
          );
          setInvitationNotice(msg);
          toast.warning(msg);
        }
      } else {
        setInvitationSent(false);
        setInvitationExpiresAt(null);
        setInvitationNotice(
          sendLinkNow && !billPay.canEditInvoice
            ? "Supplier created. A Finance user with edit permissions can email the secure details link."
            : "Supplier created for draft bills. You can send the secure details link anytime from the bill or My Vendors.",
        );
        toast.success("External supplier added.");
      }

      setStep("link_sent");
    } catch (error) {
      const response = getApiErrorResponseData(error);
      const details = response.code ? response : asRecord(response.data);
      if (details.code === "SUPPLIER_MASTER_MATCH" && Array.isArray(details.candidates)) {
        const candidates = details.candidates.map(asRecord).flatMap((candidate) =>
          typeof candidate.vendorId === "string" && typeof candidate.legalName === "string"
            ? [{ vendorId: candidate.vendorId, legalName: candidate.legalName }]
            : [],
        );
        if (candidates.length) {
          setMatches(candidates);
          setMasterChoice("");
          return;
        }
      }
      toast.error(
        getApiErrorMessage(error, "Could not add the external supplier."),
      );
    }
  }

  const steps: { key: ModalStep; number: number; label: string }[] = [
    { key: "details", number: 1, label: "Supplier Identity" },
    { key: "method", number: 2, label: "Payment Collection" },
    { key: "link_sent", number: 3, label: "Confirmation" },
  ];

  const activeStepIndex = steps.findIndex((s) => s.key === step);
  const formattedExpiry = formatExpiry(invitationExpiresAt ?? undefined);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl w-[95vw] rounded-[16px] p-0 overflow-hidden">
        <div className="p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 pb-4 border-b border-black/[0.06]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f6f2] text-[#087f70]">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-[16px] font-bold text-[#10231d]">
                  Add External Supplier
                </DialogTitle>
                <DialogDescription className="text-[12px] text-[#68726d]">
                  {source === "create_bill"
                    ? "Register an off-platform supplier for this bill. New external suppliers are available for drafts until Finance confirms their bank details."
                    : "Register an off-platform supplier and email a 72-hour secure link to collect their settlement bank details."}
                </DialogDescription>
              </div>
            </div>

            {/* Step Indicator */}
            <div className="flex items-center gap-3 pt-3 text-[12px]">
              {steps.map((s, idx) => {
                const isActive = idx === activeStepIndex;
                const isDone = idx < activeStepIndex;
                return (
                  <div
                    key={s.key}
                    className={`flex items-center gap-1.5 ${
                      isActive
                        ? "font-semibold text-[#087f70]"
                        : isDone
                          ? "font-medium text-[#10231d]"
                          : "text-[#84908a]"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                        isActive
                          ? "bg-[#087f70] text-white"
                          : isDone
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-[#f3f5f4] text-[#68726d]"
                      }`}
                    >
                      {isDone ? "✓" : s.number}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </div>
                );
              })}
            </div>
          </DialogHeader>

          {/* STEP 1: SUPPLIER IDENTITY */}
          {step === "details" && (
            <div className="space-y-4 py-5">
              <div className="space-y-1.5">
                <Label
                  htmlFor="add-ext-supplier-name"
                  className="text-[12px] font-semibold text-[#10231d]"
                >
                  Supplier Legal Name <span className="text-[#d33d44]">*</span>
                </Label>
                <Input
                  id="add-ext-supplier-name"
                  value={name}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={180}
                  placeholder="e.g. Lagos Fleet & Logistics Ltd"
                  className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="add-ext-supplier-email"
                  className="text-[12px] font-semibold text-[#10231d]"
                >
                  Supplier Contact Email{" "}
                  <span className="text-[#d33d44]">*</span>
                </Label>
                <Input
                  id="add-ext-supplier-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  maxLength={254}
                  placeholder="accounts@supplier.com"
                  className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                />
                <p className="text-[11px] text-[#68726d]">
                  The one-time 72-hour secure bank details link is sent to this
                  email address.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[12px] font-semibold text-[#10231d]">
                    Category
                  </Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-[10px]">
                      {EXTERNAL_SUPPLIER_CATEGORIES.map((item) => (
                        <SelectItem
                          key={item}
                          value={item}
                          className="text-[13px]"
                        >
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="add-ext-supplier-tin"
                    className="text-[12px] font-semibold text-[#10231d]"
                  >
                    Tax ID / TIN{" "}
                    <span className="font-normal text-[#84908a]">
                      (Optional)
                    </span>
                  </Label>
                  <Input
                    id="add-ext-supplier-tin"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    maxLength={64}
                    placeholder="e.g. 12345678-0001"
                    className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                  />
                </div>
              </div>

              <div className="rounded-[10px] border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[12px] text-amber-950">
                New external suppliers can be selected on{" "}
                <strong>Draft bills</strong> immediately. Bill submission is
                unlocked once Finance reviews and confirms the supplier&apos;s
                bank details.
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleContinueToMethod}
                  disabled={!name.trim() || !contactEmail.trim()}
                  className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] text-[13px] font-semibold text-white hover:bg-[#076b5e]"
                >
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </DialogFooter>
            </div>
          )}

          {/* STEP 2: COLLECTION METHOD */}
          {step === "method" && (
            <div className="space-y-4 py-5">
              <div className="rounded-[10px] border border-black/[0.06] bg-[#f8fafa] px-3.5 py-2.5 text-[12px]">
                <span className="text-[#68726d]">Supplier: </span>
                <strong className="text-[#10231d]">{name.trim()}</strong>
                <span className="mx-1.5 text-[#84908a]">·</span>
                <span className="text-[#52605b]">{contactEmail.trim()}</span>
              </div>

              {matches.length > 0 && (
                <fieldset className="space-y-2 rounded-lg border p-3 text-sm">
                  <legend className="px-1 font-medium">Choose a vendor master record</legend>
                  {matches.map((match) => (
                    <label key={match.vendorId} className="flex items-start gap-2">
                      <input type="radio" name="master-choice" value={match.vendorId}
                        checked={masterChoice === match.vendorId} onChange={() => setMasterChoice(match.vendorId)} />
                      <span>{match.legalName}<small className="block text-slate-500">{match.vendorId}</small></span>
                    </label>
                  ))}
                  <label className="flex items-center gap-2">
                    <input type="radio" name="master-choice" checked={masterChoice === "distinct"}
                      onChange={() => setMasterChoice("distinct")} />
                    Create a separate record for a different business
                  </label>
                </fieldset>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Active Option: Send Secure Link */}
                <div className="relative flex flex-col justify-between rounded-[12px] border-2 border-[#087f70] bg-[#f0faf8]/70 p-4 text-left">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#087f70] text-white">
                        <Mail className="h-4 w-4" />
                      </div>
                      <span className="rounded-full bg-[#e7f6f2] px-2 py-0.5 text-[10px] font-bold text-[#087f70]">
                        Recommended
                      </span>
                    </div>
                    <h3 className="text-[13px] font-bold text-[#10231d]">
                      Send 72-Hour Secure Link
                    </h3>
                    <p className="text-[11px] leading-relaxed text-[#52605b]">
                      Email a one-time link to the supplier so they can submit
                      their settlement bank account and optional business
                      details directly.
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-[#087f70]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Finance reviews &amp; confirms before bills submit
                  </div>
                </div>

                {/* Coming Soon Option: Manual Entry */}
                <div
                  aria-disabled="true"
                  className="relative flex flex-col justify-between rounded-[12px] border border-dashed border-black/[0.12] bg-[#f9faf9] p-4 text-left opacity-70"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eef1f0] text-[#68726d]">
                        <Landmark className="h-4 w-4" />
                      </div>
                      <span className="rounded-full bg-[#eef1f0] px-2 py-0.5 text-[10px] font-semibold text-[#52605b]">
                        Coming Soon
                      </span>
                    </div>
                    <h3 className="text-[13px] font-bold text-[#52605b]">
                      Manual Bank Entry
                    </h3>
                    <p className="text-[11px] leading-relaxed text-[#68726d]">
                      Enter verified supplier bank details directly on behalf of
                      the supplier. Pending backend API support.
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#84908a]">
                    <Clock className="h-3.5 w-3.5" />
                    Use Secure Link or Save for Draft
                  </div>
                </div>
              </div>

              <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => { setMatches([]); setMasterChoice(""); setStep("details"); }}
                  className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] text-[13px]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSubmitting || needsMasterChoice}
                    onClick={() => void handleCreateAndSendLink(false)}
                    className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                  >
                    Save for Draft Only
                  </Button>
                  <Button
                    type="button"
                    disabled={isSubmitting || needsMasterChoice}
                    onClick={() => void handleCreateAndSendLink(true)}
                    className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] text-[13px] font-semibold text-white hover:bg-[#076b5e]"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending Link...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Create &amp; Email Secure Link
                      </>
                    )}
                  </Button>
                </div>
              </DialogFooter>
            </div>
          )}

          {/* STEP 3: CONFIRMATION / LINK SENT */}
          {step === "link_sent" && createdPayee && (
            <div className="space-y-4 py-5">
              <div
                className={`rounded-[12px] border p-4 space-y-2.5 ${
                  invitationSent
                    ? "border-[#c8ece4] bg-[#f0faf8]"
                    : "border-amber-200 bg-amber-50/70"
                }`}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-5 w-5 shrink-0 ${
                      invitationSent ? "text-[#087f70]" : "text-amber-700"
                    }`}
                  />
                  <h3 className="text-[14px] font-bold text-[#10231d]">
                    {invitationSent
                      ? "Secure 72-Hour Link Emailed"
                      : "External Supplier Created"}
                  </h3>
                </div>
                <p className="text-[12px] leading-relaxed text-[#52605b]">
                  {invitationSent ? (
                    <>
                      A one-time supplier details link has been emailed to{" "}
                      <strong className="text-[#10231d]">
                        {createdPayee.contactEmail}
                      </strong>{" "}
                      for{" "}
                      <strong className="text-[#10231d]">
                        {createdPayee.name}
                      </strong>
                      .
                    </>
                  ) : (
                    invitationNotice
                  )}
                </p>
                {formattedExpiry && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#087f70] border border-[#c8ece4]">
                    <Clock className="h-3.5 w-3.5" />
                    Link expires {formattedExpiry}
                  </div>
                )}
              </div>

              <div className="rounded-[10px] border border-black/[0.06] bg-[#f8fafa] p-3.5 text-[12px] space-y-1">
                <p className="font-semibold text-[#10231d]">What happens next</p>
                <p className="text-[#68726d]">
                  1. You can draft bills for{" "}
                  <strong>{createdPayee.name}</strong> right now.
                </p>
                <p className="text-[#68726d]">
                  2. Once the supplier submits their bank details, Finance
                  reviews and confirms them to unlock bill submission.
                </p>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => handleOpenChange(false)}
                  className="h-10 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e]"
                >
                  {source === "create_bill" ? "Continue to Bill" : "Done"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
