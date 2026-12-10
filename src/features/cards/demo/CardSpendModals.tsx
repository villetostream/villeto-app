"use client";

import { useMemo, useState, type FormEvent } from "react";
import { format, isValid, parse } from "date-fns";
import { toast } from "sonner";
import {
  CreditCard,
  FileSignature,
  Info,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { CreateAgreementWizardModal } from "@/features/vendors/demo/CreateAgreementWizardModal";
import { useVendorAgreementsDemoStore } from "@/features/vendors/demo/useVendorAgreementsDemoStore";
import type { DemoVendorAgreement } from "@/features/vendors/demo/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEMO_VENDORS,
  useCardSubscriptionsDemoStore,
} from "./useCardSubscriptionsDemoStore";
import type {
  CardInstrumentKind,
  CardRequestType,
  DemoCardInstrument,
  DemoRoleProfile,
  PricingModel,
  SubscriptionCadence,
} from "./types";

type Currency = "USD" | "NGN" | "GHS";

function formatMoney(amount: number | null, currency: Currency = "USD") {
  if (amount == null) return "—";
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function kindLabel(kind: CardInstrumentKind) {
  if (kind === "external_credit") return "External Credit / P-Card";
  if (kind === "external_debit") return "External Debit Card";
  if (kind === "employee_card") return "Employee T&E Card";
  if (kind === "single_use_virtual") return "Single-Use Virtual Card";
  return "Virtual Vendor Card";
}

function parseIsoDate(value: string): Date | undefined {
  if (!value) return undefined;
  const parsed = parse(value, "yyyy-MM-dd", new Date());
  return isValid(parsed) ? parsed : undefined;
}

function cardOptionLabel(c: DemoCardInstrument) {
  const locked =
    c.lockedVendorName && c.kind === "native_virtual"
      ? ` · locked to ${c.lockedVendorName}`
      : "";
  return `${c.alias} · •••• ${c.last4} (${c.currency})${locked}`;
}

/* ───────────────────────────────────────────────────────────────────────────
   New Card Spend — create a RECURRING subscription or a ONE-OFF purchase,
   on an EXISTING company card or a NEW dedicated/single-use virtual card.
   ─────────────────────────────────────────────────────────────────────────── */
export function NewCardSpendModal({
  open,
  onOpenChange,
  role,
  eligibleCards,
  defaultKind = "recurring",
  onConnectExternalCard,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: DemoRoleProfile;
  eligibleCards: DemoCardInstrument[];
  defaultKind?: "recurring" | "one_off";
  onConnectExternalCard: () => void;
  onCreated: (kind: "recurring" | "one_off", label: string) => void;
}) {
  const createSubscription = useCardSubscriptionsDemoStore((s) => s.createSubscription);
  const createOneOffVendorSpend = useCardSubscriptionsDemoStore(
    (s) => s.createOneOffVendorSpend,
  );
  const legalEntityId = useCardSubscriptionsDemoStore((s) => s.legalEntityId);
  const agreements = useVendorAgreementsDemoStore((s) => s.agreements);
  const linkExternalRecordToAgreement = useVendorAgreementsDemoStore(
    (s) => s.linkExternalRecordToAgreement,
  );

  const entityAgreements = useMemo(
    () =>
      agreements.filter(
        (a) =>
          a.legalEntityId === legalEntityId &&
          a.status !== "terminated" &&
          a.status !== "expired",
      ),
    [agreements, legalEntityId],
  );

  const [spendKind, setSpendKind] = useState<"recurring" | "one_off">(defaultKind);
  const [agreementMode, setAgreementMode] = useState<
    "none" | "existing" | "create_new"
  >("none");
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>("");
  const [showInlineAgreementWizard, setShowInlineAgreementWizard] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [merchantName, setMerchantName] = useState("");
  const [description, setDescription] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [departmentManaged, setDepartmentManaged] = useState(false);
  const [department, setDepartment] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [seatInfo, setSeatInfo] = useState("");
  const [glAccount, setGlAccount] = useState("");
  const [cadence, setCadence] = useState<SubscriptionCadence>("monthly");
  const [pricingModel, setPricingModel] = useState<PricingModel>("fixed");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [amount, setAmount] = useState("");
  const [variancePercent, setVariancePercent] = useState("");
  const [noticeDays, setNoticeDays] = useState("");
  const [firstDate, setFirstDate] = useState("");
  const [cardMode, setCardMode] = useState<"existing_card" | "new_card">("existing_card");
  const [cardId, setCardId] = useState("");

  const vendor = DEMO_VENDORS.find((v) => v.id === vendorId);
  const finalMerchant = vendorId === "custom" ? merchantName.trim() : vendor?.name ?? "";
  const selectedCard = eligibleCards.find((c) => c.id === cardId);

  const lockedConflict = useMemo(() => {
    if (cardMode !== "existing_card" || !selectedCard?.lockedVendorName) return false;
    if (selectedCard.kind !== "native_virtual") return false;
    const locked = selectedCard.lockedVendorName.toLowerCase();
    const m = finalMerchant.toLowerCase();
    return !!m && !locked.includes(m.split(" ")[0]) && !m.includes(locked.split(" ")[0]);
  }, [cardMode, selectedCard, finalMerchant]);

  const canSubmit = useMemo(() => {
    if (!finalMerchant || !description.trim() || !department.trim()) return false;
    if (cardMode === "existing_card" && (!selectedCard || lockedConflict)) return false;
    if (spendKind === "recurring") {
      if (!firstDate.trim()) return false;
    } else {
      if (!amount.trim() || Number(amount) <= 0 || !firstDate.trim()) return false;
    }
    return true;
  }, [
    finalMerchant,
    description,
    department,
    cardMode,
    selectedCard,
    lockedConflict,
    spendKind,
    firstDate,
    amount,
  ]);

  function handleQuickFill() {
    const unlockedCard =
      eligibleCards.find((c) => !c.lockedVendorName) ?? eligibleCards[0];
    if (spendKind === "recurring") {
      setVendorId("vnd_aws");
      setMerchantName("");
      setDescription("Production Cloud & Staging Cluster");
      setDepartment("Engineering");
      setDepartmentManaged(false);
      setOwnerName("Tunde Bakare");
      setCadence("monthly");
      setPricingModel("variable");
      setCurrency("USD");
      setAmount("850");
      setVariancePercent("10");
      setNoticeDays("30");
      setFirstDate("2027-01-05");
      setSeatInfo("Enterprise Usage Pool");
      setBillingEmail("ap@villeto.com");
      setGlAccount("6300 · Cloud Hosting & SaaS");
      if (unlockedCard) {
        setCardMode("existing_card");
        setCardId(unlockedCard.id);
      } else {
        setCardMode("new_card");
      }
    } else {
      setVendorId("custom");
      setMerchantName("Namecheap Inc.");
      setDescription("Annual .com & .ng Domain Renewal");
      setDepartment("Engineering");
      setCurrency("USD");
      setAmount("145");
      setFirstDate("2027-01-05");
      setGlAccount("6300 · Cloud Hosting & SaaS");
      setCardMode("new_card");
    }
  }

  function handleClearForm() {
    setAgreementMode("none");
    setSelectedAgreementId("");
    setVendorId("");
    setMerchantName("");
    setDescription("");
    setOwnerName("");
    setDepartmentManaged(false);
    setDepartment("");
    setBillingEmail("");
    setSeatInfo("");
    setGlAccount("");
    setAmount("");
    setVariancePercent("");
    setNoticeDays("");
    setFirstDate("");
    setCardId("");
  }

  const selectedAgreement: DemoVendorAgreement | undefined =
    agreementMode === "existing"
      ? entityAgreements.find((a) => a.id === selectedAgreementId)
      : undefined;

  function applyAgreementDetails(agr: DemoVendorAgreement) {
    setAgreementMode("existing");
    setSelectedAgreementId(agr.id);
    setVendorId("custom");
    setMerchantName(agr.serviceProviderName || agr.invoicingVendorName);
    setDescription(agr.agreementName);
    setOwnerName(agr.ownerName);
    setDepartment(agr.department);
    setGlAccount(agr.glAccount);
    setCadence(agr.billingFrequency);
    setPricingModel(agr.variableChargesEnabled ? "variable" : "fixed");
    setCurrency(agr.currency);
    setAmount(String(agr.expectedPeriodAmount));
    setVariancePercent(String(agr.varianceTolerancePercent));
    setNoticeDays(String(agr.cancellationNoticeDays));
    setFirstDate(agr.firstBillingDate);
    if (agr.items[0]) {
      setSeatInfo(
        `${agr.items[0].quantity} ${agr.items[0].unitLabel} × ${agr.currency} ${agr.items[0].unitPrice}`,
      );
    }
    if (agr.linkedCardInstrumentId) {
      setCardMode("existing_card");
      setCardId(agr.linkedCardInstrumentId);
    }
  }

  function pickCard(id: string) {
    setCardId(id);
    const c = eligibleCards.find((x) => x.id === id);
    if (c) setCurrency(c.currency);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!finalMerchant) {
      toast.error("Choose a vendor or enter a merchant name.");
      return;
    }
    if (!description.trim()) {
      toast.error("Add a short plan / purpose description.");
      return;
    }
    if (cardMode === "existing_card" && !selectedCard) {
      toast.error("Select an existing company card or issue a new one.");
      return;
    }
    if (lockedConflict) {
      toast.error(
        `Card •••• ${selectedCard?.last4} is locked to ${selectedCard?.lockedVendorName}. Pick a shared company card or issue a new one.`,
      );
      return;
    }

    if (spendKind === "recurring") {
      const created = createSubscription({
        vendorId: vendor && vendorId !== "custom" ? vendor.id : null,
        merchantName: finalMerchant,
        description: description.trim(),
        ownerName: departmentManaged ? null : ownerName.trim() || null,
        department,
        billingEmail: billingEmail.trim(),
        seatOrUnitInfo: seatInfo.trim(),
        glAccount,
        cadence,
        pricingModel,
        currency,
        expectedAmount: amount.trim() ? Number(amount) : null,
        variancePercent: variancePercent.trim() ? Number(variancePercent) : null,
        firstExpectedChargeDate: firstDate,
        renewalNoticeDays: Number(noticeDays) || 30,
        cardMode: cardMode === "new_card" ? "new_dedicated_virtual" : "existing_card",
        cardInstrumentId: cardMode === "existing_card" ? cardId : null,
        agreementId: selectedAgreement?.id ?? null,
        agreementCode: selectedAgreement?.agreementCode ?? null,
        commitmentSummary: selectedAgreement
          ? `${selectedAgreement.commitmentTermMonths}-mo commit (${selectedAgreement.currency} ${selectedAgreement.totalCommittedExposure.toLocaleString()})`
          : null,
      });
      if (selectedAgreement) {
        linkExternalRecordToAgreement({
          agreementId: selectedAgreement.id,
          kind: "card_subscription",
          recordId: created.id,
          label: `${created.merchantName} (${created.description})`,
          actorName: role.userName,
        });
      }
      toast.success(
        selectedAgreement
          ? `${created.merchantName} linked to ${selectedAgreement.agreementCode}`
          : cardMode === "new_card"
          ? `${created.merchantName} created with a new dedicated virtual card`
          : `${created.merchantName} created on existing card •••• ${selectedCard?.last4}`,
      );
      onCreated("recurring", created.merchantName);
    } else {
      if (!amount.trim() || Number(amount) <= 0) {
        toast.error("Enter the purchase amount.");
        return;
      }
      const { card } = createOneOffVendorSpend({
        merchantName: finalMerchant,
        description: description.trim(),
        ownerName: ownerName.trim() || role.userName,
        department,
        glAccount,
        currency,
        amount: Number(amount),
        chargeDate: firstDate,
        cardMode: cardMode === "new_card" ? "new_single_use_virtual" : "existing_card",
        existingCardId: cardMode === "existing_card" ? cardId : null,
      });
      toast.success(
        cardMode === "new_card"
          ? `One-off purchase recorded on new single-use card •••• ${card.last4}`
          : `One-off purchase recorded on existing card •••• ${card.last4}`,
      );
      onCreated("one_off", finalMerchant);
    }

    setMerchantName("");
    setDescription("");
    setAmount("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl rounded-2xl max-h-[90vh] overflow-hidden p-0 gap-0">
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[90vh]">
          {/* Fixed Header */}
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-black/[0.06] shrink-0">
            <div className="flex items-start justify-between gap-3 pr-7">
              <div>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  {spendKind === "recurring"
                    ? "New Card Subscription"
                    : "New One-Off Card Purchase"}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d] mt-1">
                  {spendKind === "recurring"
                    ? "Register a recurring company card commitment, optional vendor agreement, and payment card."
                    : "Record a one-off vendor purchase on an existing company card or a single-use virtual card."}
                </DialogDescription>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleQuickFill}
                  className="h-7.5 rounded-lg border-[#087f70]/30 bg-[#f0faf8] text-[#087f70] hover:bg-[#e1f5f0] text-[11px] font-semibold px-2.5"
                >
                  <Sparkles className="w-3 h-3 mr-1" />
                  Quick Fill
                </Button>
                {(vendorId || description || department) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleClearForm}
                    className="h-7.5 rounded-lg text-[11px] text-gray-500 hover:text-gray-800 px-2"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto modal-scrollbar px-6 py-4 space-y-4 text-xs">
          {/* Step 1 — What kind of spend */}
          <div className="space-y-1.5">
            <p className="font-semibold text-[#10231d]">1. What are you paying for?</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSpendKind("recurring");
                  setCardMode("existing_card");
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  spendKind === "recurring"
                    ? "border-[#087f70] bg-[#f0faf8]"
                    : "border-gray-200 bg-white hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5 text-[#087f70]" />
                  <span className="font-bold text-[#10231d]">Recurring subscription</span>
                </div>
                <p className="text-[11px] text-[#68726d] mt-1">
                  Charged every cycle (SaaS, cloud, internet, ads). Tracked with
                  renewals and variance alerts.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpendKind("one_off");
                  setCardMode("new_card");
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  spendKind === "one_off"
                    ? "border-[#087f70] bg-[#f0faf8]"
                    : "border-gray-200 bg-white hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  <span className="font-bold text-[#10231d]">One-off purchase</span>
                </div>
                <p className="text-[11px] text-[#68726d] mt-1">
                  A single vendor payment (domain, licence, event ticket, equipment).
                  No schedule or renewals.
                </p>
              </button>
            </div>
          </div>

          {/* Optional Vendor Agreement Relationship (only for recurring subscriptions) */}
          {spendKind === "recurring" && (
            <div className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f8fbfa] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#10231d] flex items-center gap-1.5">
                  <FileSignature className="w-3.5 h-3.5 text-[#087f70]" />
                  Is this subscription associated with a vendor agreement? (Optional)
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAgreementMode("none");
                    setSelectedAgreementId("");
                  }}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    agreementMode === "none"
                      ? "border-[#087f70] bg-white shadow-2xs"
                      : "border-gray-200 bg-white/60 hover:bg-white"
                  }`}
                >
                  <p className="font-bold text-[#10231d]">No formal agreement</p>
                  <p className="text-[10px] text-[#68726d] mt-0.5">
                    Standalone card subscription.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setAgreementMode("existing")}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    agreementMode === "existing"
                      ? "border-[#087f70] bg-white shadow-2xs"
                      : "border-gray-200 bg-white/60 hover:bg-white"
                  }`}
                >
                  <p className="font-bold text-[#10231d]">Use existing agreement</p>
                  <p className="text-[10px] text-[#68726d] mt-0.5">
                    Link &amp; pre-fill commercial terms.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAgreementMode("create_new");
                    setShowInlineAgreementWizard(true);
                  }}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    agreementMode === "create_new"
                      ? "border-[#087f70] bg-white shadow-2xs"
                      : "border-gray-200 bg-white/60 hover:bg-white"
                  }`}
                >
                  <p className="font-bold text-[#087f70]">+ Create new agreement</p>
                  <p className="text-[10px] text-[#68726d] mt-0.5">
                    Capture contract inline &amp; return.
                  </p>
                </button>
              </div>

              {agreementMode === "existing" && (
                <Select
                  value={selectedAgreementId}
                  onValueChange={(id) => {
                    const found = entityAgreements.find((a) => a.id === id);
                    if (found) applyAgreementDetails(found);
                  }}
                >
                  <SelectTrigger className="h-9 rounded-xl bg-white text-xs">
                    <SelectValue placeholder="Choose a vendor agreement to link…" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    {entityAgreements.map((a) => (
                      <SelectItem key={a.id} value={a.id} className="text-xs">
                        {a.agreementCode} · {a.agreementName} ({a.commitmentTermMonths}m
                        commit · {a.currency} {a.expectedPeriodAmount})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {/* Step 2 — Vendor & details */}
          <div className="space-y-2.5">
            <p className="font-semibold text-[#10231d]">2. Vendor &amp; details</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Vendor *</label>
                <Select value={vendorId} onValueChange={setVendorId}>
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue placeholder="Select vendor" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    {DEMO_VENDORS.map((v) => (
                      <SelectItem key={v.id} value={v.id} className="text-xs">
                        {v.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom" className="text-xs font-semibold text-[#087f70]">
                      + Other merchant
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  {spendKind === "recurring" ? "Plan / description *" : "What is it for? *"}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    spendKind === "recurring" ? "e.g. Team plan" : "e.g. Annual .com domain"
                  }
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            {vendorId === "custom" && (
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Merchant name *</label>
                <input
                  type="text"
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="e.g. Namecheap"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Department *</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              {spendKind === "recurring" && (
                <div className="p-3 rounded-xl border border-black/[0.07] bg-[#f8fbfa] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <label className="font-semibold text-[#10231d]">
                        Subscription Manager
                      </label>
                      <span className="px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-medium text-gray-500">
                        Optional
                      </span>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] font-medium text-[#087f70] cursor-pointer select-none">
                      <Checkbox
                        checked={departmentManaged}
                        onCheckedChange={(checked) =>
                          setDepartmentManaged(checked === true)
                        }
                      />
                      Department-managed
                    </label>
                  </div>

                  {!departmentManaged ? (
                    <>
                      <input
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="e.g. Tunde Bakare (or leave blank for dept queue)"
                        className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-white text-xs"
                      />
                      <p className="text-[10px] text-[#68726d] leading-relaxed">
                        Person accountable for subscription renewals, cancellation
                        decisions, and lifecycle reviews. This does not determine who can
                        access the subscription.
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-[#52605a] leading-relaxed">
                      No individual assigned — renewal alerts and lifecycle tasks will
                      route to the authorized <strong>{department || "Department"}</strong>{" "}
                      workflow queue.
                    </p>
                  )}
                </div>
              )}
            </div>

            {spendKind === "recurring" ? (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Cadence</label>
                    <Select
                      value={cadence}
                      onValueChange={(v) => setCadence(v as SubscriptionCadence)}
                    >
                      <SelectTrigger className="h-9 rounded-xl text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                        <SelectItem value="yearly">Yearly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Billing type</label>
                    <Select
                      value={pricingModel}
                      onValueChange={(v) => setPricingModel(v as PricingModel)}
                    >
                      <SelectTrigger className="h-9 rounded-xl text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="fixed">Fixed</SelectItem>
                        <SelectItem value="variable">Usage-based</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Currency</label>
                    <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                      <SelectTrigger className="h-9 rounded-xl text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="USD">USD</SelectItem>
                        <SelectItem value="NGN">NGN</SelectItem>
                        <SelectItem value="GHS">GHS</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Amount</label>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-9 px-2.5 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Variance %</label>
                    <input
                      type="number"
                      value={variancePercent}
                      onChange={(e) => setVariancePercent(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Notice (days)</label>
                    <input
                      type="number"
                      value={noticeDays}
                      onChange={(e) => setNoticeDays(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">
                      First charge date *
                    </label>
                    <DatePicker
                      date={parseIsoDate(firstDate)}
                      setDate={(d) => {
                        if (d && isValid(d)) setFirstDate(format(d, "yyyy-MM-dd"));
                      }}
                      placeholder="Select charge date"
                      className="h-9 rounded-xl border-gray-200 bg-white text-xs font-normal shadow-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Seats / tier</label>
                    <input
                      type="text"
                      value={seatInfo}
                      onChange={(e) => setSeatInfo(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Billing email</label>
                    <input
                      type="email"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">GL account</label>
                    <input
                      type="text"
                      value={glAccount}
                      onChange={(e) => setGlAccount(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Amount *</label>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Currency</label>
                    <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                      <SelectTrigger className="h-9 rounded-xl text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="USD">USD</SelectItem>
                        <SelectItem value="NGN">NGN</SelectItem>
                        <SelectItem value="GHS">GHS</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Purchase date</label>
                    <DatePicker
                      date={parseIsoDate(firstDate)}
                      setDate={(d) => {
                        if (d && isValid(d)) setFirstDate(format(d, "yyyy-MM-dd"));
                      }}
                      placeholder="Select date"
                      className="h-9 rounded-xl border-gray-200 bg-white text-xs font-normal shadow-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">GL account</label>
                  <input
                    type="text"
                    value={glAccount}
                    onChange={(e) => setGlAccount(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </>
            )}
          </div>

          {/* Step 3 — Which card pays */}
          <div className="space-y-2">
            <p className="font-semibold text-[#10231d]">3. Which card pays for it?</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCardMode("existing_card")}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  cardMode === "existing_card"
                    ? "border-[#087f70] bg-[#f0faf8]"
                    : "border-gray-200 bg-white hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-[#087f70]" />
                  <span className="font-bold text-[#10231d]">Use an existing card</span>
                </div>
                <p className="text-[11px] text-[#68726d] mt-1">
                  Reuse a shared company card (P-card, domiciliary, corporate virtual).
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCardMode("new_card")}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  cardMode === "new_card"
                    ? "border-[#087f70] bg-[#f0faf8]"
                    : "border-gray-200 bg-white hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#087f70]" />
                  <span className="font-bold text-[#10231d]">
                    {spendKind === "recurring"
                      ? "Issue a dedicated virtual card"
                      : "Issue a single-use card"}
                  </span>
                </div>
                <p className="text-[11px] text-[#68726d] mt-1">
                  {spendKind === "recurring"
                    ? "New card locked to this vendor — easy to freeze or cancel."
                    : "Closes automatically after its first charge."}
                </p>
              </button>
            </div>

            {cardMode === "existing_card" ? (
              <div className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f8fbfa] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[#10231d]">Company card</label>
                  {role.canConnectExternalCard && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onConnectExternalCard();
                      }}
                      className="text-[11px] font-semibold text-[#087f70] hover:underline cursor-pointer"
                    >
                      + Connect external bank card
                    </button>
                  )}
                </div>
                <Select value={cardId} onValueChange={pickCard}>
                  <SelectTrigger className="h-9 rounded-xl bg-white text-xs">
                    <SelectValue placeholder="Select a company card" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    {eligibleCards.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {cardOptionLabel(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedCard && (
                  <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                    <div>
                      <p className="text-gray-400">Type</p>
                      <p className="font-semibold text-[#10231d]">{kindLabel(selectedCard.kind)}</p>
                    </div>
                    <div>
                      <p className="text-gray-400">
                        {selectedCard.fundingMode === "allocated_balance"
                          ? "Available balance"
                          : "Monthly spend / cap"}
                      </p>
                      <p className="font-semibold text-[#10231d]">
                        {selectedCard.fundingMode === "allocated_balance"
                          ? formatMoney(selectedCard.availableCardBalance, selectedCard.currency)
                          : `${formatMoney(selectedCard.monthlySpent, selectedCard.currency)} / ${formatMoney(
                              selectedCard.monthlyLimit,
                              selectedCard.currency,
                            )}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-400">GL offset</p>
                      <p className="font-semibold text-[#10231d]">{selectedCard.accountingAccount}</p>
                    </div>
                  </div>
                )}

                {lockedConflict && (
                  <p className="text-[11px] font-medium text-red-700">
                    This card is locked to {selectedCard?.lockedVendorName}. Choose a shared
                    company card or issue a new one.
                  </p>
                )}
                <p className="flex items-start gap-1.5 text-[10px] text-[#68726d]">
                  <Info className="w-3 h-3 mt-0.5 shrink-0" />
                  Employee T&amp;E cards are never offered here, so staff turnover can&apos;t
                  interrupt company spend.
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f8fbfa] text-[11px] text-[#52605a] space-y-1">
                <p className="font-semibold text-[#10231d]">
                  {spendKind === "recurring"
                    ? "A new Villeto virtual card will be issued"
                    : "A new single-use Villeto card will be issued"}
                </p>
                <p>
                  Locked to <strong>{finalMerchant || "this vendor"}</strong>, owned by{" "}
                  <strong>{department}</strong>, with{" "}
                  {spendKind === "recurring"
                    ? "a monthly cap of about 125% of the expected amount."
                    : "a cap equal to the purchase amount."}
                </p>
              </div>
            )}
          </div>

          </div>

          {/* Sticky Footer */}
          <DialogFooter className="px-6 py-4 border-t border-black/[0.06] bg-white shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {spendKind === "recurring" ? "Create Subscription" : "Record Purchase"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {/* Inline Agreement Creation — returns directly to this Subscription form */}
      <CreateAgreementWizardModal
        open={showInlineAgreementWizard}
        onOpenChange={(val) => {
          setShowInlineAgreementWizard(val);
          if (!val && !selectedAgreementId) setAgreementMode("none");
        }}
        defaultEntityId={legalEntityId}
        actorName={role.userName}
        canAutoActivate={role.canApproveRequestsScope !== "none"}
        onCreated={(createdAgr) => {
          applyAgreementDetails(createdAgr);
          toast.success(
            `${createdAgr.agreementCode} created and selected for this subscription`,
          );
        }}
      />
    </Dialog>
  );
}

