"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  useAttachInternalBillReceipt,
  useAvailableServiceReceipts,
} from "@/queries/bill-pay/internal-bills";

interface Props {
  billId: string;
  purchaseOrderId: string;
  version: number;
  linkedReceiptId: string | null;
}

export function InternalBillReceiptPicker({
  billId,
  purchaseOrderId,
  version,
  linkedReceiptId,
}: Props) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const receipts = useAvailableServiceReceipts(billId, page, true);
  const attach = useAttachInternalBillReceipt();
  const options = receipts.data?.data || [];
  const selectedReceipt = options.some((item) => item.deliveryReceiptId === selected)
    ? selected
    : "";

  async function save() {
    if (!selectedReceipt) return;
    try {
      await attach.mutateAsync({
        id: billId,
        serviceReceiptId: selectedReceipt,
        expectedVersion: version,
      });
      setSelected("");
      toast.success("Service receipt linked to this cycle");
    } catch {
      toast.error("Could not link this receipt. Refresh and check its PO and status.");
    }
  }

  return (
    <section className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <h2 className="text-sm font-bold text-[#10231d]">Cycle service confirmation</h2>
      <p className="mt-1 text-xs text-gray-600">
        Select one confirmed service receipt from this purchase order. A receipt
        can support only one recurring cycle.
      </p>
      {linkedReceiptId && (
        <p className="mt-3 text-xs text-gray-700">
          Linked receipt: <span className="font-semibold">{linkedReceiptId}</span>
        </p>
      )}
      {receipts.isLoading ? (
        <p className="mt-4 text-xs text-gray-500">Loading available receipts…</p>
      ) : receipts.isError ? (
        <button type="button" className="mt-4 text-xs font-semibold text-red-600 underline" onClick={() => void receipts.refetch()}>
          Could not load receipts. Try again
        </button>
      ) : options.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            value={selectedReceipt}
            onChange={(event) => setSelected(event.target.value)}
            aria-label="Confirmed service receipt"
            className="min-w-52 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
          >
            <option value="">Select a confirmed receipt</option>
            {options.map((receipt) => (
              <option key={receipt.deliveryReceiptId} value={receipt.deliveryReceiptId}>
                {receipt.receiptNumber} · {new Date(receipt.receivedAt).toLocaleDateString()}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void save()}
            disabled={!selectedReceipt || attach.isPending}
            className="rounded-lg bg-[#087f70] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {attach.isPending ? "Linking…" : "Link receipt"}
          </button>
        </div>
      ) : (
        <p className="mt-4 text-xs text-gray-600">No unused confirmed service receipt is available on this page.</p>
      )}
      {(receipts.data?.meta.totalPages || 0) > 1 && (
        <div className="mt-3 flex gap-3 text-xs">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="disabled:opacity-40">Previous</button>
          <span>Page {page} of {receipts.data?.meta.totalPages}</span>
          <button type="button" disabled={page >= (receipts.data?.meta.totalPages || 1)} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Next</button>
        </div>
      )}
      <Link href={`/procurement/purchase-order/${purchaseOrderId}`} className="mt-4 inline-block text-xs font-semibold text-[#087f70] underline">
        View PO fulfillments and receipts
      </Link>
    </section>
  );
}
