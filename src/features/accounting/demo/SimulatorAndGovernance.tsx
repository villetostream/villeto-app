"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { OwnershipScopeBadge } from "@/components/accounting/OwnershipScopeBadge";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEMO_LEGAL_ENTITIES,
  DEMO_PERSONAS,
  DIMENSION_VALUES,
  SHARED_BUSINESS_CATEGORIES,
  SIMULATOR_PRESET_SCENARIOS,
} from "./seed-data";
import {
  formatLocalDate,
  parseLocalDate,
  runAccountingSimulation,
} from "./resolution-engine";
import {
  billPayItemToAccountingPayload,
  useLiveBillPayFeed,
} from "./billpay-bridge";
import { useAccountingPhase1DemoStore } from "./useAccountingPhase1DemoStore";
import type {
  ClosedPeriodDatePolicy,
  DemoAccountingException,
  PlatformEventType,
  SimulatorPayload,
} from "./types";

const QUICK_EXAMPLES: Array<{ id: string; shortLabel: string }> = [
  { id: "sc_happy_travel", shortLabel: "Expenses: Travel (₦150k)" },
  { id: "sc_vendor_bill_tax", shortLabel: "Procurement & Bill Pay: PO Bill + VAT/WHT" },
  { id: "sc_partial_reimb_1", shortLabel: "Expenses: Employee Payout" },
  { id: "sc_missing_mapping", shortLabel: "Expenses: Unmapped Lodging" },
  { id: "sc_late_receipt", shortLabel: "Expenses: Closed-Month Receipt" },
];

const EVENT_FRIENDLY_NAMES: Partial<Record<PlatformEventType, string>> = {
  EMPLOYEE_EXPENSE_APPROVED: "Employee Expense Approved",
  EMPLOYEE_REIMBURSED: "Employee Reimbursement Paid",
  VENDOR_BILL_APPROVED: "Vendor Bill Approved",
  VENDOR_PAYMENT_SETTLED: "Vendor Payment Settled",
  WALLET_TOP_UP: "Wallet Top-Up",
  BANK_FEE_CHARGED: "Bank Fee Charged",
};

/* ──────────────────────────────────────────────────────────────────────────
 * Booking Preview — Plain-English Interactive Accounting Entry Checker
 * ────────────────────────────────────────────────────────────────────────── */
