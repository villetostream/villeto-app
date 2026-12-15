"use client";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useEntityWorkspaceStore,
  workspaceQueryKey,
} from "@/features/entity-workspace/store";
import Link from "next/link";
import { isAxiosError } from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { getApiErrorMessage } from "@/lib/types/api-error";
import {
  useRecurringReview,
  useResolveRecurringReview,
  useVerifyRecurringEvidence,
} from "./queries";
import { hasActiveInternalBillHold, reasonLabel, validateRecurringEvidence } from "./review-copy";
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
  const query = useRecurringReview(invoiceId, open),
    permissions = useAuthorizationPolicies().billPay;
  const client = useQueryClient();
  const generation = useEntityWorkspaceStore((s) => s.generation);
  const status = query.data?.status;
  const version = query.data?.version;
  useEffect(() => {
    if (status && status !== "pending")
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "recurring-reviews", "list"]),
      });
  }, [client, generation, invoiceId, status, version]);
  const notAssessed =
    isAxiosError(query.error) && query.error.response?.status === 404;
  const blocked =
    query.data?.status === "linked" ||
    !["draft", "submitted", "under_review"].includes(
      query.data?.invoice.status || invoiceStatus || "",
    );
  return (
    <section className="rounded-2xl border bg-white p-5 space-y-4">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold">Recurring association</h2>
        <Button variant="outline" onClick={() => setOpen(!open)}>
          {open ? "Hide matching evidence" : "Review matching evidence"}
        </Button>
      </div>
      <p className="text-sm text-gray-600">
        This invoice remains in Standard Bills. A recurring association records
        which expected cycle it satisfies; bill approval and payment remain
        separate.
      </p>
      {open && (
        <>
          {query.isPending ? (
            <p>Loading evidence…</p>
          ) : query.isError && !notAssessed ? (
            <p role="alert">
              {getApiErrorMessage(
                query.error,
                "Could not load matching evidence.",
              )}{" "}
              <button
                className="underline"
                onClick={() => void query.refetch()}
              >
                Retry
              </button>
            </p>
          ) : (
            <>
              {query.data ? (
                <ReviewEvidence value={query.data} />
              ) : (
                <p className="text-sm">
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
        </>
      )}
    </section>
  );
}
function ReviewEvidence({ value }: { value: ReviewDetail }) {
  const activeInternalBill = value.internalBills?.some((bill) =>
    ["draft", "pending_approval", "approved"].includes(bill.status),
  );
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">
        {value.invoice.invoiceNumber} · {value.status.replaceAll("_", " ")}
      </p>
      <p>
        Reference: {value.invoice.billingReference || "Not provided"} ·{" "}
        {value.invoice.referenceVerifiedAt
          ? "Verified by Finance"
          : "Not verified"}
      </p>
      <p>
        Service period: {value.invoice.servicePeriodStart || "Missing"} –{" "}
        {value.invoice.servicePeriodEnd || "Missing"}
      </p>
      <ul className="list-disc pl-5">
        {value.reasonCodes.map((code) => (
          <li key={code}>{reasonLabel(code)}</li>
        ))}
      </ul>
      {value.internalBills?.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <p className="font-medium">
            {activeInternalBill ? "Internal bill correction required" : "Internal bill disposition recorded"}
          </p>
          <p className="mt-1">
            {activeInternalBill
              ? "Finance must resolve the existing bill before this supplier invoice can proceed. An approved bill requires AP reversal and obligation voiding; payment activity stays on manual hold."
              : "The internal bill is no longer active. Continue the supplier invoice through Standard Bills after Finance review."}
          </p>
          {value.internalBills.map((bill) => (
            <Link
              key={bill.internalBillId}
              prefetch={false}
              href={`/bill-pay/internal-bills/${bill.internalBillId}`}
              className="mt-2 block font-medium underline"
            >
              Open internal bill {bill.internalBillId.slice(0, 8)} · {bill.status.replaceAll("_", " ")}
            </Link>
          ))}
        </div>
      )}
      {value.status === "pending" && (
        <p role="status">
          Evaluation queued. This detail refreshes while processing.
        </p>
      )}
      {value.resolutionNote && <p>Finance note: {value.resolutionNote}</p>}
      <Link
        prefetch={false}
        className="inline-block underline text-[#087f70]"
        href={`/bill-pay/${value.vendorInvoiceId}`}
      >
        Open invoice in Standard Bills
      </Link>
      {value.status === "needs_review" &&
        value.candidateOccurrenceIds.length > 0 && (
          <p>
            Review the proposed cycle in{" "}
            <Link prefetch={false} className="underline" href="/bill-pay">
              Bill Pay
            </Link>{" "}
            before manually confirming an exception.
          </p>
        )}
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
    ),
    [start, setStart] = useState(value?.invoice.servicePeriodStart || ""),
    [end, setEnd] = useState(value?.invoice.servicePeriodEnd || ""),
    [note, setNote] = useState("");
  const mutation = useVerifyRecurringEvidence(),
    field = "mt-1 block rounded border p-2 w-full";
  return (
    <form
      className="space-y-3 border-t pt-4 text-sm"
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
      <h3 className="font-semibold">Verify supplier evidence</h3>
      <p>
        Check the supplier invoice or account evidence before attesting this
        recurring reference and complete service period.
      </p>
      <label className="block">
        Recurring billing / account reference
        <input
          required
          maxLength={255}
          className={field}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Service period start
          <input
            className={field}
            required
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Service period end
          <input
            className={field}
            required
            type="date"
            min={start}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      <label className="block">
        Verification note
        <textarea
          required
          maxLength={1000}
          className={field}
          placeholder="Evidence checked and how the reference was verified"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <Button disabled={mutation.isPending}>
        Verify evidence and evaluate
      </Button>
    </form>
  );
}
function ResolutionForm({ value }: { value: ReviewDetail }) {
  const [reason, setReason] = useState(""),
    mutation = useResolveRecurringReview();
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
    <div className="border-t pt-4 space-y-3 text-sm">
      <label className="block">
        Reason for review action
        <textarea
          className="mt-1 block w-full rounded border p-2"
          value={reason}
          maxLength={1000}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <Button
          disabled={
            mutation.isPending || !reason.trim() || value.status === "pending"
          }
          onClick={() => void resolve("recheck")}
        >
          Recheck matching
        </Button>
        <Button
          variant="outline"
          disabled={
            mutation.isPending || !reason.trim() || value.status === "pending" || activeInternalBillHold
          }
          onClick={() => void resolve("dismiss")}
        >
          Dismiss recurring review
        </Button>
      </div>
    </div>
  );
}
