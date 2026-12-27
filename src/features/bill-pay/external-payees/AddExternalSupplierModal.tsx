"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Info,
  Landmark,
  Loader2,
  Mail,
  Save,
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
import { asRecord, getApiErrorMessage, getApiErrorResponseData } from "@/lib/types/api-error";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  evaluateEmailCheckForExternalSupplier,
  useVendorNetworkEmailCheck,
  useMasterVendorDetail,
} from "@/queries/vendors/vendor-network";
import {
  DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
  EXTERNAL_SUPPLIER_CATEGORIES,
} from "../shared/external-supplier-categories";
import { NIGERIAN_BANKS, OTHER_BANK_VALUE } from "../shared/nigerian-banks";
import {
  EXTERNAL_SUPPLIER_STATUS_META,
  parseDraftIncompleteErrors,
  type ExternalSupplierPaymentType,
} from "./status";
import {
  toExternalPayeeOptionFromCreate,
  useCreateExternalPayee,
  useCreateExternalPayeeDraft,
  useExternalPayeeDraft,
  useSubmitExternalPayeeDraft,
  useUpdateExternalPayeeDraft,
  type CreateExternalPayeeResult,
  type ExternalPayeeDraft,
  type ExternalPayeeOption,
} from "./queries";

import { externalPayeeCreationNotice } from "./creation-notice";
import { SupplierMasterChoice } from "./SupplierMasterChoice";

interface AddExternalSupplierModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  legalEntityId: string;
  initialSupplierName?: string;
  draftId?: string | null;
  source?: "vendors" | "create_bill";
  onSupplierCreated?: (payee: ExternalPayeeOption) => void;
  onDraftSaved?: (draft: ExternalPayeeDraft) => void;
}

type ModalStep = "details" | "method" | "confirmation";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STEP_ONE_FIELDS = new Set([
  "name",
  "preferredContactName",
  "contactEmail",
  "category",
  "taxId",
]);

function resolveBankSelection(bankName?: string): {
  selectedBank: string;
  customBankName: string;
} {
  const clean = bankName?.trim() || "";
  if (!clean) return { selectedBank: "", customBankName: "" };
  const match = NIGERIAN_BANKS.find(
    (bank) => bank.name.toLowerCase() === clean.toLowerCase(),
  );
  if (match) return { selectedBank: match.name, customBankName: "" };
  return { selectedBank: OTHER_BANK_VALUE, customBankName: clean };
}

