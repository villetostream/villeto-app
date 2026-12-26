"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate } from "@/features/bill-pay/recurring/format";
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
  const selectedReceipt = options.some(
    (item) => item.deliveryReceiptId === selected,
  )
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
      toast.error(
        "Could not link this receipt. Refresh and check its PO and status.",
      );
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <PackageCheck className="h-4 w-4 text-[#087f70]" />
        <h2 className="text-sm font-bold text-[#10231d]">
          Cycle service confirmation
        </h2>
      </div>
      <p className="text-xs text-[#68726d]">
        Select one confirmed service receipt from this purchase order. A receipt
        can support only one recurring cycle.
      </p>

      {linkedReceiptId && (
        <p className="rounded-lg bg-[#f0faf8] border border-[#c8ece4] px-3 py-2 text-xs text-[#087f70]">
          Linked receipt:{" "}
          <span className="font-semibold">{linkedReceiptId}</span>
        </p>
      )}

      {receipts.isLoading ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-[#68726d]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#087f70]" />
          Loading available receipts…
        </p>
      ) : receipts.isError ? (
        <button
          type="button"
          className="text-xs font-semibold text-red-600 underline"
          onClick={() => void receipts.refetch()}
        >
          Could not load receipts. Try again
        </button>
      ) : options.length ? (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Select value={selectedReceipt} onValueChange={setSelected}>
              <SelectTrigger
                aria-label="Confirmed service receipt"
                className="h-9.5 min-w-64 flex-1 rounded-[10px] border-black/10 bg-white text-xs"
              >
                <SelectValue placeholder="Select a confirmed receipt" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {options.map((receipt) => (
                  <SelectItem
                    key={receipt.deliveryReceiptId}
                    value={receipt.deliveryReceiptId}
                  >
                    {receipt.receiptNumber} · {formatDate(receipt.receivedAt)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              onClick={() => void save()}
              disabled={!selectedReceipt || attach.isPending}
              className="h-9.5 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
            >
              {attach.isPending ? "Linking…" : "Link receipt"}
            </Button>
          </div>

          {(receipts.data?.meta.totalPages || 0) > 1 && (
            <div className="flex items-center gap-2 text-xs text-[#68726d]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="h-7.5 rounded-lg border-black/10 text-xs"
              >
                Previous
              </Button>
              <span>
                Page {page} of {receipts.data?.meta.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= (receipts.data?.meta.totalPages || 1)}
                onClick={() => setPage(page + 1)}
                className="h-7.5 rounded-lg border-black/10 text-xs"
              >
                Next
              </Button>
            </div>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
          No unused confirmed service receipts are available for this PO yet.{" "}
          <Link
            href={`/procurement/purchase-order/${purchaseOrderId}`}
            className="font-semibold underline"
          >
            Open Purchase Order
          </Link>{" "}
          to confirm service delivery first.
        </p>
      )}
    </section>
  );
}
