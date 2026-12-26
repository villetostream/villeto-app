"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { isAxiosError } from "axios";
import { toast } from "sonner";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Repeat,
} from "lucide-react";
import {
  useEntityWorkspaceStore,
  workspaceQueryKey,
} from "@/features/entity-workspace/store";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { formatDate, formatIsoDate, parseIsoDate } from "./format";
import {
  useRecurringReview,
  useResolveRecurringReview,
  useVerifyRecurringEvidence,
} from "./queries";
import {
  hasActiveInternalBillHold,
  reasonLabel,
  validateRecurringEvidence,
} from "./review-copy";
import type { ReviewDetail } from "./types";

export function InvoiceRecurringReview({
  invoiceId,
  invoiceStatus,
  initiallyOpen = false,
}: {
  invoiceId: string;
  invoiceStatus?: string;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const query = useRecurringReview(invoiceId, open);
  const permissions = useAuthorizationPolicies().billPay;
  const client = useQueryClient();
  const generation = useEntityWorkspaceStore((s) => s.generation);
  const status = query.data?.status;
  const version = query.data?.version;

  useEffect(() => {
    if (status && status !== "pending") {
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "recurring-reviews", "list"]),
      });
    }
  }, [client, generation, invoiceId, status, version]);

  const notAssessed =
    isAxiosError(query.error) && query.error.response?.status === 404;
  const blocked =
    query.data?.status === "linked" ||
    !["draft", "submitted", "under_review"].includes(
      query.data?.invoice.status || invoiceStatus || "",
    );

  return (
    <section className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Repeat className="h-4 w-4 text-[#087f70]" />
          <h2 className="text-sm font-bold text-[#10231d]">
            Recurring association
          </h2>
          {query.data && <StatusBadge status={query.data.status} />}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(!open)}
          className="h-8.5 gap-1.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#10231d]"
        >
          {open ? "Hide matching evidence" : "Review matching evidence"}
          {open ? (
            <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
          )}
        </Button>
      </div>

      <p className="text-xs text-[#68726d]">
        This invoice remains in Standard Bills. A recurring association records
        which expected cycle it satisfies; bill approval and payment remain
        separate.
      </p>

      {open && (
        <div className="space-y-4 border-t border-gray-100 pt-4">
          {query.isPending ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-[#68726d]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#087f70]" />{" "}
              Loading evidence…
            </p>
          ) : query.isError && !notAssessed ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              {getApiErrorMessage(
                query.error,
                "Could not load matching evidence.",
              )}{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => void query.refetch()}
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {query.data ? (
                <ReviewEvidence value={query.data} />
              ) : (
                <p className="text-xs text-[#68726d]">
                  No recurring matching review has been recorded for this
                  invoice.
                </p>
              )}
              {permissions.canReviewInvoice && !blocked && (
                <EvidenceForm
                  key={`${invoiceId}-${query.data?.invoice.referenceVerifiedAt || ""}`}
                  invoiceId={invoiceId}
                  value={query.data}
                />
              )}
              {permissions.canReviewInvoice &&
                query.data &&
                query.data.status !== "linked" && (
                  <ResolutionForm value={query.data} />
                )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function ReviewEvidence({ value }: { value: ReviewDetail }) {
  const activeInternalBill = value.internalBills?.some((bill) =>
    ["draft", "pending_approval", "approved"].includes(bill.status),
  );

  return (
    <div className="space-y-3 text-xs">
      <div className="grid gap-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
            Invoice
          </p>
          <p className="mt-1 font-bold text-[#10231d]">
            {value.invoice.invoiceNumber}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
            Billing reference
          </p>
          <p className="mt-1 font-semibold text-[#10231d]">
            {value.invoice.billingReference || "Not provided"}
          </p>
          <p className="text-[11px] text-[#68726d]">
            {value.invoice.referenceVerifiedAt
              ? "Verified by Finance"
              : "Not verified"}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
            Service period
          </p>
          <p className="mt-1 font-semibold text-[#10231d]">
            {value.invoice.servicePeriodStart
              ? formatDate(value.invoice.servicePeriodStart)
              : "Missing"}{" "}
            –{" "}
            {value.invoice.servicePeriodEnd
              ? formatDate(value.invoice.servicePeriodEnd)
              : "Missing"}
          </p>
        </div>
      </div>

      {value.reasonCodes.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-[#52605b]">
          {value.reasonCodes.map((code) => (
            <li key={code}>{reasonLabel(code)}</li>
          ))}
        </ul>
      )}

      {value.internalBills?.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950">
          <p className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            {activeInternalBill
              ? "Internal bill correction required"
              : "Internal bill disposition recorded"}
          </p>
          <p className="leading-relaxed text-amber-900">
            {activeInternalBill
              ? "Finance must resolve the existing bill before this supplier invoice can proceed. An approved bill requires AP reversal and obligation voiding; payment activity stays on manual hold."
              : "The internal bill is no longer active. Continue the supplier invoice through Standard Bills after Finance review."}
          </p>
          <div className="space-y-1.5 pt-1">
            {value.internalBills.map((bill) => (
              <Link
                key={bill.internalBillId}
                prefetch={false}
                href={`/bill-pay/internal-bills/${bill.internalBillId}`}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-300/70 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-50"
              >
                <span>Open internal bill {bill.internalBillId.slice(0, 8)}</span>
                <StatusBadge status={bill.status} />
                <ExternalLink className="h-3 w-3" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {value.status === "pending" && (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#f0faf8] px-3 py-2 font-medium text-[#087f70]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Evaluation queued. This detail refreshes while processing.
        </p>
      )}

      {value.resolutionNote && (
        <p className="rounded-lg bg-gray-50 px-3 py-2 text-[#52605b]">
          <strong className="text-[#10231d]">Finance note:</strong>{" "}
          {value.resolutionNote}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Link
          prefetch={false}
          className="inline-flex items-center gap-1 font-semibold text-[#087f70] hover:underline"
          href={`/bill-pay/${value.vendorInvoiceId}`}
        >
          Open invoice in Standard Bills
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        {value.status === "needs_review" &&
          value.candidateOccurrenceIds.length > 0 && (
            <p className="text-[#68726d]">
              Review the proposed cycle in{" "}
              <Link
                prefetch={false}
                className="font-semibold text-[#087f70] underline"
                href="/bill-pay"
              >
                Bill Pay
              </Link>{" "}
              before manually confirming an exception.
            </p>
          )}
      </div>
    </div>
  );
}

function EvidenceForm({
  invoiceId,
  value,
}: {
  invoiceId: string;
  value?: ReviewDetail;
}) {
  const [reference, setReference] = useState(
    value?.invoice.billingReference || "",
  );
  const [start, setStart] = useState(value?.invoice.servicePeriodStart || "");
  const [end, setEnd] = useState(value?.invoice.servicePeriodEnd || "");
  const [note, setNote] = useState("");
  const mutation = useVerifyRecurringEvidence();

  const parsedStart = parseIsoDate(start);
  const parsedEnd = parseIsoDate(end);

  return (
    <form
      className="space-y-4 border-t border-gray-100 pt-4 text-xs"
      onSubmit={async (e) => {
        e.preventDefault();
        const error = validateRecurringEvidence(reference, start, end, note);
        if (error) return toast.error(error);
        try {
          await mutation.mutateAsync({
            invoiceId,
            billingReference: reference.trim(),
            servicePeriodStart: start,
            servicePeriodEnd: end,
            verificationNote: note.trim(),
          });
          toast.success("Evidence verified; matching evaluation queued.");
          setNote("");
        } catch (err) {
          toast.error(getApiErrorMessage(err, "Could not verify evidence."));
        }
      }}
    >
      <div>
        <h3 className="text-sm font-bold text-[#10231d]">
          Verify supplier evidence
        </h3>
        <p className="mt-0.5 text-[#68726d]">
          Check the supplier invoice or account evidence before attesting this
          recurring reference and complete service period.
        </p>
      </div>

      <div>
        <label className="block font-semibold text-[#10231d]">
          Recurring billing / account reference{" "}
          <span className="text-red-500">*</span>
        </label>
        <input
          required
          maxLength={255}
          className="mt-1.5 h-10 w-full rounded-[10px] border border-black/10 bg-white px-3 text-sm text-[#10231d] focus:border-[#087f70] focus:outline-none"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block font-semibold text-[#10231d]">
            Service period start <span className="text-red-500">*</span>
          </label>
          <div className="mt-1.5">
            <DatePicker
              date={parsedStart}
              setDate={(d) => setStart(formatIsoDate(d))}
              placeholder="Pick start date"
              className="rounded-[10px] border-black/10 bg-white"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-[#10231d]">
            Service period end <span className="text-red-500">*</span>
          </label>
          <div className="mt-1.5">
            <DatePicker
              date={parsedEnd}
              setDate={(d) => setEnd(formatIsoDate(d))}
              fromDate={parsedStart}
              placeholder="Pick end date"
              className="rounded-[10px] border-black/10 bg-white"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="block font-semibold text-[#10231d]">
          Verification note <span className="text-red-500">*</span>
        </label>
        <textarea
          required
          maxLength={1000}
          className="mt-1.5 min-h-20 w-full rounded-[10px] border border-black/10 bg-white p-3 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
          placeholder="Evidence checked and how the reference was verified"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <Button
        type="submit"
        disabled={mutation.isPending}
        className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
      >
        {mutation.isPending ? "Verifying…" : "Verify evidence and evaluate"}
      </Button>
    </form>
  );
}

function ResolutionForm({ value }: { value: ReviewDetail }) {
  const [reason, setReason] = useState("");
  const mutation = useResolveRecurringReview();
  const activeInternalBillHold = hasActiveInternalBillHold(value);

  async function resolve(action: "recheck" | "dismiss") {
    try {
      await mutation.mutateAsync({
        invoiceId: value.vendorInvoiceId,
        action,
        expectedVersion: value.version,
        reason: reason.trim(),
      });
      toast.success(
        action === "recheck"
          ? "Reevaluation queued"
          : "Recurring review dismissed",
      );
      setReason("");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Could not update review."));
    }
  }

  return (
    <div className="space-y-3 border-t border-gray-100 pt-4 text-xs">
      <div>
        <label className="block font-semibold text-[#10231d]">
          Reason for review action
        </label>
        <textarea
          className="mt-1.5 min-h-20 w-full rounded-[10px] border border-black/10 bg-white p-3 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
          value={reason}
          maxLength={1000}
          placeholder="Record why you are rechecking or dismissing this review"
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={
            mutation.isPending || !reason.trim() || value.status === "pending"
          }
          onClick={() => void resolve("recheck")}
          className="h-9 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
        >
          Recheck matching
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={
            mutation.isPending ||
            !reason.trim() ||
            value.status === "pending" ||
            activeInternalBillHold
          }
          onClick={() => void resolve("dismiss")}
          className="h-9 rounded-[10px] border-black/10 px-4 text-xs font-semibold text-[#52605b]"
        >
          Dismiss recurring review
        </Button>
      </div>
    </div>
  );
}