export function AddExternalSupplierModal({
  open,
  onOpenChange,
  legalEntityId,
  initialSupplierName = "",
  draftId = null,
  source = "vendors",
  onSupplierCreated,
  onDraftSaved,
}: AddExternalSupplierModalProps) {
  const router = useRouter();
  const createPayee = useCreateExternalPayee();
  const createDraft = useCreateExternalPayeeDraft();
  const updateDraft = useUpdateExternalPayeeDraft();
  const submitDraft = useSubmitExternalPayeeDraft();

  const draftQuery = useExternalPayeeDraft(
    legalEntityId,
    draftId || "",
    open && Boolean(draftId),
  );

  const [step, setStep] = useState<ModalStep>("details");
  const [activeDraftId, setActiveDraftId] = useState<string | null>(draftId);
  const [hydratedDraftId, setHydratedDraftId] = useState<string | null>(null);
  const [hydratedSnapshot, setHydratedSnapshot] = useState<string | null>(null);
  const [maskedSavedAccount, setMaskedSavedAccount] = useState<string | null>(
    null,
  );

  // Step 1: Identity
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [preferredContactName, setPreferredContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [category, setCategory] = useState<string>(
    DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
  );
  const [taxId, setTaxId] = useState("");
  const [matches, setMatches] = useState<{ vendorId: string; legalName: string }[]>([]);
  const [masterChoice, setMasterChoice] = useState("");
  const chosenMasterId = masterChoice && masterChoice !== "distinct" ? masterChoice : "";
  const chosenMasterQuery = useMasterVendorDetail(chosenMasterId, open && Boolean(chosenMasterId));
  const chosenMaster = asRecord(chosenMasterQuery.data?.data ?? chosenMasterQuery.data);
  const isMasterChoiceLoading = Boolean(chosenMasterId) && chosenMasterQuery.isLoading;
  const isMasterChoiceUnavailable = Boolean(chosenMasterId) &&
    (chosenMasterQuery.isError || (!chosenMasterQuery.isLoading && chosenMaster.vendorId !== chosenMasterId));

  // Step 2: Setup method & manual-only fields
  const [paymentType, setPaymentType] =
    useState<ExternalSupplierPaymentType>("link");
  const [address, setAddress] = useState("");
  const [rcNumber, setRcNumber] = useState("");
  const [selectedBank, setSelectedBank] = useState("");
  const [customBankName, setCustomBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  // Validation & Result
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] =
    useState<CreateExternalPayeeResult | null>(null);

  const name = nameDraft ?? initialSupplierName;
  const resolvedBankName =
    selectedBank === OTHER_BANK_VALUE ? customBankName.trim() : selectedBank;

  const debouncedEmail = useDebouncedValue(contactEmail.trim(), 350);
  const isValidContactEmail = EMAIL_PATTERN.test(debouncedEmail);
  const emailCheckQuery = useVendorNetworkEmailCheck(
    debouncedEmail,
    open && step === "details" && isValidContactEmail,
    legalEntityId,
  );
  const emailCheck = isValidContactEmail ? emailCheckQuery.data : undefined;
  const emailDecision = evaluateEmailCheckForExternalSupplier(emailCheck);
  const isEmailBlocked =
    emailDecision === "blocked" ||
    emailDecision === "existing_in_entity" ||
    emailDecision === "existing_registered_vendor";
  const isEmailCheckPending =
    EMAIL_PATTERN.test(contactEmail.trim()) &&
    (contactEmail.trim() !== debouncedEmail || emailCheckQuery.isFetching);

  const isSubmitting =
    createPayee.isPending ||
    createDraft.isPending ||
    updateDraft.isPending ||
    submitDraft.isPending;

  // Hydrate form when opening an existing draft
  useEffect(() => {
    if (!open || !draftId || draftQuery.isFetching) return;
    if (!draftQuery.data || hydratedDraftId === draftQuery.data.draftId) return;

    const d = draftQuery.data.data ?? {};
    const bank = resolveBankSelection(d.bankName);

    setActiveDraftId(draftQuery.data.draftId);
    setMasterChoice(d.createDistinctVendor ? "distinct" : d.vendorId || "");
    setHydratedDraftId(draftQuery.data.draftId);
    setMaskedSavedAccount(draftQuery.data.maskedAccountNumber ?? null);
    setNameDraft(d.name ?? "");
    setPreferredContactName(d.preferredContactName ?? "");
    setContactEmail(d.contactEmail ?? "");
    setCategory(d.category || DEFAULT_EXTERNAL_SUPPLIER_CATEGORY);
    setTaxId(d.taxId ?? "");
    setPaymentType(d.paymentType === "manual" ? "manual" : "link");
    setAddress(d.address ?? "");
    setRcNumber(d.rcNumber ?? "");
    setSelectedBank(bank.selectedBank);
    setCustomBankName(bank.customBankName);
    setAccountName(d.accountName ?? "");
    setAccountNumber("");
    setHydratedSnapshot(
      JSON.stringify({
        vendorId: d.vendorId || null,
        createDistinctVendor: d.createDistinctVendor === true,
        name: d.name?.trim() || undefined,
        preferredContactName: d.preferredContactName?.trim() || undefined,
        contactEmail: d.contactEmail?.trim() || undefined,
        category: d.category || DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
        paymentType: d.paymentType === "manual" ? "manual" : "link",
        taxId: d.taxId?.trim() || undefined,
        address: d.paymentType === "manual" ? d.address?.trim() || undefined : undefined,
        rcNumber: d.paymentType === "manual" ? d.rcNumber?.trim() || undefined : undefined,
        bankName: d.paymentType === "manual" ? d.bankName?.trim() || undefined : undefined,
        accountName: d.paymentType === "manual" ? d.accountName?.trim() || undefined : undefined,
        accountNumber: undefined,
      }),
    );
    setFieldErrors({});
    setFormError(null);
  }, [open, draftId, draftQuery.data, draftQuery.isFetching, hydratedDraftId]);

  function resetState() {
    setStep("details");
    setActiveDraftId(null);
    setHydratedDraftId(null);
    setHydratedSnapshot(null);
    setMaskedSavedAccount(null);
    setMatches([]);
    setMasterChoice("");
    setNameDraft(null);
    setPreferredContactName("");
    setContactEmail("");
    setCategory(DEFAULT_EXTERNAL_SUPPLIER_CATEGORY);
    setTaxId("");
    setPaymentType("link");
    setAddress("");
    setRcNumber("");
    setSelectedBank("");
    setCustomBankName("");
    setAccountName("");
    setAccountNumber("");
    setFieldErrors({});
    setFormError(null);
    setCreatedResult(null);
    createPayee.reset();
    createDraft.reset();
    updateDraft.reset();
    submitDraft.reset();
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSubmitting) return;
    if (!nextOpen) {
      resetState();
    }
    onOpenChange(nextOpen);
  }

  function clearMasterChoiceForIdentityEdit() {
    setMasterChoice("");
    setMatches([]);
    setFormError(null);
  }

  function clearFieldError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  // Section 8: clear manual-only fields when switching from Manual to Secure link
  function handlePaymentTypeChange(nextType: ExternalSupplierPaymentType) {
    setPaymentType(nextType);
    setFormError(null);
    if (nextType === "link") {
      setAddress("");
      setRcNumber("");
      setSelectedBank("");
      setCustomBankName("");
      setAccountName("");
      setAccountNumber("");
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.address;
        delete next.rcNumber;
        delete next.bankName;
        delete next.accountName;
        delete next.accountNumber;
        return next;
      });
    }
  }

  function handleContinueToMethod() {
    const errors: Record<string, string> = {};
    if (!name.trim()) {
      errors.name = "Enter the supplier's legal name.";
    }
    if (!EMAIL_PATTERN.test(contactEmail.trim())) {
      errors.contactEmail = "Enter a valid supplier email address.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    if (isEmailCheckPending || isMasterChoiceLoading || isMasterChoiceUnavailable) return;
    if (isEmailBlocked) {
      setFormError(
        emailCheck?.message ||
          "This email already exists on Villeto. Use the recommended next action instead.",
      );
      return;
    }
    setFieldErrors({});
    setFormError(null);
    setStep("method");
  }

  function buildDraftInput() {
    const manualFields =
      paymentType === "manual"
        ? {
            address: address.trim() || undefined,
            rcNumber: rcNumber.trim() || undefined,
            bankName: resolvedBankName || undefined,
            accountName: accountName.trim() || undefined,
            accountNumber: accountNumber.replace(/\D/g, "") || undefined,
          }
        : {};

    return {
      legalEntityId,
      vendorId: masterChoice && masterChoice !== "distinct" ? masterChoice : null,
      createDistinctVendor: masterChoice === "distinct",
      name: name.trim() || undefined,
      preferredContactName: preferredContactName.trim() || undefined,
      contactEmail: contactEmail.trim() || undefined,
      category: category || undefined,
      paymentType,
      taxId: taxId.trim() || undefined,
      ...manualFields,
    };
  }

  async function handleSaveDraft() {
    if (!legalEntityId || legalEntityId === "all") {
      toast.error("Select an active legal entity before saving a draft.");
      return;
    }
    if (!name.trim() && !contactEmail.trim()) {
      setFieldErrors({
        name: "Enter at least a supplier name or email to save a draft.",
      });
      return;
    }
    if (isSubmitting) return;

    setFormError(null);
    try {
      const saved = activeDraftId
        ? await updateDraft.mutateAsync({
            draftId: activeDraftId,
            ...buildDraftInput(),
          })
        : await createDraft.mutateAsync(buildDraftInput());

      setActiveDraftId(saved.draftId);
      setMaskedSavedAccount(saved.maskedAccountNumber ?? null);
      if (saved.maskedAccountNumber) {
        // Clear raw account number from form state once encrypted & saved
        setAccountNumber("");
      }
      toast.success("Supplier draft saved for later.");
      onDraftSaved?.(saved);
      handleOpenChange(false);
    } catch (error) {
      const msg = getApiErrorMessage(error, "Could not save supplier draft.");
      setFormError(msg);
      toast.error(msg);
    }
  }

  function validateBeforeSubmit(): boolean {
    const errors: Record<string, string> = {};
    if (!name.trim()) {
      errors.name = "Enter the supplier's legal name.";
    }
    if (!EMAIL_PATTERN.test(contactEmail.trim())) {
      errors.contactEmail = "Enter a valid supplier email address.";
    }

    if (paymentType === "manual") {
      if (!resolvedBankName) {
        errors.bankName = "Select or enter the settlement bank name.";
      }
      if (!accountName.trim()) {
        errors.accountName = "Enter the bank account holder name.";
      }
      const digits = accountNumber.replace(/\D/g, "");
      if (!digits && !maskedSavedAccount) {
        errors.accountNumber = "Enter the bank account number.";
      } else if (digits && digits.length !== 10) {
        errors.accountNumber = "Enter a valid 10-digit account number.";
      }
      if (!address.trim()) {
        errors.address = "Enter the supplier's registered address.";
      }
      if (!rcNumber.trim()) {
        errors.rcNumber = "Enter the supplier's RC / registration number.";
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (Object.keys(errors).some((k) => STEP_ONE_FIELDS.has(k))) {
        setStep("details");
      }
      return false;
    }

    setFieldErrors({});
    return true;
  }

  async function handleSubmitSupplier() {
    if (!legalEntityId || legalEntityId === "all") {
      toast.error("Select an active legal entity before adding a supplier.");
      return;
    }
    if (isSubmitting) return;
    if (!validateBeforeSubmit()) return;

    setFormError(null);

    try {
      let result: CreateExternalPayeeResult;

      if (activeDraftId) {
        const draftPayload = buildDraftInput();
        const currentSnapshot = JSON.stringify({
          vendorId: draftPayload.vendorId,
          createDistinctVendor: draftPayload.createDistinctVendor,
          name: draftPayload.name,
          preferredContactName: draftPayload.preferredContactName,
          contactEmail: draftPayload.contactEmail,
          category: draftPayload.category,
          paymentType: draftPayload.paymentType,
          taxId: draftPayload.taxId,
          address: draftPayload.address,
          rcNumber: draftPayload.rcNumber,
          bankName: draftPayload.bankName,
          accountName: draftPayload.accountName,
          accountNumber: draftPayload.accountNumber,
        });

        // Only PATCH if the user actually modified fields after restoring the draft,
        // and skip intermediate invalidation since we are immediately submitting.
        if (hydratedSnapshot !== currentSnapshot) {
          await updateDraft.mutateAsync({
            draftId: activeDraftId,
            skipInvalidate: true,
            ...draftPayload,
          });
        }
        result = await submitDraft.mutateAsync({
          legalEntityId,
          draftId: activeDraftId,
          skipRefetch: source === "vendors",
        });
      } else {
        // Section 14: creating with paymentType="link" sends the invitation automatically.
        // Do NOT call POST .../details-invitations again after creation.
        result = await createPayee.mutateAsync({
          legalEntityId,
          skipRefetch: source === "vendors",
          name: name.trim(),
          ...(masterChoice === "distinct"
            ? { createDistinctVendor: true }
            : masterChoice ? { vendorId: masterChoice } : {}),
          preferredContactName: preferredContactName.trim() || undefined,
          contactEmail: contactEmail.trim(),
          category,
          paymentType,
          taxId: taxId.trim() || undefined,
          ...(paymentType === "manual"
            ? {
                address: address.trim(),
                rcNumber: rcNumber.trim(),
                bankName: resolvedBankName,
                accountName: accountName.trim(),
                accountNumber: accountNumber.replace(/\D/g, ""),
              }
            : {}),
        });
      }

      // Clear sensitive account number from component state immediately
      setAccountNumber("");
      setCreatedResult(result);
      const createdPayee = toExternalPayeeOptionFromCreate(result, category);
      onSupplierCreated?.(createdPayee);

      const notice = externalPayeeCreationNotice(result);
      toast[notice.level](notice.message);

      setStep("confirmation");
    } catch (error) {
      const payload = getApiErrorResponseData(error);
      const response = asRecord(payload.data ?? payload);
      if (response.code === "SUPPLIER_MASTER_MATCH" && Array.isArray(response.candidates)) {
        setMatches(response.candidates.map((candidate) => {
          const row = asRecord(candidate);
          return { vendorId: String(row.vendorId), legalName: String(row.legalName) };
        }));
        setFormError("Choose the matching supplier master or confirm this is a distinct business.");
        setStep("details");
        return;
      }
      const parsed = parseDraftIncompleteErrors(error);
      if (parsed.isIncomplete && Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors(parsed.fieldErrors);
        setFormError(parsed.message);
        if (
          Object.keys(parsed.fieldErrors).some((k) => STEP_ONE_FIELDS.has(k))
        ) {
          setStep("details");
        }
        toast.error(parsed.message);
        return;
      }

      const msg = getApiErrorMessage(
        error,
        "Could not add the external supplier.",
      );
      setFormError(msg);
      toast.error(msg);
    }
  }

  const steps: { key: ModalStep; number: number; label: string }[] = [
    { key: "details", number: 1, label: "Supplier Identity" },
    { key: "method", number: 2, label: "Setup Method" },
    { key: "confirmation", number: 3, label: "Confirmation" },
  ];

  const activeStepIndex = steps.findIndex((s) => s.key === step);
  const createdStatus =
    createdResult?.paymentMethodType === "manual" ? "active" : "pending";
  const createdStatusMeta = EXTERNAL_SUPPLIER_STATUS_META[createdStatus];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl w-[95vw] max-h-[90vh] flex flex-col rounded-[16px] p-0 overflow-hidden">
        <DialogHeader className="shrink-0 space-y-1.5 px-6 pt-6 pb-4 border-b border-black/[0.06] bg-white">
          <div className="flex items-center gap-3 pr-8">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f6f2] text-[#087f70]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-[16px] font-bold text-[#10231d]">
                {activeDraftId
                  ? "Resume External Supplier Draft"
                  : "Add External Supplier"}
              </DialogTitle>
              <DialogDescription className="text-[12px] text-[#68726d]">
                {source === "create_bill"
                  ? "Enter verified bank details manually to activate immediately, or email a secure one-time link to the supplier."
                  : "Set up an off-platform supplier manually, send a secure link, or save a draft for later."}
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

        <div className="flex-1 min-h-0 overflow-y-auto px-6">

          {draftId && (draftQuery.isLoading || (!hydratedDraftId && draftQuery.isFetching)) ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2 text-[13px] text-[#68726d]">
              <Loader2 className="h-6 w-6 animate-spin text-[#087f70]" />
              Restoring supplier draft...
            </div>
          ) : (
            <>
              {formError && step !== "confirmation" && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* STEP 1: SUPPLIER IDENTITY */}
              {step === "details" && (
                <div className="space-y-4 py-5">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="add-ext-supplier-name"
                      className="text-[12px] font-semibold text-[#10231d]"
                    >
                      Supplier Legal Name{" "}
                      <span className="text-[#d33d44]">*</span>
                    </Label>
                    <Input
                      id="add-ext-supplier-name"
                      value={name}
                      onChange={(e) => {
                        if (e.target.value !== name) clearMasterChoiceForIdentityEdit();
                        setNameDraft(e.target.value);
                        clearFieldError("name");
                      }}
                      maxLength={180}
                      placeholder="e.g. Northwind Facility Services"
                      className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                    />
                    {fieldErrors.name && (
                      <p className="text-[11px] text-[#d33d44]">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="add-ext-supplier-contact"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Preferred Contact Name{" "}
                        <span className="font-normal text-[#84908a]">
                          (Optional)
                        </span>
                      </Label>
                      <Input
                        id="add-ext-supplier-contact"
                        value={preferredContactName}
                        onChange={(e) => {
                          setPreferredContactName(e.target.value);
                          clearFieldError("preferredContactName");
                        }}
                        maxLength={180}
                        placeholder="e.g. Amaka Obi"
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="add-ext-supplier-email"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Contact Email <span className="text-[#d33d44]">*</span>
                      </Label>
                      <div className="relative">
                        <Input
                          id="add-ext-supplier-email"
                          type="email"
                          value={contactEmail}
                          onChange={(e) => {
                            if (e.target.value !== contactEmail) clearMasterChoiceForIdentityEdit();
                            setContactEmail(e.target.value);
                            clearFieldError("contactEmail");
                            setFormError(null);
                          }}
                          maxLength={254}
                          placeholder="accounts@supplier.com"
                          className="h-10 rounded-[10px] border-black/[0.08] pr-8 text-[13px]"
                        />
                        {isEmailCheckPending && (
                          <Loader2 className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#087f70]" />
                        )}
                      </div>
                      {fieldErrors.contactEmail && (
                        <p className="text-[11px] text-[#d33d44]">
                          {fieldErrors.contactEmail}
                        </p>
                      )}
                      {!isEmailCheckPending &&
                        emailDecision === "available" && (
                          <p className="flex items-center gap-1 text-[11px] font-medium text-[#087f70]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Email available — ready for the next step
                          </p>
                        )}
                    </div>
                  </div>

                  {/* Linkable company external supplier (`nextAction: "link"` / `"existing"` in another entity) */}
                  {!isEmailCheckPending &&
                    emailDecision === "link_company_supplier" &&
                    emailCheck && (
                      <div className="rounded-[10px] border border-[#c8ece4] bg-[#f0faf8] p-3.5 space-y-1.5">
                        <div className="flex items-start gap-2">
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#087f70]" />
                          <div className="space-y-1">
                            <p className="text-[12px] font-bold text-[#10231d]">
                              Existing company supplier — link to this legal
                              entity
                            </p>
                            <p className="text-[12px] leading-snug text-[#52605b]">
                              {emailCheck.message ||
                                "This external supplier already exists in another legal entity of your company. Continue to link and configure them for this legal entity."}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                  {/* Hard-blocked or conflicting existing identity (`block` / `existing`) */}
                  {!isEmailCheckPending && isEmailBlocked && emailCheck && (
                    <div
                      role="alert"
                      className={`rounded-[10px] border p-3.5 space-y-2.5 ${
                        emailDecision === "blocked"
                          ? "border-rose-200 bg-rose-50/80"
                          : "border-amber-200 bg-amber-50/80"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {emailDecision === "blocked" ? (
                          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                        ) : (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        )}
                        <div className="space-y-1">
                          <p
                            className={`text-[12px] font-bold ${
                              emailDecision === "blocked"
                                ? "text-rose-950"
                                : "text-amber-950"
                            }`}
                          >
                            {emailDecision === "blocked"
                              ? "Cannot use this email"
                              : emailDecision === "existing_in_entity"
                                ? "External supplier already linked to this legal entity"
                                : "Already a Registered Villeto Vendor"}
                          </p>
                          <p
                            className={`text-[12px] leading-snug ${
                              emailDecision === "blocked"
                                ? "text-rose-900"
                                : "text-amber-900"
                            }`}
                          >
                            {emailCheck.message ||
                              (emailDecision === "existing_in_entity"
                                ? "This external supplier is already linked to the selected legal entity."
                                : emailDecision === "existing_registered_vendor"
                                  ? "This email belongs to a registered Villeto vendor. Use Registered Vendors instead of creating an external supplier."
                                  : "This email belongs to an existing Villeto user account and cannot be used to create an external supplier.")}
                          </p>
                        </div>
                      </div>

                      {emailDecision !== "blocked" &&
                        (source === "create_bill" ? (
                          <p className="text-[11px] font-medium text-amber-950">
                            Close this modal and select the existing{" "}
                            {emailDecision === "existing_registered_vendor"
                              ? "Villeto vendor"
                              : "external supplier"}{" "}
                            directly from the supplier dropdown.
                          </p>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {emailDecision === "existing_in_entity" && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                  handleOpenChange(false);
                                  router.push("/vendors?tab=external");
                                }}
                                className="h-8 gap-1.5 rounded-[8px] bg-[#087f70] text-[12px] font-semibold text-white hover:bg-[#076b5e]"
                              >
                                Go to External Suppliers
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {emailDecision === "existing_registered_vendor" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  handleOpenChange(false);
                                  router.push("/vendors");
                                }}
                                className="h-8 gap-1.5 rounded-[8px] border-[#087f70]/40 bg-white text-[12px] font-semibold text-[#087f70] hover:bg-[#f0faf8]"
                              >
                                View Registered Vendors
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        ))}
                    </div>
                  )}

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
                        onChange={(e) => {
                          if (e.target.value !== taxId) clearMasterChoiceForIdentityEdit();
                          setTaxId(e.target.value);
                          clearFieldError("taxId");
                        }}
                        maxLength={64}
                        placeholder="e.g. TIN-TEST-014"
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>
                  </div>

                  <SupplierMasterChoice
                    choice={masterChoice}
                    selected={chosenMaster.vendorId === chosenMasterId && typeof chosenMaster.legalName === "string"
                      ? { vendorId: chosenMasterId, legalName: chosenMaster.legalName } : undefined}
                    loading={isMasterChoiceLoading}
                    unavailable={isMasterChoiceUnavailable}
                    candidates={matches}
                    onChange={setMasterChoice}
                  />

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 sm:justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={() => void handleSaveDraft()}
                      className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] text-[13px]"
                    >
                      <Save className="h-4 w-4" />
                      Save for Later
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => handleOpenChange(false)}
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={handleContinueToMethod}
                        disabled={
                          !name.trim() ||
                          !contactEmail.trim() ||
                          isEmailCheckPending ||
                          isMasterChoiceLoading ||
                          isMasterChoiceUnavailable ||
                          isEmailBlocked
                        }
                        className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] text-[13px] font-semibold text-white hover:bg-[#076b5e]"
                      >
                        {isEmailCheckPending ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Checking email...
                          </>
                        ) : (
                          <>
                            Continue
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </Button>
                    </div>
                  </DialogFooter>
                </div>
              )}

              {/* STEP 2: SETUP METHOD */}
              {step === "method" && (
                <div className="space-y-4 py-5">
                  <div className="rounded-[10px] border border-black/[0.06] bg-[#f8fafa] px-3.5 py-2.5 text-[12px]">
                    <span className="text-[#68726d]">Supplier: </span>
                    <strong className="text-[#10231d]">{name.trim()}</strong>
                    <span className="mx-1.5 text-[#84908a]">·</span>
                    <span className="text-[#52605b]">
                      {contactEmail.trim()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Option 1: Secure Link */}
                    <button
                      type="button"
                      onClick={() => handlePaymentTypeChange("link")}
                      className={`relative flex flex-col justify-between rounded-[12px] p-4 text-left transition-all ${
                        paymentType === "link"
                          ? "border-2 border-[#087f70] bg-[#f0faf8]/70"
                          : "border border-black/[0.1] bg-white hover:border-[#087f70]/50"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                              paymentType === "link"
                                ? "bg-[#087f70] text-white"
                                : "bg-[#eef1f0] text-[#52605b]"
                            }`}
                          >
                            <Mail className="h-4 w-4" />
                          </div>
                          <span className="rounded-full bg-[#e7f6f2] px-2 py-0.5 text-[10px] font-bold text-[#087f70]">
                            Secure Link
                          </span>
                        </div>
                        <h3 className="text-[13px] font-bold text-[#10231d]">
                          Send Secure One-Time Link
                        </h3>
                        <p className="text-[11px] leading-relaxed text-[#52605b]">
                          Supplier enters their own bank details. Status starts
                          as <strong>Waiting for supplier</strong> until Finance
                          confirms.
                        </p>
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-[#087f70]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Requires Finance confirmation
                      </div>
                    </button>

                    {/* Option 2: Manual Entry */}
                    <button
                      type="button"
                      onClick={() => handlePaymentTypeChange("manual")}
                      className={`relative flex flex-col justify-between rounded-[12px] p-4 text-left transition-all ${
                        paymentType === "manual"
                          ? "border-2 border-[#087f70] bg-[#f0faf8]/70"
                          : "border border-black/[0.1] bg-white hover:border-[#087f70]/50"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                              paymentType === "manual"
                                ? "bg-[#087f70] text-white"
                                : "bg-[#eef1f0] text-[#52605b]"
                            }`}
                          >
                            <Landmark className="h-4 w-4" />
                          </div>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Active Immediately
                          </span>
                        </div>
                        <h3 className="text-[13px] font-bold text-[#10231d]">
                          Manual Bank Entry
                        </h3>
                        <p className="text-[11px] leading-relaxed text-[#52605b]">
                          Enter verified supplier address, RC number, and bank
                          account now. Supplier becomes <strong>Active</strong>{" "}
                          immediately.
                        </p>
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Ready for Bill Pay right away
                      </div>
                    </button>
                  </div>

                  {/* Manual-only fields */}
                  {paymentType === "manual" && (
                    <div className="space-y-4 rounded-[12px] border border-black/[0.08] bg-[#f8fafa] p-4">
                      <p className="text-[12px] font-bold text-[#10231d]">
                        Supplier &amp; Settlement Bank Details
                      </p>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="manual-ext-address"
                            className="text-[12px] font-semibold text-[#10231d]"
                          >
                            Registered Address{" "}
                            <span className="text-[#d33d44]">*</span>
                          </Label>
                          <Input
                            id="manual-ext-address"
                            value={address}
                            onChange={(e) => {
                              setAddress(e.target.value);
                              clearFieldError("address");
                            }}
                            maxLength={500}
                            placeholder="e.g. 14 Marina Road, Lagos"
                            className="h-9 rounded-[8px] border-black/[0.08] bg-white text-[13px]"
                          />
                          {fieldErrors.address && (
                            <p className="text-[11px] text-[#d33d44]">
                              {fieldErrors.address}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label
                            htmlFor="manual-ext-rc"
                            className="text-[12px] font-semibold text-[#10231d]"
                          >
                            RC / Registration Number{" "}
                            <span className="text-[#d33d44]">*</span>
                          </Label>
                          <Input
                            id="manual-ext-rc"
                            value={rcNumber}
                            onChange={(e) => {
                              setRcNumber(e.target.value);
                              clearFieldError("rcNumber");
                            }}
                            maxLength={64}
                            placeholder="e.g. RC-TEST-2026-014"
                            className="h-9 rounded-[8px] border-black/[0.08] bg-white text-[13px]"
                          />
                          {fieldErrors.rcNumber && (
                            <p className="text-[11px] text-[#d33d44]">
                              {fieldErrors.rcNumber}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label
                          htmlFor="manual-ext-bank"
                          className="text-[12px] font-semibold text-[#10231d]"
                        >
                          Bank Name <span className="text-[#d33d44]">*</span>
                        </Label>
                        <Select
                          value={selectedBank}
                          onValueChange={(value) => {
                            setSelectedBank(value);
                            if (value !== OTHER_BANK_VALUE) {
                              setCustomBankName("");
                            }
                            clearFieldError("bankName");
                          }}
                        >
                          <SelectTrigger
                            id="manual-ext-bank"
                            className="h-9 rounded-[8px] border-black/[0.08] bg-white text-[13px]"
                          >
                            <SelectValue placeholder="Select bank" />
                          </SelectTrigger>
                          <SelectContent className="rounded-[10px]">
                            {NIGERIAN_BANKS.map((bank) => (
                              <SelectItem
                                key={bank.code}
                                value={bank.name}
                                className="text-[13px]"
                              >
                                {bank.name}
                              </SelectItem>
                            ))}
                            <SelectItem
                              value={OTHER_BANK_VALUE}
                              className="text-[13px]"
                            >
                              Other Bank (Enter manually)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        {selectedBank === OTHER_BANK_VALUE && (
                          <Input
                            value={customBankName}
                            onChange={(e) => {
                              setCustomBankName(e.target.value);
                              clearFieldError("bankName");
                            }}
                            maxLength={120}
                            placeholder="Enter bank name"
                            className="mt-2 h-9 rounded-[8px] border-black/[0.08] bg-white text-[13px]"
                          />
                        )}
                        {fieldErrors.bankName && (
                          <p className="text-[11px] text-[#d33d44]">
                            {fieldErrors.bankName}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="manual-ext-account-name"
                            className="text-[12px] font-semibold text-[#10231d]"
                          >
                            Account Name{" "}
                            <span className="text-[#d33d44]">*</span>
                          </Label>
                          <Input
                            id="manual-ext-account-name"
                            value={accountName}
                            onChange={(e) => {
                              setAccountName(e.target.value);
                              clearFieldError("accountName");
                            }}
                            maxLength={180}
                            placeholder={name.trim() || "Account holder name"}
                            className="h-9 rounded-[8px] border-black/[0.08] bg-white text-[13px]"
                          />
                          {fieldErrors.accountName && (
                            <p className="text-[11px] text-[#d33d44]">
                              {fieldErrors.accountName}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label
                              htmlFor="manual-ext-account-number"
                              className="text-[12px] font-semibold text-[#10231d]"
                            >
                              Account Number{" "}
                              <span className="text-[#d33d44]">*</span>
                            </Label>
                            <span className="text-[11px] text-[#68726d]">
                              {accountNumber.length}/10
                            </span>
                          </div>
                          <Input
                            id="manual-ext-account-number"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={10}
                            value={accountNumber}
                            onChange={(e) => {
                              setAccountNumber(
                                e.target.value.replace(/\D/g, "").slice(0, 10),
                              );
                              clearFieldError("accountNumber");
                            }}
                            placeholder={
                              maskedSavedAccount
                                ? `Saved (${maskedSavedAccount}) — leave blank to keep`
                                : "0123456789"
                            }
                            className="h-9 rounded-[8px] border-black/[0.08] bg-white font-mono text-[13px]"
                          />
                          {maskedSavedAccount && !accountNumber && (
                            <p className="text-[11px] font-medium text-[#087f70]">
                              Account number saved ({maskedSavedAccount}). Enter
                              a new number only to replace it.
                            </p>
                          )}
                          {fieldErrors.accountNumber && (
                            <p className="text-[11px] text-[#d33d44]">
                              {fieldErrors.accountNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 sm:justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={() => setStep("details")}
                      className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] text-[13px]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Back
                    </Button>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => void handleSaveDraft()}
                        className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] text-[13px]"
                      >
                        <Save className="h-4 w-4" />
                        Save for Later
                      </Button>
                      <Button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleSubmitSupplier()}
                        className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] text-[13px] font-semibold text-white hover:bg-[#076b5e]"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {paymentType === "manual"
                              ? "Creating Supplier..."
                              : "Sending Secure Link..."}
                          </>
                        ) : paymentType === "manual" ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Create Active Supplier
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

              {/* STEP 3: CONFIRMATION */}
              {step === "confirmation" && createdResult && (
                <div className="space-y-4 py-5">
                  <div
                    className={`rounded-[12px] border p-4 space-y-2.5 ${
                      createdStatus === "active"
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-amber-200 bg-amber-50/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {createdStatus === "active" ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                        ) : (
                          <Clock className="h-5 w-5 shrink-0 text-amber-700" />
                        )}
                        <h3 className="text-[14px] font-bold text-[#10231d]">
                          {createdStatus === "active"
                            ? "External Supplier Active"
                            : createdResult.invitationStatus === "delivery_failed"
                            ? "Supplier Created — Invitation Failed"
                            : createdResult.invitationSent ? "Secure Link Emailed" : "Supplier Created"}
                        </h3>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${createdStatusMeta.badgeClass}`}
                      >
                        {createdStatusMeta.label}
                      </span>
                    </div>

                    <p className="text-[12px] leading-relaxed text-[#52605b]">
                      {createdStatus === "active" ? (
                        <>
                          <strong className="text-[#10231d]">
                            {createdResult.name}
                          </strong>{" "}
                          has been set up manually and is immediately active for
                          Bill Pay operations.
                        </>
                      ) : createdResult.invitationStatus === "delivery_failed" ? (
                        <>The supplier is saved. Email delivery failed. Open the supplier record and use <strong>Resend Invitation</strong> to retry the existing invitation.</>
                      ) : !createdResult.invitationSent ? (
                        <>The supplier is saved. No invitation has been sent.</>
                      ) : (
                        <>
                          A secure one-time link has been sent to{" "}
                          <strong className="text-[#10231d]">
                            {createdResult.contactEmail}
                          </strong>{" "}
                          for{" "}
                          <strong className="text-[#10231d]">
                            {createdResult.name}
                          </strong>
                          . The supplier will remain{" "}
                          <strong>Waiting for supplier</strong> until they
                          submit details and Finance confirms them.
                        </>
                      )}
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
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
