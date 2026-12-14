"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useRecurringEntity } from "@/features/bill-pay/recurring/use-recurring-entity";
import { useRecurringReviews } from "@/features/bill-pay/recurring/queries";
import { reasonLabel } from "@/features/bill-pay/recurring/review-copy";
import { InvoiceRecurringReview } from "@/features/bill-pay/recurring/InvoiceRecurringReview";
import type { ReviewStatus } from "@/features/bill-pay/recurring/types";
function RecurringReviewsPage() {
  const entity = useRecurringEntity();
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <Link prefetch={false} href="/bill-pay" className="text-sm underline">
        Back to Bill Pay
      </Link>
      <h1 className="text-2xl font-bold">Recurring invoice reviews</h1>
      <p className="text-sm text-gray-600">
        Finance exceptions for recurring association. Supplier invoices continue
        through Standard Bills.
      </p>
      {!entity.entities.workspaceEnabled && (
        <label className="block text-sm">
          Legal entity
          <select
            className="ml-2 rounded border p-2"
            value={entity.id}
            onChange={(e) => entity.setChoice(e.target.value)}
          >
            <option value="">Select an entity</option>
            {entity.options.map((e) => (
              <option key={e.legalEntityId} value={e.legalEntityId}>
                {e.legalName}
              </option>
            ))}
          </select>
        </label>
      )}
      {entity.entities.isError ? (
        <p role="alert">
          Could not load legal entities.{" "}
          <button
            onClick={() => void entity.entities.refetch()}
            className="underline"
          >
            Retry
          </button>
        </p>
      ) : !entity.id ? (
        <p>
          Select one finance-enabled legal entity to review recurring invoices.
        </p>
      ) : (
        <ReviewQueue key={entity.id} legalEntityId={entity.id} />
      )}
    </div>
  );
}
function ReviewQueue({ legalEntityId }: { legalEntityId: string }) {
  const [status, setStatus] = useState<ReviewStatus>("needs_review"),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState("");
  const query = useRecurringReviews(legalEntityId, status, page);
  return (
    <div className="space-y-4">
      <label className="block text-sm">
        Review status
        <select
          className="ml-2 rounded border p-2"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ReviewStatus);
            setPage(1);
            setSelected("");
          }}
        >
          {[
            "needs_review",
            "pending",
            "linked",
            "not_applicable",
            "dismissed",
          ].map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      {query.isPending ? (
        <p>Loading reviews…</p>
      ) : query.isError ? (
        <p role="alert">
          Could not load recurring reviews.{" "}
          <button onClick={() => void query.refetch()} className="underline">
            Retry
          </button>
        </p>
      ) : (
        <>
          <div className="overflow-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3">Invoice</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3">Updated</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {query.data.data.map((row) => (
                  <tr key={row.vendorInvoiceId} className="border-t">
                    <td className="p-3">
                      <Link
                        prefetch={false}
                        className="underline"
                        href={`/bill-pay/${row.vendorInvoiceId}`}
                      >
                        {row.vendorInvoiceId.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="p-3">
                      {row.reasonCodes.map(reasonLabel).join("; ") ||
                        "Awaiting evaluation"}
                    </td>
                    <td className="p-3">{row.updatedAt.slice(0, 10)}</td>
                    <td className="p-3">
                      <Button
                        variant="outline"
                        onClick={() => setSelected(row.vendorInvoiceId)}
                      >
                        Review evidence
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!query.data.data.length && (
              <p className="p-5 text-sm">No invoices in this review status.</p>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">
              {query.data.meta.totalCount} reviews · Page {page} of{" "}
              {Math.max(1, query.data.meta.totalPages)}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => p - 1);
                  setSelected("");
                }}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                disabled={page >= query.data.meta.totalPages}
                onClick={() => {
                  setPage((p) => p + 1);
                  setSelected("");
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
      {selected && (
        <InvoiceRecurringReview
          key={selected}
          invoiceId={selected}
          initiallyOpen
        />
      )}
    </div>
  );
}
export default withPermissions(RecurringReviewsPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
