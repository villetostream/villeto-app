"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FileText,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BILL_TYPES } from "./bill-details";
import type { ManualBillEditorState } from "./useManualBillEditor";

const PAYMENT_TERM_PRESETS = [
  { days: 0, label: "Due on receipt (0 days)" },
  { days: 7, label: "Net 7" },
  { days: 15, label: "Net 15" },
  { days: 30, label: "Net 30" },
  { days: 45, label: "Net 45" },
  { days: 60, label: "Net 60" },
  { days: 90, label: "Net 90" },
] as const;

const PRESET_DAYS = new Set<number>(PAYMENT_TERM_PRESETS.map((p) => p.days));

export function BillProcurementBackingSection({
  editor: e,
  isPoMode,
  onSelectMode,
}: {
  editor: ManualBillEditorState;
  isPoMode: boolean;
  onSelectMode: (mode: "non_po" | "po_backed") => void;
}) {
  const [poOpen, setPoOpen] = useState(false);

  const {
    externalPayee,
    vendorId,
    vendorSiteId,
    selectedVendor,
    eligibleVendors,
    legalEntityId,
    setVendorSelection,
    nonPoReason,
    setNonPoReason,
  } = e;

  const poList = e.purchaseOrders.data?.data ?? [];
  const totalPages = e.purchaseOrders.data?.meta.totalPages ?? 1;
  const selectedPoSummary =
    poList.find((po) => po.purchaseOrderId === e.purchaseOrderId) ??
    e.selectedPo;

  return (
    <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-[#f8fafa]/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
            2. Procurement Backing
          </p>
          <p className="mt-0.5 text-[12px] text-[#68726d]">
            {externalPayee
              ? "External suppliers are billed as Standalone (Non-PO) standard bills."
              : "Choose whether this bill is standalone or linked to an issued purchase order."}
          </p>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            e.purchaseOrderId
              ? "bg-[#e7f6f2] text-[#087f70]"
              : "bg-black/[0.05] text-[#52605b]"
          }`}
        >
          {e.purchaseOrderId ? "PO-backed" : "Non-PO"}
        </span>
      </div>

      {/* Mode Selector for Registered Vendors */}
      {!externalPayee && vendorId && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onSelectMode("non_po")}
            className={`flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-all cursor-pointer ${
              !isPoMode
                ? "border-[#087f70] bg-white shadow-[0_1px_6px_rgba(8,127,112,0.12)]"
                : "border-black/[0.08] bg-white/70 hover:border-black/[0.16] hover:bg-white"
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                !isPoMode
                  ? "bg-[#e7f6f2] text-[#087f70]"
                  : "bg-[#f2f4f3] text-[#68726d]"
              }`}
            >
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#10231d]">
                Standalone (Non-PO)
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#68726d]">
                Enter bill details and line items directly without a PO.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMode("po_backed")}
            className={`flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-all cursor-pointer ${
              isPoMode
                ? "border-[#087f70] bg-white shadow-[0_1px_6px_rgba(8,127,112,0.12)]"
                : "border-black/[0.08] bg-white/70 hover:border-black/[0.16] hover:bg-white"
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                isPoMode
                  ? "bg-[#e7f6f2] text-[#087f70]"
                  : "bg-[#f2f4f3] text-[#68726d]"
              }`}
            >
              <FileCheck2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#10231d]">
                Match Purchase Order
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#68726d]">
                Link an issued PO to auto-load line items &amp; payment terms.
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Unified Searchable PO Combobox (only when PO-backed mode is active) */}
      {isPoMode && vendorId && !externalPayee && (
        <div className="space-y-3 rounded-[10px] border border-black/[0.08] bg-white p-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="bill-po"
              className="text-[12px] font-semibold text-[#10231d]"
            >
              Select Issued Purchase Order{" "}
              <span className="text-[#d33d44]">*</span>
            </label>

            <Popover open={poOpen} onOpenChange={setPoOpen}>
              <PopoverTrigger asChild>
                <button
                  id="bill-po"
                  type="button"
                  role="combobox"
                  aria-expanded={poOpen}
                  disabled={e.poLoading}
                  className="flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border border-black/[0.08] bg-white px-3 text-left text-[13px] transition-colors hover:border-black/[0.18] focus:border-[#087f70] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {selectedPoSummary ? (
                    <span className="flex items-center gap-2 truncate font-medium text-[#10231d]">
                      <span className="truncate">
                        {selectedPoSummary.poNumber}
                      </span>
                      {selectedPoSummary.currency && (
                        <span className="rounded bg-[#f2f4f3] px-1.5 py-0.5 text-[11px] font-semibold text-[#52605b]">
                          {selectedPoSummary.currency}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="truncate text-[#84908a]">
                      {e.purchaseOrders.isLoading
                        ? "Loading eligible purchase orders..."
                        : "Search and select an issued PO..."}
                    </span>
                  )}
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#68726d]" />
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="start"
                className="w-[var(--radix-popover-trigger-width)] p-0 rounded-[12px] border border-black/[0.08] shadow-lg"
              >
                {/* Search inside dropdown */}
                <div className="border-b border-black/[0.06] p-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#84908a]" />
                    <Input
                      aria-label="Search purchase orders"
                      placeholder="Filter by PO number..."
                      value={e.poSearch}
                      onChange={(event) => {
                        e.setPoSearch(event.target.value);
                        e.setPoPage(1);
                      }}
                      className="h-8 rounded-[8px] border-black/[0.08] pl-8 text-[12px]"
                    />
                  </div>
                </div>

                {/* Scrollable PO list */}
                <div className="max-h-56 overflow-y-auto p-1.5">
                  {e.purchaseOrders.isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-6 text-[12px] text-[#68726d]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#087f70]" />
                      Loading purchase orders...
                    </div>
                  ) : e.purchaseOrders.isError ? (
                    <div className="px-3 py-5 text-center space-y-1.5">
                      <p className="text-[12px] text-[#d33d44]">
                        Could not load purchase orders.
                      </p>
                      <button
                        type="button"
                        onClick={() => void e.purchaseOrders.refetch()}
                        className="text-[12px] font-semibold text-[#087f70] underline cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  ) : poList.length === 0 ? (
                    <div className="px-3 py-5 text-center text-[12px] text-[#68726d]">
                      {e.poSearch.trim()
                        ? `No purchase orders match "${e.poSearch.trim()}".`
                        : "No eligible issued purchase orders found for this supplier."}
                    </div>
                  ) : (
                    poList.map((po) => {
                      const isSelected =
                        po.purchaseOrderId === e.purchaseOrderId;
                      return (
                        <button
                          key={po.purchaseOrderId}
                          type="button"
                          onClick={() => {
                            setPoOpen(false);
                            void e.selectPurchaseOrder(po.purchaseOrderId);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[#e7f6f2] font-semibold text-[#087f70]"
                              : "text-[#10231d] hover:bg-[#f5f7f6]"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate">{po.poNumber}</span>
                            <span className="rounded bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-[#52605b]">
                              {po.currency}
                            </span>
                          </div>
                          {isSelected && (
                            <Check className="h-4 w-4 shrink-0 text-[#087f70]" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Pagination strictly inside the dropdown */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-black/[0.06] bg-[#f8fafa] px-2.5 py-2 text-[11px] text-[#68726d]">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={e.poPage <= 1 || e.purchaseOrders.isFetching}
                      onClick={() => e.setPoPage((p) => Math.max(1, p - 1))}
                      className="h-7 gap-1 px-2 text-[11px] font-semibold"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </Button>
                    <span className="font-medium">
                      Page {e.poPage} of {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={
                        e.poPage >= totalPages || e.purchaseOrders.isFetching
                      }
                      onClick={() =>
                        e.setPoPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="h-7 gap-1 px-2 text-[11px] font-semibold"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>

          {e.poLoading && (
            <div
              role="status"
              className="flex items-center gap-2 text-[12px] font-medium text-[#087f70]"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading PO line items and payment terms...
            </div>
          )}

          {e.purchaseOrderId && !e.poLoading && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#c8ece4] bg-[#f0faf8] px-3.5 py-2.5 text-[12px]">
              <div className="flex items-center gap-2 text-[#087f70]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Linked to{" "}
                  <strong>{e.selectedPo?.poNumber || "Selected PO"}</strong> —{" "}
                  {e.lineItems.length} line item
                  {e.lineItems.length === 1 ? "" : "s"} ready in Step 2 (Line
                  Items).
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={e.poLoading}
                onClick={() => void e.selectPurchaseOrder(e.purchaseOrderId!)}
                className="h-7 gap-1.5 rounded-[8px] border-[#087f70]/30 bg-white px-2.5 text-[11px] font-semibold text-[#087f70] hover:bg-[#e7f6f2]"
              >
                <RefreshCw className="h-3 w-3" />
                Reload PO Lines
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Non-PO Specific Fields (Vendor Site & Optional Reason) */}
      {!isPoMode && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {eligibleVendors?.siteRequired && vendorId && (
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[#10231d]">
                Vendor Invoicing Site <span className="text-[#d33d44]">*</span>
              </label>
              <Select
                value={vendorSiteId}
                onValueChange={(nextSiteId) =>
                  setVendorSelection((current) => ({
                    ...current,
                    entityId: legalEntityId,
                    vendorSiteId: nextSiteId,
                  }))
                }
              >
                <SelectTrigger className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]">
                  <SelectValue placeholder="Select an invoicing site" />
                </SelectTrigger>
                <SelectContent className="rounded-[10px]">
                  {selectedVendor?.sites.map((site) => (
                    <SelectItem
                      key={site.vendorSiteId}
                      value={site.vendorSiteId}
                      className="text-[13px]"
                    >
                      {site.name || site.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div
            className={`space-y-1.5 ${
              eligibleVendors?.siteRequired && vendorId ? "" : "sm:col-span-2"
            }`}
          >
            <label
              htmlFor="external-bill-no-po"
              className="text-[12px] font-semibold text-[#10231d]"
            >
              Reason for No Purchase Order{" "}
              <span className="font-normal text-[#84908a]">(Optional)</span>
            </label>
            <Input
              id="external-bill-no-po"
              value={nonPoReason}
              maxLength={1000}
              placeholder="e.g. One-off service engagement or recurring utility bill"
              onChange={(event) => setNonPoReason(event.target.value)}
              className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function BillClassificationAndTermsFields({
  editor: e,
}: {
  editor: ManualBillEditorState;
}) {
  const [customTermsActive, setCustomTermsActive] = useState(
    () =>
      e.paymentTermsDays != null && !PRESET_DAYS.has(e.paymentTermsDays),
  );

  const isCustomMode =
    customTermsActive ||
    (e.paymentTermsDays != null && !PRESET_DAYS.has(e.paymentTermsDays));

  const selectTermsValue =
    e.paymentTermsDays == null
      ? customTermsActive
        ? "custom"
        : ""
      : isCustomMode
        ? "custom"
        : String(e.paymentTermsDays);

  return (
    <>
      <div className="space-y-1.5">
        <label
          htmlFor="bill-type"
          className="text-[12px] font-semibold text-[#10231d]"
        >
          Bill Type <span className="text-[#d33d44]">*</span>
        </label>
        <Select value={e.billType} onValueChange={e.setBillType}>
          <SelectTrigger
            id="bill-type"
            className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]"
          >
            <SelectValue placeholder="Select bill type" />
          </SelectTrigger>
          <SelectContent className="rounded-[10px]">
            {BILL_TYPES.map(([value, label]) => (
              <SelectItem key={value} value={value} className="text-[13px]">
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="bill-department"
          className="text-[12px] font-semibold text-[#10231d]"
        >
          Department <span className="text-[#d33d44]">*</span>
        </label>
        <Select
          value={e.departmentId}
          onValueChange={e.setDepartmentId}
          disabled={e.departments.isLoading || !e.legalEntityId}
        >
          <SelectTrigger
            id="bill-department"
            className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]"
          >
            <SelectValue
              placeholder={
                e.departments.isLoading
                  ? "Loading departments..."
                  : "Select department"
              }
            />
          </SelectTrigger>
          <SelectContent className="rounded-[10px]">
            {e.departments.data?.map((d) => (
              <SelectItem
                key={d.departmentId}
                value={d.departmentId}
                className="text-[13px]"
              >
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] text-[#68726d]">
          Applies to every line item on this bill.
        </p>
        {e.departments.isError && (
          <button
            type="button"
            onClick={() => void e.departments.refetch()}
            className="text-[12px] font-medium text-[#d33d44] underline cursor-pointer"
          >
            Could not load departments. Retry
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="bill-payment-terms"
            className="text-[12px] font-semibold text-[#10231d]"
          >
            Payment Terms <span className="text-[#d33d44]">*</span>
          </label>
          {e.selectedPo?.paymentTerms.days != null && (
            <span className="rounded-full bg-[#e7f6f2] px-2 py-0.5 text-[10px] font-semibold text-[#087f70]">
              Inherited from PO
            </span>
          )}
        </div>

        {e.selectedPo?.paymentTerms.days != null ? (
          <Input
            id="bill-payment-terms"
            readOnly
            value={`${e.paymentTermsName} (${e.paymentTermsDays} days)`}
            className="h-10 rounded-[10px] border-black/[0.08] bg-[#f8fafa] text-[13px] text-[#10231d]"
          />
        ) : (
          <div className="flex items-center gap-2">
            <Select
              value={selectTermsValue}
              onValueChange={(val) => {
                if (val === "custom") {
                  setCustomTermsActive(true);
                  return;
                }
                setCustomTermsActive(false);
                e.setManualTermsDays(Number(val));
              }}
            >
              <SelectTrigger
                id="bill-payment-terms"
                className="h-10 w-full flex-1 rounded-[10px] border-black/[0.08] bg-white text-[13px]"
              >
                <SelectValue placeholder="Select payment terms" />
              </SelectTrigger>
              <SelectContent className="rounded-[10px]">
                {PAYMENT_TERM_PRESETS.map((preset) => (
                  <SelectItem
                    key={preset.days}
                    value={String(preset.days)}
                    className="text-[13px]"
                  >
                    {preset.label}
                  </SelectItem>
                ))}
                <SelectItem value="custom" className="text-[13px]">
                  Custom (enter days)
                </SelectItem>
              </SelectContent>
            </Select>

            {isCustomMode && (
              <Input
                aria-label="Custom payment terms in days"
                type="number"
                min={0}
                max={3650}
                step={1}
                placeholder="Days"
                value={e.paymentTermsDays ?? ""}
                onChange={(event) =>
                  e.setManualTermsDays(
                    event.target.value === ""
                      ? undefined
                      : Number(event.target.value),
                  )
                }
                className="h-10 w-24 shrink-0 rounded-[10px] border-black/[0.08] bg-white text-[13px]"
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}
