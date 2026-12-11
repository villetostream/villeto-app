"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileText,
  Landmark,
  Layers,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import { useEligibleInvoiceVendors } from "@/features/bill-pay/intake/manual/queries";
import { resolveRecurringEntityId } from "./recurring-entity";
import { RecurringLineItemsSection } from "./RecurringLineItemsSection";
import {
  APPROVAL_WORKFLOW_OPTIONS,
  NEXT_BILL_TIMING_OPTIONS,
  RECURRING_WIZARD_STEPS,
  computeNextGenerationDate,
  computeUpcomingScheduledCycles,
  formatAmountWithCommas,
  getApprovalWorkflowLabel,
  getNextBillTimingLabel,
  stripAmountCommas,
  sumOptionalLineItems,
  type NextBillTiming,
  type RecurringOptionalLineItem,
  type RecurringWizardStep,
} from "./recurring-schedule-helpers";
import {
  useCreateRecurring,
  useUpdateRecurring,
  type RecurringCadence,
  type RecurringProfile,
} from "@/queries/bill-pay/recurring";

interface RecurringBillFormProps {
  profile?: RecurringProfile;
  lockSchedule?: boolean;
  fullHeight?: boolean;
  onSaved: (id: string) => void;
  onCardSaved?: (id: string) => void;
  onCancel?: () => void;
}

const CADENCE_OPTIONS: Array<{ value: RecurringCadence; label: string }> = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];

