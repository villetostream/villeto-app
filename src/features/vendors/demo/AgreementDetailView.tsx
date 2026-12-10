"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format, isValid, parse } from "date-fns";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileText,
  GitBranch,
  History,
  Landmark,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { StatusBadge } from "@/components/ui/status-badge";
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
import { useCardSubscriptionsDemoStore } from "@/features/cards/demo/useCardSubscriptionsDemoStore";
import { useVendorAgreementsDemoStore } from "./useVendorAgreementsDemoStore";
import type {
  AgreementAutomationMode,
  AgreementBillingOccurrence,
  AgreementPaymentMethod,
  AgreementPaymentTerms,
  AgreementStatus,
  AmendmentType,
  BillingOccurrenceStatus,
  CancellationStep,
  DemoVendorAgreement,
} from "./types";

function fmtMoney(amount: number | null, currency: "USD" | "NGN" | "GHS") {
  if (amount == null) return "—";
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function parseIso(iso: string): Date | undefined {
  const d = parse(iso, "yyyy-MM-dd", new Date());
  return isValid(d) ? d : undefined;
}

export function renderAgreementStatusBadge(status: AgreementStatus) {
  switch (status) {
    case "active":
      return <StatusBadge status="active" label="Active" />;
    case "pending_approval":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          Pending Approval
        </span>
      );
    case "approved":
    case "pending_activation":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
          {status === "approved" ? "Approved" : "Pending Activation"}
        </span>
      );
    case "renewal_review":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
          <CalendarClock className="w-3 h-3" />
          Renewal Review
        </span>
      );
    case "cancellation_pending":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
          <AlertTriangle className="w-3 h-3" />
          Cancellation Pending
        </span>
      );
    case "terminated":
    case "expired":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600 border border-gray-200 capitalize">
          {status}
        </span>
      );
    default:
      return <StatusBadge status="draft" label={status.replace("_", " ")} />;
  }
}

