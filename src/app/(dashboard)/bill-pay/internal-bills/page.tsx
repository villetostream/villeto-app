"use client";

import Link from "next/link";
import { useState } from "react";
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

function InternalBillsPage() {
  const entity = useRecurringEntity();
  const legalEntityId = entity.id;
  const [status, setStatus] = useState<InternalBillStatus>("draft");
  const [page, setPage] = useState(1);
  const limit = 20;
  const bills = useInternalBills({ legalEntityId, status, page, limit });
  const rows = bills.data?.data || [];
  const totalPages = bills.data?.meta.totalPages || 1;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      <div>
        <Link
          href="/bill-pay"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Bill Pay
        </Link>
        <h1 className="mt-2.5 text-2xl font-bold text-[#10231d]">
          Generated internal bills
        </h1>
        <p className="mt-1 text-sm text-[#68726d]">
          Bills created from approved recurring schedules. Each bill requires its
          own coding and approval before it becomes payable.
        </p>
      </div>

      <div className="rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {!entity.entities.workspaceEnabled && entity.options.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[#10231d]">
                  Legal entity
                </label>
                <Select
                  value={legalEntityId}
                  onValueChange={(val) => {
                    entity.setChoice(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-56 rounded-[10px] border-black/10 bg-white text-xs">
                    <SelectValue placeholder="Select entity" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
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
              </div>
            )}

            <div
              className="inline-flex flex-wrap gap-1.5 rounded-xl bg-[#edeef0] p-1"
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
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? "bg-white text-[#10231d] shadow-sm"
                        : "text-[#68726d] hover:text-[#10231d]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void bills.refetch()}
            disabled={!legalEntityId || bills.isFetching}
            className="h-8.5 gap-1.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#087f70]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>

        {entity.entities.isLoading || bills.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-xs text-[#68726d]">
            <Loader2 className="h-4 w-4 animate-spin text-[#087f70]" />
            Loading internal bills…
          </div>
        ) : entity.entities.isError ? (
          <p className="py-12 text-center text-xs text-red-600">
            Could not load legal entity access.
          </p>
        ) : !legalEntityId ? (
          <p className="py-12 text-center text-xs text-[#68726d]">
            Select one finance-enabled legal entity in the workspace header.
          </p>
        ) : bills.isError ? (
          <p className="py-12 text-center text-xs text-red-600">
            Could not load internal bills.
          </p>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-xs text-[#68726d]">
            No {status.replaceAll("_", " ")} internal bills.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                  <th className="py-3 px-4">Bill</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Schedule / Description</th>
                  <th className="py-3 px-4">Due date</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">PO</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((bill) => (
                  <tr
                    key={bill.internalBillId}
                    className="transition-colors hover:bg-gray-50/70"
                  >
                    <td className="py-3.5 px-4 font-semibold text-[#10231d] whitespace-nowrap">
                      {bill.billNumber || bill.internalBillId.slice(0, 8)}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#10231d]">
                      {bill.vendorName || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-[#52605b]">
                      {bill.scheduleName || bill.description}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-[#52605b]">
                      {formatDate(bill.dueDate)}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#10231d] whitespace-nowrap">
                      {formatCurrency(bill.amount, bill.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-[#68726d] whitespace-nowrap">
                      {bill.poNumber ||
                        (bill.purchaseOrderId
                          ? bill.purchaseOrderId.slice(0, 8)
                          : "Standalone")}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={bill.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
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
          </div>
        )}

        {bills.data && totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3 text-xs text-[#68726d]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="h-8 rounded-lg border-black/10 text-xs"
            >
              Previous
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="h-8 rounded-lg border-black/10 text-xs"
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default withPermissions(InternalBillsPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