export function RecurringBillForm({
  profile,
  lockSchedule = false,
  fullHeight = false,
  onSaved,
  onCancel,
}: RecurringBillFormProps) {
  const entities = useTransactionLegalEntities("finance");
  const options =
    entities.data?.data?.filter((entity) => entity.legalEntityId !== "all") ||
    [];
  const workspaceSelection = useEntityWorkspaceStore(
    (state) => state.selection,
  );
  const primaryAssignmentId = useEntityWorkspaceStore(
    (state) => state.snapshot?.primaryAssignment?.legalEntityId || null,
  );

  const selectedEntityId = resolveRecurringEntityId(options, {
    profileEntityId: profile?.legalEntityId,
    workspaceEnabled: entities.workspaceEnabled,
    workspaceSelection,
    primaryAssignmentId,
    legacyChoiceId: "",
  });

  const selectedEntity = options.find(
    (entity) => entity.legalEntityId === selectedEntityId,
  );

  const vendors = useEligibleInvoiceVendors(selectedEntityId);
  const [vendorId, setVendorId] = useState(profile?.vendorId || "");
  const previousEntityId = useRef(selectedEntityId);

  useEffect(() => {
    if (
      !profile &&
      previousEntityId.current &&
      previousEntityId.current !== selectedEntityId
    ) {
      setVendorId("");
    }
    previousEntityId.current = selectedEntityId;
  }, [selectedEntityId, profile]);

  // ── Supported backend fields (RecurringInput) ──
  const [description, setDescription] = useState(profile?.description || "");
  const [cadence, setCadence] = useState<RecurringCadence>(
    profile?.cadence || "monthly",
  );
  const [firstDate, setFirstDate] = useState<Date | undefined>(
    profile?.firstExpectedInvoiceDate
      ? parseISO(profile.firstExpectedInvoiceDate)
      : undefined,
  );
  const [neverEnds, setNeverEnds] = useState(!profile?.endDate);
  const [endDate, setEndDate] = useState<Date | undefined>(
    profile?.endDate ? parseISO(profile.endDate) : undefined,
  );
  const [expectedAmount, setExpectedAmount] = useState(
    profile?.expectedAmount ? formatAmountWithCommas(profile.expectedAmount) : "",
  );
  const [variancePercent, setVariancePercent] = useState(
    profile?.variancePercent || "",
  );

  // ── UI-only 3-step flow states (not sent in current backend payload) ──
  const [step, setStep] = useState<RecurringWizardStep>(1);
  const [lineItems, setLineItems] = useState<RecurringOptionalLineItem[]>([]);
  const [billGenerationMode, setBillGenerationMode] = useState<
    "wait_for_invoice" | "auto_generate"
  >("wait_for_invoice");
  const [nextBillTiming, setNextBillTiming] =
    useState<NextBillTiming>("on_billing_date");
  const [amountType, setAmountType] = useState<"fixed" | "variable">(
    profile?.variancePercent ? "variable" : "fixed",
  );
  const [approvalWorkflow, setApprovalWorkflow] = useState<string>(
    APPROVAL_WORKFLOW_OPTIONS[0].value,
  );
  const [autoApprove, setAutoApprove] = useState(false);
  const [autoApproveLimit, setAutoApproveLimit] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"bank_transfer" | "card">(
    "bank_transfer",
  );
  const [settlementAccount, setSettlementAccount] = useState(
    "primary_operating_account",
  );
  const [settlementConfirmed, setSettlementConfirmed] = useState(true);

  const create = useCreateRecurring();
  const update = useUpdateRecurring();
  const pending = create.isPending || update.isPending;

  const currencySymbol = selectedEntity?.baseCurrency || "NGN";
  const selectedVendor = vendors.data?.vendors.find(
    (v) => v.vendorId === vendorId,
  );
  const lineItemsTotal = useMemo(
    () => sumOptionalLineItems(lineItems),
    [lineItems],
  );
  const rawExpectedAmount = stripAmountCommas(expectedAmount);
  const effectiveExpectedAmount =
    rawExpectedAmount ||
    (lineItemsTotal > 0 ? lineItemsTotal.toFixed(2) : "");

  const nextGenerationDate = useMemo(
    () => computeNextGenerationDate(firstDate, nextBillTiming),
    [firstDate, nextBillTiming],
  );

  const upcomingCycles = useMemo(
    () => computeUpcomingScheduledCycles(firstDate, cadence, 3),
    [firstDate, cadence],
  );

  const isStep1Complete = Boolean(
    selectedEntityId && vendorId && description.trim() && firstDate,
  );

  function canAccessStep(target: RecurringWizardStep): boolean {
    if (target === 1) return true;
    return isStep1Complete;
  }

  function handleNextStep() {
    if (step === 1 && !isStep1Complete) {
      toast.error(
        "Please complete the schedule name, vendor, and start date before continuing.",
      );
      return;
    }
    if (step < 3) {
      setStep((prev) => (prev + 1) as RecurringWizardStep);
    }
  }

  function formatMoney(val: string | number | null | undefined) {
    const num =
      typeof val === "number"
        ? val
        : parseFloat(stripAmountCommas(String(val ?? "")));
    if (!Number.isFinite(num) || num <= 0) return "—";
    try {
      return new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: currencySymbol,
      }).format(num);
    } catch {
      return `${currencySymbol} ${num.toLocaleString()}`;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Only submit supported RecurringInput fields to the backend
    if (!selectedEntityId) {
      toast.error(
        "Please select an active legal entity from the top workspace menu.",
      );
      return;
    }
    if (!vendorId) {
      toast.error("Please choose an eligible vendor.");
      setStep(1);
      return;
    }
    if (!description.trim()) {
      toast.error("Please enter a schedule name for this recurring bill.");
      setStep(1);
      return;
    }
    if (!firstDate) {
      toast.error("Please select the start date.");
      setStep(1);
      return;
    }

    const input = {
      legalEntityId: selectedEntityId,
      vendorId,
      description: description.trim(),
      cadence,
      firstExpectedInvoiceDate: format(firstDate, "yyyy-MM-dd"),
      endDate: neverEnds
        ? null
        : endDate
          ? format(endDate, "yyyy-MM-dd")
          : null,
      expectedAmount: effectiveExpectedAmount || null,
      variancePercent:
        effectiveExpectedAmount && amountType === "variable" && variancePercent
          ? Number(variancePercent)
          : null,
    };

    try {
      const saved = profile
        ? await update.mutateAsync({
            id: profile.recurringBillId,
            expectedVersion: profile.version,
            ...input,
            ...(lockSchedule
              ? { cadence: undefined, firstExpectedInvoiceDate: undefined }
              : {}),
          })
        : await create.mutateAsync(input);

      toast.success(
        profile
          ? "Recurring schedule updated"
          : "Recurring schedule created",
      );
      onSaved(saved.recurringBillId);
    } catch {
      toast.error(
        "Could not save the recurring schedule. Please check the fields and try again.",
      );
    }
  }

  return (
    <form
      onSubmit={submit}
      className={
        fullHeight
          ? "flex h-full min-h-0 flex-1 flex-col overflow-hidden"
          : "space-y-6"
      }
    >
      {/* ── 3-Step Recurring Bill Wizard (Matches Standard Bill Fixed-Footer Scroll Layout) ── */}
      <div
        className={`bg-white rounded-[16px] border border-black/[0.08] shadow-sm overflow-hidden ${
          fullHeight ? "flex min-h-0 flex-1 flex-col" : ""
        }`}
      >
        {/* Fixed 3-Step Indicator Bar */}
        <div className="shrink-0 border-b border-black/[0.06] bg-[#f9fbfa] px-5 py-3.5 sm:px-7">
          <nav
            aria-label="Recurring bill creation steps"
            className="flex flex-wrap items-center gap-4 sm:gap-6"
          >
            {RECURRING_WIZARD_STEPS.map((s) => {
              const isActive = step === s.num;
              const isDone =
                (s.num === 1 && isStep1Complete && step > 1) ||
                (s.num === 2 && step > 2);
              const accessible = canAccessStep(s.num);
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!accessible}
                  onClick={() => accessible && setStep(s.num)}
                  className={`flex items-center gap-2 text-[13px] transition-colors ${
                    isActive
                      ? "font-bold text-[#087f70]"
                      : isDone
                        ? "font-semibold text-[#10231d] hover:text-[#087f70] cursor-pointer"
                        : accessible
                          ? "font-medium text-[#52605b] hover:text-[#10231d] cursor-pointer"
                          : "cursor-not-allowed font-medium text-[#a3aea9]"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                      isActive
                        ? "bg-[#087f70] text-white"
                        : isDone
                          ? "bg-[#e7f6f2] text-[#087f70]"
                          : "bg-[#eef1f0] text-[#68726d]"
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : s.num}
                  </span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Internally Scrollable Step Content */}
        <div
          className={`px-5 py-5 sm:px-7 sm:py-6 space-y-5 ${
            fullHeight ? "min-h-0 flex-1 overflow-y-auto" : ""
          }`}
        >
          {/* ── STEP 1: Schedule & Billing Info ── */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[16px] font-bold text-[#10231d]">
                  Schedule &amp; Billing Information
                </h2>
                <p className="mt-0.5 text-[12px] text-[#68726d]">
                  Set up the vendor, how bills should be generated, and your
                  recurrence schedule.
                </p>
              </div>

              {/* 1. Basic Information */}
              <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-white p-4">
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                  1. Basic Information
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Schedule Name <span className="text-[#d33d44]">*</span>
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={255}
                      required
                      placeholder="e.g. AWS Cloud Services — Monthly Production Hosting"
                      className="w-full h-10 px-3 rounded-[10px] border border-black/[0.08] text-[13px] text-[#10231d] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Select Vendor <span className="text-[#d33d44]">*</span>
                    </label>
                    <Select value={vendorId} onValueChange={setVendorId}>
                      <SelectTrigger className="w-full h-10 px-3 rounded-[10px] border-black/[0.08] text-[13px] bg-white text-[#10231d]">
                        <SelectValue placeholder="Select eligible vendor" />
                      </SelectTrigger>
                      <SelectContent className="rounded-[10px] max-h-60">
                        {vendors.data?.vendors.map((vendor) => (
                          <SelectItem
                            key={vendor.vendorId}
                            value={vendor.vendorId}
                            className="text-[13px]"
                          >
                            {vendor.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {vendors.isError && (
                      <p className="text-[11px] text-[#d33d44]">
                        Could not load eligible vendors.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Expected Amount per Cycle ({currencySymbol}){" "}
                      <span className="font-normal text-[#84908a]">
                        (optional)
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={expectedAmount}
                      onChange={(e) =>
                        setExpectedAmount(formatAmountWithCommas(e.target.value))
                      }
                      placeholder={
                        lineItemsTotal > 0
                          ? formatAmountWithCommas(lineItemsTotal.toFixed(2))
                          : "0.00"
                      }
                      className="w-full h-10 px-3 rounded-[10px] border border-black/[0.08] text-[13px] text-[#10231d] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70]"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Bill Generation */}
              <div className="space-y-3 rounded-[12px] border border-black/[0.07] bg-[#f8fafa]/80 p-4">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                    2. Bill Generation
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#68726d]">
                    Choose how individual bills will be created each cycle.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setBillGenerationMode("wait_for_invoice")}
                    className={`flex items-start gap-3 p-3.5 rounded-[10px] border text-left transition-all cursor-pointer ${
                      billGenerationMode === "wait_for_invoice"
                        ? "border-[#087f70] bg-white shadow-[0_1px_6px_rgba(8,127,112,0.12)]"
                        : "border-black/[0.08] bg-white/70 hover:border-black/[0.16] hover:bg-white"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        billGenerationMode === "wait_for_invoice"
                          ? "border-[#087f70]"
                          : "border-gray-300"
                      }`}
                    >
                      {billGenerationMode === "wait_for_invoice" && (
                        <span className="h-2 w-2 rounded-full bg-[#087f70]" />
                      )}
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-[#10231d]">
                        Wait for supplier invoice
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#68726d]">
                        Receive and create bill when the vendor submits an
                        invoice each cycle.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBillGenerationMode("auto_generate");
                      setAmountType("fixed");
                    }}
                    className={`flex items-start gap-3 p-3.5 rounded-[10px] border text-left transition-all cursor-pointer ${
                      billGenerationMode === "auto_generate"
                        ? "border-[#087f70] bg-white shadow-[0_1px_6px_rgba(8,127,112,0.12)]"
                        : "border-black/[0.08] bg-white/70 hover:border-black/[0.16] hover:bg-white"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        billGenerationMode === "auto_generate"
                          ? "border-[#087f70]"
                          : "border-gray-300"
                      }`}
                    >
                      {billGenerationMode === "auto_generate" && (
                        <span className="h-2 w-2 rounded-full bg-[#087f70]" />
                      )}
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-[#10231d]">
                        Auto-generate bills
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#68726d]">
                        Create bills automatically on schedule for fixed
                        obligations (e.g. rent or retainers).
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* 3. Recurrence Configuration */}
              <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-white p-4">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                    3. Recurrence Configuration
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#68726d]">
                    Define the billing schedule, generation timing, and amount
                    behavior.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Frequency <span className="text-[#d33d44]">*</span>
                    </label>
                    <Select
                      value={cadence}
                      disabled={lockSchedule}
                      onValueChange={(val) =>
                        setCadence(val as RecurringCadence)
                      }
                    >
                      <SelectTrigger className="w-full h-10 px-3 rounded-[10px] border-black/[0.08] text-[13px] bg-white text-[#10231d]">
                        <SelectValue placeholder="Select frequency" />
                      </SelectTrigger>
                      <SelectContent className="rounded-[10px]">
                        {CADENCE_OPTIONS.map((c) => (
                          <SelectItem
                            key={c.value}
                            value={c.value}
                            className="text-[13px]"
                          >
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Start Date <span className="text-[#d33d44]">*</span>
                    </label>
                    <DatePicker
                      date={firstDate}
                      setDate={setFirstDate}
                      disabled={lockSchedule}
                      placeholder="Select start date"
                      className="rounded-[10px] border-black/[0.08] text-[13px]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[12px] font-semibold text-[#10231d]">
                        End Date
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#52605b] cursor-pointer">
                        <Checkbox
                          checked={neverEnds}
                          onCheckedChange={(ch) => {
                            const next = Boolean(ch);
                            setNeverEnds(next);
                            if (next) setEndDate(undefined);
                          }}
                          className="border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                        />
                        Never ends
                      </label>
                    </div>
                    {neverEnds ? (
                      <div className="h-10 px-3 rounded-[10px] border border-black/[0.08] bg-[#f8fafa] flex items-center text-[12px] text-[#68726d]">
                        Never ends (ongoing)
                      </div>
                    ) : (
                      <DatePicker
                        date={endDate}
                        setDate={setEndDate}
                        placeholder="Select end date"
                        className="rounded-[10px] border-black/[0.08] text-[13px]"
                        fromDate={firstDate}
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      When the Next Bill Should Be Generated
                    </label>
                    <Select
                      value={nextBillTiming}
                      onValueChange={(val) =>
                        setNextBillTiming(val as NextBillTiming)
                      }
                    >
                      <SelectTrigger className="w-full h-10 px-3 rounded-[10px] border-black/[0.08] text-[13px] bg-white text-[#10231d]">
                        <SelectValue placeholder="Choose generation timing" />
                      </SelectTrigger>
                      <SelectContent className="rounded-[10px]">
                        {NEXT_BILL_TIMING_OPTIONS.map((opt) => (
                          <SelectItem
                            key={opt.value}
                            value={opt.value}
                            className="text-[13px]"
                          >
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {nextGenerationDate && (
                      <p className="text-[11px] text-[#087f70] flex items-center gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                        First bill generates{" "}
                        <strong>
                          {format(nextGenerationDate, "dd MMM yyyy")}
                        </strong>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Amount Type
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["fixed", "variable"] as const).map((type) => {
                        const active = amountType === type;
                        const disabled =
                          type === "variable" &&
                          billGenerationMode === "auto_generate";
                        return (
                          <button
                            key={type}
                            type="button"
                            disabled={disabled}
                            onClick={() => setAmountType(type)}
                            className={`h-10 rounded-[10px] border px-3 flex items-center justify-center gap-2 text-[12px] font-semibold transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                              active
                                ? "border-[#087f70] bg-[#f0faf8] text-[#087f70]"
                                : "border-black/[0.08] bg-white text-[#52605b] hover:border-black/[0.16]"
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                active ? "border-[#087f70]" : "border-gray-300"
                              }`}
                            >
                              {active && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#087f70]" />
                              )}
                            </span>
                            <span className="capitalize">{type}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Amount Tolerance %{" "}
                      <span className="font-normal text-[#84908a]">
                        (optional)
                      </span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={variancePercent}
                      disabled={
                        amountType !== "variable" || !effectiveExpectedAmount
                      }
                      onChange={(e) => setVariancePercent(e.target.value)}
                      placeholder="e.g. 10"
                      className="w-full h-10 px-3 rounded-[10px] border border-black/[0.08] text-[13px] text-[#10231d] placeholder:text-[#84908a] disabled:bg-[#f8fafa] disabled:text-[#a3aea9] focus:outline-none focus:border-[#087f70]"
                    />
                  </div>
                </div>

                {lockSchedule && (
                  <p className="text-xs text-[#68726d]">
                    Cadence and start date are fixed once expected invoice
                    occurrences exist. End this schedule and create a new one to
                    change cycle rules.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ── STEP 2: Line Items (Optional — Standard Bill Pattern) ── */}
          {step === 2 && (
            <RecurringLineItemsSection
              lineItems={lineItems}
              onChangeLineItems={setLineItems}
              currency={currencySymbol}
              expectedAmount={rawExpectedAmount}
              onSyncExpectedAmount={(val) =>
                setExpectedAmount(formatAmountWithCommas(val))
              }
            />
          )}

          {/* ── STEP 3: Payment & Review ── */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[16px] font-bold text-[#10231d]">
                  Approval, Payment Details &amp; Review
                </h2>
                <p className="mt-0.5 text-[12px] text-[#68726d]">
                  Configure approval rules, confirm settlement details, and
                  review your recurring schedule.
                </p>
              </div>

              {/* Approval Configuration */}
              <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-white p-4">
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                  1. Approval Configuration
                </p>
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-semibold text-[#10231d]">
                    Select Approval Workflow
                  </label>
                  <Select
                    value={approvalWorkflow}
                    onValueChange={setApprovalWorkflow}
                  >
                    <SelectTrigger className="w-full h-10 px-3 rounded-[10px] border-black/[0.08] text-[13px] bg-white text-[#10231d]">
                      <SelectValue placeholder="Choose approval workflow" />
                    </SelectTrigger>
                    <SelectContent className="rounded-[10px]">
                      {APPROVAL_WORKFLOW_OPTIONS.map((wf) => (
                        <SelectItem
                          key={wf.value}
                          value={wf.value}
                          className="text-[13px]"
                        >
                          {wf.label} — {wf.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="rounded-xl border border-[#c8ece4] bg-[#f0faf8]/70 p-3.5 space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <Checkbox
                      checked={autoApprove}
                      onCheckedChange={(ch) => setAutoApprove(Boolean(ch))}
                      className="mt-0.5 border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                    />
                    <div className="space-y-0.5">
                      <p className="text-[12px] font-bold text-[#10231d]">
                        Configure Auto-Approval
                      </p>
                      <p className="text-[11px] text-[#065f55] leading-relaxed">
                        Automatically approve bills within your amount limit and
                        tolerance. Anything above routes to{" "}
                        <strong>
                          {getApprovalWorkflowLabel(approvalWorkflow)}
                        </strong>
                        .
                      </p>
                    </div>
                  </label>

                  {autoApprove && (
                    <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-[#c8ece4]">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-[#10231d]">
                          Auto-Approval Amount Limit ({currencySymbol})
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={autoApproveLimit}
                          onChange={(e) =>
                            setAutoApproveLimit(
                              formatAmountWithCommas(e.target.value),
                            )
                          }
                          placeholder={
                            effectiveExpectedAmount
                              ? formatAmountWithCommas(effectiveExpectedAmount)
                              : "e.g. 250,000"
                          }
                          className="w-full h-9 px-3 rounded-[10px] border border-[#087f70]/25 bg-white text-[12px] text-[#10231d] focus:outline-none focus:border-[#087f70]"
                        />
                      </div>
                      <div className="flex items-center rounded-xl bg-white/80 border border-[#087f70]/15 px-3 py-2 text-[11px] text-[#065f55]">
                        <ShieldCheck className="w-4 h-4 text-[#087f70] shrink-0 mr-2" />
                        <span>
                          Auto-approves up to{" "}
                          <strong>
                            {formatMoney(
                              autoApproveLimit || effectiveExpectedAmount,
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Details */}
              <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-white p-4">
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                  2. Payment Details
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Payment Method
                    </label>
                    <Select
                      value={paymentMethod}
                      onValueChange={(val) =>
                        setPaymentMethod(val as "bank_transfer" | "card")
                      }
                    >
                      <SelectTrigger className="w-full h-10 px-3 rounded-[10px] border-black/[0.08] text-[13px] bg-white text-[#10231d]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-[10px]">
                        <SelectItem
                          value="bank_transfer"
                          className="text-[13px]"
                        >
                          Bank Transfer
                        </SelectItem>
                        <SelectItem
                          value="card"
                          disabled
                          className="text-[13px]"
                        >
                          Company Card (Managed in Cards module)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-[#10231d]">
                      Settlement / Funding Account
                    </label>
                    <Select
                      value={settlementAccount}
                      onValueChange={setSettlementAccount}
                    >
                      <SelectTrigger className="w-full h-10 px-3 rounded-[10px] border-black/[0.08] text-[13px] bg-white text-[#10231d]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-[10px]">
                        <SelectItem
                          value="primary_operating_account"
                          className="text-[13px]"
                        >
                          Primary Operating Account ({currencySymbol})
                        </SelectItem>
                        <SelectItem
                          value="ap_treasury_account"
                          className="text-[13px]"
                        >
                          AP Treasury Settlement Account ({currencySymbol})
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Vendor Payment Details Card */}
                <div className="rounded-[12px] border border-[#c8ece4] bg-[#f0faf8]/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#087f70]">
                      <Landmark className="h-4 w-4" />
                      Villeto Vendor Settlement Account
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      Verified Vendor
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] text-[#68726d]">Beneficiary</p>
                      <p className="font-semibold text-[#10231d]">
                        {selectedVendor?.name ||
                          profile?.vendorName ||
                          "Selected vendor"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#68726d]">
                        Invoicing Site
                      </p>
                      <p className="font-semibold text-[#10231d]">
                        {selectedVendor?.sites?.[0]?.name ||
                          selectedVendor?.sites?.[0]?.code ||
                          "Default"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#68726d]">
                        Settlement Bank
                      </p>
                      <p className="text-[#52605b]">
                        On file with vendor profile ({currencySymbol})
                      </p>
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-black/[0.08] bg-[#f9fbfa] p-3.5 cursor-pointer">
                  <Checkbox
                    checked={settlementConfirmed}
                    onCheckedChange={(ch) =>
                      setSettlementConfirmed(Boolean(ch))
                    }
                    className="mt-0.5 border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                  />
                  <div>
                    <p className="text-[12px] font-semibold text-[#10231d]">
                      Confirm settlement account &amp; vendor payment details
                    </p>
                    <p className="text-[11px] text-[#68726d]">
                      Approved recurring bills will settle via Bank Transfer to
                      the vendor&apos;s verified remittance account.
                    </p>
                  </div>
                </label>
              </div>

              {/* Review Summary + What happens next? */}
              <div className="rounded-[12px] border border-black/[0.06] bg-[#f8fafa] p-4 space-y-4">
                <p className="text-[12px] font-bold text-[#10231d]">
                  Recurring Bill Summary
                </p>
                <dl className="grid grid-cols-2 gap-3 text-[12px] sm:grid-cols-4">
                  <div>
                    <dt className="text-[#68726d]">Schedule</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d] truncate">
                      {description.trim() || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Vendor</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d] truncate">
                      {selectedVendor?.name || profile?.vendorName || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Generation</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d]">
                      {billGenerationMode === "wait_for_invoice"
                        ? "Wait for invoice"
                        : "Auto-generate"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Frequency</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d] capitalize">
                      {cadence} ({amountType})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Start / End</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d]">
                      {firstDate ? format(firstDate, "dd MMM yyyy") : "—"} →{" "}
                      {neverEnds
                        ? "Never ends"
                        : endDate
                          ? format(endDate, "dd MMM yyyy")
                          : "Never ends"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Next Bill Timing</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d]">
                      {getNextBillTimingLabel(nextBillTiming)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Line Items</dt>
                    <dd className="mt-0.5 font-semibold text-[#10231d]">
                      {lineItems.length > 0
                        ? `${lineItems.length} item(s)`
                        : "None (optional)"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#68726d]">Expected / Cycle</dt>
                    <dd className="mt-0.5 font-bold text-[#087f70]">
                      {formatMoney(effectiveExpectedAmount)}
                    </dd>
                  </div>
                </dl>

                {/* What happens next? Timeline */}
                <div className="rounded-xl border border-[#c8ece4] bg-[#f0faf8]/70 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#087f70] shrink-0" />
                    <p className="text-[12px] font-bold text-[#10231d]">
                      What happens next?{" "}
                      <span className="font-normal text-[#52605b]">
                        Villeto manages the schedule and creates individual
                        bills over time.
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {upcomingCycles.map((cycle, index) => (
                      <div
                        key={cycle.dateLabel}
                        className="flex items-center gap-2"
                      >
                        <div className="flex items-center gap-2 rounded-xl border border-black/[0.07] bg-white px-3 py-1.5 shadow-2xs">
                          <FileText className="h-3.5 w-3.5 text-[#087f70]" />
                          <div>
                            <p className="text-[11px] font-bold text-[#10231d]">
                              {cycle.label}
                            </p>
                            <span className="inline-flex rounded-full bg-[#e7f6f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#087f70]">
                              Scheduled
                            </span>
                          </div>
                        </div>
                        {index < upcomingCycles.length - 1 && (
                          <ArrowRight className="h-3.5 w-3.5 text-[#84908a]" />
                        )}
                      </div>
                    ))}
                    <span className="text-xs font-bold text-[#84908a] pl-1">
                      &hellip;
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fixed Footer Navigation (Always pinned at bottom) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-black/[0.08] bg-white px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                className="h-10 rounded-[10px] border-black/[0.08] px-5 text-[13px] font-semibold text-[#52605b]"
              >
                Cancel
              </Button>
            )}
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setStep((prev) => (prev - 1) as RecurringWizardStep)
                }
                className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] px-4 text-[13px] font-semibold text-[#10231d]"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </Button>
            )}
          </div>

          <div>
            {step < 3 ? (
              <Button
                type="button"
                onClick={handleNextStep}
                disabled={
                  step === 1 && (!isStep1Complete || Boolean(vendors.isError))
                }
                className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next: {step === 1 ? "Line Items" : "Payment & Review"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={
                  pending ||
                  !selectedEntityId ||
                  !vendorId ||
                  !description.trim() ||
                  !firstDate ||
                  Boolean(vendors.isError)
                }
                className="h-10 min-w-44 gap-1.5 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving…
                  </span>
                ) : profile ? (
                  "Save Changes"
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Create Recurring Bill
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
