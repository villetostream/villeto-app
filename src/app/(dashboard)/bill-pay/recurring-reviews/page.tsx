"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useRecurringEntity } from "@/features/bill-pay/recurring/use-recurring-entity";
import { useRecurringReviews } from "@/features/bill-pay/recurring/queries";
import { reasonLabel } from "@/features/bill-pay/recurring/review-copy";
import { formatCurrency, formatDate } from "@/features/bill-pay/recurring/format";
import { InvoiceRecurringReview } from "@/features/bill-pay/recurring/InvoiceRecurringReview";
import type { ReviewStatus } from "@/features/bill-pay/recurring/types";

const REVIEW_STATUS_TABS: Array<{ value: ReviewStatus; label: string }> = [
  { value: "needs_review", label: "Needs review" },
  { value: "pending", label: "Pending" },
  { value: "linked", label: "Linked" },
  { value: "not_applicable", label: "Not applicable" },
  { value: "dismissed", label: "Dismissed" },
];

function RecurringReviewsPage() {
  const entity = useRecurringEntity();

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      <div>
        <Link
          prefetch={false}
          href="/bill-pay"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Bill Pay
        </Link>
        <h1 className="mt-2.5 text-2xl font-bold text-[#10231d]">
          Recurring invoice reviews
        </h1>
        <p className="mt-1 text-sm text-[#68726d]">
          Finance exceptions for recurring association. Supplier invoices
          continue through Standard Bills.
        </p>
      </div>

      {!entity.entities.workspaceEnabled && entity.options.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-sm">
          <label className="text-xs font-semibold text-[#10231d]">
            Legal entity
          </label>
          <Select value={entity.id} onValueChange={entity.setChoice}>
            <SelectTrigger className="h-9.5 w-64 rounded-[10px] border-black/10 bg-white text-xs">
              <SelectValue placeholder="Select an entity" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {entity.options.map((e) => (
                <SelectItem key={e.legalEntityId} value={e.legalEntityId}>
                  {e.legalName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {entity.entities.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-700"
        >
          Could not load legal entities.{" "}
          <button
            type="button"
            onClick={() => void entity.entities.refetch()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      ) : !entity.id ? (
        <div className="rounded-2xl border border-black/[0.06] bg-white p-8 text-center text-sm text-[#68726d] shadow-sm">
          Select one finance-enabled legal entity to review recurring invoices.
        </div>
      ) : (
        <ReviewQueue key={entity.id} legalEntityId={entity.id} />
      )}
    </div>
  );
}

function ReviewQueue({ legalEntityId }: { legalEntityId: string }) {
  const [status, setStatus] = useState<ReviewStatus>("needs_review");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const query = useRecurringReviews(legalEntityId, status, page);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap gap-1.5 rounded-xl bg-[#edeef0] p-1"
            role="tablist"
            aria-label="Review status"
          >
            {REVIEW_STATUS_TABS.map((tab) => {
              const active = status === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatus(tab.value);
                    setPage(1);
                    setSelected("");
                  }}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? "bg-white text-[#10231d] shadow-sm"
                      : "text-[#68726d] hover:text-[#10231d]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="h-8.5 gap-1.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#087f70]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>

        {query.isPending ? (
          <div className="flex items-center justify-center gap-2 py-14 text-xs text-[#68726d]">
            <Loader2 className="h-4 w-4 animate-spin text-[#087f70]" />
            Loading reviews…
          </div>
        ) : query.isError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700"
          >
            Could not load recurring reviews.{" "}
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Service period</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Updated</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {query.data.data.map((row) => (
                    <tr
                      key={row.vendorInvoiceId}
                      className={`transition-colors hover:bg-gray-50/70 ${
                        selected === row.vendorInvoiceId ? "bg-[#f0faf8]/50" : ""
                      }`}
                    >
                      <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                        <Link
                          prefetch={false}
                          className="text-[#087f70] hover:underline"
                          href={`/bill-pay/${row.vendorInvoiceId}`}
                        >
                          {row.invoiceNumber || row.vendorInvoiceId.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#10231d]">
                        {row.vendorName || "—"}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#10231d] whitespace-nowrap">
                        {row.amount != null
                          ? formatCurrency(row.amount, row.currency || "NGN")
                          : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-[#52605b] whitespace-nowrap">
                        {row.servicePeriodStart || row.servicePeriodEnd
                          ? `${formatDate(row.servicePeriodStart || null)} – ${formatDate(row.servicePeriodEnd || null)}`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="py-3.5 px-4 text-[#52605b]">
                        {row.reasonCodes.map(reasonLabel).join("; ") ||
                          "Awaiting evaluation"}
                      </td>
                      <td className="py-3.5 px-4 text-[#68726d] whitespace-nowrap">
                        {formatDate(row.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelected(row.vendorInvoiceId)}
                          className="h-8 rounded-lg border-black/10 text-xs font-semibold text-[#10231d]"
                        >
                          Review evidence
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!query.data.data.length && (
                <p className="py-12 text-center text-xs text-[#68726d]">
                  No invoices in this review status.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3 text-xs text-[#68726d]">
              <p>
                {query.data.meta.totalCount} reviews · Page {page} of{" "}
                {Math.max(1, query.data.meta.totalPages)}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => p - 1);
                    setSelected("");
                  }}
                  className="h-8 rounded-lg border-black/10 text-xs"
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= query.data.meta.totalPages}
                  onClick={() => {
                    setPage((p) => p + 1);
                    setSelected("");
                  }}
                  className="h-8 rounded-lg border-black/10 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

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