export function DryRunSimulatorScreen() {
  const store = useAccountingPhase1DemoStore();
  const activeEntityId =
    store.activeEntitySelection === "all"
      ? "le_ng"
      : store.activeEntitySelection;
  const activeEntity =
    DEMO_LEGAL_ENTITIES.find((e) => e.id === activeEntityId) ||
    DEMO_LEGAL_ENTITIES[0];

  const [eventType, setEventType] = useState<PlatformEventType>(
    "EMPLOYEE_EXPENSE_APPROVED"
  );
  const [categoryId, setCategoryId] = useState<string>("cat_travel");
  const [departmentId, setDepartmentId] = useState<string>("dept_ops");
  const [costCenterId, setCostCenterId] = useState<string>("cc_field");
  const [instrumentId, setInstrumentId] = useState<string>("inst_ng_gtb");
  const [transactionDate, setTransactionDate] = useState<string>("2026-12-10");
  const [amountText, setAmountText] = useState<string>("150000");
  const [vatText, setVatText] = useState<string>("0");
  const [whtText, setWhtText] = useState<string>("0");
  const [referenceNo, setReferenceNo] = useState<string>("EXP-2026-084");
  const [closedPolicy, setClosedPolicy] =
    useState<ClosedPeriodDatePolicy>("HOLD_AS_EXCEPTION");
  const [showTrace, setShowTrace] = useState(false);
  const [selectedException, setSelectedException] =
    useState<DemoAccountingException | null>(null);

  const entityInstruments = store.instruments.filter(
    (i) => i.legalEntityId === activeEntityId && i.isActive
  );

  // Pre-fill Booking Preview when launched from a Category Mapping row
  useEffect(() => {
    const preset = store.previewPresetFromMapping;
    if (!preset) return;
    setEventType(preset.eventType);
    setCategoryId(preset.categoryId);
    setDepartmentId(preset.departmentId || "NONE");
    setCostCenterId(preset.costCenterId || "NONE");
    setTransactionDate("2026-12-18");
    setAmountText("100000");
    setVatText(preset.eventType === "VENDOR_BILL_APPROVED" ? "7500" : "0");
    setWhtText(preset.eventType === "VENDOR_BILL_APPROVED" ? "5000" : "0");
    store.clearPreviewPresetFromMapping();
  }, [store.previewPresetFromMapping, store]);

  function applyQuickExample(scenarioId: string) {
    const sc = SIMULATOR_PRESET_SCENARIOS.find((s) => s.id === scenarioId);
    if (!sc) return;
    setEventType(sc.eventType);
    setCategoryId(sc.categoryId || "cat_travel");
    setDepartmentId(sc.departmentId || "NONE");
    setCostCenterId(sc.costCenterId || "NONE");
    if (sc.instrumentId) setInstrumentId(sc.instrumentId);
    setTransactionDate(sc.transactionDate);
    setAmountText(String(sc.amount));
    setVatText(String(sc.inputVatAmount || 0));
    setWhtText(String(sc.whtAmount || 0));
    setReferenceNo(sc.sourceOccurrenceId.toUpperCase());
    setClosedPolicy("HOLD_AS_EXCEPTION");
  }

  const livePayload = useMemo<SimulatorPayload>(() => {
    const isBill =
      eventType === "VENDOR_BILL_APPROVED" ||
      eventType === "VENDOR_PAYMENT_SETTLED";
    const vat = Number(vatText) || 0;
    const wht = Number(whtText) || 0;
    const vatCode = store.taxCodes.find(
      (t) => t.legalEntityId === activeEntityId && t.taxRole === "INPUT_VAT"
    );
    const whtCode = store.taxCodes.find(
      (t) => t.legalEntityId === activeEntityId && t.taxRole === "WHT_PAYABLE"
    );

    return {
      id: "live_preview",
      label: "Live Preview",
      description: "",
      legalEntityId: activeEntityId,
      eventType,
      sourceOccurrenceId: referenceNo.trim() || "REF-001",
      transactionDate,
      sourceType: isBill ? "PROCUREMENT_BILL" : "EXPENSE",
      currency: activeEntity.functionalCurrency,
      categoryId:
        eventType === "EMPLOYEE_EXPENSE_APPROVED" ||
        eventType === "VENDOR_BILL_APPROVED"
          ? categoryId
          : undefined,
      departmentId: departmentId === "NONE" ? undefined : departmentId,
      costCenterId: costCenterId === "NONE" ? undefined : costCenterId,
      instrumentId:
        entityInstruments.some((i) => i.id === instrumentId)
          ? instrumentId
          : entityInstruments[0]?.id,
      amount: Number(amountText),
      inputVatAmount: eventType === "VENDOR_BILL_APPROVED" ? vat : 0,
      inputVatTaxCodeId:
        eventType === "VENDOR_BILL_APPROVED" && vat > 0
          ? vatCode?.id
          : undefined,
      whtAmount: eventType === "VENDOR_BILL_APPROVED" ? wht : 0,
      whtTaxCodeId:
        eventType === "VENDOR_BILL_APPROVED" && wht > 0
          ? whtCode?.id
          : undefined,
      closedPeriodOverridePolicy: closedPolicy,
      closedPeriodAuditReason:
        closedPolicy === "ROLL_TO_FIRST_OPEN_PERIOD"
          ? "Approved Finance policy: move late closed-month receipt to first open period"
          : undefined,
    };
  }, [
    activeEntityId,
    activeEntity.functionalCurrency,
    eventType,
    referenceNo,
    transactionDate,
    categoryId,
    departmentId,
    costCenterId,
    instrumentId,
    entityInstruments,
    amountText,
    vatText,
    whtText,
    store.taxCodes,
    closedPolicy,
  ]);

  // Live instant preview (updates automatically whenever any field or setup changes!)
  const liveResult = useMemo(
    () =>
      runAccountingSimulation(livePayload, {
        settings: store.settingsByEntity[activeEntityId],
        accounts: store.accounts,
        roleAssignments: store.roleAssignments,
        instruments: store.instruments,
        taxCodes: store.taxCodes,
        entityRules: store.entityRules,
        mappings: store.mappings,
        periods: store.periods,
        processedIdempotencyKeys: store.processedIdempotencyKeys,
      }),
    [livePayload, store, activeEntityId]
  );

  const needsCategory =
    eventType === "EMPLOYEE_EXPENSE_APPROVED" ||
    eventType === "VENDOR_BILL_APPROVED";
  const needsInstrument =
    eventType === "EMPLOYEE_REIMBURSED" ||
    eventType === "VENDOR_PAYMENT_SETTLED";

  const symbol = activeEntity.currencySymbol;
  const entityExceptions = store.exceptions.filter(
    (e) =>
      store.activeEntitySelection === "all" ||
      e.legalEntityId === activeEntityId
  );

  // Live Bills & Payouts flowing in from /bill-pay/demo
  const allBillPayFeed = useLiveBillPayFeed();
  const liveBillPayRows = useMemo(() => {
    return allBillPayFeed
      .filter(
        (b) =>
          (store.activeEntitySelection === "all" ||
            b.legalEntityId === activeEntityId) &&
          (b.approvalStatus === "APPROVED" || b.paymentStatus === "PAID")
      )
      .map((item) => {
        const evt =
          item.paymentStatus === "PAID"
            ? ("VENDOR_PAYMENT_SETTLED" as const)
            : ("VENDOR_BILL_APPROVED" as const);
        const payload = billPayItemToAccountingPayload(item, evt, {
          taxCodes: store.taxCodes,
          instruments: store.instruments,
        });
        const evalResult = runAccountingSimulation(payload, {
          settings: store.settingsByEntity[item.legalEntityId],
          accounts: store.accounts,
          roleAssignments: store.roleAssignments,
          instruments: store.instruments,
          taxCodes: store.taxCodes,
          entityRules: store.entityRules,
          mappings: store.mappings,
          periods: store.periods,
          processedIdempotencyKeys: store.processedIdempotencyKeys,
        });
        return { item, evt, payload, evalResult };
      });
  }, [allBillPayFeed, store, activeEntityId]);

  function handleRecordTestRun() {
    const res = store.executeSimulation(livePayload, true);
    if (res.ok) {
      toast.success(
        `Saved test reference ${livePayload.sourceOccurrenceId} — click again to see duplicate protection block it`
      );
    } else if (res.duplicateBlocked) {
      toast.warning(
        `Duplicate blocked: ${livePayload.sourceOccurrenceId} was already booked`
      );
    } else {
      toast.error(res.exceptionReason || "Blocked by accounting rules");
    }
  }

  return (
    <div className="space-y-5">
      {/* Friendly 1-line explanation + quick example pills */}
      <div className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#10231d]">
                Booking Preview
              </h2>
              <OwnershipScopeBadge
                scope="legal_entity"
                label="Legal entity · Journals, balances & trial balance"
              />
            </div>
            <p className="mt-0.5 text-xs text-[#68726d]">
              Before real transactions go live, enter a sample expense, bill, or
              payout below to see the exact Debit and Credit entry your setup
              will generate.
            </p>
          </div>
          {store.processedIdempotencyKeys.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                store.clearSimulatedIdempotencyKeys();
                toast.info("Cleared duplicate-check test history");
              }}
              className="text-xs"
            >
              Reset Duplicate History ({store.processedIdempotencyKeys.length})
            </Button>
          )}
        </div>

        {/* One-Click Example Chips */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-black/[0.05] pt-3.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#68726d]">
            <Sparkles className="size-3.5 text-primary" />
            Try an example:
          </span>
          {QUICK_EXAMPLES.map((ex) => (
            <Button
              key={ex.id}
              variant="outline"
              size="sm"
              onClick={() => applyQuickExample(ex.id)}
              className="h-7.5 text-xs"
            >
              {ex.shortLabel}
            </Button>
          ))}
        </div>
      </div>

      {/* Main Split: Left = Simple Sample Transaction Form, Right = Instant Accounting Entry */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Sample Transaction Form */}
        <div className="space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#10231d]">
            1. Sample Transaction ({activeEntity.legalName})
          </h3>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Transaction Type</Label>
              <Select
                value={eventType}
                onValueChange={(v) => setEventType(v as PlatformEventType)}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EMPLOYEE_EXPENSE_APPROVED">
                    Expenses — Employee Expense Approved
                  </SelectItem>
                  <SelectItem value="EMPLOYEE_REIMBURSED">
                    Expenses — Employee Reimbursement Paid
                  </SelectItem>
                  <SelectItem value="VENDOR_BILL_APPROVED">
                    Procurement &amp; Bill Pay — Vendor Bill Approved (VAT / WHT)
                  </SelectItem>
                  <SelectItem value="VENDOR_PAYMENT_SETTLED">
                    Bill Pay — Vendor Payment Settled
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {needsCategory && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Category</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHARED_BUSINESS_CATEGORIES.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {needsInstrument && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  Paying Bank or Wallet
                </Label>
                <Select value={instrumentId} onValueChange={setInstrumentId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Choose bank or wallet..." />
                  </SelectTrigger>
                  <SelectContent>
                    {entityInstruments.map((i) => (
                      <SelectItem key={i.id} value={i.id} className="text-xs">
                        {i.name} ({i.maskedNumber})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {needsCategory && (
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs font-medium">Department</Label>
                  <Select value={departmentId} onValueChange={setDepartmentId}>
                    <SelectTrigger className="h-9 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">None</SelectItem>
                      {DIMENSION_VALUES.filter(
                        (d) => d.dimension === "DEPARTMENT"
                      ).map((d) => (
                        <SelectItem key={d.id} value={d.id} className="text-xs">
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs font-medium">Cost Center</Label>
                  <Select value={costCenterId} onValueChange={setCostCenterId}>
                    <SelectTrigger className="h-9 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">None</SelectItem>
                      {DIMENSION_VALUES.filter(
                        (d) => d.dimension === "COST_CENTER"
                      ).map((d) => (
                        <SelectItem key={d.id} value={d.id} className="text-xs">
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Transaction Date</Label>
                <DatePicker
                  date={parseLocalDate(transactionDate)}
                  setDate={(d) => d && setTransactionDate(formatLocalDate(d))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  Amount ({activeEntity.functionalCurrency})
                </Label>
                <Input
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {eventType === "VENDOR_BILL_APPROVED" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Input VAT</Label>
                  <Input
                    value={vatText}
                    onChange={(e) => setVatText(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    Withholding Tax (WHT)
                  </Label>
                  <Input
                    value={whtText}
                    onChange={(e) => setWhtText(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Reference #</Label>
                <Input
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs font-medium">
                  If Month Is Closed
                </Label>
                <Select
                  value={closedPolicy}
                  onValueChange={(v) =>
                    setClosedPolicy(v as ClosedPeriodDatePolicy)
                  }
                >
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HOLD_AS_EXCEPTION">
                      Hold for Review
                    </SelectItem>
                    <SelectItem value="ROLL_TO_FIRST_OPEN_PERIOD">
                      Roll to Open Month
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <Button
            variant="outlinePrimary"
            size="sm"
            onClick={handleRecordTestRun}
            className="w-full text-xs"
          >
            Test Duplicate-Booking Protection ({referenceNo || "REF-001"})
          </Button>
        </div>

        {/* Right: Instant Plain-English Accounting Result */}
        <div className="space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#10231d]">
              2. Resulting Accounting Entry
            </h3>
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                liveResult.ok
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {liveResult.ok
                ? "Ready to Book"
                : liveResult.duplicateBlocked
                ? "Duplicate Prevented"
                : "Blocked — Action Needed"}
            </span>
          </div>

          {/* Plain-English Outcome Card */}
          {liveResult.ok ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-950">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">
                    Balanced entry ready for {liveResult.resolvedAccountingDate}
                  </p>
                  <p className="mt-0.5 text-emerald-900/80">
                    {EVENT_FRIENDLY_NAMES[eventType]} will post{" "}
                    <strong>
                      {symbol}
                      {liveResult.totalDebit.toLocaleString()}
                    </strong>{" "}
                    in balanced debits and credits.
                    {liveResult.resolvedAccountingDate !== transactionDate &&
                      ` (Original receipt date ${transactionDate} was rolled into open period ${liveResult.resolvedAccountingDate}.)`}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-black/[0.06]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
                    <tr>
                      <th className="px-4 py-2.5">GL Account</th>
                      <th className="px-4 py-2.5">Matched From</th>
                      <th className="px-4 py-2.5 text-right">Debit</th>
                      <th className="px-4 py-2.5 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {liveResult.journalLines.map((l) => (
                      <tr key={l.lineNo}>
                        <td className="px-4 py-2.5 font-semibold text-[#10231d]">
                          <span className="font-mono text-primary">
                            {l.accountCode}
                          </span>{" "}
                          {l.accountName}
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-[#68726d]">
                          {l.derivationSource}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#10231d]">
                          {l.debit > 0
                            ? `${symbol}${l.debit.toLocaleString()}`
                            : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#10231d]">
                          {l.credit > 0
                            ? `${symbol}${l.credit.toLocaleString()}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#f7faf9] font-bold">
                      <td colSpan={2} className="px-4 py-2.5 text-[#10231d]">
                        Total (Balanced)
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                        {symbol}
                        {liveResult.totalDebit.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                        {symbol}
                        {liveResult.totalCredit.toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-4 text-xs text-red-950">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold">
                    This transaction cannot book yet
                  </p>
                  <p className="mt-1 text-red-900/90">
                    {liveResult.exceptionReason}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {liveResult.exceptionReason?.toLowerCase().includes("mapping") && (
                  <Button
                    variant="outlinePrimary"
                    size="sm"
                    onClick={() => store.setActiveTab("mappings")}
                    className="bg-white text-xs"
                  >
                    Fix Category Mapping
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
                {liveResult.exceptionReason?.toLowerCase().includes("period") && (
                  <Button
                    variant="outlinePrimary"
                    size="sm"
                    onClick={() => store.setActiveTab("periods")}
                    className="bg-white text-xs"
                  >
                    Check Fiscal Periods
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
                {liveResult.exceptionReason?.toLowerCase().includes("role") && (
                  <Button
                    variant="outlinePrimary"
                    size="sm"
                    onClick={() => store.setActiveTab("rules")}
                    className="bg-white text-xs"
                  >
                    Check Rules &amp; Roles
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Optional Collapsible Validation Details */}
          <div className="border-t border-black/[0.06] pt-3">
            <button
              type="button"
              onClick={() => setShowTrace((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#586660] hover:text-[#10231d]"
            >
              {showTrace ? (
                <ChevronUp className="size-3.5" />
              ) : (
                <ChevronDown className="size-3.5" />
              )}
              {showTrace
                ? "Hide detailed checks"
                : `Show step-by-step checks (${liveResult.steps.length})`}
            </button>

            {showTrace && (
              <div className="mt-3 space-y-1.5">
                {liveResult.steps.map((st) => (
                  <div
                    key={st.step}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                      st.status === "PASS"
                        ? "border-emerald-200/60 bg-emerald-50/30"
                        : st.status === "WARN"
                        ? "border-amber-200 bg-amber-50/50"
                        : "border-red-200 bg-red-50/60"
                    }`}
                  >
                    {st.status === "PASS" ? (
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    ) : st.status === "WARN" ? (
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                    ) : (
                      <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-600" />
                    )}
                    <div>
                      <span className="font-semibold text-[#10231d]">
                        {st.step}. {st.name}:{" "}
                      </span>
                      <span className="text-[#586660]">{st.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Feed from Bill Pay Demo */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#10231d]">
              Live Feed from Bill Pay ({liveBillPayRows.length})
            </h3>
            <p className="mt-0.5 text-xs text-[#68726d]">
              Approved and paid bills created in Bill Pay appear here
              automatically and are checked against your live Accounting Setup.
              Click any row to inspect its Debit/Credit entry above.
            </p>
          </div>
          <Button variant="outlinePrimary" size="sm" asChild className="text-xs">
            <Link href="/bill-pay/demo">
              Create Bill in Bill Pay
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>

        {liveBillPayRows.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-black/10 bg-[#fbfcfb] py-6 text-center text-xs text-[#68726d]">
            No approved bills from Bill Pay for this entity yet. Create and
            approve a bill in Bill Pay to see it flow in live.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-black/[0.06]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
                <tr>
                  <th className="px-4 py-2.5">Bill &amp; Vendor</th>
                  <th className="px-4 py-2.5">Category &amp; Dept</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Bill Pay Status</th>
                  <th className="px-4 py-2.5">Accounting Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {liveBillPayRows.map(({ item, evt, payload, evalResult }) => (
                  <tr
                    key={`${item.id}_${evt}`}
                    onClick={() => {
                      setEventType(payload.eventType);
                      setCategoryId(payload.categoryId || "cat_cloud");
                      setDepartmentId(payload.departmentId || "NONE");
                      setCostCenterId("NONE");
                      if (payload.instrumentId) {
                        setInstrumentId(payload.instrumentId);
                      }
                      setTransactionDate(payload.transactionDate);
                      setAmountText(String(payload.amount));
                      setVatText(String(payload.inputVatAmount || 0));
                      setWhtText(String(payload.whtAmount || 0));
                      setReferenceNo(payload.sourceOccurrenceId);
                      toast.info(
                        `Loaded ${item.billNumber} (${item.vendorName}) into Booking Preview`
                      );
                    }}
                    className="cursor-pointer transition-colors hover:bg-[#f2f8f6]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#10231d]">
                        <span className="font-mono text-primary">
                          {item.billNumber}
                        </span>{" "}
                        · {item.vendorName}
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        {item.invoiceNumber}
                        {item.poNumber ? ` · PO ${item.poNumber}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#10231d]">
                        {item.category}
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        {item.department}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#10231d]">
                      {symbol}
                      {item.originalAmount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {item.paymentStatus === "PAID"
                          ? "Paid (Payout)"
                          : "Approved Bill"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {evalResult.ok ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          <CheckCircle2 className="size-3" />
                          Ready to Book
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          <AlertCircle className="size-3" />
                          Held — Click to Inspect
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Clickable Accounting Exceptions Table */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div>
          <h3 className="text-sm font-semibold text-[#10231d]">
            Held Transactions (Exceptions)
          </h3>
          <p className="mt-0.5 text-xs text-[#68726d]">
            Click any row to inspect why it was held, fix the missing setup, or
            re-check it.
          </p>
        </div>

        {entityExceptions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-black/10 bg-[#fbfcfb] py-6 text-center text-xs text-[#68726d]">
            No held transactions.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-black/[0.06]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
                <tr>
                  <th className="px-4 py-2.5">Reference</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {entityExceptions.map((exc) => (
                  <tr
                    key={exc.id}
                    onClick={() => setSelectedException(exc)}
                    className="cursor-pointer transition-colors hover:bg-[#f2f8f6]"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-[#10231d]">
                      {exc.sourceOccurrenceId}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#10231d]">
                      {exc.categoryName}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#586660]">
                      {exc.transactionDate}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#10231d]">
                      {exc.currency} {exc.amount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          exc.status === "RESOLVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {exc.status === "RESOLVED" ? "Resolved" : "Held"}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {exc.status === "OPEN" && (
                        <Button
                          variant="outlinePrimary"
                          size="sm"
                          onClick={() => {
                            const res = store.reevaluateException(exc.id);
                            if (res?.ok) {
                              toast.success("Exception resolved");
                            } else {
                              toast.error(
                                res?.exceptionReason ||
                                  "Still blocked — approve the missing mapping first."
                              );
                            }
                          }}
                          className="h-7 text-xs"
                        >
                          <RefreshCcw className="size-3" />
                          Re-check
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Exception Row Detail Modal */}
      <Dialog
        open={Boolean(selectedException)}
        onOpenChange={(open) => !open && setSelectedException(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Held Transaction — {selectedException?.sourceOccurrenceId}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedException?.categoryName} · {selectedException?.currency}{" "}
              {selectedException?.amount.toLocaleString()} on{" "}
              {selectedException?.transactionDate}
            </DialogDescription>
          </DialogHeader>
          {selectedException && (
            <div className="space-y-4 py-2 text-xs">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                <p className="font-semibold">Why it was held</p>
                <p className="mt-1">{selectedException.reason}</p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedException(null);
                    store.setActiveTab("mappings");
                  }}
                >
                  Open Category Mappings
                </Button>
                {selectedException.status === "OPEN" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const res = store.reevaluateException(
                        selectedException.id
                      );
                      if (res?.ok) {
                        toast.success("Exception resolved");
                        setSelectedException(null);
                      } else {
                        toast.error(
                          res?.exceptionReason || "Approve the missing mapping first."
                        );
                      }
                    }}
                  >
                    <RefreshCcw className="size-3.5" />
                    Re-check Now
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Pending Approvals Modal
 * ────────────────────────────────────────────────────────────────────────── */
export function GovernanceQueueModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const store = useAccountingPhase1DemoStore();
  const persona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-5 text-primary" />
            Pending Approvals
          </DialogTitle>
          <DialogDescription className="text-xs">
            Review configuration changes before they take effect. You cannot
            approve your own request.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {store.changeRequests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-black/10 bg-[#fbfcfb] py-8 text-center text-xs text-[#68726d]">
              No pending approval requests.
            </p>
          ) : (
            store.changeRequests.map((cr) => {
              const isSelf = cr.requestedByPersonaId === persona.id;
              return (
                <div
                  key={cr.id}
                  className="space-y-3 rounded-xl border border-black/[0.08] bg-[#fbfcfb] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#10231d]">{cr.title}</p>
                      <p className="text-[11px] text-[#68726d]">
                        Submitted by <strong>{cr.requestedByName}</strong> on{" "}
                        {cr.requestedAt} · Effective {cr.effectiveFrom}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        cr.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : cr.status === "REJECTED"
                          ? "bg-red-100 text-red-700"
                          : cr.status === "WITHDRAWN"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {cr.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-black/[0.06] bg-white p-2.5 text-[11px]">
                    <div>
                      <p className="font-semibold text-slate-500">Before</p>
                      {Object.entries(cr.beforeSnapshot).map(([k, v]) => (
                        <p key={k} className="text-[#586660]">
                          {k}: {v}
                        </p>
                      ))}
                    </div>
                    <div>
                      <p className="font-semibold text-primary">After</p>
                      {Object.entries(cr.afterSnapshot).map(([k, v]) => (
                        <p key={k} className="font-medium text-[#10231d]">
                          {k}: {v}
                        </p>
                      ))}
                    </div>
                  </div>

                  {cr.status === "PENDING_APPROVAL" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {isSelf ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                          <ShieldAlert className="size-3.5 shrink-0" />
                          You submitted this change. Switch to Chidi Okafor
                          (Controller) to approve.
                        </span>
                      ) : !persona.permissions.canApproveConfig ? (
                        <span className="text-xs text-[#68726d]">
                          Controller permission required to approve.
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">
                          Ready for your review
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        {isSelf && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            onClick={() => {
                              store.withdrawChangeRequest(cr.id);
                              toast.info("Change request withdrawn");
                            }}
                          >
                            Withdraw
                          </Button>
                        )}
                        {!isSelf && persona.permissions.canApproveConfig && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-red-200 text-xs text-red-700 hover:bg-red-50"
                              onClick={() => {
                                const res = store.rejectChangeRequest(
                                  cr.id,
                                  "Requires revision"
                                );
                                if (!res.ok) toast.error(res.error);
                                else toast.info("Change request rejected");
                              }}
                            >
                              Reject
                            </Button>
                            <Button
                              size="sm"
                              className="text-xs"
                              onClick={() => {
                                const res = store.approveChangeRequest(cr.id);
                                if (!res.ok) toast.error(res.error);
                                else toast.success("Change request approved");
                              }}
                            >
                              Approve Change
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Activity Log Modal
 * ────────────────────────────────────────────────────────────────────────── */
export function AuditLogModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const store = useAccountingPhase1DemoStore();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <History className="size-5 text-primary" />
            Activity Log
          </DialogTitle>
          <DialogDescription className="text-xs">
            Complete history of settings, account, mapping, and period changes.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-y divide-black/[0.06] py-2 text-xs">
          {store.auditLogs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-black/10 bg-[#fbfcfb] py-8 text-center text-xs text-[#68726d]">
              No activity recorded yet.
            </p>
          ) : (
            store.auditLogs.map((log) => {
              const entityName =
                DEMO_LEGAL_ENTITIES.find((e) => e.id === log.legalEntityId)
                  ?.legalName || "All Entities";
              const readableAction = log.action
                .replaceAll("_", " ")
                .toLowerCase()
                .replace(/\b\w/g, (c) => c.toUpperCase());
              return (
                <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#edf7f4] px-2 py-0.5 text-[11px] font-semibold text-primary">
                        {readableAction}
                      </span>
                      <span className="font-semibold text-[#10231d]">
                        {log.actorName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#68726d]">
                      {log.timestamp} · {entityName}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#586660]">{log.detail}</p>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
