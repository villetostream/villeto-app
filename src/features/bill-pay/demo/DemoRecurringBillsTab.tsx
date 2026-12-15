"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileSignature,
  FileText,
  Landmark,
  Layers,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
} from "lucide-react";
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
} from "@/components/bill-pay/recurring-schedule-helpers";
import { RecurringLineItemsSection } from "@/components/bill-pay/RecurringLineItemsSection";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { StatusBadge } from "@/components/ui/status-badge";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";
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
import { useBillPayDemoStore } from "./useBillPayDemoStore";
import { useVendorAgreementsDemoStore } from "@/features/vendors/demo/useVendorAgreementsDemoStore";
import { CreateAgreementWizardModal } from "@/features/vendors/demo/CreateAgreementWizardModal";
import type { DemoVendorAgreement } from "@/features/vendors/demo/types";
import {
  DEMO_LEDGER_ACCOUNTS,
  maskAccountNumber,
  type DemoRecurringSchedule,
  type DemoRecurringOccurrence,
} from "./demo-data";
import { formatNgn, mapDemoBadgeStatus } from "./demo-utils";

export function DemoRecurringBillsTab({
  onLoadSampleData,
  selectedScheduleId: externalSelectedScheduleId,
  onSelectScheduleId: externalOnSelectScheduleId,
}: {
  onLoadSampleData?: () => void;
  selectedScheduleId?: string | null;
  onSelectScheduleId?: (id: string | null) => void;
}) {
  const {
    activeLegalEntityId,
    companyCardCapabilityEnabled,
    schedules,
    occurrences,
    vendors,
    createRecurringSchedule,
    approveRecurringSchedule,
    attachSupportingDocToOccurrence,
    toggleScheduleStatus,
    generateAndSimulateCycle,
    skipOccurrence,
    updateRecurringScheduleSeries,
  } = useBillPayDemoStore();

  const isReadOnlyAll = activeLegalEntityId === "all";
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createStep, setCreateStep] = useState<RecurringWizardStep>(1);
  const [optionalLineItems, setOptionalLineItems] = useState<RecurringOptionalLineItem[]>([]);
  const [nextBillTiming, setNextBillTiming] = useState<NextBillTiming>("on_billing_date");
  const [approvalWorkflow, setApprovalWorkflow] = useState<string>(
    APPROVAL_WORKFLOW_OPTIONS[0].value,
  );
  const [autoApproveLimit, setAutoApproveLimit] = useState("");
  const [settlementAccount, setSettlementAccount] = useState("primary_operating_account");
  const [settlementConfirmed, setSettlementConfirmed] = useState(true);
  const [agreementMode, setAgreementMode] = useState<"none" | "existing" | "create_new">(
    "none",
  );
  const [selectedAgreementId, setSelectedAgreementId] = useState("");
  const [showInlineAgreementWizard, setShowInlineAgreementWizard] = useState(false);

  const vendorAgreements = useVendorAgreementsDemoStore((s) => s.agreements);
  const linkExternalRecordToAgreement = useVendorAgreementsDemoStore(
    (s) => s.linkExternalRecordToAgreement,
  );
  const activeAgreements = vendorAgreements.filter(
    (a) => a.status !== "terminated" && a.status !== "expired",
  );

  function applyAgreementToSchedule(agr: DemoVendorAgreement) {
    setAgreementMode("existing");
    setSelectedAgreementId(agr.id);
    setName(`${agr.agreementName} (${agr.agreementCode})`);
    setVendorMode("external");
    setExternalVendorName(agr.invoicingVendorName);
    setVendorSearchQuery(agr.invoicingVendorName);
    setDepartment(agr.department);
    setGlAccount(agr.glAccount);
    setLineDescription(agr.items[0]?.productName || agr.agreementName);
    setFrequency(agr.billingFrequency);
    setStartDate(agr.firstBillingDate);
    if (agr.endDate) {
      setNeverEnds(false);
      setEndDate(agr.endDate);
    }
    setExpectedAmount(formatAmountWithCommas(String(agr.expectedPeriodAmount)));
    setTolerancePercent(agr.varianceTolerancePercent);
    setAmountType(agr.variableChargesEnabled ? "variable" : "fixed");
    setInvoiceRequired(agr.automationMode === "expected_invoice");
  }
  const [name, setName] = useState("Cloud Backup Service");
  const [vendorMode, setVendorMode] = useState<"existing" | "external">("existing");
  const [vendorId, setVendorId] = useState(vendors[1]?.id || "vnd_mainone");
  const [externalVendorName, setExternalVendorName] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [glAccount, setGlAccount] = useState<string>(DEMO_LEDGER_ACCOUNTS[4].label);
  const [lineDescription, setLineDescription] = useState("Monthly Managed Service Fee");
  const [frequency, setFrequency] = useState<"monthly" | "quarterly" | "yearly">("monthly");
  const [startDate, setStartDate] = useState("2026-12-01");
  const [neverEnds, setNeverEnds] = useState(true);
  const [endDate, setEndDate] = useState("2027-12-01");
  const [paymentMethod, setPaymentMethod] = useState<"bank_transfer" | "card">("bank_transfer");
  const [extBeneficiaryName, setExtBeneficiaryName] = useState("");
  const [extBeneficiaryBank, setExtBeneficiaryBank] = useState("Zenith Bank PLC");
  const [extAccountNumber, setExtAccountNumber] = useState("");
  const [amountType, setAmountType] = useState<"fixed" | "variable">("variable");
  const [tolerancePercent, setTolerancePercent] = useState(10);
  const [expectedAmount, setExpectedAmount] = useState("150,000");
  const [invoiceRequired, setInvoiceRequired] = useState(true);
  const [showAdvancedCoding, setShowAdvancedCoding] = useState(false);
  const [vendorSearchQuery, setVendorSearchQuery] = useState("");
  const [vendorComboOpen, setVendorComboOpen] = useState(false);
  const [autoApprove, setAutoApprove] = useState(false);

  const [internalSelectedScheduleId, setInternalSelectedScheduleId] = useState<string | null>(null);

  const selectedScheduleId =
    externalSelectedScheduleId !== undefined
      ? externalSelectedScheduleId
      : internalSelectedScheduleId;

  const setSelectedScheduleId = useCallback((id: string | null) => {
    if (externalOnSelectScheduleId) externalOnSelectScheduleId(id);
    setInternalSelectedScheduleId(id);
  }, [externalOnSelectScheduleId]);
  const [cycleTarget, setCycleTarget] = useState<DemoRecurringSchedule | null>(null);
  const [cycleAmount, setCycleAmount] = useState("180000");

  // Skip Occurrence modal state
  const [skippingOccurrence, setSkippingOccurrence] = useState<DemoRecurringOccurrence | null>(null);
  const [skipReason, setSkipReason] = useState("Vendor agreed to waive fee for this period");

  // Edit Schedule Terms (Series vs This Occurrence) modal state
  const [isEditingTerms, setIsEditingTerms] = useState(false);
  const [editScope, setEditScope] = useState<"series" | "this_occurrence">("series");
  const [editExpectedAmount, setEditExpectedAmount] = useState("");
  const [editTolerance, setEditTolerance] = useState("5");
  const [editEffectiveDate, setEditEffectiveDate] = useState("2027-01-01");
  const [editReason, setEditReason] = useState("Agreed vendor price update");

  function handleConfirmSkip() {
    if (!skippingOccurrence) return;
    const res = skipOccurrence(skippingOccurrence.id, skipReason, "Sodiq Atiku (Owner)");
    if (res.ok) {
      toast.success(res.message);
      setSkippingOccurrence(null);
    } else {
      toast.error(res.message);
    }
  }

  function handleSaveTerms() {
    if (!selectedSchedule) return;
    const numAmt = Number(editExpectedAmount);
    if (Number.isNaN(numAmt) || numAmt <= 0) {
      toast.error("Please enter a valid amount.");
      return;
    }
    const numTol = Number(editTolerance) || 5;
    const upcomingOcc = scheduleOccurrences.find(
      (o) => o.status === "UPCOMING" || o.status === "VARIANCE_HOLD",
    );
    const res = updateRecurringScheduleSeries(
      selectedSchedule.id,
      { expectedAmount: numAmt, tolerancePercent: numTol },
      editScope,
      upcomingOcc?.id,
      editScope === "series"
        ? { effectiveDate: editEffectiveDate, reason: editReason }
        : undefined,
    );
    if (res.ok) {
      toast.success(res.message);
      setIsEditingTerms(false);
    } else {
      toast.error(res.message);
    }
  }

  const demoLineItemsSubtotal = useMemo(
    () => sumOptionalLineItems(optionalLineItems),
    [optionalLineItems],
  );
  const parsedStartDate = useMemo(
    () => (startDate ? new Date(`${startDate}T00:00:00`) : undefined),
    [startDate],
  );
  const demoNextGenerationDate = useMemo(
    () => computeNextGenerationDate(parsedStartDate, nextBillTiming),
    [parsedStartDate, nextBillTiming],
  );
  const demoUpcomingCycles = useMemo(
    () => computeUpcomingScheduledCycles(parsedStartDate, frequency, 3),
    [parsedStartDate, frequency],
  );

  function handleCreate() {
    const rawAmt = stripAmountCommas(expectedAmount);
    const resolvedAmt = rawAmt ? Number(rawAmt) : demoLineItemsSubtotal;
    if (!name.trim() || Number.isNaN(resolvedAmt) || resolvedAmt <= 0) {
      toast.error("Please enter a valid schedule name and expected amount.");
      setCreateStep(1);
      return;
    }
    if (vendorMode === "external" && !externalVendorName.trim()) {
      toast.error("Enter the external vendor name.");
      setCreateStep(1);
      return;
    }
    const chosenAgr =
      agreementMode === "existing"
        ? activeAgreements.find((a) => a.id === selectedAgreementId)
        : undefined;
    const nextSeq = schedules.length + 1;
    const createdScheduleId = createRecurringSchedule({
      name: name.trim(),
      vendorId: vendorMode === "existing" ? vendorId : `vnd_ext_${nextSeq}`,
      vendorName: vendorMode === "external" ? externalVendorName.trim() : undefined,
      legalEntityId:
        chosenAgr?.legalEntityId ||
        (activeLegalEntityId !== "all" ? activeLegalEntityId : "le_ng"),
      agreementId: chosenAgr?.id,
      agreementCode: chosenAgr?.agreementCode,
      poReference: chosenAgr?.poReference || undefined,
      commitmentSource: chosenAgr
        ? chosenAgr.poReference
          ? "purchase_order"
          : "contract"
        : "standalone",
      authorizedCommitmentLimit: chosenAgr?.totalCommittedExposure,
      department,
      category:
        optionalLineItems[0]?.description.trim() ||
        lineDescription.trim() ||
        "Recurring Service",
      glAccount,
      frequency,
      amountType,
      expectedAmount: resolvedAmt,
      invoiceRequired,
      approvalMode: autoApprove ? "auto_within_tolerance" : "each_occurrence",
      tolerancePercent: amountType === "fixed" ? 0 : tolerancePercent,
      paymentMethod,
      startDate,
      endDate: neverEnds ? null : endDate,
      initialStatus: chosenAgr ? "ACTIVE" : "PENDING_APPROVAL",
    });
    if (chosenAgr) {
      linkExternalRecordToAgreement({
        agreementId: chosenAgr.id,
        kind: "recurring_bill",
        recordId: createdScheduleId,
        label: name.trim(),
        actorName: "Finance Admin",
      });
      toast.success(`Recurring bill schedule created and linked to ${chosenAgr.agreementCode}`);
    } else {
      toast.success("Recurring agreement submitted for approval before activation");
    }
    setAgreementMode("none");
    setSelectedAgreementId("");
    setOptionalLineItems([]);
    setShowCreateModal(false);
    setCreateStep(1);
  }

  function handleGenerateBill(customAmount?: number, scheduleId?: string) {
    const targetId = scheduleId || cycleTarget?.id || selectedSchedule?.id;
    if (!targetId) return;
    const msg = generateAndSimulateCycle(targetId, customAmount);
    if (msg.includes("HOLD") || msg.includes("Finance Review") || msg.includes("renewed_approval")) {
      toast.warning(msg);
    } else {
      toast.success(msg);
    }
    setCycleTarget(null);
  }

  const selectedSchedule = schedules.find((s) => s.id === selectedScheduleId) || null;
  const scheduleVendor = selectedSchedule
    ? vendors.find((v) => v.id === selectedSchedule.vendorId)
    : null;
  const scheduleOccurrences = selectedSchedule
    ? occurrences.filter((o) => o.scheduleId === selectedSchedule.id)
    : [];

  useEffect(() => {
    if (selectedScheduleId) {
      useHeaderBackStore.getState().setBackHandler(() => {
        setSelectedScheduleId(null);
      }, "Recurring Schedules");
      return () => {
        useHeaderBackStore.getState().clearBackHandler();
      };
    } else {
      useHeaderBackStore.getState().clearBackHandler();
    }
  }, [selectedScheduleId, setSelectedScheduleId]);

  if (selectedSchedule) {
    const badge = mapDemoBadgeStatus(selectedSchedule.status);
    return (
      <div className="space-y-6">
        {/* Top Navigation & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-xl font-bold text-[#10231d]">
                {selectedSchedule.name}
              </h2>
              <StatusBadge status={badge.status} label={badge.label} />
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                v{selectedSchedule.version || 1}
              </span>
              <span className="text-xs text-[#68726d]">
                · {selectedSchedule.vendorName}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditExpectedAmount(String(selectedSchedule.expectedAmount));
                setEditTolerance(String(selectedSchedule.tolerancePercent));
                setIsEditingTerms(true);
              }}
              className="rounded-xl border-gray-200 text-xs font-semibold h-9 px-4 gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#087f70]" /> Edit Terms (Series / Cycle)
            </Button>
            {selectedSchedule.status === "PENDING_APPROVAL" ? (
              <Button
                type="button"
                onClick={() => {
                  const res = approveRecurringSchedule(selectedSchedule.id);
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.message);
                }}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Activate
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => toggleScheduleStatus(selectedSchedule.id)}
                  className="rounded-xl border-gray-200 text-xs font-semibold h-9 px-4 gap-1.5"
                >
                  {selectedSchedule.status === "ACTIVE" ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause Schedule
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Resume Schedule
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  disabled={selectedSchedule.status !== "ACTIVE"}
                  onClick={() => {
                    setCycleTarget(selectedSchedule);
                    setCycleAmount(String(selectedSchedule.expectedAmount));
                  }}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Generate Next Bill
                </Button>
              </>
            )}
          </div>
        </div>

        {selectedSchedule.status === "PENDING_APPROVAL" && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Pending Agreement Approval:</strong> This recurring agreement must be
                approved before it activates, creates expected cycles, or allows bill generation.
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const res = approveRecurringSchedule(selectedSchedule.id);
                if (res.ok) toast.success(res.message);
                else toast.error(res.message);
              }}
              className="rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold h-7 px-3"
            >
              Approve &amp; Activate
            </Button>
          </div>
        )}

        {/* Contract Expiration & Auto-Renewal Policy Alert */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-950">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Contract Term:</strong> Active through{" "}
              {selectedSchedule.contractEndDate || "May 31, 2027"} &bull;{" "}
              {selectedSchedule.autoRenew ?? true ? "Auto-Renews Annually" : "Fixed Term (No Auto-Renew)"}{" "}
              &bull; Notice Period: {selectedSchedule.cancellationNoticeDays || 30} days advance cancellation required.
            </span>
          </div>
          <Link
            href="/vendors/demo/agreements"
            className="font-semibold text-[11px] text-[#087f70] bg-white border border-emerald-200 px-2.5 py-1 rounded-lg hover:bg-emerald-50 transition-colors"
          >
            Manage in Vendors → Agreements &rarr;
          </Link>
        </div>

        {/* 3 Separate Governance Controls (Agreement ≠ Bill ≠ Payment) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-white border border-black/[0.06] shadow-2xs flex items-start gap-2.5">
            <div className="w-6 h-6 rounded-full bg-emerald-50 text-[#087f70] font-bold text-[11px] flex items-center justify-center shrink-0">
              1
            </div>
            <div className="text-xs">
              <p className="font-bold text-[#10231d]">Agreement Approval</p>
              <p className="text-[11px] text-[#68726d] mt-0.5">
                {selectedSchedule.status === "PENDING_APPROVAL"
                  ? "Pending approval of commitment & schedule"
                  : `Active (v${selectedSchedule.version || 1}) · Governs schedule only`}
              </p>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-white border border-black/[0.06] shadow-2xs flex items-start gap-2.5">
            <div className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 font-bold text-[11px] flex items-center justify-center shrink-0">
              2
            </div>
            <div className="text-xs">
              <p className="font-bold text-[#10231d]">Bill Approval (Per Cycle)</p>
              <p className="text-[11px] text-[#68726d] mt-0.5">
                {selectedSchedule.approvalMode === "each_occurrence"
                  ? "Separate payable approval required each cycle"
                  : `Auto-approve within ±${selectedSchedule.tolerancePercent}% tolerance`}
              </p>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-white border border-black/[0.06] shadow-2xs flex items-start gap-2.5">
            <div className="w-6 h-6 rounded-full bg-violet-50 text-violet-700 font-bold text-[11px] flex items-center justify-center shrink-0">
              3
            </div>
            <div className="text-xs">
              <p className="font-bold text-[#10231d]">Payment Authorization</p>
              <p className="text-[11px] text-[#68726d] mt-0.5">
                {selectedSchedule.settlementInitiator === "supplier"
                  ? "Supplier collects · Reconcile-only (no transfer)"
                  : selectedSchedule.settlementInitiator === "external"
                  ? "Paid externally · Record evidence & reconcile"
                  : "Company transfer · Dual-control release required"}
              </p>
            </div>
          </div>
        </div>

        {/* 4 Metric Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-sm">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Expected Amount
            </p>
            <p className="text-lg font-bold text-[#10231d] mt-1">
              {formatNgn(selectedSchedule.expectedAmount)}
            </p>
            <p className="text-[11px] text-[#087f70] font-medium mt-0.5 capitalize">
              {selectedSchedule.amountType} Amount
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-sm">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Billing Frequency
            </p>
            <p className="text-lg font-bold text-[#10231d] mt-1 capitalize">
              {selectedSchedule.frequency}
            </p>
            <p className="text-[11px] text-[#68726d] mt-0.5">
              Day {selectedSchedule.billingDay} · Next: {selectedSchedule.nextOccurrenceDate}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-sm">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Approval Mode
            </p>
            <p className="text-base font-bold text-[#10231d] mt-1">
              {selectedSchedule.approvalMode === "auto_within_tolerance"
                ? `Auto-Approve (±${selectedSchedule.tolerancePercent}%)`
                : "Manual Approval Each Cycle"}
            </p>
            <p className="text-[11px] text-[#68726d] mt-0.5">
              Variance threshold policy
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-sm">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Invoice Rule
            </p>
            <p className="text-base font-bold text-[#10231d] mt-1">
              {selectedSchedule.invoiceRequired
                ? "Supplier PDF Required"
                : "Contract Auto-Bill"}
            </p>
            <p className="text-[11px] text-[#68726d] mt-0.5">
              {selectedSchedule.invoiceRequired
                ? "Matched via Email/Portal"
                : "No invoice required to pay"}
            </p>
          </div>
        </div>

        {/* Main Details Body */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
          <div className="space-y-6">
            {/* Commercial Terms & Allocation */}
            <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-[#10231d] border-b border-gray-100 pb-3">
                Schedule Rules &amp; Accounting Allocation
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-[#68726d]">Supplier</p>
                  <p className="font-bold text-[#10231d] mt-1">{selectedSchedule.vendorName}</p>
                </div>
                <div>
                  <p className="text-[#68726d]">Department</p>
                  <p className="font-semibold text-[#10231d] mt-1">{selectedSchedule.department}</p>
                </div>
                <div>
                  <p className="text-[#68726d]">Expense Category</p>
                  <p className="font-semibold text-[#10231d] mt-1">{selectedSchedule.category}</p>
                </div>
                <div>
                  <p className="text-[#68726d]">Expense GL Account</p>
                  <p className="font-semibold text-[#10231d] mt-1">{selectedSchedule.glAccount}</p>
                </div>
                <div>
                  <p className="text-[#68726d]">Verified Settlement Bank</p>
                  <p className="font-semibold text-[#10231d] mt-1">
                    {scheduleVendor?.verifiedBankName || "Zenith Bank PLC"} (
                    {scheduleVendor?.verifiedAccountNumber || "1014582901"})
                  </p>
                </div>
                <div>
                  <p className="text-[#68726d]">Tolerance Rule</p>
                  <p className="font-semibold text-[#10231d] mt-1">
                    ±{selectedSchedule.tolerancePercent}% variance threshold
                  </p>
                </div>
                <div>
                  <p className="text-[#68726d]">Commitment Authority</p>
                  <p className="font-semibold text-[#10231d] mt-1 capitalize">
                    {selectedSchedule.commitmentSource === "purchase_order"
                      ? `PO-Backed (${selectedSchedule.poReference || "PO Linked"})`
                      : selectedSchedule.commitmentSource === "contract"
                      ? `Contract-Backed (${selectedSchedule.agreementCode || "Contract"})`
                      : "Standalone Agreement"}
                  </p>
                </div>
                <div>
                  <p className="text-[#68726d]">Settlement Initiator &amp; Method</p>
                  <p className="font-semibold text-[#10231d] mt-1 capitalize">
                    {(selectedSchedule.settlementInitiator || "company")} ·{" "}
                    {(selectedSchedule.settlementMethod || "bank_transfer").replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-[#68726d]">Authorization Reference</p>
                  <p className="font-semibold text-[#10231d] mt-1">
                    {selectedSchedule.authorizationReference ||
                      `${scheduleVendor?.verifiedBankName || "Zenith Bank PLC"} (${maskAccountNumber(scheduleVendor?.verifiedAccountNumber)})`}
                  </p>
                </div>
              </div>

              {/* PO / Contract Commitment Consumption Bar */}
              {selectedSchedule.authorizedCommitmentLimit != null && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#10231d]">
                      Authorized{" "}
                      {selectedSchedule.commitmentSource === "purchase_order" ? "PO" : "Contract"}{" "}
                      Commitment (Single Source of Truth)
                    </span>
                    <span className="font-bold text-[#087f70]">
                      {formatNgn(selectedSchedule.cumulativeBilledAmount ?? 0)} /{" "}
                      {formatNgn(selectedSchedule.authorizedCommitmentLimit)} billed
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        (selectedSchedule.cumulativeBilledAmount ?? 0) >
                        selectedSchedule.authorizedCommitmentLimit
                          ? "bg-red-600"
                          : "bg-[#087f70]"
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((selectedSchedule.cumulativeBilledAmount ?? 0) /
                              Math.max(1, selectedSchedule.authorizedCommitmentLimit)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[#68726d]">
                    Remaining authorized balance:{" "}
                    <strong>
                      {formatNgn(
                        Math.max(
                          0,
                          selectedSchedule.authorizedCommitmentLimit -
                            (selectedSchedule.cumulativeBilledAmount ?? 0),
                        ),
                      )}
                    </strong>{" "}
                    · Recurring schedule governs cadence only; commitment is not double-counted.
                  </p>
                </div>
              )}

              {/* Invoice-Free Accounting & Tax Rules Callout */}
              {!selectedSchedule.invoiceRequired && (
                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1.5 text-xs text-amber-950">
                  <p className="font-bold flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-700" />
                    Invoice-Free Internal Payment Document — Accounting &amp; Tax Rules
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <p>
                      <strong>VAT Treatment:</strong>{" "}
                      {selectedSchedule.invoiceFreeAccountingPolicy?.vatRecoverable
                        ? "Recoverable"
                        : "Not a supplier tax invoice (input VAT not recoverable)"}
                    </p>
                    <p>
                      <strong>Withholding Tax:</strong>{" "}
                      {selectedSchedule.invoiceFreeAccountingPolicy?.whtLabel ||
                        "10% WHT — Rent / Service Schedule"}
                    </p>
                    <p>
                      <strong>Required Evidence:</strong>{" "}
                      {selectedSchedule.invoiceFreeAccountingPolicy?.requiredSupportingDoc ||
                        "Signed Lease Agreement & Internal Payment Voucher"}
                    </p>
                    <p>
                      <strong>Entity Policy:</strong>{" "}
                      {selectedSchedule.invoiceFreeAccountingPolicy?.entityAllowed !== false
                        ? "Permitted for this legal entity"
                        : "Restricted"}
                    </p>
                  </div>
                </div>
              )}

              {/* Versioned Amendments History */}
              {selectedSchedule.versionHistory && selectedSchedule.versionHistory.length > 0 && (
                <div className="pt-2 border-t border-gray-100 space-y-2">
                  <p className="text-[11px] font-bold text-[#68726d] uppercase tracking-wider">
                    Versioned Agreement History (Amendments apply to future cycles only)
                  </p>
                  <div className="space-y-1.5">
                    {selectedSchedule.versionHistory.slice(0, 3).map((vh) => (
                      <div
                        key={vh.version}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-3 py-2 rounded-lg bg-gray-50 border border-gray-100"
                      >
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-white border border-gray-200 font-bold text-[#10231d]">
                            v{vh.version}
                          </span>
                          <span className="font-semibold text-[#10231d]">
                            {formatNgn(vh.expectedAmount)} (±{vh.tolerancePercent}%)
                          </span>
                          <span className="text-[#68726d]">· Effective {vh.effectiveDate}</span>
                        </div>
                        <span className="text-[#68726d]">{vh.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Generated Billing Cycles for this schedule */}
            <div className="bg-white rounded-2xl border border-black/[0.06] overflow-hidden shadow-sm">
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#10231d]">
                    Billing History for this Schedule ({scheduleOccurrences.length})
                  </h3>
                  <p className="text-xs text-[#68726d]">
                    Each period creates an independent payable bill without overwriting schedule terms.
                  </p>
                </div>
              </div>

              {scheduleOccurrences.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#68726d]">
                  No cycles generated yet for this schedule. Click <strong>Generate Next Bill</strong> to simulate a cycle.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 bg-gray-50/60 text-[10px] font-semibold uppercase text-gray-500">
                        <th className="py-3 px-4">Period</th>
                        <th className="py-3 px-4">Expected</th>
                        <th className="py-3 px-4">Actual Billed</th>
                        <th className="py-3 px-4">Variance</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {scheduleOccurrences.map((occ) => {
                        const occBadge = mapDemoBadgeStatus(occ.status);
                        const vp = occ.variancePercent ?? 0;
                        const varPositive = vp > 0;
                        return (
                          <tr key={occ.id} className="hover:bg-gray-50/70">
                            <td className="py-3 px-4 font-semibold text-[#10231d]">
                              <div className="flex items-center gap-1.5">
                                <span>{occ.periodLabel}</span>
                                <span className="px-1.5 py-0.2 rounded bg-gray-100 text-[10px] font-bold text-gray-600">
                                  v{occ.agreementVersion || 1}
                                </span>
                              </div>
                              <span className="block text-[11px] font-normal text-[#68726d]">
                                Due {occ.expectedDate}
                                {occ.supportingDocuments && occ.supportingDocuments.length > 0
                                  ? ` · ${occ.supportingDocuments.length} doc${occ.supportingDocuments.length > 1 ? "s" : ""}`
                                  : ""}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-medium text-gray-700">
                              {formatNgn(occ.expectedAmount)}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#10231d]">
                              {formatNgn(occ.actualAmount)}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  occ.variancePolicyOutcome === "renewed_approval"
                                    ? "bg-red-50 text-red-700"
                                    : occ.variancePolicyOutcome === "finance_review"
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {varPositive ? `+${vp}%` : `${vp}%`}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge status={occBadge.status} label={occBadge.label} />
                            </td>
                            <td className="py-3 px-4 text-right">
                              {occ.status === "SKIPPED" ? (
                                <span className="text-[11px] text-gray-500 italic">
                                  Skipped: {occ.skippedReason || "Fee waived"}
                                </span>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5">
                                  {(occ.status === "BILL_CREATED" || occ.status === "VARIANCE_HOLD") && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        const docName = `SUPP-DOC-${Math.floor(100 + Math.random() * 899)}.pdf`;
                                        const res = attachSupportingDocToOccurrence(occ.id, docName);
                                        if (res.ok) toast.success(res.message);
                                        else toast.error(res.message);
                                      }}
                                      className="rounded-lg text-[11px] h-7 px-2 border-gray-200 text-[#087f70] hover:bg-[#f0faf8] gap-1 inline-flex"
                                      title="Attach additional supporting document without creating a second payable (1 occurrence → 1 bill)"
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>+ Doc</span>
                                    </Button>
                                  )}
                                  {(occ.status === "UPCOMING" || occ.status === "VARIANCE_HOLD") && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setSkippingOccurrence(occ)}
                                      className="rounded-lg text-[11px] h-7 px-2.5 border-gray-200 text-gray-700 hover:text-amber-800 hover:border-amber-300 gap-1 inline-flex"
                                    >
                                      <SkipForward className="w-3 h-3 text-amber-600" />
                                      <span>Skip</span>
                                    </Button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Upcoming 90-Day Cash Flow Projection */}
            <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-sm space-y-4">
              <div className="border-b border-gray-100 pb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#10231d]">
                    Upcoming 90-Day Cash Flow Projection
                  </h3>
                  <p className="text-xs text-[#68726d] mt-0.5">
                    Anticipated treasury cash outlays for this recurring obligation across future quarters.
                  </p>
                </div>
                <span className="text-xs font-bold text-[#087f70]">
                  3-Month Outlay: {formatNgn(selectedSchedule.expectedAmount * 3)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Month 1 (Next Cycle)</span>
                  <p className="text-sm font-bold text-[#10231d]">{formatNgn(selectedSchedule.expectedAmount)}</p>
                  <p className="text-[11px] text-[#68726d]">Expected: {selectedSchedule.nextOccurrenceDate}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Month 2</span>
                  <p className="text-sm font-bold text-[#10231d]">{formatNgn(selectedSchedule.expectedAmount)}</p>
                  <p className="text-[11px] text-[#68726d]">Projected Recurring Cycle</p>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Month 3</span>
                  <p className="text-sm font-bold text-[#10231d]">{formatNgn(selectedSchedule.expectedAmount)}</p>
                  <p className="text-[11px] text-[#68726d]">Projected Recurring Cycle</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Recurring Summary (Product Designer Spec), Policies & Test Trigger */}
          <div className="space-y-6">
            {/* Recurring Summary Card (Total Paid to Date, Next Value, Until Next Payment %) */}
            {(() => {
              const paidCount = scheduleOccurrences.filter((o) => o.status === "PAID").length;
              const paidSum =
                selectedSchedule.totalPaidToDate ??
                scheduleOccurrences
                  .filter((o) => o.status === "PAID")
                  .reduce((s, o) => s + (o.actualAmount ?? o.expectedAmount), 0) +
                  selectedSchedule.expectedAmount * 10;
              const progressPct = selectedSchedule.cycleProgressPercent ?? 67;
              return (
                <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
                  <h4 className="text-sm font-bold text-[#10231d]">Recurring Summary</h4>
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#68726d]">Total Paid to Date</span>
                      <span className="font-bold text-[#10231d] font-mono">
                        {formatNgn(paidSum)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                      <span className="text-[#68726d]">Next Value (Expected)</span>
                      <span className="font-bold text-[#087f70] font-mono">
                        {formatNgn(selectedSchedule.expectedAmount)}
                      </span>
                    </div>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#68726d]">Until next payment</span>
                        <span className="font-bold text-[#10231d]">{progressPct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className="h-full bg-[#087f70] rounded-full transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-[#68726d]">
                        {paidCount} recorded cycle(s) in current period · Next run{" "}
                        <strong>{selectedSchedule.nextOccurrenceDate}</strong>
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#087f70]">
                Enterprise Policy
              </span>
              <h4 className="text-sm font-bold text-[#10231d]">
                How Recurring Vendor Obligations Work
              </h4>
              <p className="text-xs text-[#68726d] leading-relaxed">
                Rather than treating recurring commitments as static bills, the platform tracks this schedule as an active commitment template.
              </p>
              <div className="p-3 rounded-xl bg-[#f0faf8] border border-[#087f70]/20 text-xs text-[#065f55] space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Variance Tolerance
                </p>
                <p>
                  Any cycle billed within ±{selectedSchedule.tolerancePercent}% auto-approves. A variance above 15% places the bill on <strong>Variance Hold</strong> for approval.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-3">
              <h4 className="text-sm font-bold text-[#10231d]">Test Cycle Simulation</h4>
              <p className="text-xs text-[#68726d]">
                Generate an immediate payable bill for this schedule to test variance handling.
              </p>
              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  onClick={() => handleGenerateBill(selectedSchedule.expectedAmount, selectedSchedule.id)}
                  className="w-full rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9"
                >
                  Generate at Normal ({formatNgn(selectedSchedule.expectedAmount)})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleGenerateBill(Math.round(selectedSchedule.expectedAmount * 1.72), selectedSchedule.id)}
                  className="w-full rounded-xl border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-semibold h-9"
                >
                  Test Price Spike (+72% Hold)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleGenerateBill(Math.round(selectedSchedule.expectedAmount * 0.75), selectedSchedule.id)}
                  className="w-full rounded-xl border-blue-200 text-blue-800 hover:bg-blue-50 text-xs font-semibold h-9"
                >
                  Test Price Drop (-25% Variance)
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Skip Occurrence Modal */}
        <Dialog
          open={Boolean(skippingOccurrence)}
          onOpenChange={(open) => !open && setSkippingOccurrence(null)}
        >
          <DialogContent className="max-w-md rounded-2xl p-6">
            <DialogHeader className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-800">
                  <SkipForward className="w-4 h-4" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-[#10231d]">
                    Skip Recurring Cycle: {skippingOccurrence?.periodLabel}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#68726d]">
                    Temporarily skip this occurrence without cancelling or modifying future contract terms.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#68726d]">Schedule:</span>
                  <span className="font-semibold text-[#10231d]">{selectedSchedule.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#68726d]">Expected Outlay:</span>
                  <span className="font-bold text-[#087f70]">{formatNgn(skippingOccurrence?.expectedAmount || 0)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-700">Reason for Skipping Occurrence</label>
                <input
                  type="text"
                  value={skipReason}
                  onChange={(e) => setSkipReason(e.target.value)}
                  placeholder="e.g. Supplier waived fee, contract pause, settled offline"
                  className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSkippingOccurrence(null)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirmSkip}
                className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Confirm Skip Cycle
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Terms Modal (Series vs This Occurrence) */}
        <Dialog
          open={isEditingTerms}
          onOpenChange={(open) => !open && setIsEditingTerms(false)}
        >
          <DialogContent className="max-w-md rounded-2xl p-6">
            <DialogHeader className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#f0faf8] flex items-center justify-center text-[#087f70]">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-[#10231d]">
                    Edit Terms: {selectedSchedule.name}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#68726d]">
                    Choose whether modifications apply to the entire series or just the upcoming billing cycle.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-gray-700">Scope of Change</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditScope("series")}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      editScope === "series"
                        ? "border-[#087f70] bg-[#f0faf8] font-bold text-[#087f70]"
                        : "border-gray-200 text-gray-700"
                    }`}
                  >
                    <p className="font-bold text-xs">Entire Series</p>
                    <p className="text-[10px] text-gray-500 font-normal mt-0.5">Applies to all future cycles</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditScope("this_occurrence")}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      editScope === "this_occurrence"
                        ? "border-[#087f70] bg-[#f0faf8] font-bold text-[#087f70]"
                        : "border-gray-200 text-gray-700"
                    }`}
                  >
                    <p className="font-bold text-xs">This Cycle Only</p>
                    <p className="text-[10px] text-gray-500 font-normal mt-0.5">One-time override</p>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-gray-700">Expected Billed Amount (₦)</label>
                <input
                  type="number"
                  value={editExpectedAmount}
                  onChange={(e) => setEditExpectedAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold"
                />
              </div>

              {editScope === "series" && (
                <>
                  <div className="space-y-1.5">
                    <label className="font-semibold text-gray-700">Variance Tolerance (± %)</label>
                    <input
                      type="number"
                      value={editTolerance}
                      onChange={(e) => setEditTolerance(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold"
                    />
                    <p className="text-[10px] text-[#68726d]">
                      Deviations beyond ±{editTolerance}% will trigger a Variance Hold.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Effective Date</label>
                      <input
                        type="date"
                        value={editEffectiveDate}
                        onChange={(e) => setEditEffectiveDate(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Amendment Reason</label>
                      <input
                        type="text"
                        value={editReason}
                        onChange={(e) => setEditReason(e.target.value)}
                        placeholder="e.g. Annual price revision"
                        className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-[#087f70] font-medium">
                    Creates version v{(selectedSchedule.version || 1) + 1} for future unbilled cycles only; posted bills remain unchanged.
                  </p>
                </>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditingTerms(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveTerms}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
              >
                Save Schedule Terms
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Generate Cycle Modal if opened */}
        <Dialog
          open={Boolean(cycleTarget)}
          onOpenChange={(open) => !open && setCycleTarget(null)}
        >
          <DialogContent className="max-w-md rounded-2xl">
            {cycleTarget && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-base font-bold text-[#10231d]">
                    Generate Cycle: {cycleTarget.name}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#68726d]">
                    Expected amount: {formatNgn(cycleTarget.expectedAmount)}. Enter actual billed
                    amount.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-3 py-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700">Actual Amount (NGN)</label>
                    <input
                      type="number"
                      value={cycleAmount}
                      onChange={(e) => setCycleAmount(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold"
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCycleTarget(null)}
                    className="rounded-xl text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleGenerateBill(Number(cycleAmount))}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                  >
                    Create Bill
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Schedules Card */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#10231d]">Recurring Bill Schedules</h2>
            <p className="text-xs text-[#68726d] mt-0.5">
              Track repeating supplier bills like office rent or internet. Each billing period
              generates its own bill and flags unusual price increases automatically.
            </p>
          </div>
          {!isReadOnlyAll && (
            <Button
              type="button"
              onClick={() => {
                setCreateStep(1);
                setShowCreateModal(true);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" /> New Recurring Bill
            </Button>
          )}
        </div>

        {schedules.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#f0faf8] mx-auto flex items-center justify-center">
              <RefreshCw className="w-5 h-5 text-[#087f70]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#10231d]">No recurring bills yet</p>
              <p className="text-xs text-[#68726d] mt-1 max-w-sm mx-auto">
                Set up a recurring vendor bill to anticipate monthly rent, utilities, or internet
                invoices and catch unexpected price increases.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Set Up Recurring Bill
              </Button>
              {onLoadSampleData && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onLoadSampleData}
                  className="rounded-xl border-gray-200 text-xs font-semibold h-9 px-4"
                >
                  Load Sample Data
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                  <th className="py-3 px-4">SCHEDULE</th>
                  <th className="py-3 px-4">VENDOR</th>
                  <th className="py-3 px-4">EXPECTED</th>
                  <th className="py-3 px-4">INVOICE RULE</th>
                  <th className="py-3 px-4">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {schedules.map((sch) => {
                  const badge = mapDemoBadgeStatus(sch.status);
                  return (
                    <tr
                      key={sch.id}
                      onClick={() => setSelectedScheduleId(sch.id)}
                      className="hover:bg-gray-50/70 cursor-pointer transition-colors"
                    >
                      <td className="py-4 px-4">
                        <p className="text-xs font-bold text-[#10231d]">{sch.name}</p>
                        <p className="text-[11px] text-[#68726d] capitalize">
                          {sch.frequency} · Next: {sch.nextOccurrenceDate}
                        </p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="text-xs font-semibold text-[#10231d]">{sch.vendorName}</p>
                        <p className="text-[11px] text-[#68726d]">{sch.department}</p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className="text-xs font-bold text-[#10231d]">
                          {formatNgn(sch.expectedAmount)}
                        </p>
                        <p className="text-[11px] text-[#68726d] capitalize">{sch.amountType}</p>
                      </td>
                      <td className="py-4 px-4 text-xs text-gray-700 whitespace-nowrap">
                        {sch.invoiceRequired ? "Vendor sends invoice" : "Auto-bill on contract"}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <StatusBadge status={badge.status} label={badge.label} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Generated Billing History Card */}
      {occurrences.length > 0 && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#10231d]">Billing Cycle History</h3>
            <p className="text-xs text-[#68726d] mt-0.5">
              Each cycle tracks expected vs. actual invoice amounts separately without changing the
              master schedule.
            </p>
          </div>

          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                  <th className="py-3 px-4">PERIOD</th>
                  <th className="py-3 px-4">SCHEDULE</th>
                  <th className="py-3 px-4">EXPECTED</th>
                  <th className="py-3 px-4">ACTUAL BILLED</th>
                  <th className="py-3 px-4">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {occurrences.map((occ) => {
                  const sch = schedules.find((s) => s.id === occ.scheduleId);
                  const badge = mapDemoBadgeStatus(occ.status);
                  return (
                    <tr key={occ.id} className="hover:bg-gray-50/70">
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#10231d]">
                        {occ.periodLabel}
                        <span className="block text-[11px] font-normal text-[#68726d]">
                          Due {occ.expectedDate}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-gray-800">{sch?.name || "—"}</td>
                      <td className="py-3.5 px-4 text-xs font-medium text-gray-700">
                        {formatNgn(occ.expectedAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold text-[#10231d]">
                        {occ.actualAmount != null
                          ? formatNgn(occ.actualAmount)
                          : "Awaiting invoice"}
                        {occ.variancePercent != null && occ.variancePercent !== 0 && (
                          <span
                            className={`ml-1.5 text-[11px] font-bold ${
                              occ.variancePolicyOutcome === "renewed_approval"
                                ? "text-red-600"
                                : occ.variancePolicyOutcome === "finance_review"
                                ? "text-amber-700"
                                : "text-emerald-700"
                            }`}
                          >
                            ({occ.variancePercent > 0 ? "+" : ""}
                            {occ.variancePercent}%)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={badge.status} label={badge.label} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Generate Next Bill Modal */}
      <Dialog
        open={Boolean(cycleTarget)}
        onOpenChange={(open) => !open && setCycleTarget(null)}
      >
        <DialogContent className="max-w-md rounded-2xl">
          {cycleTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  Generate Next Bill · {cycleTarget.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d]">
                  Expected amount: <strong>{formatNgn(cycleTarget.expectedAmount)}</strong>. Create
                  the next period&apos;s bill in Standard Bills.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2">
                {cycleTarget.invoiceRequired ? (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleGenerateBill(cycleTarget.expectedAmount)}
                        className="rounded-xl text-xs h-9 border-emerald-200 bg-emerald-50/50 text-emerald-800"
                      >
                        Exact Amount
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          handleGenerateBill(Math.round(cycleTarget.expectedAmount * 1.12))
                        }
                        className="rounded-xl text-xs h-9 border-amber-200 bg-amber-50/60 text-amber-900"
                      >
                        +12% Higher
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          handleGenerateBill(Math.round(cycleTarget.expectedAmount * 1.72))
                        }
                        className="rounded-xl text-xs h-9 border-red-200 bg-red-50/60 text-red-800"
                      >
                        +72% Spike
                      </Button>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-gray-700">
                        Invoice Amount for This Period (₦)
                      </label>
                      <input
                        type="number"
                        value={cycleAmount}
                        onChange={(e) => setCycleAmount(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold"
                      />
                    </div>
                  </>
                ) : (
                  <p className="p-3 rounded-xl bg-[#f0faf8] border border-[#c8ece4] text-xs text-[#065f55]">
                    This schedule does not wait for a monthly invoice PDF. Generating this cycle
                    creates an approved bill for{" "}
                    <strong>{formatNgn(cycleTarget.expectedAmount)}</strong> ready for payment.
                  </p>
                )}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCycleTarget(null)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    handleGenerateBill(
                      cycleTarget.invoiceRequired
                        ? Number(cycleAmount)
                        : cycleTarget.expectedAmount,
                    )
                  }
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  Create Period Bill
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create Schedule Modal (3-Step Recurring Bill Wizard — Matches Standard Bill) */}
      <Dialog
        open={showCreateModal}
        onOpenChange={(open) => {
          setShowCreateModal(open);
          if (!open) setCreateStep(1);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col rounded-2xl p-0 overflow-hidden gap-0">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-gray-100 shrink-0">
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Set Up Recurring Bill
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Set up a recurring bill to automatically manage ongoing payments to a vendor.
            </DialogDescription>
          </DialogHeader>

          {/* 3-Step Indicator Bar matching Standard Bill */}
          <div className="border-b border-black/[0.06] bg-[#f9fbfa] px-6 py-3.5 shrink-0">
            <div className="flex flex-wrap items-center gap-5 text-[13px]">
              {RECURRING_WIZARD_STEPS.map((s) => {
                const isActive = createStep === s.num;
                const isDone = createStep > s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setCreateStep(s.num)}
                    className={`flex items-center gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? "font-bold text-[#087f70]"
                        : isDone
                          ? "font-semibold text-[#10231d] hover:text-[#087f70]"
                          : "font-medium text-[#52605b] hover:text-[#10231d]"
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full shrink-0 inline-flex items-center justify-center text-[11px] font-bold ${
                        isActive
                          ? "bg-[#087f70] text-white"
                          : isDone
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-[#eef1f0] text-[#68726d]"
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                    </span>
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Step Content */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs">
            {/* ── STEP 1: Schedule & Billing Info ── */}
            {createStep === 1 && (
              <div className="space-y-4">
                {/* Optional Vendor Agreement Relationship */}
                <div className="p-3 rounded-xl border border-black/[0.08] bg-[#f8fbfa] space-y-2">
                  <p className="font-semibold text-[#10231d] flex items-center gap-1.5">
                    <FileSignature className="w-3.5 h-3.5 text-[#087f70]" />
                    Associate with a Vendor Agreement? (Optional)
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAgreementMode("none");
                        setSelectedAgreementId("");
                      }}
                      className={`p-2 rounded-xl border text-left cursor-pointer ${
                        agreementMode === "none"
                          ? "border-[#087f70] bg-white shadow-2xs"
                          : "border-gray-200 bg-white/60"
                      }`}
                    >
                      <p className="font-bold text-[#10231d]">No formal agreement</p>
                      <p className="text-[10px] text-[#68726d]">Standalone schedule.</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAgreementMode("existing")}
                      className={`p-2 rounded-xl border text-left cursor-pointer ${
                        agreementMode === "existing"
                          ? "border-[#087f70] bg-white shadow-2xs"
                          : "border-gray-200 bg-white/60"
                      }`}
                    >
                      <p className="font-bold text-[#10231d]">Existing agreement</p>
                      <p className="text-[10px] text-[#68726d]">Link &amp; pre-fill terms.</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAgreementMode("create_new");
                        setShowInlineAgreementWizard(true);
                      }}
                      className={`p-2 rounded-xl border text-left cursor-pointer ${
                        agreementMode === "create_new"
                          ? "border-[#087f70] bg-white shadow-2xs"
                          : "border-gray-200 bg-white/60"
                      }`}
                    >
                      <p className="font-bold text-[#087f70]">+ New agreement</p>
                      <p className="text-[10px] text-[#68726d]">Create inline &amp; link.</p>
                    </button>
                  </div>

                  {agreementMode === "existing" && (
                    <Select
                      value={selectedAgreementId}
                      onValueChange={(id) => {
                        const agr = activeAgreements.find((a) => a.id === id);
                        if (agr) applyAgreementToSchedule(agr);
                      }}
                    >
                      <SelectTrigger className="h-9 rounded-xl bg-white text-xs">
                        <SelectValue placeholder="Select an existing vendor agreement…" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        {activeAgreements.map((a) => (
                          <SelectItem key={a.id} value={a.id} className="text-xs">
                            {a.agreementCode} · {a.agreementName} ({a.commitmentTermMonths}m
                            commit)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* 1. Basic Information */}
                <div className="space-y-3.5 rounded-xl border border-black/[0.07] bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                    1. Basic Information
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Schedule Name *</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Lagos HQ Fiber Internet"
                        className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Expected Amount per Cycle (₦) *</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={expectedAmount}
                        onChange={(e) =>
                          setExpectedAmount(formatAmountWithCommas(e.target.value))
                        }
                        placeholder={
                          demoLineItemsSubtotal > 0
                            ? formatAmountWithCommas(String(demoLineItemsSubtotal))
                            : "0"
                        }
                        className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:border-[#087f70]"
                      />
                    </div>
                  </div>

                  {/* Single Hybrid Vendor Combobox */}
                  <div className="space-y-1.5 relative">
                    <label className="font-semibold text-gray-700">Select Vendor (or Type New) *</label>
                    <input
                      type="text"
                      value={
                        vendorComboOpen
                          ? vendorSearchQuery
                          : vendorMode === "external"
                          ? externalVendorName
                          : vendors.find((v) => v.id === vendorId)?.name || ""
                      }
                      onFocus={() => {
                        setVendorSearchQuery(
                          vendorMode === "external"
                            ? externalVendorName
                            : vendors.find((v) => v.id === vendorId)?.name || "",
                        );
                        setVendorComboOpen(true);
                      }}
                      onChange={(e) => {
                        setVendorSearchQuery(e.target.value);
                        setVendorComboOpen(true);
                      }}
                      placeholder="Search approved vendors or type a new external vendor…"
                      className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                    />
                    {vendorComboOpen && (
                      <div className="absolute z-50 left-0 right-0 mt-1 rounded-xl border border-gray-200 bg-white shadow-lg max-h-44 overflow-y-auto p-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
                        {vendors
                          .filter((v) =>
                            v.name.toLowerCase().includes(vendorSearchQuery.trim().toLowerCase()),
                          )
                          .map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => {
                                setVendorMode("existing");
                                setVendorId(v.id);
                                setExternalVendorName("");
                                setVendorComboOpen(false);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#f0faf8] text-left"
                            >
                              <span className="font-semibold text-[#10231d]">{v.name}</span>
                              <span className="text-[10px] text-[#68726d] font-mono">
                                {v.verifiedBankName} {maskAccountNumber(v.verifiedAccountNumber)}
                              </span>
                            </button>
                          ))}
                        {vendorSearchQuery.trim() &&
                          !vendors.some(
                            (v) => v.name.toLowerCase() === vendorSearchQuery.trim().toLowerCase(),
                          ) && (
                            <button
                              type="button"
                              onClick={() => {
                                setVendorMode("external");
                                setExternalVendorName(vendorSearchQuery.trim());
                                setVendorComboOpen(false);
                              }}
                              className="w-full px-3 py-2 rounded-lg bg-[#f0faf8] text-[#087f70] font-semibold text-left hover:bg-[#e2f5f0]"
                            >
                              + Use &ldquo;{vendorSearchQuery.trim()}&rdquo; as External Vendor
                            </button>
                          )}
                      </div>
                    )}
                  </div>

                  {/* Collapsible Accounting Coding */}
                  <div className="border-t border-gray-100 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedCoding((v) => !v)}
                      className="text-[11px] font-semibold text-[#087f70] hover:underline cursor-pointer"
                    >
                      {showAdvancedCoding
                        ? "− Hide Expense Category & Department"
                        : `+ Expense Category & Department (${department} · ${glAccount.split("·")[1]?.trim() || glAccount})`}
                    </button>
                    {showAdvancedCoding && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2.5 p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <div className="space-y-1 sm:col-span-2">
                          <label className="font-semibold text-gray-700">Default Line Item Description</label>
                          <input
                            type="text"
                            value={lineDescription}
                            onChange={(e) => setLineDescription(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-white text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-semibold text-gray-700">GL Expense Account</label>
                          <Select value={glAccount} onValueChange={setGlAccount}>
                            <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              {DEMO_LEDGER_ACCOUNTS.map((gl) => (
                                <SelectItem key={gl.id} value={gl.label} className="text-xs">
                                  {gl.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <label className="font-semibold text-gray-700">Department</label>
                          <Select value={department} onValueChange={setDepartment}>
                            <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="Engineering">Engineering</SelectItem>
                              <SelectItem value="Operations">Operations</SelectItem>
                              <SelectItem value="Administration">Administration</SelectItem>
                              <SelectItem value="Finance">Finance</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Bill Generation */}
                <div className="space-y-2.5 rounded-xl border border-black/[0.07] bg-[#f8fafa]/80 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                    2. Bill Generation
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setInvoiceRequired(true)}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        invoiceRequired
                          ? "border-[#087f70] bg-white shadow-2xs"
                          : "border-gray-200 bg-white/70 hover:border-gray-300"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                          invoiceRequired ? "border-[#087f70]" : "border-gray-300"
                        }`}
                      >
                        {invoiceRequired && <span className="h-2 w-2 rounded-full bg-[#087f70]" />}
                      </span>
                      <div>
                        <p className="font-bold text-[#10231d]">Wait for supplier invoice</p>
                        <p className="text-[11px] text-[#68726d] mt-0.5">
                          Receive and create bill when the supplier submits their invoice.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setInvoiceRequired(false);
                        setAmountType("fixed");
                      }}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        !invoiceRequired
                          ? "border-[#087f70] bg-white shadow-2xs"
                          : "border-gray-200 bg-white/70 hover:border-gray-300"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                          !invoiceRequired ? "border-[#087f70]" : "border-gray-300"
                        }`}
                      >
                        {!invoiceRequired && <span className="h-2 w-2 rounded-full bg-[#087f70]" />}
                      </span>
                      <div>
                        <p className="font-bold text-[#10231d]">Auto-generate bills</p>
                        <p className="text-[11px] text-[#68726d] mt-0.5">
                          Create on schedule automatically for fixed obligations (e.g. rent).
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* 3. Recurrence Configuration */}
                <div className="space-y-3.5 rounded-xl border border-black/[0.07] bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                    3. Recurrence Configuration
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Frequency</label>
                      <Select
                        value={frequency}
                        onValueChange={(v) => setFrequency(v as typeof frequency)}
                      >
                        <SelectTrigger className="h-10 rounded-xl text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="monthly" className="text-xs">Monthly</SelectItem>
                          <SelectItem value="quarterly" className="text-xs">Quarterly</SelectItem>
                          <SelectItem value="yearly" className="text-xs">Yearly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Start Date *</label>
                      <DatePicker
                        date={parsedStartDate}
                        setDate={(d) => {
                          if (d) setStartDate(format(d, "yyyy-MM-dd"));
                        }}
                        placeholder="Select start date"
                        className="h-10 rounded-xl border-gray-200 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-gray-700">End Date</label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-600 cursor-pointer">
                          <Checkbox
                            checked={neverEnds}
                            onCheckedChange={(ch) => setNeverEnds(Boolean(ch))}
                            className="border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                          />
                          Never ends
                        </label>
                      </div>
                      {!neverEnds ? (
                        <DatePicker
                          date={endDate ? new Date(`${endDate}T00:00:00`) : undefined}
                          setDate={(d) => {
                            if (d) setEndDate(format(d, "yyyy-MM-dd"));
                          }}
                          placeholder="Select end date"
                          className="h-10 rounded-xl border-gray-200 text-xs"
                        />
                      ) : (
                        <div className="h-10 px-3 rounded-xl border border-gray-200 bg-gray-50 flex items-center text-gray-500">
                          Never ends (ongoing)
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">
                        When the Next Bill Should Be Generated
                      </label>
                      <Select
                        value={nextBillTiming}
                        onValueChange={(v) => setNextBillTiming(v as NextBillTiming)}
                      >
                        <SelectTrigger className="h-10 rounded-xl text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {NEXT_BILL_TIMING_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {demoNextGenerationDate && (
                        <p className="text-[11px] text-[#087f70] flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                          Generates{" "}
                          <strong>{format(demoNextGenerationDate, "dd MMM yyyy")}</strong>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Amount Type</label>
                      <div className="flex items-center gap-2 h-10">
                        {(["fixed", "variable"] as const).map((t) => {
                          const active = amountType === t;
                          const isDisabled = t === "variable" && !invoiceRequired;
                          return (
                            <button
                              key={t}
                              type="button"
                              disabled={isDisabled}
                              onClick={() => setAmountType(t)}
                              className={`flex-1 h-10 rounded-xl border px-3 flex items-center justify-center gap-2 font-semibold transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                                active
                                  ? "border-[#087f70] bg-[#f0faf8] text-[#087f70]"
                                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                  active ? "border-[#087f70]" : "border-gray-300"
                                }`}
                              >
                                {active && <span className="w-1.5 h-1.5 rounded-full bg-[#087f70]" />}
                              </span>
                              <span className="capitalize">{t}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {amountType === "variable" && (
                      <div className="space-y-1.5">
                        <label className="font-semibold text-gray-700">Amount Tolerance</label>
                        <Select
                          value={String(tolerancePercent)}
                          onValueChange={(v) => setTolerancePercent(Number(v))}
                        >
                          <SelectTrigger className="h-10 rounded-xl text-xs bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="5" className="text-xs">±5%</SelectItem>
                            <SelectItem value="10" className="text-xs">±10%</SelectItem>
                            <SelectItem value="15" className="text-xs">±15%</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: Line Items (Optional — Standard Bill Pattern) ── */}
            {createStep === 2 && (
              <RecurringLineItemsSection
                lineItems={optionalLineItems}
                onChangeLineItems={setOptionalLineItems}
                currency="NGN"
                expectedAmount={stripAmountCommas(expectedAmount)}
                onSyncExpectedAmount={(val) =>
                  setExpectedAmount(formatAmountWithCommas(val))
                }
              />
            )}

            {/* ── STEP 3: Payment & Review ── */}
            {createStep === 3 && (
              <div className="space-y-4">
                {/* 1. Approval Configuration */}
                <div className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                    1. Approval Configuration
                  </p>
                  <div className="space-y-1.5">
                    <label className="font-semibold text-gray-700">Select Approval Workflow</label>
                    <Select value={approvalWorkflow} onValueChange={setApprovalWorkflow}>
                      <SelectTrigger className="h-10 rounded-xl text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {APPROVAL_WORKFLOW_OPTIONS.map((wf) => (
                          <SelectItem key={wf.value} value={wf.value} className="text-xs">
                            {wf.label} — {wf.description}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#f0faf8] border border-[#c8ece4] space-y-3">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <Checkbox
                        checked={autoApprove}
                        onCheckedChange={(ch) => setAutoApprove(Boolean(ch))}
                        className="mt-0.5 border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                      />
                      <div>
                        <p className="font-bold text-[#10231d]">Configure Auto-Approval</p>
                        <p className="text-[11px] text-[#065f55]">
                          Automatically approve generated bills within expected amount, tolerance,
                          and optional limit. Bills outside route to{" "}
                          <strong>{getApprovalWorkflowLabel(approvalWorkflow)}</strong>.
                        </p>
                      </div>
                    </label>

                    {autoApprove && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#c8ece4]">
                        <div className="space-y-1">
                          <label className="font-semibold text-[#10231d]">
                            Auto-Approval Amount Limit (₦, optional)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={autoApproveLimit}
                            onChange={(e) =>
                              setAutoApproveLimit(formatAmountWithCommas(e.target.value))
                            }
                            placeholder={expectedAmount || "e.g. 250,000"}
                            className="w-full h-9 px-3 rounded-xl border border-[#087f70]/25 bg-white text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-2 rounded-xl bg-white/80 border border-[#087f70]/15 px-3 py-2 text-[11px] text-[#065f55]">
                          <ShieldCheck className="w-4 h-4 text-[#087f70] shrink-0" />
                          <span>
                            Auto-approves up to{" "}
                            <strong>
                              {formatNgn(
                                Number(
                                  stripAmountCommas(autoApproveLimit) ||
                                    stripAmountCommas(expectedAmount) ||
                                    demoLineItemsSubtotal ||
                                    0,
                                ),
                              )}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Payment Details */}
                <div className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                    2. Payment Details
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Payment Method</label>
                      <Select
                        value={paymentMethod}
                        onValueChange={(v) => setPaymentMethod(v as "bank_transfer" | "card")}
                      >
                        <SelectTrigger className="h-10 rounded-xl text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="bank_transfer" className="text-xs">
                            Bank Transfer (Vendor verified remittance account)
                          </SelectItem>
                          <SelectItem
                            value="card"
                            disabled={!companyCardCapabilityEnabled}
                            className="text-xs"
                          >
                            Company Card{" "}
                            {!companyCardCapabilityEnabled ? "(Disabled in Capabilities)" : ""}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-gray-700">Settlement / Funding Account</label>
                      <Select value={settlementAccount} onValueChange={setSettlementAccount}>
                        <SelectTrigger className="h-10 rounded-xl text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="primary_operating_account" className="text-xs">
                            GTBank Corporate Operating (NGN)
                          </SelectItem>
                          <SelectItem value="ap_treasury_account" className="text-xs">
                            Zenith Treasury AP Settlement (NGN)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {paymentMethod === "bank_transfer" && vendorMode === "existing" && (
                    <div className="rounded-xl border border-[#c8ece4] bg-[#f0faf8]/70 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#087f70]">
                          <Landmark className="w-4 h-4" />
                          Vendor Payment Details
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          Verified Account
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <p className="text-[10px] text-[#68726d]">Vendor</p>
                          <p className="font-semibold text-[#10231d]">
                            {vendors.find((v) => v.id === vendorId)?.name || "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#68726d]">Bank</p>
                          <p className="font-semibold text-[#10231d]">
                            {vendors.find((v) => v.id === vendorId)?.verifiedBankName || "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#68726d]">Account Number</p>
                          <p className="font-mono font-semibold text-[#10231d]">
                            {maskAccountNumber(
                              vendors.find((v) => v.id === vendorId)?.verifiedAccountNumber || "",
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === "bank_transfer" && vendorMode === "external" && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-amber-50/60 border border-amber-200">
                      <div className="sm:col-span-3 text-[11px] font-semibold text-amber-950">
                        New External Vendor — Enter Bank Remittance Details (verified before first payout)
                      </div>
                      <input
                        value={extBeneficiaryName}
                        onChange={(e) => setExtBeneficiaryName(e.target.value)}
                        placeholder="Beneficiary Name"
                        className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white text-xs"
                      />
                      <input
                        value={extBeneficiaryBank}
                        onChange={(e) => setExtBeneficiaryBank(e.target.value)}
                        placeholder="Bank Name"
                        className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white text-xs"
                      />
                      <input
                        value={extAccountNumber}
                        onChange={(e) => setExtAccountNumber(e.target.value)}
                        placeholder="10-Digit Account #"
                        className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white text-xs font-mono"
                      />
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 rounded-xl border border-black/[0.08] bg-[#f9fbfa] p-3 cursor-pointer">
                    <Checkbox
                      checked={settlementConfirmed}
                      onCheckedChange={(ch) => setSettlementConfirmed(Boolean(ch))}
                      className="mt-0.5 border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                    />
                    <div>
                      <p className="font-semibold text-[#10231d]">Confirm settlement account</p>
                      <p className="text-[11px] text-[#68726d]">
                        I confirm the vendor payment details and settlement account for ongoing
                        payments in this schedule.
                      </p>
                    </div>
                  </label>
                </div>

                {/* 3. Review Summary & What happens next? */}
                <div className="rounded-xl border border-black/[0.06] bg-[#f8fafa] p-4 space-y-3">
                  <p className="font-bold text-[#10231d]">Recurring Bill Summary</p>
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                    <div>
                      <dt className="text-[#68726d]">Schedule</dt>
                      <dd className="mt-0.5 font-semibold text-[#10231d] truncate">{name || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-[#68726d]">Vendor</dt>
                      <dd className="mt-0.5 font-semibold text-[#10231d] truncate">
                        {vendorMode === "external"
                          ? externalVendorName || "—"
                          : vendors.find((v) => v.id === vendorId)?.name || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68726d]">Generation</dt>
                      <dd className="mt-0.5 font-semibold text-[#10231d]">
                        {invoiceRequired ? "Wait for invoice" : "Auto-generate"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68726d]">Frequency</dt>
                      <dd className="mt-0.5 font-semibold text-[#10231d] capitalize">
                        {frequency} ({amountType})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68726d]">Start / End</dt>
                      <dd className="mt-0.5 font-semibold text-[#10231d]">
                        {startDate} → {neverEnds ? "Never ends" : endDate}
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
                        {optionalLineItems.length > 0
                          ? `${optionalLineItems.length} item(s)`
                          : "None (optional)"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68726d]">Expected / Cycle</dt>
                      <dd className="mt-0.5 font-bold text-[#087f70]">
                        {formatNgn(
                          Number(
                            stripAmountCommas(expectedAmount) ||
                              demoLineItemsSubtotal ||
                              0,
                          ),
                        )}
                      </dd>
                    </div>
                  </dl>

                  {/* What happens next? Preview */}
                  <div className="rounded-xl border border-[#c8ece4] bg-[#f0faf8]/70 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[#087f70] shrink-0" />
                      <p className="font-bold text-[#10231d]">
                        What happens next?{" "}
                        <span className="font-normal text-[#52605b]">
                          Villeto manages the schedule and creates individual bills over time.
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {demoUpcomingCycles.map((cycle, index) => (
                        <div key={cycle.dateLabel} className="flex items-center gap-2">
                          <div className="flex items-center gap-2 rounded-xl border border-black/[0.07] bg-white px-3 py-1.5 shadow-2xs">
                            <FileText className="h-3.5 w-3.5 text-[#087f70]" />
                            <div>
                              <p className="text-[11px] font-bold text-[#10231d]">{cycle.label}</p>
                              <span className="inline-flex rounded-full bg-[#e7f6f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#087f70]">
                                Scheduled
                              </span>
                            </div>
                          </div>
                          {index < demoUpcomingCycles.length - 1 && (
                            <ArrowRight className="h-3.5 w-3.5 text-[#84908a]" />
                          )}
                        </div>
                      ))}
                      <span className="text-xs font-bold text-[#84908a] pl-1">&hellip;</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex items-center justify-between gap-2 px-6 py-4 border-t border-gray-100 bg-white shrink-0">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              {createStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setCreateStep((prev) => (prev - 1) as RecurringWizardStep)
                  }
                  className="rounded-xl text-xs gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </Button>
              )}
            </div>

            {createStep < 3 ? (
              <Button
                type="button"
                onClick={() =>
                  setCreateStep((prev) => (prev + 1) as RecurringWizardStep)
                }
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold gap-1.5"
              >
                Next: {createStep === 1 ? "Line Items" : "Payment & Review"}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleCreate}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Create Recurring Bill
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Inline Agreement Creation — returns directly to this Recurring Bill form */}
      <CreateAgreementWizardModal
        open={showInlineAgreementWizard}
        onOpenChange={(val) => {
          setShowInlineAgreementWizard(val);
          if (!val && !selectedAgreementId) setAgreementMode("none");
        }}
        defaultEntityId={activeLegalEntityId === "all" ? "le_ng" : activeLegalEntityId}
        actorName="Finance Admin"
        canAutoActivate
        onCreated={(createdAgr) => {
          applyAgreementToSchedule(createdAgr);
          toast.success(
            `${createdAgr.agreementCode} created and selected for this recurring bill`,
          );
        }}
      />
    </div>
  );
}
