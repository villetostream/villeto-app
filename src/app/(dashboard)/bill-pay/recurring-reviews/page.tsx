"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronsUpDown,
  RefreshCw,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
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

type SortKey = "invoice" | "supplier" | "amount" | "period" | "status" | "updatedAt";

function SortableHeader({
  title,
  sortKey,
  currentSort,
  onSort,
}: {
  title: string;
  sortKey: SortKey;
  currentSort: { key: SortKey; direction: "asc" | "desc" } | null;
  onSort: (key: SortKey) => void;
}) {
  const isSorted = currentSort?.key === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      className="py-3.5 px-5 bg-white sticky top-0 z-10 whitespace-nowrap select-none cursor-pointer group hover:text-[#0b100e] transition-colors"
    >
      <div className="inline-flex items-center gap-1.5">
        <span className={isSorted ? "text-[#0b100e]" : ""}>{title}</span>
        {isSorted ? (
          currentSort.direction === "asc" ? (
            <ArrowUp className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
          )
        ) : (
          <ChevronsUpDown className="w-3.5 h-3.5 text-[#84908a]/50 group-hover:text-[#0b100e] transition-colors shrink-0" />
        )}
      </div>
    </th>
  );
}

function RecurringReviewsPage() {
  const entity = useRecurringEntity();

  return (
    <div className="space-y-4 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <Link
          prefetch={false}
          href="/bill-pay"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#087f70] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Bill Pay
        </Link>

        {!entity.entities.workspaceEnabled && entity.options.length > 0 && (
          <Select value={entity.id} onValueChange={entity.setChoice}>
            <SelectTrigger className="h-9 w-64 rounded-[8px] border-black/[0.08] bg-white text-[13px]">
              <SelectValue placeholder="Select an entity" />
            </SelectTrigger>
            <SelectContent className="rounded-[10px]">
              {entity.options.map((e) => (
                <SelectItem key={e.legalEntityId} value={e.legalEntityId}>
                  {e.legalName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {entity.entities.isError ? (
        <div
          role="alert"
          className="rounded-[14px] border border-red-200 bg-red-50 p-5 text-[13px] text-red-700"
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
        <div className="rounded-[16px] border border-black/[0.06] bg-white p-12 text-center text-[13px] text-[#68726d] shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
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
  const [perPage, setPerPage] = useState(20);
  const [selected, setSelected] = useState("");
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const query = useRecurringReviews(legalEntityId, status, page, perPage);

  const rows = useMemo(() => {
    const base = query.data?.data || [];
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "invoice") {
        valA = a.invoiceNumber || a.vendorInvoiceId;
        valB = b.invoiceNumber || b.vendorInvoiceId;
      } else if (sortConfig.key === "supplier") {
        valA = (a.vendorName || "").toLowerCase();
        valB = (b.vendorName || "").toLowerCase();
      } else if (sortConfig.key === "amount") {
        valA = Number(a.amount || 0);
        valB = Number(b.amount || 0);
      } else if (sortConfig.key === "period") {
        valA = a.servicePeriodStart ? new Date(a.servicePeriodStart).getTime() : 0;
        valB = b.servicePeriodStart ? new Date(b.servicePeriodStart).getTime() : 0;
      } else if (sortConfig.key === "status") {
        valA = a.status || "";
        valB = b.status || "";
      } else if (sortConfig.key === "updatedAt") {
        valA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        valB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [query.data?.data, sortConfig]);

  const handleSort = (key: SortKey) => {
    setSortConfig((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div
            className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full"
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
                  className={`rounded-[8px] px-4 py-1.5 text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                      : "text-[#68726d] hover:text-[#0b100e]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#087f70] ${
                query.isFetching ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto">
          {query.isPending ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4, 5].map((row) => (
                <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
              ))}
            </div>
          ) : query.isError ? (
            <div
              role="alert"
              className="m-5 rounded-[12px] border border-red-200 bg-red-50 p-4 text-[13px] text-red-700"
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
          ) : rows.length === 0 ? (
            <p className="py-20 text-center text-[13px] text-[#68726d]">
              No invoices in this review status.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] text-[11px] font-bold uppercase tracking-wider text-[#84908a]">
                  <SortableHeader title="Invoice" sortKey="invoice" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Supplier" sortKey="supplier" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Amount" sortKey="amount" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Service period" sortKey="period" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Status" sortKey="status" currentSort={sortConfig} onSort={handleSort} />
                  <th className="py-3.5 px-5 bg-white sticky top-0 z-10 whitespace-nowrap">Reason</th>
                  <SortableHeader title="Updated" sortKey="updatedAt" currentSort={sortConfig} onSort={handleSort} />
                  <th className="py-3.5 px-5 bg-white sticky top-0 z-10 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.04]">
                {rows.map((row) => (
                  <tr
                    key={row.vendorInvoiceId}
                    className={`transition-colors hover:bg-[#f9faf9] text-[13px] ${
                      selected === row.vendorInvoiceId ? "bg-[#f0faf8]/50" : ""
                    }`}
                  >
                    <td className="py-3.5 px-5 font-semibold whitespace-nowrap">
                      <Link
                        prefetch={false}
                        className="text-[#087f70] hover:underline"
                        href={`/bill-pay/${row.vendorInvoiceId}`}
                      >
                        {row.invoiceNumber || row.vendorInvoiceId.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e]">
                      {row.vendorName || "—"}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                      {row.amount != null
                        ? formatCurrency(row.amount, row.currency || "NGN")
                        : "—"}
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                      {row.servicePeriodStart || row.servicePeriodEnd
                        ? `${formatDate(row.servicePeriodStart || null)} – ${formatDate(row.servicePeriodEnd || null)}`
                        : "—"}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusBadge status={row.status} className="border-transparent" />
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d]">
                      {row.reasonCodes.map(reasonLabel).join("; ") ||
                        "Awaiting evaluation"}
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                      {formatDate(row.updatedAt)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(row.vendorInvoiceId)}
                        className="h-8 px-3 rounded-[8px] border border-black/[0.08] bg-white hover:bg-[#f9faf9] text-[12px] font-medium text-[#0b100e] transition-colors cursor-pointer"
                      >
                        Review evidence
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {query.data && query.data.meta.totalCount > 0 && (
          <Pagination
            total={query.data.meta.totalCount}
            page={query.data.meta.currentPage ?? page}
            perPage={perPage}
            totalPages={query.data.meta.totalPages}
            onPage={(nextPage) => {
              setPage(nextPage);
              setSelected("");
            }}
            onPerPage={(nextPerPage) => {
              setPerPage(nextPerPage);
              setPage(1);
              setSelected("");
            }}
          />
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
