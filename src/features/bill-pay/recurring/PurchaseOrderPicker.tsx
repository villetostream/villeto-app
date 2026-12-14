"use client";
import { useState } from "react";
import { useDebounce } from "use-debounce";
import { useRecurringPurchaseOrders } from "./queries";
export function PurchaseOrderPicker({
  entityId,
  vendorId,
  value,
  onChange,
  onEnabledChange,
}: {
  entityId: string;
  vendorId: string;
  value: string;
  onChange: (id: string) => void;
  onEnabledChange?: (enabled: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(Boolean(value)),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const [term] = useDebounce(search, 300);
  const choices = useRecurringPurchaseOrders(
    entityId,
    vendorId,
    term,
    page,
    enabled,
  );
  return (
    <fieldset className="space-y-2 rounded-xl border p-4">
      <legend className="px-1 text-sm font-semibold">Purchase order</legend>
      <label className="flex gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            setEnabled(e.target.checked);
            onEnabledChange?.(e.target.checked);
            if (!e.target.checked) onChange("");
          }}
        />
        Back this agreement with an issued purchase order
      </label>
      {enabled && (
        <>
          <label className="block text-sm">
            Search purchase orders
            <input
              className="mt-1 w-full rounded-lg border p-2"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              disabled={!vendorId}
            />
          </label>
          <label className="block text-sm">
            Purchase order
            <select
              required
              className="mt-1 w-full rounded-lg border p-2"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              disabled={!vendorId || choices.isLoading}
            >
              <option value="">
                {vendorId
                  ? "Choose an issued purchase order"
                  : "Choose a supplier first"}
              </option>
              {value &&
                !choices.data?.data.some(
                  (po) => po.purchaseOrderId === value,
                ) && (
                  <option value={value}>
                    Current PO · {value.slice(0, 8)}
                  </option>
                )}
              {choices.data?.data.map((po) => (
                <option key={po.purchaseOrderId} value={po.purchaseOrderId}>
                  {po.poNumber} · {po.currency}
                </option>
              ))}
            </select>
          </label>
          {choices.isError && (
            <p role="alert" className="text-sm text-red-700">
              Could not load purchase orders.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => void choices.refetch()}
              >
                Retry
              </button>
            </p>
          )}
          {choices.data?.meta && choices.data.meta.totalPages > 1 && (
            <div className="flex items-center gap-3 text-sm">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of {choices.data.meta.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= choices.data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
