"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  ChevronRight,
  Info,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  evaluateEmailCheckForVendorInvite,
  useVendorLookup,
  useKnownVendorLookup,
  useVendorNetworkEmailCheck,
  useInviteVendorV2,
  normalizeConnectedLegalEntities,
  isLegalEntitySelectionRequiredError,
  type KnownVendorLookupType,
} from "@/queries/vendors/vendor-network";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import { useAuthStore } from "@/stores/auth-stores";
import { toast } from "sonner";
import { logger } from "@/lib/logger";
import {
  getApiErrorMessage,
  getString,
  pickString,
} from "@/lib/types/api-error";

interface AddVendorDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AddVendorDialog({
  open,
  onClose,
  onSuccess,
}: AddVendorDialogProps) {
  const router = useRouter();
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);
  const {
    data: transactionLegalEntitiesData,
    workspaceEnabled,
    isLoading: entitiesLoading,
  } = useTransactionLegalEntities("vendor_administration", { enabled: open });
  const canManageMasterList = useAuthStore(
    (s) =>
      s.can("vendor.master_list", "manage") ||
      s.can("vendor.entity_configuration", "manage"),
  );

  const [lookupType, setLookupType] = useState<KnownVendorLookupType>("email");
  const [inputValue, setInputValue] = useState("");
  const [debouncedInput, setDebouncedInput] = useState("");
  const [legalName, setLegalName] = useState("");
  const [selectedEntityId, setSelectedEntityId] = useState<string>("");

  const eligibleLegalEntities = useMemo(
    () =>
      (transactionLegalEntitiesData?.data ?? []).filter(
        (entity) =>
          entity.legalEntityId &&
          entity.legalEntityId !== "all" &&
          entity.status === "active",
      ),
    [transactionLegalEntitiesData?.data],
  );

  const showEntityPicker =
    !workspaceEnabled && eligibleLegalEntities.length > 1;
  const requiresWorkspaceSwitch =
    workspaceEnabled &&
    (!workspaceSelection || workspaceSelection === "all");

  useEffect(() => {
    if (!open) {
      setLookupType("email");
      setInputValue("");
      setDebouncedInput("");
      setLegalName("");
      setSelectedEntityId("");
    }
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedInput(inputValue.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [inputValue]);

  const effectiveLegalEntityId =
    selectedEntityId ||
    (workspaceEnabled
      ? workspaceSelection && workspaceSelection !== "all"
        ? workspaceSelection
        : undefined
      : eligibleLegalEntities.length === 1
        ? eligibleLegalEntities[0].legalEntityId
        : undefined);

  const isEmailMode = lookupType === "email";
  const isValidEmailInput = isEmailMode && EMAIL_REGEX.test(debouncedInput);
  const isValidIdentifierInput = !isEmailMode && debouncedInput.length >= 3;

  // When searching by CAC or TIN, look up the known Villeto vendor first to resolve their email
  const registryLookupQuery = useKnownVendorLookup(
    debouncedInput,
    open && isValidIdentifierInput,
    effectiveLegalEntityId,
    lookupType,
  );

  const resolvedEmail = isEmailMode
    ? isValidEmailInput
      ? debouncedInput
      : ""
    : registryLookupQuery.data?.vendor?.email || "";

  // Authoritative identity & next-action check (`POST /vendor-network/email/check`)
  const emailCheckQuery = useVendorNetworkEmailCheck(
    resolvedEmail,
    open && Boolean(resolvedEmail),
    effectiveLegalEntityId,
  );
  const emailCheck = resolvedEmail ? emailCheckQuery.data : undefined;
  const emailDecision = evaluateEmailCheckForVendorInvite(emailCheck);

  // Check company / entity relationship (`GET /vendor-network/administration/vendors?search=...&isPaymentEnabled=true`)
  // only when email-check indicates the vendor already exists in this company/entity (or as fallback on error).
  const shouldLookupCompanyVendor =
    open &&
    Boolean(resolvedEmail) &&
    (emailDecision === "existing_in_entity" ||
      emailDecision === "link_company_vendor" ||
      emailCheckQuery.isError);

  const companyLookupQuery = useVendorLookup(
    "email",
    resolvedEmail,
    shouldLookupCompanyVendor,
    { useMasterDirectory: canManageMasterList, isPaymentEnabled: true },
  );

  const rawMatchedVendor = companyLookupQuery.data?.data?.vendor || null;
  const matchedVendor = rawMatchedVendor
    ? (() => {
        const { legalEntityCount, legalEntities: connected } =
          normalizeConnectedLegalEntities(rawMatchedVendor);
        const activeEntityId =
          effectiveLegalEntityId ||
          (workspaceSelection && workspaceSelection !== "all"
            ? workspaceSelection
            : null);
        const alreadyInCurrentEntity =
          Boolean(emailCheck?.vendorLinkedToSelectedEntity) ||
          (activeEntityId
            ? connected.some((e) => e.legalEntityId === activeEntityId)
            : false);

        return {
          id:
            getString(rawMatchedVendor.vendorId) ||
            getString(rawMatchedVendor.id),
          name:
            pickString(
              rawMatchedVendor,
              "legalName",
              "displayName",
              "name",
            ) || resolvedEmail,
          email: getString(rawMatchedVendor.email) || resolvedEmail,
          legalEntityCount,
          alreadyInCurrentEntity,
        };
      })()
    : null;

  // Prefill known Villeto vendor details (`GET /vendor-network/vendor-lookup?type=email&value=...`)
  // strictly when allowed to proceed (never when emailDecision === "blocked").
  const shouldLookupKnownByEmail =
    open &&
    isEmailMode &&
    Boolean(resolvedEmail) &&
    emailDecision !== "blocked" &&
    emailDecision !== "existing_in_entity" &&
    (emailDecision === "prefill_known_vendor" ||
      (emailDecision === "link_company_vendor" &&
        !companyLookupQuery.isFetching &&
        !matchedVendor) ||
      emailCheckQuery.isError);

  const emailKnownLookupQuery = useKnownVendorLookup(
    resolvedEmail,
    shouldLookupKnownByEmail,
    effectiveLegalEntityId,
    "email",
  );

  const knownVendorResult = isEmailMode
    ? emailKnownLookupQuery.data
    : registryLookupQuery.data;

  const isHardBlocked = emailDecision === "blocked";
  const isAlreadyInSelectedEntityWithoutCard =
    emailDecision === "existing_in_entity" &&
    !companyLookupQuery.isFetching &&
    !matchedVendor;

  const knownVendor =
    !isHardBlocked &&
    !matchedVendor &&
    emailDecision !== "existing_in_entity" &&
    knownVendorResult?.found &&
    knownVendorResult.vendor
      ? knownVendorResult.vendor
      : null;

  const isTypingPending = inputValue.trim() !== debouncedInput;
  const isChecking =
    isTypingPending ||
    registryLookupQuery.isFetching ||
    emailCheckQuery.isFetching ||
    companyLookupQuery.isFetching ||
    emailKnownLookupQuery.isFetching;

  const registryNoMatch =
    !isEmailMode &&
    isValidIdentifierInput &&
    !isChecking &&
    registryLookupQuery.data !== undefined &&
    !registryLookupQuery.data.found;

  const inviteMutation = useInviteVendorV2();

  const handleReviewVendor = () => {
    if (!matchedVendor?.id) return;
    onClose();
    if (matchedVendor.alreadyInCurrentEntity) {
      router.push(`/vendors/${matchedVendor.id}`);
      return;
    }
    router.push(
      `/vendors/${matchedVendor.id}?from=master&relationship=not_connected`,
    );
  };

  const canInviteNewOrKnown =
    Boolean(resolvedEmail) &&
    !isChecking &&
    !isHardBlocked &&
    !isAlreadyInSelectedEntityWithoutCard &&
    !matchedVendor;

  const showNewVendorFields =
    isEmailMode &&
    canInviteNewOrKnown &&
    !knownVendor &&
    (emailDecision === "new_vendor" ||
      emailDecision === "existing_external_supplier" ||
      emailCheckQuery.isError);

  const handleContinueInvite = async () => {
    if (matchedVendor) {
      handleReviewVendor();
      return;
    }
    if (!canInviteNewOrKnown) return;

    if (requiresWorkspaceSwitch) {
      toast.error(
        "Switch to an active legal entity workspace before inviting a vendor.",
      );
      return;
    }

    if (showEntityPicker && !effectiveLegalEntityId) {
      toast.error("Select the legal entity inviting this vendor.");
      return;
    }

    const targetEmail = knownVendor?.email || resolvedEmail;
    const derivedName =
      knownVendor?.legalName ||
      legalName.trim() ||
      targetEmail
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()) ||
      "Vendor";

    try {
      await inviteMutation.mutateAsync({
        email: targetEmail,
        legalName: derivedName,
        verificationRequested: false,
        ...(effectiveLegalEntityId
          ? { legalEntityId: effectiveLegalEntityId }
          : {}),
      });
      toast.success("Vendor invitation sent successfully.");
      onSuccess?.();
      onClose();
    } catch (err) {
      if (isLegalEntitySelectionRequiredError(err)) {
        toast.error(
          requiresWorkspaceSwitch
            ? "Switch to an active legal entity workspace before inviting a vendor."
            : "No eligible legal entity is available for your account to invite this vendor.",
        );
        return;
      }
      logger.error("Failed to send vendor invitation:", err);
      toast.error(
        getApiErrorMessage(err, "Failed to send invitation. Please try again."),
      );
    }
  };

  const inputMeta: Record<
    KnownVendorLookupType,
    { label: string; placeholder: string; inputType: "email" | "text" }
  > = {
    email: {
      label: "Email address",
      placeholder: "Enter vendor email",
      inputType: "email",
    },
    cac: {
      label: "CAC / Registration number",
      placeholder: "e.g. RC-1492038",
      inputType: "text",
    },
    tin: {
      label: "Tax ID / TIN",
      placeholder: "e.g. 28941022-0001",
      inputType: "text",
    },
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
      <DialogContent className="max-w-[460px] max-h-[90vh] overflow-y-auto p-6 sm:p-7 rounded-[18px] bg-white border border-black/[0.08] shadow-[0_8px_30px_rgba(0,0,0,0.12)]">
        <DialogHeader className="space-y-1.5 text-left">
          <DialogTitle className="text-[20px] font-bold text-[#0b100e]">
            Add Vendor
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[#68726d]">
            Look up an existing Villeto vendor or invite a new vendor by email
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 space-y-4">
          {/* Lookup Mode Selector (Email | CAC | TIN) */}
          <div className="inline-flex rounded-[9px] bg-[#f5f7f6] p-1">
            {(
              [
                { id: "email", label: "Email" },
                { id: "cac", label: "CAC" },
                { id: "tin", label: "TIN" },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setLookupType(mode.id);
                  setInputValue("");
                  setDebouncedInput("");
                  setLegalName("");
                }}
                className={`rounded-[7px] px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                  lookupType === mode.id
                    ? "bg-white text-[#0b100e] font-semibold shadow-xs"
                    : "text-[#68726d] hover:text-[#0b100e]"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="vendor-invite-identifier"
              className="text-[13px] font-medium text-[#0b100e] block"
            >
              {inputMeta[lookupType].label}
            </label>
            <div className="relative">
              <input
                id="vendor-invite-identifier"
                type={inputMeta[lookupType].inputType}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={inputMeta[lookupType].placeholder}
                className="w-full h-11 px-3.5 pr-9 rounded-[8px] border border-black/[0.12] bg-white text-[14px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
                autoFocus
              />
              {isChecking && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#087f70]" />
                </div>
              )}
            </div>
          </div>

          {/* No vendor found when searching by CAC or TIN */}
          {registryNoMatch && (
            <div className="rounded-[10px] border border-amber-200 bg-amber-50/80 p-3.5 space-y-2 animate-in fade-in-50 duration-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-[12px] text-amber-900 leading-snug">
                  No existing Villeto vendor matched that{" "}
                  <strong>{lookupType.toUpperCase()}</strong>. Switch to{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setLookupType("email");
                      setInputValue("");
                      setDebouncedInput("");
                    }}
                    className="font-semibold text-[#087f70] underline cursor-pointer"
                  >
                    Email
                  </button>{" "}
                  to invite a new vendor.
                </p>
              </div>
            </div>
          )}

          {/* Hard-blocked email (`nextAction: "block"` / `canProceed: false`) */}
          {isHardBlocked && emailCheck && (
            <div
              role="alert"
              className="rounded-[10px] border border-rose-200 bg-rose-50/80 p-3.5 space-y-2.5 animate-in fade-in-50 duration-200"
            >
              <div className="flex items-start gap-2">
                <Ban className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-[12px] font-bold text-rose-950">
                    Cannot invite this email
                  </p>
                  <p className="text-[12px] text-rose-900 leading-snug">
                    {emailCheck.message ||
                      "This email belongs to an existing Villeto user account and cannot be used to create or invite a vendor. Use a different supplier email."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Already linked to selected entity (fallback when directory card isn't loaded) */}
          {isAlreadyInSelectedEntityWithoutCard && emailCheck && (
            <div className="rounded-[10px] border border-[#c8ece4] bg-[#f0faf8] p-3.5 space-y-2.5 animate-in fade-in-50 duration-200">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#087f70] shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-[12px] font-bold text-[#10231d]">
                    Vendor already connected to this legal entity
                  </p>
                  <p className="text-[12px] text-[#52605b] leading-snug">
                    {emailCheck.message ||
                      "This vendor is already linked to your selected legal entity."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push("/vendors");
                }}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#087f70] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#076b5e] transition-colors cursor-pointer"
              >
                View Registered Vendors
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Match found in company / entity directory (`existing` or `link`) */}
          {matchedVendor && !isHardBlocked && (
            <div className="space-y-2.5 pt-1 animate-in fade-in-50 duration-200">
              <div className="flex items-center gap-1.5 text-[#0b100e]">
                <CheckCircle2 className="w-4 h-4 text-[#087f70]" />
                <span className="text-[13px] font-bold">
                  {matchedVendor.alreadyInCurrentEntity
                    ? "Already connected"
                    : "Existing company vendor — link to entity"}
                </span>
              </div>
              <p className="text-[12px] text-[#68726d] leading-snug">
                {emailCheck?.message ||
                  (matchedVendor.alreadyInCurrentEntity
                    ? "This vendor is already connected to your selected legal entity."
                    : "This vendor exists in another legal entity of your company. Review and link them to this legal entity.")}
              </p>

              <button
                type="button"
                onClick={handleReviewVendor}
                className="w-full text-left p-3.5 rounded-[10px] border border-[#38d5bc] bg-[#f0faf8] hover:bg-[#e6f7f4] transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <h4 className="text-[14px] font-semibold text-[#0b100e] truncate">
                      {matchedVendor.name}
                    </h4>
                    {matchedVendor.legalEntityCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/80 border border-[#c8ece4] px-2 py-0.5 text-[10px] font-semibold text-[#087f70] shrink-0">
                        <Building2 className="w-3 h-3" />
                        {matchedVendor.legalEntityCount}{" "}
                        {matchedVendor.legalEntityCount === 1
                          ? "entity"
                          : "entities"}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#68726d] mt-0.5 truncate">
                    {matchedVendor.email}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#087f70] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </button>
            </div>
          )}

          {/* Existing external supplier notice when inviting to become a Registered Vendor */}
          {emailDecision === "existing_external_supplier" &&
            emailCheck &&
            !matchedVendor &&
            !knownVendor && (
              <div className="rounded-[10px] border border-amber-200 bg-amber-50/80 p-3.5 space-y-2 animate-in fade-in-50 duration-200">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-[12px] font-bold text-amber-950">
                      Currently an External Supplier in your company
                    </p>
                    <p className="text-[12px] text-amber-900 leading-snug">
                      {emailCheck.message ||
                        "This email is already saved as an external supplier. You can view them in External Suppliers or continue below to invite them as a registered Villeto vendor."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push("/vendors?tab=external");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-50 transition-colors cursor-pointer"
                >
                  View in External Suppliers
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

          {/* Known Villeto vendor prefilled from GET /vendor-network/vendor-lookup (read-only) */}
          {knownVendor && (
            <div className="space-y-3 pt-1 animate-in fade-in-50 duration-200">
              <div className="rounded-[10px] border border-[#c8ece4] bg-[#f0faf8] px-3.5 py-2.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[#087f70]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="text-[12px] font-bold">
                    Vendor already exists on Villeto
                  </span>
                </div>
                <p className="text-[12px] text-[#52605b] leading-snug">
                  {emailCheck?.message ||
                    "Details below are prefilled from their Villeto profile and cannot be edited. Send the invitation to connect them."}
                </p>
              </div>

              <div className="space-y-2.5">
                {!isEmailMode && (
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[#52605b] block">
                      Vendor Email
                    </label>
                    <input
                      type="text"
                      value={knownVendor.email}
                      readOnly
                      disabled
                      className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.08] bg-[#f5f7f6] text-[13px] text-[#10231d] cursor-not-allowed"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[12px] font-medium text-[#52605b] block">
                    Legal Business Name
                  </label>
                  <input
                    type="text"
                    value={knownVendor.legalName}
                    readOnly
                    disabled
                    className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.08] bg-[#f5f7f6] text-[13px] text-[#10231d] cursor-not-allowed"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[#52605b] block">
                      Country
                    </label>
                    <input
                      type="text"
                      value={knownVendor.country || "—"}
                      readOnly
                      disabled
                      className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.08] bg-[#f5f7f6] text-[13px] text-[#10231d] cursor-not-allowed"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[#52605b] block">
                      Registration Number
                    </label>
                    <input
                      type="text"
                      value={knownVendor.registrationNumber || "—"}
                      readOnly
                      disabled
                      className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.08] bg-[#f5f7f6] text-[13px] text-[#10231d] cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[#52605b] block">
                      Tax ID / TIN
                    </label>
                    <input
                      type="text"
                      value={knownVendor.tin || "—"}
                      readOnly
                      disabled
                      className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.08] bg-[#f5f7f6] text-[13px] text-[#10231d] cursor-not-allowed"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[#52605b] block">
                      Business Address
                    </label>
                    <input
                      type="text"
                      value={knownVendor.businessAddress || "—"}
                      readOnly
                      disabled
                      className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.08] bg-[#f5f7f6] text-[13px] text-[#10231d] cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {requiresWorkspaceSwitch && (
                <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                  Switch to a single active legal entity in the workspace
                  switcher to invite this vendor.
                </p>
              )}

              {showEntityPicker && (
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-[#0b100e] block">
                    Inviting Legal Entity
                  </label>
                  <Select
                    value={selectedEntityId}
                    onValueChange={setSelectedEntityId}
                  >
                    <SelectTrigger className="w-full h-10 rounded-[8px] border-black/[0.12] bg-white text-[13px]">
                      <SelectValue placeholder="Select legal entity..." />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleLegalEntities.map((entity) => (
                        <SelectItem
                          key={entity.legalEntityId}
                          value={entity.legalEntityId}
                          className="text-[13px]"
                        >
                          {entity.legalName}
                          {entity.code ? ` (${entity.code})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* New vendor fields when email is available */}
          {showNewVendorFields && (
            <div className="space-y-3.5 pt-1 animate-in fade-in-50 duration-200">
              <div className="space-y-1.5">
                <label
                  htmlFor="vendor-invite-legal-name"
                  className="text-[13px] font-medium text-[#0b100e] block"
                >
                  Vendor business name{" "}
                  <span className="text-[#84908a] font-normal">(optional)</span>
                </label>
                <input
                  id="vendor-invite-legal-name"
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="e.g. Acme Supplies Ltd"
                  className="w-full h-10 px-3.5 rounded-[8px] border border-black/[0.12] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
                />
              </div>

              {requiresWorkspaceSwitch && (
                <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                  Switch to a single active legal entity in the workspace
                  switcher to invite a vendor.
                </p>
              )}

              {showEntityPicker && (
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-[#0b100e] block">
                    Inviting Legal Entity
                  </label>
                  <Select
                    value={selectedEntityId}
                    onValueChange={setSelectedEntityId}
                  >
                    <SelectTrigger className="w-full h-10 rounded-[8px] border-black/[0.12] bg-white text-[13px]">
                      <SelectValue placeholder="Select legal entity..." />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleLegalEntities.map((entity) => (
                        <SelectItem
                          key={entity.legalEntityId}
                          value={entity.legalEntityId}
                          className="text-[13px]"
                        >
                          {entity.legalName}
                          {entity.code ? ` (${entity.code})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-5 rounded-[8px] border border-black/[0.15] bg-white text-[13px] font-semibold text-[#0b100e] hover:bg-[#f5f7f6] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {matchedVendor && !isHardBlocked ? (
              <button
                type="button"
                onClick={handleReviewVendor}
                className="h-10 px-5 rounded-[8px] bg-[#00a389] hover:bg-[#008f78] text-white text-[13px] font-semibold transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
              >
                {matchedVendor.alreadyInCurrentEntity
                  ? "View Vendor"
                  : "Review & Link Vendor"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleContinueInvite()}
                disabled={
                  !canInviteNewOrKnown ||
                  inviteMutation.isPending ||
                  entitiesLoading ||
                  ((showNewVendorFields || Boolean(knownVendor)) &&
                    (requiresWorkspaceSwitch ||
                      (showEntityPicker && !effectiveLegalEntityId)))
                }
                className="h-10 px-6 rounded-[8px] bg-[#00a389] hover:bg-[#008f78] disabled:bg-[#38d5bc]/50 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
              >
                {inviteMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : knownVendor ? (
                  "Send Invitation"
                ) : (
                  "Continue"
                )}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