/* ───────────────────────────────────────────────────────────────────────────
   New Card Request — clearly separated into:
   1. New Card (Subscription Card, Single-Use Card, or Employee T&E Card)
   2. Card Top-Up (Add funds or increase limit on an existing Villeto card)
   ─────────────────────────────────────────────────────────────────────────── */
export function RequestCardModal({
  open,
  onOpenChange,
  role,
  displayUserName,
  topUpCards,
  defaultType = "subscription_virtual_card",
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: DemoRoleProfile;
  displayUserName: string;
  topUpCards: DemoCardInstrument[];
  defaultType?: CardRequestType;
  onSubmitted: () => void;
}) {
  const submitCardRequest = useCardSubscriptionsDemoStore((s) => s.submitCardRequest);

  const [requestMode, setRequestMode] = useState<"new_card" | "top_up">(
    defaultType === "card_top_up" ? "top_up" : "new_card",
  );
  const [newCardType, setNewCardType] = useState<
    "subscription_virtual_card" | "one_off_vendor_spend" | "employee_te_card"
  >(
    defaultType === "one_off_vendor_spend" || defaultType === "employee_te_card"
      ? defaultType
      : "subscription_virtual_card",
  );
  const [targetCardId, setTargetCardId] = useState("");
  const [vendor, setVendor] = useState("");
  const [justification, setJustification] = useState("");
  const [requester, setRequester] = useState(displayUserName);
  const [dept, setDept] = useState(role.department);
  const [currency, setCurrency] = useState<Currency>("USD");
  const [limit, setLimit] = useState("");
  const [cadence, setCadence] = useState<SubscriptionCadence>("monthly");

  const selectedTopUpCard = topUpCards.find((c) => c.id === targetCardId) ?? null;

  const hasAnyInput = Boolean(
    vendor.trim() || justification.trim() || limit.trim() || targetCardId,
  );

  const isFormValid =
    requestMode === "top_up"
      ? Boolean(
          targetCardId &&
            justification.trim() &&
            limit.trim() &&
            Number(limit) > 0,
        )
      : Boolean(
          vendor.trim() &&
            justification.trim() &&
            limit.trim() &&
            Number(limit) > 0,
        );

  function resetForm() {
    setRequestMode(defaultType === "card_top_up" ? "top_up" : "new_card");
    setNewCardType(
      defaultType === "one_off_vendor_spend" || defaultType === "employee_te_card"
        ? defaultType
        : "subscription_virtual_card",
    );
    setTargetCardId("");
    setVendor("");
    setJustification("");
    setRequester(displayUserName);
    setDept(role.department);
    setCurrency("USD");
    setLimit("");
    setCadence("monthly");
  }

  function handleQuickFill() {
    if (requestMode === "top_up") {
      const card = topUpCards[0];
      if (card) {
        setTargetCardId(card.id);
        setCurrency(card.currency);
        setLimit(card.currency === "NGN" ? "150000" : "500");
        setJustification(
          `Additional balance needed to cover upcoming ${card.alias} charges this cycle.`,
        );
      }
      return;
    }

    if (newCardType === "employee_te_card") {
      setVendor("Q1 Client Summit · Abuja");
      setJustification("Travel, hotel, and ground transport for 3-day client onboarding.");
      setCurrency("NGN");
      setLimit("250000");
    } else if (newCardType === "one_off_vendor_spend") {
      setVendor("Namecheap Inc. · SSL & Domains");
      setJustification("Annual production domain and wildcard SSL certificate renewal.");
      setCurrency("USD");
      setLimit("180");
    } else {
      setVendor("Linear Orbit Inc.");
      setJustification("Issue tracking workspace for 18 engineering seats approved by CTO.");
      setCurrency("USD");
      setLimit("320");
      setCadence("monthly");
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isFormValid) {
      toast.error("Please complete all required request fields.");
      return;
    }

    if (requestMode === "top_up" && selectedTopUpCard) {
      submitCardRequest({
        requestType: "card_top_up",
        targetCardId: selectedTopUpCard.id,
        requesterName: requester.trim() || displayUserName,
        department: dept.trim() || role.department,
        vendorOrPurpose: `Top-Up · ${selectedTopUpCard.alias} •••• ${selectedTopUpCard.last4}`,
        justification: justification.trim(),
        currency: selectedTopUpCard.currency,
        requestedLimit: Number(limit) || 100,
        cadence: "one_off",
      });
    } else {
      submitCardRequest({
        requestType: newCardType,
        cardAssignmentMode: "new_virtual_card",
        targetCardId: null,
        requesterName: requester.trim() || displayUserName,
        department: dept.trim() || role.department,
        vendorOrPurpose: vendor.trim(),
        justification: justification.trim(),
        currency,
        requestedLimit: Number(limit) || 100,
        cadence: newCardType === "subscription_virtual_card" ? cadence : "one_off",
      });
    }

    resetForm();
    onOpenChange(false);
    onSubmitted();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        if (!val) resetForm();
        onOpenChange(val);
      }}
    >
      <DialogContent className="sm:max-w-2xl rounded-2xl max-h-[90vh] overflow-hidden p-0 gap-0">
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[90vh]">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-black/[0.06] shrink-0 text-left">
            <div className="flex items-start justify-between gap-3 pr-8">
              <div>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  New Card Request
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d] mt-1">
                  Ask Finance to issue a new Villeto card or load additional funds onto an existing card.
                </DialogDescription>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {hasAnyInput && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetForm}
                    className="h-8 px-2.5 rounded-lg text-[11px] font-semibold text-gray-500 hover:text-gray-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                    Clear
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleQuickFill}
                  className="h-8 px-3 rounded-lg text-[11px] font-semibold border-[#087f70]/30 text-[#087f70] bg-[#f0faf8] hover:bg-[#e1f5f1]"
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1" />
                  Quick Fill
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overflow-x-hidden modal-scrollbar px-6 py-4 space-y-4 text-xs">
            {/* Step 1: New Card vs Card Top-Up */}
            <div className="space-y-1.5">
              <label className="font-semibold text-[#10231d]">Request Type</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRequestMode("new_card")}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                    requestMode === "new_card"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  <p className="font-bold text-[#10231d]">Issue New Card</p>
                  <p className="text-[11px] text-[#68726d] mt-0.5">
                    Request a new virtual subscription card, single-use card, or employee T&amp;E card.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setRequestMode("top_up")}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                    requestMode === "top_up"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  <p className="font-bold text-[#10231d]">Top Up Existing Card</p>
                  <p className="text-[11px] text-[#68726d] mt-0.5">
                    Request additional funds or a limit increase on an existing Villeto card.
                  </p>
                </button>
              </div>
            </div>

            {requestMode === "new_card" ? (
              <>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Card Purpose *</label>
                  <Select
                    value={newCardType}
                    onValueChange={(v) => {
                      const next = v as
                        | "subscription_virtual_card"
                        | "one_off_vendor_spend"
                        | "employee_te_card";
                      setNewCardType(next);
                      setCurrency(next === "employee_te_card" ? "NGN" : "USD");
                    }}
                  >
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="subscription_virtual_card">
                        Dedicated Virtual Subscription Card (SaaS / Cloud / Ads)
                      </SelectItem>
                      <SelectItem value="one_off_vendor_spend">
                        Single-Use Virtual Card (One-off vendor purchase)
                      </SelectItem>
                      <SelectItem value="employee_te_card">
                        Employee T&amp;E Card (Travel &amp; field expenses)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    {newCardType === "employee_te_card"
                      ? "Trip / Purpose *"
                      : "Vendor / Software *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    placeholder={
                      newCardType === "employee_te_card"
                        ? "e.g. Q1 Client Summit, Lagos"
                        : "e.g. Linear, Datadog, GitHub"
                    }
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <label className="font-semibold text-gray-700">
                  Select Card to Top Up *
                </label>
                <Select
                  value={targetCardId}
                  onValueChange={(id) => {
                    setTargetCardId(id);
                    const found = topUpCards.find((c) => c.id === id);
                    if (found) setCurrency(found.currency);
                  }}
                >
                  <SelectTrigger className="h-9 w-full rounded-xl text-xs">
                    <SelectValue placeholder="Choose an existing Villeto card…" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    {topUpCards.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.alias} · •••• {c.last4} ({c.currency} · Avail:{" "}
                        {formatMoney(c.availableCardBalance ?? 0, c.currency)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedTopUpCard && (
                  <p className="text-[11px] text-[#68726d]">
                    Current balance:{" "}
                    <strong className="text-[#10231d]">
                      {formatMoney(
                        selectedTopUpCard.availableCardBalance ?? 0,
                        selectedTopUpCard.currency,
                      )}
                    </strong>{" "}
                    · Monthly cap:{" "}
                    <strong className="text-[#10231d]">
                      {selectedTopUpCard.monthlyLimit
                        ? formatMoney(
                            selectedTopUpCard.monthlyLimit,
                            selectedTopUpCard.currency,
                          )
                        : "No cap"}
                    </strong>
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Business Justification *</label>
              <input
                type="text"
                required
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder="Why is this needed, and who signed off?"
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 min-w-0">
                <label className="font-semibold text-gray-700">Requester</label>
                <input
                  type="text"
                  value={requester}
                  onChange={(e) => setRequester(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="font-semibold text-gray-700">Department</label>
                <input
                  type="text"
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 min-w-0">
                <label className="font-semibold text-gray-700">Currency</label>
                <Select
                  value={currency}
                  disabled={requestMode === "top_up" && Boolean(selectedTopUpCard)}
                  onValueChange={(v) => setCurrency(v as Currency)}
                >
                  <SelectTrigger className="h-9 w-full rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="NGN">NGN</SelectItem>
                    <SelectItem value="GHS">GHS</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 min-w-0">
                <label className="font-semibold text-gray-700">
                  {requestMode === "top_up"
                    ? "Top-Up Amount *"
                    : newCardType === "subscription_virtual_card"
                      ? "Monthly Cap *"
                      : "Requested Limit *"}
                </label>
                <input
                  type="number"
                  required
                  placeholder="e.g. 250"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              {requestMode === "new_card" && newCardType === "subscription_virtual_card" && (
                <div className="space-y-1 min-w-0">
                  <label className="font-semibold text-gray-700">Cadence</label>
                  <Select
                    value={cadence}
                    onValueChange={(v) => setCadence(v as SubscriptionCadence)}
                  >
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="quarterly">Quarterly</SelectItem>
                      <SelectItem value="yearly">Yearly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t border-black/[0.06] bg-white shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!isFormValid}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold disabled:opacity-50"
            >
              Submit Request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
