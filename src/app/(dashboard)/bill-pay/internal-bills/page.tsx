"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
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
import {
  formatCurrency,
  formatDate,
} from "@/features/bill-pay/recurring/format";
import {
  useInternalBills,
  type InternalBillStatus,
} from "@/queries/bill-pay/internal-bills";

const STATUSES: { value: InternalBillStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "pending_approval", label: "Pending approval" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "voided", label: "Voided" },
];

type SortKey = "bill" | "supplier" | "description" | "dueDate" | "amount" | "po" | "status";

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

function InternalBillsPage() {
  const entity = useRecurringEntity();
  const legalEntityId = entity.id;
  const [status, setStatus] = useState<InternalBillStatus>("draft");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const bills = useInternalBills({ legalEntityId, status, page, limit });
  const meta = bills.data?.meta;

  const rows = useMemo(() => {
    const base = bills.data?.data || [];
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "bill") {
        valA = a.billNumber || a.internalBillId;
        valB = b.billNumber || b.internalBillId;
      } else if (sortConfig.key === "supplier") {
        valA = (a.vendorName || "").toLowerCase();
        valB = (b.vendorName || "").toLowerCase();
      } else if (sortConfig.key === "description") {
        valA = (a.scheduleName || a.description || "").toLowerCase();
        valB = (b.scheduleName || b.description || "").toLowerCase();
      } else if (sortConfig.key === "dueDate") {
        valA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
        valB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
      } else if (sortConfig.key === "amount") {
        valA = Number(a.amount || 0);
        valB = Number(b.amount || 0);
      } else if (sortConfig.key === "po") {
        valA = (a.poNumber || a.purchaseOrderId || "").toLowerCase();
        valB = (b.poNumber || b.purchaseOrderId || "").toLowerCase();
      } else if (sortConfig.key === "status") {
        valA = a.status || "";
        valB = b.status || "";
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [bills.data?.data, sortConfig]);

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
    <div className="space-y-4 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      <div className="shrink-0">
        <Link
          href="/bill-pay"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#087f70] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Bill Pay
        </Link>
      </div>

      <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full"
              role="tablist"
              aria-label="Internal bill status"
            >
              {STATUSES.map((item) => {
                const active = status === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatus(item.value);
                      setPage(1);
                    }}
                    className={`rounded-[8px] px-4 py-1.5 text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                        : "text-[#68726d] hover:text-[#0b100e]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {!entity.entities.workspaceEnabled && entity.options.length > 0 && (
              <Select
                value={legalEntityId}
                onValueChange={(val) => {
                  entity.setChoice(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-56 rounded-[8px] border-black/[0.08] bg-white text-[13px]">
                  <SelectValue placeholder="Select entity" />
                </SelectTrigger>
                <SelectContent className="rounded-[10px]">
                  {entity.options.map((item) => (
                    <SelectItem
                      key={item.legalEntityId}
                      value={item.legalEntityId}
                    >
                      {item.legalName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <button
            type="button"
            onClick={() => void bills.refetch()}
            disabled={!legalEntityId || bills.isFetching}
            className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#087f70] ${
                bills.isFetching ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto">
          {entity.entities.isLoading || bills.isLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4, 5].map((row) => (
                <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
              ))}
            </div>
          ) : entity.entities.isError ? (
            <p className="py-16 text-center text-[13px] text-[#d33d44]">
              Could not load legal entity access.
            </p>
          ) : !legalEntityId ? (
            <p className="py-16 text-center text-[13px] text-[#68726d]">
              Select one finance-enabled legal entity in the workspace header.
            </p>
          ) : bills.isError ? (
            <p className="py-16 text-center text-[13px] text-[#d33d44]">
              Could not load internal bills.
            </p>
          ) : rows.length === 0 ? (
            <p className="py-20 text-center text-[13px] text-[#68726d]">
              No {status.replaceAll("_", " ")} internal bills.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] text-[11px] font-bold uppercase tracking-wider text-[#84908a]">
                  <SortableHeader title="Bill" sortKey="bill" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Supplier" sortKey="supplier" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Schedule / Description" sortKey="description" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Due date" sortKey="dueDate" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Amount" sortKey="amount" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="PO" sortKey="po" currentSort={sortConfig} onSort={handleSort} />
                  <SortableHeader title="Status" sortKey="status" currentSort={sortConfig} onSort={handleSort} />
                  <th className="py-3.5 px-5 bg-white sticky top-0 z-10 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.04]">
                {rows.map((bill) => (
                  <tr
                    key={bill.internalBillId}
                    className="transition-colors hover:bg-[#f9faf9] text-[13px]"
                  >
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                      {bill.billNumber || bill.internalBillId.slice(0, 8)}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e]">
                      {bill.vendorName || "—"}
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d]">
                      {bill.scheduleName || bill.description}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap font-normal text-[#68726d]">
                      {formatDate(bill.dueDate)}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                      {formatCurrency(bill.amount, bill.currency)}
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                      {bill.poNumber ||
                        (bill.purchaseOrderId
                          ? bill.purchaseOrderId.slice(0, 8)
                          : "Standalone")}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusBadge status={bill.status} className="border-transparent" />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <Link
                        href={`/bill-pay/internal-bills/${bill.internalBillId}`}
                        className="font-semibold text-[#087f70] hover:underline"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {meta && meta.totalCount > 0 && (
          <Pagination
            total={meta.totalCount}
            page={meta.currentPage ?? page}
            perPage={limit}
            totalPages={meta.totalPages}
            onPage={setPage}
            onPerPage={setLimit}
          />
        )}
      </div>
    </div>
  );
}

export default withPermissions(InternalBillsPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