function renderOccurrenceBadge(status: BillingOccurrenceStatus) {
  const styles: Record<BillingOccurrenceStatus, string> = {
    scheduled: "bg-gray-100 text-gray-600 border-gray-200",
    awaiting_invoice: "bg-amber-50 text-amber-800 border-amber-200",
    draft_bill_created: "bg-blue-50 text-blue-700 border-blue-200",
    invoice_received: "bg-sky-50 text-sky-700 border-sky-200",
    matching_exception: "bg-red-50 text-red-700 border-red-200",
    matched: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bill_approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    payment_pending: "bg-indigo-50 text-indigo-700 border-indigo-200",
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    reconciled: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border capitalize ${styles[status]}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

const CANCELLATION_STEPS: Array<{ key: CancellationStep; label: string }> = [
  { key: "requested", label: "Cancellation Requested" },
  { key: "internal_approval", label: "Internal Approval" },
  { key: "notice_sent", label: "Notice Sent" },
  { key: "vendor_confirmed", label: "Vendor Confirmed" },
  { key: "final_reconciliation", label: "Final Invoice Reconciled" },
  { key: "terminated", label: "Terminated" },
];

export function AgreementDetailView({
  agreement,
  actorName,
  canApprove,
  onBack,
}: {
  agreement: DemoVendorAgreement;
  actorName: string;
  canApprove: boolean;
  onBack: () => void;
}) {
  const router = useRouter();
  const {
    approveAgreement,
    activateAgreement,
    recordAmendment,
    receiveAndMatchInvoice,
    toggleAutoRenew,
    advanceCancellationStep,
    completeRenewalReview,
    changePaymentArrangement,
    provisionDownstreamTracking,
  } = useVendorAgreementsDemoStore();
  const [dismissedSetupBanner, setDismissedSetupBanner] = useState(false);
  const instruments = useCardSubscriptionsDemoStore((s) => s.instruments);
  const eligibleCards = instruments.filter(
    (c) =>
      c.legalEntityId === agreement.legalEntityId &&
      c.kind !== "employee_card" &&
      c.status === "active",
  );

  const [activeTab, setActiveTab] = useState<
    "overview" | "commercial" | "billing" | "documents" | "activity"
  >("overview");

  // Amendment modal state
  const primaryItem = agreement.items[0];
  const [showAmendModal, setShowAmendModal] = useState(false);
  const [amendOccurrenceId, setAmendOccurrenceId] = useState<string | null>(null);
  const [amendType, setAmendType] = useState<AmendmentType>("quantity_change");
  const [amendQty, setAmendQty] = useState(String((primaryItem?.quantity ?? 1) + 5));
  const [amendPrice, setAmendPrice] = useState(String(primaryItem?.unitPrice ?? 0));
  const [amendDate, setAmendDate] = useState("2026-12-01");
  const [amendReason, setAmendReason] = useState(
    "Additional employee licences added mid-term",
  );
  const [amendEvidence, setAmendEvidence] = useState("updated-licence-order.pdf");

  // Receive / Match Invoice modal state
  const [matchTargetOcc, setMatchTargetOcc] =
    useState<AgreementBillingOccurrence | null>(null);
  const [invNum, setInvNum] = useState("INV-2026-1209");
  const [invQty, setInvQty] = useState(String(primaryItem?.quantity ?? 1));
  const [invPrice, setInvPrice] = useState(String(primaryItem?.unitPrice ?? 0));
  const [invTax, setInvTax] = useState("0");

  // Change Payment Arrangement modal state
  const [showPaymentSwitchModal, setShowPaymentSwitchModal] = useState(false);
  const [nextPayMethod, setNextPayMethod] = useState<AgreementPaymentMethod>(
    agreement.paymentMethod === "company_card" ? "bank_transfer" : "company_card",
  );
  const [nextPayTerms, setNextPayTerms] = useState<AgreementPaymentTerms>(
    agreement.paymentMethod === "company_card" ? "net_30" : "due_immediately",
  );
  const [nextAutoMode, setNextAutoMode] = useState<AgreementAutomationMode>(
    agreement.paymentMethod === "company_card"
      ? "draft_bill_generation"
      : "expected_invoice",
  );
  const [nextPayEffective, setNextPayEffective] = useState("2027-01-01");
  const [nextPayCardId, setNextPayCardId] = useState(eligibleCards[0]?.id ?? "");
  const [nextPayReason, setNextPayReason] = useState(
    agreement.paymentMethod === "company_card"
      ? "Moving from corporate card autopay to Net 30 supplier invoice billing"
      : "Moving from bank transfer invoices to dedicated company card autopay",
  );

  const currentCancelIdx = CANCELLATION_STEPS.findIndex(
    (s) => s.key === agreement.cancellationStep,
  );

  return (
    <div className="space-y-5 min-w-0">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Agreements
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {agreement.paymentMethod === "company_card" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/cards/demo/subscriptions")}
              className="h-9 rounded-xl border-gray-200 text-xs font-semibold"
            >
              <CreditCard className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
              Open in Cards → Subscriptions
              <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/bill-pay/demo?tab=recurring")}
              className="h-9 rounded-xl border-gray-200 text-xs font-semibold"
            >
              <Landmark className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
              Open in Bill Pay → Recurring Bills
              <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          )}

          {agreement.status === "pending_approval" && canApprove && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                approveAgreement(agreement.id, actorName);
                toast.success(
                  `Approved ${agreement.agreementCode} (${fmtMoney(
                    agreement.totalCommittedExposure,
                    agreement.currency,
                  )} total commitment)`,
                );
              }}
              className="h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
              Approve Commitment ({fmtMoney(agreement.totalCommittedExposure, agreement.currency)})
            </Button>
          )}

          {(agreement.status === "approved" ||
            agreement.status === "pending_activation") &&
            canApprove && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const res = activateAgreement(agreement.id, actorName);
                  toast.success(res.message);
                }}
                className="h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                Activate &amp; Generate Schedule
              </Button>
            )}

          {(agreement.status === "active" || agreement.status === "renewal_review") &&
            canApprove && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAmendOccurrenceId(null);
                    setAmendQty(String((primaryItem?.quantity ?? 1) + 5));
                    setAmendPrice(String(primaryItem?.unitPrice ?? 0));
                    setShowAmendModal(true);
                  }}
                  className="h-9 rounded-xl border-gray-200 text-xs font-semibold"
                >
                  <GitBranch className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
                  Record Amendment
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const res = toggleAutoRenew(agreement.id, actorName);
                    toast.info(res.message);
                  }}
                  className="h-9 rounded-xl border-amber-200 text-amber-800 hover:bg-amber-50 text-xs font-semibold"
                >
                  {agreement.autoRenew ? "Turn Off Auto-Renew" : "Re-Enable Auto-Renew"}
                </Button>
              </>
            )}
        </div>
      </div>

      {/* Header Summary Card */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-gray-100 text-[11px] font-mono font-semibold text-gray-700">
                {agreement.agreementCode}
              </span>
              <h2 className="text-xl font-bold text-[#10231d]">
                {agreement.agreementName}
              </h2>
              {renderAgreementStatusBadge(agreement.status)}
            </div>
            <p className="text-xs text-[#68726d]">
              Invoicing Vendor: <strong>{agreement.invoicingVendorName}</strong>
              {agreement.serviceProviderName !== agreement.invoicingVendorName && (
                <>
                  {" "}
                  · Underlying Service: <strong>{agreement.serviceProviderName}</strong>
                </>
              )}{" "}
              · Ref <span className="font-mono">{agreement.externalReference}</span>
            </p>
            {agreement.costSharingNote && (
              <p className="text-[11px] text-[#087f70] font-medium">
                {agreement.costSharingNote}
              </p>
            )}
          </div>

          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              {agreement.commitmentTermMonths}-Month Commitment Exposure
            </p>
            <p className="text-2xl font-extrabold text-[#087f70]">
              {fmtMoney(agreement.totalCommittedExposure, agreement.currency)}
            </p>
            <p className="text-[11px] text-[#68726d] mt-0.5">
              Billed <strong>{agreement.billingFrequency}</strong> (
              {fmtMoney(agreement.expectedPeriodAmount, agreement.currency)} /{" "}
              {agreement.billingFrequency.replace("ly", "")}) ·{" "}
              {agreement.billingTiming.replace("_", " ")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-gray-100 text-xs">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Commitment vs. Billing
            </p>
            <p className="mt-1 font-semibold text-[#10231d]">
              {agreement.commitmentTermMonths} months · Billed {agreement.billingFrequency}
            </p>
            <p className="text-[11px] text-gray-500">
              {agreement.startDate} → {agreement.endDate || "Open-ended"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Payment Execution
            </p>
            <p className="mt-1 font-semibold text-[#10231d]">
              {agreement.paymentMethod === "company_card"
                ? "Company Card Autopay"
                : `Bank Transfer (${agreement.paymentTerms.replace("_", " ").toUpperCase()})`}
            </p>
            <p className="text-[11px] text-gray-500">{agreement.paymentSourceLabel}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Renewal &amp; Notice Deadline
            </p>
            <p className="mt-1 font-semibold text-[#10231d]">
              Cancel by {agreement.cancellationNoticeDeadline || "—"}
            </p>
            <p className="text-[11px] text-gray-500">
              {agreement.autoRenew
                ? `Auto-renews ${agreement.renewalDate} (${agreement.cancellationNoticeDays}d notice)`
                : `Non-renewing · Active until ${agreement.endDate}`}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Owner &amp; Originating PO
            </p>
            <p className="mt-1 font-semibold text-[#10231d]">{agreement.ownerName}</p>
            <p className="text-[11px] text-gray-500">
              {agreement.department}
              {agreement.poReference ? ` · ${agreement.poReference}` : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Post-Activation Optional Downstream Setup Banner (Section 4) */}
      {agreement.status === "active" &&
        !agreement.linkedCardSubscriptionId &&
        !agreement.linkedRecurringScheduleId &&
        !dismissedSetupBanner && (
          <div className="p-4 rounded-2xl bg-[#f0faf8] border border-[#087f70]/25 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-[#10231d]">
                Agreement Activated — Set up downstream financial tracking? (Optional)
              </p>
              <p className="text-[11px] text-[#52605a]">
                This agreement can exist independently, or you can link it to Card
                Subscriptions or Recurring Bills now.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const res = provisionDownstreamTracking(
                    agreement.id,
                    "card_subscription",
                    actorName,
                  );
                  toast.success(res.message);
                }}
                className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
              >
                <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                Track Card Subscription
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const res = provisionDownstreamTracking(
                    agreement.id,
                    "recurring_bill",
                    actorName,
                  );
                  toast.success(res.message);
                }}
                className="h-8 rounded-xl bg-white border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold"
              >
                <Landmark className="w-3.5 h-3.5 mr-1.5" />
                Set Up Recurring Bills
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDismissedSetupBanner(true);
                  toast.info("Agreement kept independent — you can link tracking anytime.");
                }}
                className="h-8 rounded-xl text-gray-500 text-xs"
              >
                Set Up Later
              </Button>
            </div>
          </div>
        )}

      {/* Renewal Review Banner */}
      {agreement.status === "renewal_review" && canApprove && (
        <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-purple-950">
            <CalendarClock className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Renewal Review Required Before {agreement.cancellationNoticeDeadline}</p>
              <p className="text-[11px] mt-0.5">
                Turning off auto-renew keeps the subscription active until{" "}
                <strong>{agreement.endDate}</strong> without immediate cancellation.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const res = completeRenewalReview(
                  agreement.id,
                  "renew_unchanged",
                  actorName,
                );
                toast.success(res.message);
              }}
              className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Renew Unchanged
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const res = completeRenewalReview(
                  agreement.id,
                  "turn_off_autorenew",
                  actorName,
                );
                toast.info(res.message);
              }}
              className="h-8 rounded-xl bg-white border-purple-300 text-purple-900 text-xs font-semibold"
            >
              Turn Off Auto-Renew
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const res = advanceCancellationStep(agreement.id, actorName);
                toast.warning(res.message);
              }}
              className="h-8 rounded-xl bg-white border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
            >
              Start Cancellation
            </Button>
          </div>
        </div>
      )}

      {/* Multi-Step Cancellation Progress Banner */}
      {agreement.cancellationStep !== "none" && (
        <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-red-900">
              <XCircle className="w-4 h-4 text-red-600" />
              <span className="font-bold">
                Formal Cancellation Lifecycle (Not terminated until vendor confirms &amp; final invoice clears)
              </span>
            </div>
            {agreement.cancellationStep !== "terminated" && canApprove && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const res = advanceCancellationStep(agreement.id, actorName);
                  toast.info(res.message);
                }}
                className="h-8 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Advance Cancellation Step &rarr;
              </Button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            {CANCELLATION_STEPS.map((st, idx) => {
              const done = idx <= currentCancelIdx;
              return (
                <div
                  key={st.key}
                  className={`p-2 rounded-xl border text-[10px] font-semibold ${
                    done
                      ? "bg-white border-red-300 text-red-800"
                      : "bg-white/50 border-red-100 text-gray-400"
                  }`}
                >
                  {idx + 1}. {st.label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5-Tab Bar matching Section 7 */}
      <div className="inline-flex flex-wrap p-1 bg-[#edeef0] rounded-xl gap-1">
        {[
          { key: "overview", label: "Overview" },
          {
            key: "commercial",
            label: `Commercial Terms & Amendments (${agreement.amendments.length})`,
          },
          {
            key: "billing",
            label: `Billing Schedule (${agreement.occurrences.length})`,
          },
          { key: "documents", label: `Documents (${agreement.documents.length})` },
          { key: "activity", label: `Activity (${agreement.activities.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() =>
              setActiveTab(
                tab.key as
                  | "overview"
                  | "commercial"
                  | "billing"
                  | "documents"
                  | "activity",
              )
            }
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === tab.key
                ? "bg-white text-[#10231d] shadow-xs"
                : "text-gray-500 hover:text-gray-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#10231d]">
              Commercial &amp; Accounting Policy
            </h3>
            <div className="divide-y divide-gray-100">
              {[
                ["GL Account (Default)", agreement.glAccount],
                ["Tax Configuration", agreement.taxConfiguration],
                [
                  "Occurrence Automation",
                  agreement.automationMode === "draft_bill_generation"
                    ? "Generate Draft Bill (verification still required)"
                    : "Create Expected Invoice Record (wait for supplier PDF)",
                ],
                [
                  "Variance Tolerance",
                  `±${agreement.varianceTolerancePercent}% (${
                    agreement.variableChargesEnabled ? "Variable allowed" : "Fixed unit terms"
                  })`,
                ],
                ["Early Termination Terms", agreement.earlyTerminationPenalty],
              ].map(([k, v]) => (
                <div key={k} className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#68726d]">{k}</span>
                  <span className="font-semibold text-[#10231d] text-right">{v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#10231d]">
              Renewal &amp; Cancellation Controls
            </h3>
            <div className="divide-y divide-gray-100">
              {[
                ["Renewal Date", agreement.renewalDate || "—"],
                ["Cancellation Notice Period", `${agreement.cancellationNoticeDays} days`],
                ["Notice Deadline", agreement.cancellationNoticeDeadline || "—"],
                [
                  "Reminder Schedule",
                  `${agreement.reminderScheduleDays.join(", ")} days before deadline`,
                ],
                [
                  "Payment Responsibility",
                  agreement.paymentResponsibility === "vendor_autopay"
                    ? "Vendor-controlled card autopay → reconciles in Card Transactions"
                    : "Villeto-managed invoice payment → approves & pays in Bill Pay",
                ],
              ].map(([k, v]) => (
                <div key={k} className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#68726d]">{k}</span>
                  <span className="font-semibold text-[#10231d] text-right">{v}</span>
                </div>
              ))}
            </div>

            {agreement.cancellationStep === "none" &&
              agreement.status !== "terminated" &&
              canApprove && (
                <div className="pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = advanceCancellationStep(agreement.id, actorName);
                      toast.warning(res.message);
                    }}
                    className="h-8 rounded-xl border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                  >
                    Initiate Formal Cancellation Workflow
                  </Button>
                </div>
              )}
          </div>
          </div>

          {/* Payment Arrangements History (Independent of Agreement Identity) */}
          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#10231d]">
                  Payment Arrangements ({agreement.paymentArrangements.length})
                </h3>
                <p className="text-xs text-[#68726d]">
                  An agreement can switch between Card-Funded Autopay and Invoice-Led Bill
                  Pay mid-term without recreating the commercial contract or rewriting
                  historical periods.
                </p>
              </div>
              {canApprove && agreement.status !== "terminated" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const targetMethod: AgreementPaymentMethod =
                      agreement.paymentMethod === "company_card"
                        ? "bank_transfer"
                        : "company_card";
                    setNextPayMethod(targetMethod);
                    setNextPayTerms(
                      targetMethod === "bank_transfer" ? "net_30" : "due_immediately",
                    );
                    setNextAutoMode(
                      targetMethod === "bank_transfer"
                        ? "draft_bill_generation"
                        : "expected_invoice",
                    );
                    setShowPaymentSwitchModal(true);
                  }}
                  className="h-8 rounded-xl border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" />
                  Change Payment Arrangement
                </Button>
              )}
            </div>

            <div className="space-y-2">
              {agreement.paymentArrangements.map((arr) => (
                <div
                  key={arr.id}
                  className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                    arr.status === "active"
                      ? "border-[#087f70]/30 bg-[#f7fbfa]"
                      : "border-gray-200 bg-gray-50/60"
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-white border border-gray-200 font-mono text-[10px] font-bold text-gray-700">
                        {arr.arrangementCode}
                      </span>
                      <span className="font-semibold text-[#10231d]">
                        {arr.obligationFlow === "card_funded_charge"
                          ? "Card-Funded Charge (Cards → Subscriptions / Card Transactions)"
                          : `Invoice-Led Payable (Bill Pay → Recurring Bills · ${arr.paymentTerms
                              .replace("_", " ")
                              .toUpperCase()})`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          arr.status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-gray-200 text-gray-600"
                        }`}
                      >
                        {arr.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#68726d]">
                      Source: <strong>{arr.paymentSourceLabel}</strong> · Effective{" "}
                      <strong>{arr.effectiveFrom}</strong> →{" "}
                      <strong>{arr.effectiveTo || "Ongoing"}</strong>
                    </p>
                    {arr.reason && (
                      <p className="text-[10px] text-gray-500">{arr.reason}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COMMERCIAL TERMS & VERSIONED AMENDMENTS */}
      {activeTab === "commercial" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#10231d]">
                Contracted Line Items ({agreement.items.length})
              </h3>
              {canApprove && agreement.status !== "terminated" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setAmendOccurrenceId(null);
                    setShowAmendModal(true);
                  }}
                  className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  <GitBranch className="w-3.5 h-3.5 mr-1.5" />
                  New Amendment
                </Button>
              )}
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase text-gray-400">
                    <th className="py-2.5 px-3">Product &amp; SKU</th>
                    <th className="py-2.5 px-3">Pricing Model</th>
                    <th className="py-2.5 px-3">Contracted Qty</th>
                    <th className="py-2.5 px-3">Agreed Unit Rate</th>
                    <th className="py-2.5 px-3 text-right">Expected / Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {agreement.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#10231d]">{it.productName}</p>
                        <p className="text-[10px] font-mono text-gray-400">{it.productSku}</p>
                      </td>
                      <td className="py-3 px-3 capitalize">
                        {it.pricingModel.replace("_", " ")}
                      </td>
                      <td className="py-3 px-3 font-semibold">
                        {it.quantity} {it.unitLabel}
                      </td>
                      <td className="py-3 px-3">
                        {fmtMoney(it.unitPrice, agreement.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-[#10231d]">
                        {fmtMoney(it.expectedPeriodAmount, agreement.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#10231d]">
                Versioned Agreement Amendments ({agreement.amendments.length})
              </h3>
              <p className="text-xs text-[#68726d]">
                Mid-term seat, price, or plan changes are recorded with effective dates
                instead of overwriting historical commitments.
              </p>
            </div>
            {agreement.amendments.length === 0 ? (
              <p className="text-xs text-gray-400 py-4">
                No amendments recorded yet. Original contracted terms remain in effect.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {agreement.amendments.map((amd) => (
                  <div
                    key={amd.id}
                    className="p-4 rounded-xl border border-gray-200/80 bg-[#fbfcfb] flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-[#f0faf8] text-[#087f70] font-mono text-[10px] font-bold">
                          {amd.amendmentCode}
                        </span>
                        <span className="font-semibold text-[#10231d] capitalize">
                          {amd.amendmentType.replace("_", " ")} · Effective{" "}
                          {amd.effectiveDate}
                        </span>
                      </div>
                      <p className="text-gray-700">
                        {amd.previousQuantity} → <strong>{amd.newQuantity}</strong>{" "}
                        {primaryItem?.unitLabel || "units"} ·{" "}
                        {fmtMoney(amd.previousPeriodAmount, agreement.currency)} →{" "}
                        <strong>
                          {fmtMoney(amd.newPeriodAmount, agreement.currency)}
                        </strong>
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        Reason: {amd.reason} · Evidence:{" "}
                        <span className="font-mono">{amd.supportingEvidence}</span> ·
                        Approved by {amd.approvedBy}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px]">
                      {amd.financialImpactLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BILLING SCHEDULE & 9-POINT INVOICE MATCHING */}
      {activeTab === "billing" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-4 min-w-0 overflow-hidden">
          <div>
            <h3 className="text-sm font-semibold text-[#10231d]">
              Expected Billing Occurrences &amp; Invoice Matching
            </h3>
            <p className="text-xs text-[#68726d]">
              Each period is tracked independently from the agreement status. Invoices are
              checked for vendor, duplicate number, period, quantity, unit price, and
              variance tolerance.
            </p>
          </div>

          {agreement.occurrences.length === 0 ? (
            <p className="text-xs text-gray-400 py-8 text-center">
              Activate this agreement to generate calendar-aligned billing occurrences.
            </p>
          ) : (
            <div className="space-y-3">
              {agreement.occurrences.map((occ) => (
                <div
                  key={occ.id}
                  className={`p-4 rounded-xl border text-xs space-y-2.5 ${
                    occ.status === "matching_exception"
                      ? "border-red-200 bg-red-50/40"
                      : "border-gray-200/80 bg-[#fbfcfb]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#10231d]">
                          {occ.periodLabel}
                        </span>
                        <span className="text-[11px] text-[#68726d]">
                          Service: {occ.servicePeriod}
                        </span>
                        {renderOccurrenceBadge(occ.status)}
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Expected invoice: {occ.expectedInvoiceDate} · Due: {occ.dueDate}
                        {occ.invoiceNumber && (
                          <>
                            {" "}
                            · Invoice{" "}
                            <span className="font-mono font-semibold text-gray-700">
                              {occ.invoiceNumber}
                            </span>
                          </>
                        )}
                      </p>
                      {occ.settlementReference && (
                        <p className="text-[11px] text-[#087f70] font-medium">
                          {occ.settlementReference}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-[10px] text-gray-400">
                          Expected: {fmtMoney(occ.expectedAmount, occ.currency)}
                        </p>
                        <p className="font-bold text-sm text-[#10231d]">
                          {occ.actualBilledAmount != null
                            ? `Billed: ${fmtMoney(occ.actualBilledAmount, occ.currency)}`
                            : "Awaiting actual invoice"}
                        </p>
                      </div>

                      {(occ.status === "awaiting_invoice" ||
                        occ.status === "draft_bill_created" ||
                        occ.status === "scheduled") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setMatchTargetOcc(occ);
                            setInvNum(`INV-${occ.expectedInvoiceDate.replace(/-/g, "")}`);
                            setInvQty(String(primaryItem?.quantity ?? 1));
                            setInvPrice(String(primaryItem?.unitPrice ?? 0));
                            setInvTax("0");
                          }}
                          className="h-8 rounded-xl border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold"
                        >
                          <FileCheck2 className="w-3.5 h-3.5 mr-1" />
                          Receive &amp; Match Invoice
                        </Button>
                      )}
                    </div>
                  </div>

                  {occ.matchCheck && occ.status === "matching_exception" && (
                    <div className="p-3 rounded-xl bg-white border border-red-200 space-y-2">
                      <div className="flex items-start gap-2 text-red-800">
                        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div className="space-y-1 flex-1">
                          <p className="font-semibold">
                            Invoice Matching Exception — Agreement NOT silently overwritten
                          </p>
                          <p className="text-[11px]">{occ.matchCheck.exceptionSummary}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!occ.matchCheck.quantityMatched && canApprove && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setAmendOccurrenceId(occ.id);
                              setAmendType("quantity_change");
                              setAmendQty(String(occ.matchCheck?.billedQuantity ?? 35));
                              setAmendPrice(String(occ.matchCheck?.billedUnitPrice ?? 12.5));
                              setAmendDate(occ.expectedInvoiceDate);
                              setAmendReason(
                                `Approved mid-term expansion matched to invoice ${occ.invoiceNumber}`,
                              );
                              setShowAmendModal(true);
                            }}
                            className="h-7.5 rounded-lg bg-[#087f70] hover:bg-[#076a5e] text-white text-[11px] font-semibold"
                          >
                            Record Approved Amendment ({occ.matchCheck.expectedQuantity} →{" "}
                            {occ.matchCheck.billedQuantity}) &amp; Reconcile
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toast.info(
                              `Dispute notice logged for ${occ.invoiceNumber} — agreement remains at ${occ.matchCheck?.expectedQuantity} ${primaryItem?.unitLabel}`,
                            )
                          }
                          className="h-7.5 rounded-lg border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-semibold"
                        >
                          Dispute Overcharge with Vendor
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DOCUMENTS */}
      {activeTab === "documents" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[#10231d]">
            Contracts, Order Forms &amp; Supporting Evidence ({agreement.documents.length})
          </h3>
          {agreement.documents.map((d) => (
            <div
              key={d.id}
              className="p-3.5 rounded-xl border border-gray-200/80 bg-[#fbfcfb] flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-[#087f70]" />
                <div>
                  <p className="font-semibold text-[#10231d]">{d.title}</p>
                  <p className="text-[11px] text-gray-500">
                    <span className="font-mono">{d.filename}</span> · Uploaded by{" "}
                    {d.uploadedBy} ({d.uploadedAt})
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-gray-100 text-[10px] font-semibold uppercase text-gray-600">
                {d.docType.replace("_", " ")}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: ACTIVITY */}
      {activeTab === "activity" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[#10231d] flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#087f70]" />
            Agreement Audit Trail ({agreement.activities.length})
          </h3>
          <div className="divide-y divide-gray-100">
            {agreement.activities.map((a) => (
              <div key={a.id} className="py-3 flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#10231d]">{a.action}</p>
                  <p className="text-[11px] text-[#68726d] mt-0.5">{a.detail}</p>
                </div>
                <div className="text-right text-[11px] text-gray-400">
                  <p className="font-medium text-gray-700">{a.actor}</p>
                  <p>{a.timestamp}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CHANGE PAYMENT ARRANGEMENT MODAL */}
      <Dialog
        open={showPaymentSwitchModal}
        onOpenChange={setShowPaymentSwitchModal}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Change Payment Arrangement — {agreement.agreementCode}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Preserves the same commercial agreement and past reconciled cycles while
              routing future billing periods to the new settlement workflow.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setNextPayMethod("company_card");
                  setNextPayTerms("due_immediately");
                  setNextAutoMode("expected_invoice");
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  nextPayMethod === "company_card"
                    ? "border-[#087f70] bg-[#f0faf8]"
                    : "border-gray-200 bg-white"
                }`}
              >
                <p className="font-bold text-[#10231d]">Card-Funded Autopay</p>
                <p className="text-[10px] text-[#68726d] mt-0.5">
                  Reconciles in Card Transactions; never enters Bill Pay payouts.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNextPayMethod("bank_transfer");
                  setNextPayTerms("net_30");
                  setNextAutoMode("draft_bill_generation");
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  nextPayMethod === "bank_transfer"
                    ? "border-[#087f70] bg-[#f0faf8]"
                    : "border-gray-200 bg-white"
                }`}
              >
                <p className="font-bold text-[#10231d]">Invoice-Led Bill Pay</p>
                <p className="text-[10px] text-[#68726d] mt-0.5">
                  Routes future periods to Bill Pay approval &amp; bank transfer.
                </p>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Effective Date *</label>
                <DatePicker
                  date={parseIso(nextPayEffective)}
                  setDate={(d) => {
                    if (d && isValid(d)) setNextPayEffective(format(d, "yyyy-MM-dd"));
                  }}
                  className="h-9 rounded-xl border-gray-200 bg-white text-xs font-normal shadow-none"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Payment Terms</label>
                <Select
                  value={nextPayTerms}
                  onValueChange={(v) => setNextPayTerms(v as AgreementPaymentTerms)}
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

            {nextPayMethod === "company_card" && (
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Company Card</label>
                <Select value={nextPayCardId} onValueChange={setNextPayCardId}>
                  <SelectTrigger className="h-9 rounded-xl text-xs">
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
              </div>
            )}

            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Reason for Transition *</label>
              <input
                type="text"
                value={nextPayReason}
                onChange={(e) => setNextPayReason(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowPaymentSwitchModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                const cardObj = eligibleCards.find((c) => c.id === nextPayCardId);
                const sourceLabel =
                  nextPayMethod === "company_card"
                    ? cardObj
                      ? `${cardObj.alias} · •••• ${cardObj.last4}`
                      : "Dedicated Villeto Virtual Card"
                    : "Corporate Bank Account (Bill Pay AP)";
                const res = changePaymentArrangement({
                  agreementId: agreement.id,
                  effectiveFrom: nextPayEffective,
                  paymentMethod: nextPayMethod,
                  paymentTerms: nextPayTerms,
                  automationMode: nextAutoMode,
                  linkedCardInstrumentId:
                    nextPayMethod === "company_card" ? nextPayCardId || null : null,
                  paymentSourceLabel: sourceLabel,
                  reason: nextPayReason.trim() || "Updated payment arrangement",
                  actorName,
                });
                toast.success(res.message);
                setShowPaymentSwitchModal(false);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Save Payment Arrangement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RECORD AMENDMENT MODAL */}
      <Dialog open={showAmendModal} onOpenChange={setShowAmendModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Record Agreement Amendment
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Creates a versioned amendment with effective date and audit trail. Previous
              paid invoices remain unchanged.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Amendment Type</label>
                <Select
                  value={amendType}
                  onValueChange={(v) => setAmendType(v as AmendmentType)}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="quantity_change">Quantity Change</SelectItem>
                    <SelectItem value="price_change">Unit Price Change</SelectItem>
                    <SelectItem value="plan_upgrade">Plan Upgrade</SelectItem>
                    <SelectItem value="term_extension">Term Extension</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Effective Date</label>
                <DatePicker
                  date={parseIso(amendDate)}
                  setDate={(d) => {
                    if (d && isValid(d)) setAmendDate(format(d, "yyyy-MM-dd"));
                  }}
                  className="h-9 rounded-xl border-gray-200 bg-white text-xs font-normal shadow-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  New Quantity ({primaryItem?.unitLabel || "units"})
                </label>
                <input
                  type="number"
                  min={1}
                  value={amendQty}
                  onChange={(e) => setAmendQty(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  New Unit Price ({agreement.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={amendPrice}
                  onChange={(e) => setAmendPrice(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Reason *</label>
              <input
                type="text"
                value={amendReason}
                onChange={(e) => setAmendReason(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Supporting Order File</label>
              <input
                type="text"
                value={amendEvidence}
                onChange={(e) => setAmendEvidence(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAmendModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                const res = recordAmendment({
                  agreementId: agreement.id,
                  amendmentType: amendType,
                  newQuantity: Math.max(1, Number(amendQty) || 1),
                  newUnitPrice: Math.max(0, Number(amendPrice) || 0),
                  effectiveDate: amendDate,
                  reason: amendReason.trim() || "Mid-term commercial update",
                  supportingEvidence: amendEvidence.trim(),
                  actorName,
                  resolveOccurrenceId: amendOccurrenceId,
                });
                toast.success(res.message);
                setShowAmendModal(false);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Approve &amp; Save Amendment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RECEIVE & MATCH INVOICE MODAL */}
      <Dialog
        open={Boolean(matchTargetOcc)}
        onOpenChange={(v) => !v && setMatchTargetOcc(null)}
      >
        <DialogContent className="max-w-md rounded-2xl">
          {matchTargetOcc && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  Receive &amp; Verify Supplier Invoice — {matchTargetOcc.periodLabel}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d]">
                  Verifies supplier invoice against contracted quantity (
                  {primaryItem?.quantity} {primaryItem?.unitLabel}) and unit rate (
                  {fmtMoney(primaryItem?.unitPrice ?? 0, agreement.currency)}). Try
                  entering a different quantity to see exception handling.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-1 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Invoice Number *</label>
                  <input
                    type="text"
                    value={invNum}
                    onChange={(e) => setInvNum(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Billed Qty</label>
                    <input
                      type="number"
                      value={invQty}
                      onChange={(e) => setInvQty(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Billed Rate</label>
                    <input
                      type="number"
                      step="0.01"
                      value={invPrice}
                      onChange={(e) => setInvPrice(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Tax Lines</label>
                    <input
                      type="number"
                      step="0.01"
                      value={invTax}
                      onChange={(e) => setInvTax(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMatchTargetOcc(null)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const res = receiveAndMatchInvoice({
                      agreementId: agreement.id,
                      occurrenceId: matchTargetOcc.id,
                      invoiceNumber: invNum,
                      billedQuantity: Number(invQty) || 0,
                      billedUnitPrice: Number(invPrice) || 0,
                      taxAmount: Number(invTax) || 0,
                      actorName,
                    });
                    if (res.matched) toast.success(res.message);
                    else toast.warning(res.message);
                    setMatchTargetOcc(null);
                  }}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  Run 9-Point Match Check
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
