"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { formatCurrency, formatDate } from "@/features/bill-pay/recurring/format";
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
  const financeEntities = useTransactionLegalEntities("finance");
  const approverEntities = useTransactionLegalEntities("approver");
  const options = [...(financeEntities.data?.data || []), ...(approverEntities.data?.data || [])]
    .filter((entity, index, all) => all.findIndex((item) => item.legalEntityId === entity.legalEntityId) === index);
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const legalEntityId = options.some(
    (entity) => entity.legalEntityId === selectedEntityId,
  )
    ? selectedEntityId
    : options[0]?.legalEntityId || "";
  const [status, setStatus] = useState<InternalBillStatus>("draft");
  const [page, setPage] = useState(1);
  const limit = 20;
  const bills = useInternalBills({ legalEntityId, status, page, limit });
  const rows = bills.data?.data || [];
  const totalPages = bills.data?.meta.totalPages || 1;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      <div>
        <Link href="/bill-pay" className="text-xs font-semibold text-[#087f70]">
          ← Bill Pay
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-[#10231d]">
          Generated internal bills
        </h1>
        <p className="mt-1 text-sm text-[#68726d]">
          Bills created from approved recurring schedules. Each bill requires its
          own review before it becomes payable.
        </p>
      </div>
      <div className="rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-gray-700" htmlFor="internal-bill-entity">
            Legal entity
          </label>
          <select
            id="internal-bill-entity"
            value={legalEntityId}
            onChange={(event) => {
              setSelectedEntityId(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
          >
            {options.map((entity) => (
              <option key={entity.legalEntityId} value={entity.legalEntityId}>
                {entity.legalName}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void bills.refetch()}
            disabled={!legalEntityId || bills.isFetching}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold text-[#087f70] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Internal bill status">
          {STATUSES.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={status === item.value}
              onClick={() => {
                setStatus(item.value);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                status === item.value
                  ? "bg-[#087f70] text-white"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {(financeEntities.isLoading && approverEntities.isLoading) || bills.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading internal bills…
          </div>
        ) : financeEntities.isError && approverEntities.isError ? (
          <p className="py-12 text-sm text-red-600">Could not load legal entity access.</p>
        ) : !legalEntityId ? (
          <p className="py-12 text-sm text-gray-600">No eligible legal entity selected.</p>
        ) : bills.isError ? (
          <p className="py-12 text-sm text-red-600">Could not load internal bills.</p>
        ) : rows.length === 0 ? (
          <p className="py-12 text-sm text-gray-600">No {status.replaceAll("_", " ")} internal bills.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="p-3">Due date</th>
                  <th className="p-3">Description</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">PO</th>
                  <th className="p-3">Bill</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((bill) => (
                  <tr key={bill.internalBillId} className="border-b last:border-0">
                    <td className="p-3">{formatDate(bill.dueDate)}</td>
                    <td className="p-3 font-medium">{bill.description}</td>
                    <td className="p-3">{formatCurrency(bill.amount, bill.currency)}</td>
                    <td className="p-3">{bill.purchaseOrderId ? bill.purchaseOrderId.slice(0, 8) : "—"}</td>
                    <td className="p-3">
                      <Link href={`/bill-pay/internal-bills/${bill.internalBillId}`} className="font-semibold text-[#087f70] underline">
                        View {bill.internalBillId.slice(0, 8)}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {bills.data && totalPages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-3 text-xs">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="disabled:opacity-40">
              Previous
            </button>
            <span>Page {page} of {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="disabled:opacity-40">
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default withPermissions(InternalBillsPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
