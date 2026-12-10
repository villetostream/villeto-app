"use client";

import { useMemo, useState } from "react";
import { format, isValid, parse } from "date-fns";
import { toast } from "sonner";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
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
  DEMO_ENTITIES,
  useCardSubscriptionsDemoStore,
} from "@/features/cards/demo/useCardSubscriptionsDemoStore";
import {
  computeEndDate,
  computeNoticeDeadline,
  computeTotalCommitmentExposure,
  useVendorAgreementsDemoStore,
} from "./useVendorAgreementsDemoStore";
import type {
  AgreementAutomationMode,
  AgreementBillingFrequency,
  AgreementBillingTiming,
  AgreementPaymentMethod,
  AgreementPaymentTerms,
  AgreementPricingModel,
  AgreementType,
  DemoVendorAgreement,
} from "./types";

function parseIso(iso: string): Date | undefined {
  if (!iso) return undefined;
  const d = parse(iso, "yyyy-MM-dd", new Date());
  return isValid(d) ? d : undefined;
}

function fmtMoney(amount: number, currency: "USD" | "NGN" | "GHS") {
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

const STEPS = [
  { n: 1, title: "1. Vendor & Ownership" },
  { n: 2, title: "2. Commercial Terms" },
  { n: 3, title: "3. Billing & Payment" },
  { n: 4, title: "4. Renewal & Docs" },
  { n: 5, title: "5. Review Exposure" },
] as const;

export function CreateAgreementWizardModal({
  open,
  onOpenChange,
  defaultEntityId,
  actorName,
  canAutoActivate,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultEntityId: string;
  actorName: string;
  canAutoActivate: boolean;
  onCreated: (agr: DemoVendorAgreement) => void;
}) {
  const createAgreement = useVendorAgreementsDemoStore((s) => s.createAgreement);
  const instruments = useCardSubscriptionsDemoStore((s) => s.instruments);

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Step 1: Vendor & Ownership
  const [legalEntityId, setLegalEntityId] = useState(defaultEntityId);
  const [invoicingVendorName, setInvoicingVendorName] = useState(
    "Microsoft Ireland Operations",
  );
  const [usesReseller, setUsesReseller] = useState(false);
  const [serviceProviderName, setServiceProviderName] = useState("Microsoft 365");
  const [agreementName, setAgreementName] = useState("Microsoft 365 Business Standard");
  const [externalReference, setExternalReference] = useState("MS-NCE-2027-01");
  const [agreementType, setAgreementType] = useState<AgreementType>(
    "software_subscription",
  );
  const [department, setDepartment] = useState("Engineering");
  const [ownerName, setOwnerName] = useState("Tunde Bakare");
  const [poReference, setPoReference] = useState("");
  const [startDate, setStartDate] = useState("2027-01-01");

  // Step 2: Commercial Terms
  const [productName, setProductName] = useState("Microsoft 365 Business Standard");
  const [productSku, setProductSku] = useState("CFQ7TTC0LDPB");
  const [pricingModel, setPricingModel] = useState<AgreementPricingModel>("per_unit");
  const [quantity, setQuantity] = useState("30");
  const [unitLabel, setUnitLabel] = useState("licences");
  const [unitPrice, setUnitPrice] = useState("12.50");
  const [currency, setCurrency] = useState<"USD" | "NGN" | "GHS">("USD");
  const [commitmentTermMonths, setCommitmentTermMonths] = useState("12");
  const [variableChargesEnabled, setVariableChargesEnabled] = useState(false);
  const [varianceTolerancePercent, setVarianceTolerancePercent] = useState("5");

  // Step 3: Billing & Payment
  const [billingFrequency, setBillingFrequency] =
    useState<AgreementBillingFrequency>("monthly");
  const [firstBillingDate, setFirstBillingDate] = useState("2027-01-01");
  const [billingTiming, setBillingTiming] =
    useState<AgreementBillingTiming>("in_advance");
  const [paymentTerms, setPaymentTerms] =
    useState<AgreementPaymentTerms>("due_immediately");
  const [paymentMethod, setPaymentMethod] =
    useState<AgreementPaymentMethod>("company_card");
  const [automationMode, setAutomationMode] =
    useState<AgreementAutomationMode>("expected_invoice");
  const [cardMode, setCardMode] = useState<"existing_card" | "new_dedicated_virtual">(
    "existing_card",
  );

  const eligibleCards = useMemo(
    () =>
      instruments.filter(
        (c) =>
          c.legalEntityId === legalEntityId &&
          c.kind !== "employee_card" &&
          c.status === "active",
      ),
    [instruments, legalEntityId],
  );
  const [linkedCardInstrumentId, setLinkedCardInstrumentId] = useState(
    eligibleCards[0]?.id ?? "",
  );
  const [glAccount, setGlAccount] = useState("6300 · Cloud Hosting & SaaS");
  const [taxConfiguration, setTaxConfiguration] = useState(
    "7.5% Reverse-Charge VAT (verified per invoice)",
  );

  // Step 4: Renewal & Documents
  const [autoRenew, setAutoRenew] = useState(true);
  const [renewalDurationMonths, setRenewalDurationMonths] = useState("12");
  const [cancellationNoticeDays, setCancellationNoticeDays] = useState("30");
  const [earlyTerminationPenalty, setEarlyTerminationPenalty] = useState(
    "Remaining months of committed term due upon early termination",
  );
  const [supportingDocName, setSupportingDocName] = useState(
    "signed-order-form-2027.pdf",
  );

  const qtyNum = Math.max(1, Number(quantity) || 1);
  const priceNum = Math.max(0, Number(unitPrice) || 0);
  const commitMonths = Math.max(1, Number(commitmentTermMonths) || 12);
  const expectedPeriodAmount = Number((qtyNum * priceNum).toFixed(2));
  const totalExposure = computeTotalCommitmentExposure(
    expectedPeriodAmount,
    billingFrequency,
    commitMonths,
  );
  const computedEnd = computeEndDate(startDate, commitMonths);
  const noticeDeadline = computeNoticeDeadline(
    computedEnd,
    Number(cancellationNoticeDays) || 30,
  );

  const selectedCard = eligibleCards.find((c) => c.id === linkedCardInstrumentId);

  function submit(activateNow: boolean) {
    if (!invoicingVendorName.trim() || !agreementName.trim() || !productName.trim()) {
      toast.error("Enter invoicing vendor, agreement name, and product/service.");
      return;
    }
    const paymentSourceLabel =
      paymentMethod === "company_card"
        ? cardMode === "new_dedicated_virtual"
          ? "New Dedicated Villeto Virtual Card (auto-provisioned)"
          : selectedCard
          ? `${selectedCard.alias} · •••• ${selectedCard.last4}`
          : "Approved Company Card"
        : "Corporate Bank Account (Bill Pay AP)";

    const created = createAgreement(
      {
        legalEntityId,
        invoicingVendorName: invoicingVendorName.trim(),
        serviceProviderName: usesReseller
          ? serviceProviderName.trim() || invoicingVendorName.trim()
          : invoicingVendorName.trim(),
        agreementName: agreementName.trim(),
        externalReference: externalReference.trim(),
        agreementType,
        department: department.trim() || "Engineering",
        ownerName: ownerName.trim() || actorName,
        poReference: poReference.trim() || undefined,
        startDate,
        commitmentTermMonths: commitMonths,
        currency,
        productName: productName.trim(),
        productSku: productSku.trim(),
        pricingModel,
        quantity: qtyNum,
        unitLabel: unitLabel.trim() || "licences",
        unitPrice: priceNum,
        variableChargesEnabled,
        varianceTolerancePercent: Number(varianceTolerancePercent) || 5,
        billingFrequency,
        firstBillingDate,
        billingTiming,
        paymentTerms,
        paymentMethod,
        automationMode,
        linkedCardInstrumentId:
          paymentMethod === "company_card" && cardMode === "existing_card"
            ? linkedCardInstrumentId || eligibleCards[0]?.id || null
            : null,
        cardMode: paymentMethod === "company_card" ? cardMode : undefined,
        paymentSourceLabel,
        glAccount,
        taxConfiguration,
        autoRenew,
        renewalDurationMonths: Number(renewalDurationMonths) || 12,
        cancellationNoticeDays: Number(cancellationNoticeDays) || 30,
        earlyTerminationPenalty: earlyTerminationPenalty.trim(),
        supportingDocName: supportingDocName.trim() || undefined,
        activateImmediately: activateNow,
      },
      actorName,
    );

    toast.success(
      activateNow
        ? `${created.agreementCode} activated and connected to ${
            paymentMethod === "company_card"
              ? "Cards → Subscriptions"
              : "Bill Pay → Recurring Bills"
          }`
        : `${created.agreementCode} submitted for total commitment approval (${fmtMoney(
            totalExposure,
            currency,
          )})`,
    );
    setStep(1);
    onOpenChange(false);
    onCreated(created);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        if (!val) setStep(1);
        onOpenChange(val);
      }}
    >
      <DialogContent className="max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#10231d]">
            New Vendor Agreement
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68726d]">
            Separate commercial commitment, billing schedule, invoice matching, and
            payment execution across Cards and Bill Pay.
          </DialogDescription>
        </DialogHeader>

        {/* 5-step bar */}
        <div className="grid grid-cols-5 gap-1.5 pt-1">
          {STEPS.map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => setStep(s.n)}
              className={`px-2 py-2 rounded-xl border text-[11px] font-semibold text-left truncate cursor-pointer transition-colors ${
                step === s.n
                  ? "border-[#087f70] bg-[#f0faf8] text-[#087f70]"
                  : step > s.n
                  ? "border-emerald-200 bg-emerald-50/50 text-emerald-800"
                  : "border-gray-200 bg-gray-50 text-gray-500"
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>

        <div className="space-y-4 py-1 text-xs">
          {/* STEP 1: VENDOR & OWNERSHIP */}
          {step === 1 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Contracting Legal Entity *
                  </label>
                  <Select value={legalEntityId} onValueChange={setLegalEntityId}>
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      {DEMO_ENTITIES.map((ent) => (
                        <SelectItem key={ent.id} value={ent.id} className="text-xs">
                          {ent.legalName} ({ent.baseCurrency})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Agreement Type *</label>
                  <Select
                    value={agreementType}
                    onValueChange={(v) => setAgreementType(v as AgreementType)}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="software_subscription">
                        Software Subscription
                      </SelectItem>
                      <SelectItem value="cloud_infrastructure">
                        Cloud Infrastructure
                      </SelectItem>
                      <SelectItem value="telecom_connectivity">
                        Telecom &amp; Connectivity
                      </SelectItem>
                      <SelectItem value="maintenance_retainer">
                        Maintenance / Retainer
                      </SelectItem>
                      <SelectItem value="facility_lease">Facility Lease</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Invoicing Vendor (Payee) *
                  </label>
                  <input
                    type="text"
                    value={invoicingVendorName}
                    onChange={(e) => setInvoicingVendorName(e.target.value)}
                    placeholder="e.g. Microsoft or TekExperts CSP"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Agreement Name *</label>
                  <input
                    type="text"
                    value={agreementName}
                    onChange={(e) => setAgreementName(e.target.value)}
                    placeholder="e.g. Microsoft 365 Business Standard"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f8fbfa] border border-black/[0.06] cursor-pointer">
                <input
                  type="checkbox"
                  checked={usesReseller}
                  onChange={(e) => setUsesReseller(e.target.checked)}
                />
                <span className="text-[11px] text-[#52605a]">
                  Purchased through a reseller / Cloud Solution Provider (invoicing vendor
                  differs from underlying service provider)
                </span>
              </label>

              {usesReseller && (
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Underlying Service Provider
                  </label>
                  <input
                    type="text"
                    value={serviceProviderName}
                    onChange={(e) => setServiceProviderName(e.target.value)}
                    placeholder="e.g. Microsoft 365 / AWS"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Department *</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Agreement Owner *</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Effective Start Date</label>
                  <DatePicker
                    date={parseIso(startDate)}
                    setDate={(d) => {
                      if (d && isValid(d)) {
                        const iso = format(d, "yyyy-MM-dd");
                        setStartDate(iso);
                        setFirstBillingDate(iso);
                      }
                    }}
                    className="h-9 rounded-xl border-gray-200 bg-white text-xs font-normal shadow-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Supplier Contract / Subscription Ref
                  </label>
                  <input
                    type="text"
                    value={externalReference}
                    onChange={(e) => setExternalReference(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Originating PR / PO Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={poReference}
                    onChange={(e) => setPoReference(e.target.value)}
                    placeholder="e.g. PO-2026-00412"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: COMMERCIAL TERMS */}
          {step === 2 && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="font-semibold text-gray-700">Product / Service *</label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Product SKU / ID</label>
                  <input
                    type="text"
                    value={productSku}
                    onChange={(e) => setProductSku(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Pricing Model</label>
                  <Select
                    value={pricingModel}
                    onValueChange={(v) => setPricingModel(v as AgreementPricingModel)}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="per_unit">Per-unit / Per-licence</SelectItem>
                      <SelectItem value="fixed">Fixed amount</SelectItem>
                      <SelectItem value="usage_based">Usage-based</SelectItem>
                      <SelectItem value="tiered">Tiered volume</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Currency</label>
                  <Select
                    value={currency}
                    onValueChange={(v) => setCurrency(v as "USD" | "NGN" | "GHS")}
                  >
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
                    Commitment Term (Months) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={commitmentTermMonths}
                    onChange={(e) => setCommitmentTermMonths(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Unit Label</label>
                  <input
                    type="text"
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    placeholder="licences, seats, circuits"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Unit Price / Cycle ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#f8fbfa] border border-[#087f70]/20 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-[#68726d]">
                    Calculated Per-Period Charge ({qtyNum} {unitLabel} × {fmtMoney(priceNum, currency)})
                  </p>
                  <p className="text-base font-bold text-[#10231d]">
                    {fmtMoney(expectedPeriodAmount, currency)} / {billingFrequency.replace("ly", "")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#087f70] font-semibold">
                    Total {commitMonths}-Month Commitment Exposure
                  </p>
                  <p className="text-base font-extrabold text-[#087f70]">
                    {fmtMoney(totalExposure, currency)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={variableChargesEnabled}
                    onChange={(e) => setVariableChargesEnabled(e.target.checked)}
                  />
                  <span className="text-gray-700">Allow variable / overage charges</span>
                </label>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Allowed Invoice Variance (%)
                  </label>
                  <input
                    type="number"
                    value={varianceTolerancePercent}
                    onChange={(e) => setVarianceTolerancePercent(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: BILLING & PAYMENT */}
          {step === 3 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("company_card");
                    setPaymentTerms("due_immediately");
                    setAutomationMode("expected_invoice");
                  }}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${
                    paymentMethod === "company_card"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#087f70]" />
                    <span className="font-bold text-[#10231d]">
                      Company Card (Vendor Autopay)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#68726d] mt-1">
                    Syncs to Cards → Subscriptions &amp; reconciles in Card Transactions
                    (never creates duplicate AP payouts).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("bank_transfer");
                    setPaymentTerms("net_30");
                    setAutomationMode("draft_bill_generation");
                  }}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${
                    paymentMethod === "bank_transfer"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-[#087f70]" />
                    <span className="font-bold text-[#10231d]">
                      Bank Transfer / Invoice (Bill Pay)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#68726d] mt-1">
                    Syncs to Bill Pay → Recurring Bills for supplier invoice verification,
                    approval, and bank disbursement.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Billing Frequency</label>
                  <Select
                    value={billingFrequency}
                    onValueChange={(v) =>
                      setBillingFrequency(v as AgreementBillingFrequency)
                    }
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

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Billing Timing</label>
                  <Select
                    value={billingTiming}
                    onValueChange={(v) => setBillingTiming(v as AgreementBillingTiming)}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="in_advance">In advance</SelectItem>
                      <SelectItem value="in_arrears">In arrears</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Payment Terms</label>
                  <Select
                    value={paymentTerms}
                    onValueChange={(v) => setPaymentTerms(v as AgreementPaymentTerms)}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="due_immediately">Due immediately</SelectItem>
                      <SelectItem value="net_7">Net 7</SelectItem>
                      <SelectItem value="net_15">Net 15</SelectItem>
                      <SelectItem value="net_30">Net 30</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">First Billing Date</label>
                  <DatePicker
                    date={parseIso(firstBillingDate)}
                    setDate={(d) => {
                      if (d && isValid(d)) setFirstBillingDate(format(d, "yyyy-MM-dd"));
                    }}
                    className="h-9 rounded-xl border-gray-200 bg-white text-xs font-normal shadow-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Occurrence Automation</label>
                  <Select
                    value={automationMode}
                    onValueChange={(v) => setAutomationMode(v as AgreementAutomationMode)}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="expected_invoice">
                        Expected Invoice (wait for supplier PDF)
                      </SelectItem>
                      <SelectItem value="draft_bill_generation">
                        Draft Bill Generation (still requires verification)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {paymentMethod === "company_card" && (
                <div className="p-3.5 rounded-xl bg-[#f8fbfa] border border-black/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#10231d]">
                      Authorized Company Card (Tokenized Reference)
                    </span>
                    <div className="inline-flex p-0.5 bg-white border border-gray-200 rounded-lg text-[11px]">
                      <button
                        type="button"
                        onClick={() => setCardMode("existing_card")}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          cardMode === "existing_card"
                            ? "bg-[#087f70] text-white font-semibold"
                            : "text-gray-600"
                        }`}
                      >
                        Existing Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardMode("new_dedicated_virtual")}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          cardMode === "new_dedicated_virtual"
                            ? "bg-[#087f70] text-white font-semibold"
                            : "text-gray-600"
                        }`}
                      >
                        New Dedicated Card
                      </button>
                    </div>
                  </div>
                  {cardMode === "existing_card" ? (
                    <Select
                      value={linkedCardInstrumentId}
                      onValueChange={setLinkedCardInstrumentId}
                    >
                      <SelectTrigger className="h-9 rounded-xl bg-white text-xs">
                        <SelectValue placeholder="Select company card" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        {eligibleCards.map((c) => (
                          <SelectItem key={c.id} value={c.id} className="text-xs">
                            {c.alias} · •••• {c.last4} ({c.currency})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="text-[11px] text-[#52605a]">
                      Upon activation, Villeto will issue a dedicated vendor-locked virtual
                      card and link it to this agreement automatically.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Default GL Account</label>
                  <input
                    type="text"
                    value={glAccount}
                    onChange={(e) => setGlAccount(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Default Tax Treatment</label>
                  <input
                    type="text"
                    value={taxConfiguration}
                    onChange={(e) => setTaxConfiguration(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: RENEWAL & DOCUMENTS */}
          {step === 4 && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Automatic Renewal</label>
                  <Select
                    value={autoRenew ? "enabled" : "disabled"}
                    onValueChange={(v) => setAutoRenew(v === "enabled")}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="enabled">Enabled (auto-renews)</SelectItem>
                      <SelectItem value="disabled">Disabled (expires at end)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Renewal Term (Months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={renewalDurationMonths}
                    onChange={(e) => setRenewalDurationMonths(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Cancellation Notice (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cancellationNoticeDays}
                    onChange={(e) => setCancellationNoticeDays(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-start gap-2.5 text-[11px] text-amber-950">
                <CalendarClock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Computed Cancellation Notice Deadline: {noticeDeadline}
                  </p>
                  <p className="mt-0.5">
                    Term ends <strong>{computedEnd}</strong>. Villeto will alert{" "}
                    <strong>{ownerName}</strong> and Finance at 90, 60, and 30 days before{" "}
                    <strong>{noticeDeadline}</strong> (not merely on the renewal date).
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  Early Termination Penalty / Terms
                </label>
                <input
                  type="text"
                  value={earlyTerminationPenalty}
                  onChange={(e) => setEarlyTerminationPenalty(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  Supporting Contract / Order Form Attachment
                </label>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#087f70] shrink-0" />
                  <input
                    type="text"
                    value={supportingDocName}
                    onChange={(e) => setSupportingDocName(e.target.value)}
                    placeholder="e.g. microsoft-365-order-form.pdf"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: REVIEW TOTAL EXPOSURE */}
          {step === 5 && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[#f0faf8] border border-[#087f70]/25 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#087f70]" />
                    <span className="font-bold text-[#10231d]">
                      Total Contractual Commitment Exposure
                    </span>
                  </div>
                  <span className="text-lg font-extrabold text-[#087f70]">
                    {fmtMoney(totalExposure, currency)}
                  </span>
                </div>
                <p className="text-[11px] text-[#52605a]">
                  Approval policy evaluates this full{" "}
                  <strong>{commitMonths}-month commitment</strong> (
                  {fmtMoney(expectedPeriodAmount, currency)} billed {billingFrequency}),
                  not just the first installment.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl border border-gray-200 bg-white text-[11px]">
                <div>
                  <p className="text-gray-400">Invoicing Vendor / Service</p>
                  <p className="font-semibold text-[#10231d] mt-0.5">
                    {invoicingVendorName}
                    {usesReseller ? ` (for ${serviceProviderName})` : ""}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400">Contracting Entity &amp; Owner</p>
                  <p className="font-semibold text-[#10231d] mt-0.5 flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-[#087f70]" />
                    {DEMO_ENTITIES.find((e) => e.id === legalEntityId)?.legalName} ·{" "}
                    {ownerName}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400">Commercial Line Item</p>
                  <p className="font-semibold text-[#10231d] mt-0.5">
                    {productName} · {qtyNum} {unitLabel} × {fmtMoney(priceNum, currency)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400">Downstream Execution Path</p>
                  <p className="font-semibold text-[#087f70] mt-0.5">
                    {paymentMethod === "company_card"
                      ? "Cards → Subscriptions (Card Autopay)"
                      : `Bill Pay → Recurring Bills (${paymentTerms.replace("_", " ").toUpperCase()})`}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400">Term &amp; Notice Deadline</p>
                  <p className="font-semibold text-[#10231d] mt-0.5">
                    {startDate} → {computedEnd} (Cancel by {noticeDeadline})
                  </p>
                </div>
                <div>
                  <p className="text-gray-400">Evidence Attached</p>
                  <p className="font-semibold text-[#10231d] mt-0.5 font-mono">
                    {supportingDocName || "None"}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2 flex justify-between">
          <div>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}
                className="rounded-xl text-xs"
              >
                Back
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            {step < 5 ? (
              <Button
                type="button"
                onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5)}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
              >
                Continue
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => submit(false)}
                  className="rounded-xl border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold"
                >
                  Submit for Approval
                </Button>
                {canAutoActivate && (
                  <Button
                    type="button"
                    onClick={() => submit(true)}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    Approve &amp; Activate
                  </Button>
                )}
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
