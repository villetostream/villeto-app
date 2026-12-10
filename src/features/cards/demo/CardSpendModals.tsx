"use client";

import { useMemo, useState, type FormEvent } from "react";
import { format, isValid, parse } from "date-fns";
import { toast } from "sonner";
import { CreditCard, FileSignature, Info, Plus, Repeat, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const [vendorId, setVendorId] = useState("vnd_aws");
  const [merchantName, setMerchantName] = useState("");
  const [description, setDescription] = useState("");
  const [ownerName, setOwnerName] = useState(role.userName);
  const [department, setDepartment] = useState(role.department);
  const [billingEmail, setBillingEmail] = useState("ap@villeto.com");
  const [seatInfo, setSeatInfo] = useState("Standard plan");
  const [glAccount, setGlAccount] = useState("6300 · Cloud Hosting & SaaS");
  const [cadence, setCadence] = useState<SubscriptionCadence>("monthly");
  const [pricingModel, setPricingModel] = useState<PricingModel>("fixed");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [amount, setAmount] = useState("");
  const [variancePercent, setVariancePercent] = useState("10");
  const [noticeDays, setNoticeDays] = useState("30");
  const [firstDate, setFirstDate] = useState("2027-01-05");
  const [cardMode, setCardMode] = useState<"existing_card" | "new_card">("existing_card");
  const [cardId, setCardId] = useState(eligibleCards[0]?.id ?? "");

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
        ownerName: ownerName.trim() || role.userName,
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
      <DialogContent className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#10231d]">
            New Card Spend
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68726d]">
            Record a recurring subscription or a one-off vendor purchase, and choose
            which card pays for it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1 text-xs">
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
                    <SelectValue />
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  {spendKind === "recurring" ? "Subscription owner" : "Requested by"}
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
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
                    <label className="font-semibold text-gray-700">First charge date</label>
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

          <DialogFooter className="pt-1">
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
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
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
   Request Card — for people without issuing rights. They can ask for a new card
   OR ask to put a vendor on an existing shared company card.
   ─────────────────────────────────────────────────────────────────────────── */
export function RequestCardModal({
  open,
  onOpenChange,
  role,
  displayUserName,
  sharedCompanyCards,
  defaultType = "subscription_virtual_card",
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: DemoRoleProfile;
  displayUserName: string;
  sharedCompanyCards: DemoCardInstrument[];
  defaultType?: CardRequestType;
  onSubmitted: () => void;
}) {
  const submitCardRequest = useCardSubscriptionsDemoStore((s) => s.submitCardRequest);

  const [type, setType] = useState<CardRequestType>(defaultType);
  const [assignment, setAssignment] = useState<"new_virtual_card" | "existing_card">(
    "new_virtual_card",
  );
  const [targetCardId, setTargetCardId] = useState(sharedCompanyCards[0]?.id ?? "");
  const [vendor, setVendor] = useState("");
  const [justification, setJustification] = useState("");
  const [requester, setRequester] = useState(displayUserName);
  const [dept, setDept] = useState(role.department);
  const [currency, setCurrency] = useState<Currency>("USD");
  const [limit, setLimit] = useState("250");
  const [cadence, setCadence] = useState<SubscriptionCadence>("monthly");

  const usesCardChoice = type === "subscription_virtual_card" || type === "one_off_vendor_spend";

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!vendor.trim() || !justification.trim()) {
      toast.error("Fill in the vendor / purpose and the business justification.");
      return;
    }
    submitCardRequest({
      requestType: type,
      cardAssignmentMode: usesCardChoice ? assignment : undefined,
      targetCardId: usesCardChoice && assignment === "existing_card" ? targetCardId : null,
      requesterName: requester.trim() || displayUserName,
      department: dept.trim() || role.department,
      vendorOrPurpose: vendor.trim(),
      justification: justification.trim(),
      currency,
      requestedLimit: Number(limit) || 100,
      cadence: type === "subscription_virtual_card" ? cadence : "one_off",
    });
    setVendor("");
    setJustification("");
    onOpenChange(false);
    onSubmitted();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#10231d]">
            Request Card or Spend Approval
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68726d]">
            Finance reviews every request. You can ask for a new card, or ask to use a
            shared company card that already exists.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 py-1 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-gray-700">What do you need?</label>
            <Select value={type} onValueChange={(v) => setType(v as CardRequestType)}>
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl text-xs">
                <SelectItem value="subscription_virtual_card">
                  Recurring vendor subscription
                </SelectItem>
                <SelectItem value="one_off_vendor_spend">One-off vendor purchase</SelectItem>
                <SelectItem value="employee_te_card">
                  Employee T&amp;E card (travel &amp; field spend)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {usesCardChoice && (
            <div className="space-y-2">
              <label className="font-semibold text-gray-700">Which card should pay?</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAssignment("new_virtual_card")}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                    assignment === "new_virtual_card"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <p className="font-bold text-[#10231d]">
                    {type === "one_off_vendor_spend" ? "New single-use card" : "New virtual card"}
                  </p>
                  <p className="text-[10px] text-[#68726d] mt-0.5">
                    Finance issues a card locked to this vendor.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setAssignment("existing_card")}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                    assignment === "existing_card"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <p className="font-bold text-[#10231d]">Existing company card</p>
                  <p className="text-[10px] text-[#68726d] mt-0.5">
                    No new card — Finance just approves the spend.
                  </p>
                </button>
              </div>
              {assignment === "existing_card" && (
                <Select value={targetCardId} onValueChange={setTargetCardId}>
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue placeholder="Choose a shared company card" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    {sharedCompanyCards.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.alias} · •••• {c.last4} ({c.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-gray-700">
              {type === "employee_te_card" ? "Trip / purpose *" : "Vendor / software *"}
            </label>
            <input
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder={
                type === "employee_te_card" ? "e.g. Q1 client summit, Lagos" : "e.g. Linear, GitHub"
              }
              className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-gray-700">Business justification *</label>
            <input
              type="text"
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Why is this needed, and who signed off?"
              className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Requester</label>
              <input
                type="text"
                value={requester}
                onChange={(e) => setRequester(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Department</label>
              <input
                type="text"
                value={dept}
                onChange={(e) => setDept(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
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
              <label className="font-semibold text-gray-700">
                {type === "subscription_virtual_card" ? "Amount per cycle" : "Amount / limit"}
              </label>
              <input
                type="number"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            {type === "subscription_virtual_card" && (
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
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <DialogFooter className="pt-2">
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
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Submit Request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
