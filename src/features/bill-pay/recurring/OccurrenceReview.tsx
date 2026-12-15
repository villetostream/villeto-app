"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Receipt2 } from "iconsax-reactjs";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  useRecurringCandidates,
  useMatchRecurring,
  useDismissRecurringMatch,
  useSkipRecurring,
  type RecurringCandidate,
  type RecurringOccurrence,
} from "@/queries/bill-pay/recurring";
import { formatDate, formatCurrency } from "./format";
import { reasonLabel } from "./review-copy";
export function OccurrenceReview({
  occurrence,
  canReview,
  billingMode,
}: {
  occurrence: RecurringOccurrence;
  canReview: boolean;
  billingMode: "invoice_driven" | "schedule_generated";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [skipReason, setSkipReason] = useState("");

  const candidatesQuery = useRecurringCandidates(
    occurrence.recurringBillOccurrenceId,
    open && billingMode === "invoice_driven" && occurrence.status !== "matched" && occurrence.status !== "skipped",
  );
  const match = useMatchRecurring();
  const dismiss = useDismissRecurringMatch();
  const skip = useSkipRecurring();

  async function handleSkip() {
    if (!skipReason.trim()) {
      toast.error("Please enter a reason for skipping this period.");
      return;
    }
    try {
      await skip.mutateAsync({
        occurrenceId: occurrence.recurringBillOccurrenceId,
        reason: skipReason.trim(),
      });
      toast.success("Period marked as skipped");
      setOpen(false);
    } catch {
      toast.error("Could not skip this period.");
    }
  }

  return (
    <div className="rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-[#10231d]">
              {formatDate(occurrence.periodStart)} –{" "}
              {formatDate(occurrence.periodEnd)}
            </span>
            <StatusBadge status={occurrence.status} />
          </div>
          <p className="text-xs text-[#68726d]">
            {billingMode === "schedule_generated" ? "Bill due date:" : "Expected invoice date:"}{" "}
            <span className="font-medium text-gray-800">
              {formatDate(occurrence.expectedDate)}
            </span>
          </p>
        </div>

        <div>
          {occurrence.internalBillId ? (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                router.push(`/bill-pay/internal-bills/${occurrence.internalBillId}`)
              }
              className="rounded-xl border-[#087f70]/30 text-[#087f70] text-xs font-semibold h-9 px-3"
            >
              View generated bill
            </Button>
          ) : occurrence.vendorInvoiceId ? (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                router.push(`/bill-pay/${occurrence.vendorInvoiceId}`)
              }
              className="rounded-xl border-[#087f70]/30 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold h-9 px-3 gap-1.5"
            >
              <Receipt2 className="w-3.5 h-3.5" />
              View Matched Bill
            </Button>
          ) : occurrence.status === "skipped" ? (
            <span className="text-xs text-gray-500 italic bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100">
              Skipped: {occurrence.skipReason || "No invoice expected"}
            </span>
          ) : billingMode === "schedule_generated" ? (
            <span className="text-xs text-amber-800">
              {occurrence.internalBillBlockReason || "Awaiting due-bill generation"}
            </span>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(!open)}
              className={`rounded-xl text-xs font-semibold h-9 px-3 transition-colors ${
                open
                  ? "border-[#087f70] text-[#087f70] bg-[#f0faf8]"
                  : "border-gray-200 text-gray-700 hover:bg-gray-50"
              }`}
            >
              {open ? "Hide Received Invoices" : "Review Invoices"}
            </Button>
          )}
        </div>
      </div>

      {/* Review & Candidate Matching Section */}
      {open && (
        <div className="pt-4 border-t border-gray-100 space-y-4">
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-600">
              Matching Received Invoices
            </h4>

            {candidatesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-gray-500 justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-[#087f70]" />
                Scanning for received vendor invoices…
              </div>
            ) : candidatesQuery.isError ? (
              <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between">
                <span>Could not load matching invoice candidates.</span>
                <button
                  type="button"
                  onClick={() => void candidatesQuery.refetch()}
                  className="font-semibold underline"
                >
                  Retry
                </button>
              </div>
            ) : !candidatesQuery.data?.length ? (
              <div className="p-4 rounded-xl border border-gray-100 bg-gray-50 text-xs text-gray-600 text-center">
                No matching invoice from this vendor has arrived for this cycle
                yet.
              </div>
            ) : (
              <div className="space-y-3">
                {candidatesQuery.data.map((candidate: RecurringCandidate) => (
                  <div
                    key={candidate.vendorInvoiceId}
                    className="p-4 rounded-xl border border-gray-200 bg-white shadow-sm space-y-3 hover:border-gray-300 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-gray-900">
                            Invoice #{candidate.invoiceNumber}
                          </span>
                          <StatusBadge status={candidate.workflowStage} />
                        </div>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Invoice Date: {formatDate(candidate.invoiceDate)}
                        </p>
                      </div>
                      <span className="font-bold text-sm text-gray-900">
                        {formatCurrency(candidate.amount, candidate.currency)}
                      </span>
                    </div>

                    {/* Match Reasons & Variance */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {candidate.reasons.map((r, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-medium"
                        >
                          {reasonLabel(r)}
                        </span>
                      ))}
                      {candidate.varianceWarning && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                          Amount varies {candidate.variancePercent}% from
                          expectation
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    {canReview && (
                      <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                        <Button
                          type="button"
                          disabled={match.isPending}
                          onClick={async () => {
                            try {
                              await match.mutateAsync({
                                occurrenceId:
                                  occurrence.recurringBillOccurrenceId,
                                vendorInvoiceId: candidate.vendorInvoiceId,
                              });
                              toast.success(
                                "Invoice linked successfully! Review in Standard Bills.",
                              );
                              setOpen(false);
                            } catch {
                              toast.error("Could not link this invoice.");
                            }
                          }}
                          className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-8 px-3"
                        >
                          {match.isPending ? "Linking…" : "Confirm Match"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={dismiss.isPending}
                          onClick={async () => {
                            try {
                              await dismiss.mutateAsync({
                                occurrenceId:
                                  occurrence.recurringBillOccurrenceId,
                                vendorInvoiceId: candidate.vendorInvoiceId,
                                invoiceMatchId: candidate.invoiceMatchId,
                              });
                              toast.success("Suggestion dismissed");
                            } catch {
                              toast.error("Could not dismiss this suggestion.");
                            }
                          }}
                          className="rounded-xl border-gray-200 text-xs font-semibold h-8 px-3 text-gray-600 hover:bg-gray-50"
                        >
                          Dismiss
                        </Button>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/bill-pay/${candidate.vendorInvoiceId}`,
                            )
                          }
                          className="text-xs font-semibold text-[#087f70] hover:underline ml-auto"
                        >
                          View Bill Details →
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Skip Period Option */}
          {canReview && (
            <div className="pt-3 border-t border-gray-100 space-y-2">
              <label className="block text-xs font-medium text-gray-700">
                No bill expected for this cycle? Provide a reason to mark as
                skipped:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={skipReason}
                  onChange={(e) => setSkipReason(e.target.value)}
                  maxLength={1000}
                  placeholder="e.g. Free trial month or service paused"
                  className="flex-1 h-9 px-3 rounded-xl border border-gray-200 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#087f70]"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={skip.isPending || !skipReason.trim()}
                  onClick={handleSkip}
                  className="rounded-xl border-gray-200 text-xs font-semibold h-9 px-4 text-gray-700 hover:bg-gray-50"
                >
                  {skip.isPending ? "Skipping…" : "Skip Period"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
