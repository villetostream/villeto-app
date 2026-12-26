"use client";

import { useState } from "react";
import { useDebounce } from "use-debounce";
import { Check, ChevronDown, FileCheck2, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatCurrency } from "./format";
import { useRecurringPurchaseOrders } from "./queries";
import type { PurchaseOrderChoice } from "./types";

export function PurchaseOrderPicker({
  entityId,
  vendorId,
  value,
  onChange,
  onSelectPo,
  onEnabledChange,
}: {
  entityId: string;
  vendorId: string;
  value: string;
  onChange: (id: string) => void;
  onSelectPo?: (po: PurchaseOrderChoice | null) => void;
  onEnabledChange?: (enabled: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(Boolean(value));
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [term] = useDebounce(search.trim(), 300);

  const choices = useRecurringPurchaseOrders(
    entityId,
    vendorId,
    term,
    page,
    enabled,
  );

  const items = choices.data?.data || [];
  const selectedPo = items.find((po) => po.purchaseOrderId === value);
  const totalPages = choices.data?.meta?.totalPages || 1;

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start gap-3">
        <Checkbox
          id="po-backed-toggle"
          checked={enabled}
          onCheckedChange={(checked) => {
            const next = Boolean(checked);
            setEnabled(next);
            onEnabledChange?.(next);
            if (!next) {
              onChange("");
              onSelectPo?.(null);
              setOpen(false);
            }
          }}
          className="mt-0.5 data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
        />
        <label
          htmlFor="po-backed-toggle"
          className="cursor-pointer space-y-0.5 select-none"
        >
          <span className="flex items-center gap-1.5 text-sm font-semibold text-[#10231d]">
            <FileCheck2 className="h-4 w-4 text-[#087f70]" />
            Back this agreement with an issued Purchase Order
          </span>
          <span className="block text-xs text-[#68726d]">
            Optional. Links recurring cycles to an authorized PO so spending stays within the PO limit.
          </span>
        </label>
      </div>

      {enabled && (
        <div className="space-y-2.5 pt-1">
          <label className="block text-xs font-semibold text-[#10231d]">
            Purchase Order <span className="text-red-500">*</span>
          </label>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                disabled={!vendorId}
                className="h-10 w-full justify-between rounded-[10px] border-black/10 bg-white px-3 text-left text-sm font-normal text-[#10231d] hover:bg-gray-50 disabled:opacity-60"
              >
                <span className="truncate">
                  {!vendorId ? (
                    <span className="text-[#68726d]">Choose a supplier first</span>
                  ) : selectedPo ? (
                    <span className="font-semibold">
                      {selectedPo.poNumber} · {selectedPo.currency}
                    </span>
                  ) : value ? (
                    <span className="font-semibold">
                      Current PO · {value.slice(0, 8)}
                    </span>
                  ) : (
                    <span className="text-[#68726d]">
                      Select an issued purchase order…
                    </span>
                  )}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[var(--radix-popover-trigger-width)] min-w-[280px] rounded-xl border border-black/[0.08] p-2 shadow-lg"
            >
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search PO number…"
                  aria-label="Search purchase orders"
                  className="h-8.5 w-full rounded-lg border border-black/10 bg-[#fbfcfb] pl-8 pr-2.5 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
                />
              </div>

              {choices.isLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#68726d]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#087f70]" />
                  Loading purchase orders…
                </div>
              ) : choices.isError ? (
                <div role="alert" className="p-3 text-center text-xs text-red-700">
                  Could not load purchase orders.{" "}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => void choices.refetch()}
                  >
                    Retry
                  </button>
                </div>
              ) : items.length === 0 ? (
                <p className="py-5 text-center text-xs text-[#68726d]">
                  No eligible issued purchase orders found for this supplier.
                </p>
              ) : (
                <div className="max-h-56 space-y-1 overflow-y-auto">
                  {items.map((po) => {
                    const isSelected = po.purchaseOrderId === value;
                    const hasRemaining = po.remainingAmount != null;
                    const remainingNum = hasRemaining ? Number(po.remainingAmount) : null;
                    const isExhausted = remainingNum !== null && remainingNum <= 0;
                    return (
                      <button
                        key={po.purchaseOrderId}
                        type="button"
                        onClick={() => {
                          onChange(po.purchaseOrderId);
                          onSelectPo?.(po);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? "bg-[#f0faf8] text-[#087f70]"
                            : "hover:bg-gray-50 text-[#10231d]"
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate font-semibold">
                            {po.poNumber}
                            {po.description ? ` · ${po.description}` : ""}
                          </p>
                          <p className="text-[11px] text-[#68726d]">
                            {po.totalAmount != null
                              ? `Total ${formatCurrency(po.totalAmount, po.currency)} · `
                              : `${po.currency} · `}
                            {hasRemaining && (
                              <span
                                className={
                                  isExhausted
                                    ? "font-semibold text-red-600"
                                    : "font-semibold text-[#087f70]"
                                }
                              >
                                {isExhausted
                                  ? "Exhausted (0 remaining)"
                                  : `${formatCurrency(po.remainingAmount!, po.currency)} remaining`}
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusBadge status={po.status} />
                          {isSelected && <Check className="h-3.5 w-3.5 text-[#087f70]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {totalPages > 1 && (
                <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2 text-[11px] text-[#68726d]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="h-7 rounded-lg px-2.5 text-[11px]"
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
                    onClick={() => setPage((p) => p + 1)}
                    className="h-7 rounded-lg px-2.5 text-[11px]"
                  >
                    Next
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>

          {selectedPo && selectedPo.totalAmount != null && (
            <div className="rounded-xl border border-black/[0.06] bg-[#f9fbfa] px-3.5 py-2.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#10231d]">
                  {selectedPo.poNumber} Headroom
                </span>
                <span
                  className={
                    Number(selectedPo.remainingAmount || 0) <= 0
                      ? "font-bold text-red-600"
                      : "font-bold text-[#087f70]"
                  }
                >
                  {formatCurrency(selectedPo.remainingAmount ?? "0", selectedPo.currency)} remaining of{" "}
                  {formatCurrency(selectedPo.totalAmount, selectedPo.currency)}
                </span>
              </div>
              <p className="text-[11px] text-[#68726d]">
                Consumed: {formatCurrency(selectedPo.consumedAmount ?? "0", selectedPo.currency)}
                {selectedPo.reservedAmount && Number(selectedPo.reservedAmount) > 0
                  ? ` (includes ${formatCurrency(selectedPo.reservedAmount, selectedPo.currency)} reserved)`
                  : ""}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
