"use client";

import { useState } from "react";
import { Building2, FileText, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EditableBillLineItem } from "./types";
import type { ManualBillEditorState } from "./useManualBillEditor";

const UI_LEDGER_ACCOUNTS = [
  "5010 · General Operating Expenses",
  "5020 · Professional & Consulting Fees",
  "5030 · Office Supplies & Consumables",
  "5040 · IT Hardware & Software",
  "5050 · Facilities, Maintenance & Utilities",
  "5060 · Logistics & Fleet",
  "5070 · Marketing & Advertising",
] as const;

const UI_VAT_OPTIONS = [
  { code: "VAT0", label: "0% Exempt / Zero-Rated", rate: 0 },
  { code: "VAT75", label: "7.5% Standard VAT", rate: 7.5 },
] as const;

const UI_WHT_OPTIONS = [
  { code: "WHT0", label: "0% No WHT", rate: 0 },
  { code: "WHT5", label: "5% Supply / Services WHT", rate: 5 },
  { code: "WHT10", label: "10% Professional / Technical WHT", rate: 10 },
] as const;

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ManualBillLines({ editor }: { editor: ManualBillEditorState }) {
  const { lineItems, setLineItems, updateLineItem, currency, lineSubtotal } =
    editor;

  const [showStageModal, setShowStageModal] = useState(false);
  const [stagedItems, setStagedItems] = useState<EditableBillLineItem[]>([]);
  const [itemDesc, setItemDesc] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemUnitPrice, setItemUnitPrice] = useState("");
  const [itemUom, setItemUom] = useState("unit");
  const [itemGlAccount, setItemGlAccount] = useState<string>(
    UI_LEDGER_ACCOUNTS[0],
  );
  const [itemVatCode, setItemVatCode] = useState<string>("VAT0");
  const [itemWhtCode, setItemWhtCode] = useState<string>("WHT0");

  const totals = lineItems.reduce(
    (acc, item) => {
      const sub = item.quantity * (item.unitPrice || 0);
      const vat =
        item.taxAmount != null
          ? Number(item.taxAmount)
          : Math.round((sub * (item.uiVatRate || 0)) / 100);
      const wht = Math.round((sub * (item.uiWhtRate || 0)) / 100);
      acc.subtotal += sub;
      acc.vat += vat;
      acc.wht += wht;
      return acc;
    },
    { subtotal: 0, vat: 0, wht: 0 },
  );
  const netPayable = Math.max(0, totals.subtotal + totals.vat - totals.wht);

  function resetItemForm() {
    setItemDesc("");
    setItemQty("1");
    setItemUnitPrice("");
    setItemUom("unit");
  }

  function handleStageItem() {
    const qty = Number(itemQty);
    const price = Number(itemUnitPrice);
    if (
      !itemDesc.trim() ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      toast.error("Enter item description, quantity > 0, and unit price > 0.");
      return;
    }

    const vatObj =
      UI_VAT_OPTIONS.find((t) => t.code === itemVatCode) ?? UI_VAT_OPTIONS[0];
    const whtObj =
      UI_WHT_OPTIONS.find((w) => w.code === itemWhtCode) ?? UI_WHT_OPTIONS[0];

    setStagedItems((prev) => [
      ...prev,
      {
        description: itemDesc.trim(),
        quantity: qty,
        unitPrice: price,
        uiUnitOfMeasure: itemUom.trim() || "unit",
        uiGlAccount: itemGlAccount,
        uiVatRate: vatObj.rate,
        uiWhtRate: whtObj.rate,
      },
    ]);
    resetItemForm();
  }

  function handleCommitStagedItems() {
    if (stagedItems.length === 0) return;
    setLineItems((prev) => [...prev, ...stagedItems]);
    toast.success(`Added ${stagedItems.length} line item(s) to bill.`);
    setStagedItems([]);
    setShowStageModal(false);
  }

  function handleModalOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setStagedItems([]);
      resetItemForm();
    }
    setShowStageModal(nextOpen);
  }

  return (
    <section aria-labelledby="bill-lines-heading" className="space-y-4">
      {/* Header matching Demo Step 2 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2
            id="bill-lines-heading"
            className="text-[16px] font-bold text-[#10231d]"
          >
            Request Items
          </h2>
          <span className="rounded-full bg-[#f3f5f4] px-2.5 py-0.5 text-[11px] font-bold text-[#52605b]">
            {lineItems.length}
          </span>
        </div>
        {editor.purchaseOrderId ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={editor.poLoading}
            onClick={() => void editor.selectPurchaseOrder(editor.purchaseOrderId!)}
            className="h-9 gap-1.5 rounded-[10px] border-[#087f70]/40 text-[12px] font-semibold text-[#087f70] hover:bg-[#f0faf8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload PO Lines
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowStageModal(true)}
            className="h-9 gap-1.5 rounded-[10px] border-[#087f70]/40 text-[12px] font-semibold text-[#087f70] hover:bg-[#f0faf8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item(s)
          </Button>
        )}
      </div>

      {editor.purchaseOrderId && (
        <p className="text-[12px] text-[#68726d]">
          Reduce quantities or remove items for partial billing. PO source lines
          and issued prices are retained.
        </p>
      )}
      {/* Empty State or Line Items Table */}
      {lineItems.length === 0 ? (
        <div className="space-y-2.5 rounded-[12px] border border-dashed border-black/[0.12] bg-[#f9faf9] px-6 py-11 text-center">
          <FileText className="mx-auto h-8 w-8 text-[#c2ccc8]" />
          <p className="text-[13px] font-semibold text-[#10231d]">
            {editor.purchaseOrderId
              ? "No billable PO items selected"
              : "No line items added yet"}
          </p>
          <p className="mx-auto max-w-sm text-[12px] text-[#68726d]">
            {editor.purchaseOrderId
              ? "Reload the linked PO lines to restore items, or return to Billing Information to choose another PO."
              : "Use the staged line-item drawer to add items with quantity, unit price, and tax preview."}
          </p>
          {editor.purchaseOrderId ? (
            <Button
              type="button"
              size="sm"
              disabled={editor.poLoading}
              onClick={() =>
                void editor.selectPurchaseOrder(editor.purchaseOrderId!)
              }
              className="mt-1 h-9 gap-1.5 rounded-[10px] bg-[#087f70] px-4 text-[12px] font-semibold text-white hover:bg-[#076b5e]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload PO Lines
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => setShowStageModal(true)}
              className="mt-1 h-9 gap-1.5 rounded-[10px] bg-[#087f70] px-4 text-[12px] font-semibold text-white hover:bg-[#076b5e]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item(s)
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[12px] border border-black/[0.08]">
          <table className="w-full min-w-[600px] text-left text-[12px]">
            <thead className="border-b border-black/[0.06] bg-[#f8fafa] text-[10px] font-semibold uppercase tracking-wide text-[#68726d]">
              <tr>
                <th className="px-3.5 py-2.5">Description &amp; GL Account</th>
                <th className="px-3.5 py-2.5">Qty</th>
                <th className="px-3.5 py-2.5 text-right">Unit Price</th>
                <th className="px-3.5 py-2.5 text-right">VAT / WHT</th>
                <th className="px-3.5 py-2.5 text-right">Subtotal</th>
                <th className="px-2.5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {lineItems.map((item, index) => {
                const sub = item.quantity * (item.unitPrice || 0);
                return (
                  <tr key={`${item.description}-${index}`}>
                    <td className="px-3.5 py-3">
                      <p className="font-semibold text-[#10231d]">
                        {item.description}
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        {item.uiGlAccount || "Standard Expense"}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 text-[#10231d]">
                      {editor.purchaseOrderId ? (
                        <div className="space-y-1">
                          <Input
                            aria-label={`Quantity for ${item.description}`}
                            type="number"
                            min="0"
                            max={item.remainingQuantity}
                            step="any"
                            value={item.quantity || ""}
                            onChange={(event) =>
                              updateLineItem(index, {
                                quantity: Number(event.target.value),
                              })
                            }
                            className="h-9 w-24 rounded-[10px] text-[12px]"
                          />
                          {item.remainingQuantity != null && (
                            <p className="text-[11px] text-[#68726d]">
                              Available: {item.remainingQuantity}
                            </p>
                          )}
                        </div>
                      ) : (
                        <>
                          {item.quantity} {item.uiUnitOfMeasure || "unit"}
                        </>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono text-[#10231d]">
                      {formatMoney(currency, item.unitPrice || 0)}
                    </td>
                    <td className="px-3.5 py-3 text-right text-[11px]">
                      <span className="block text-emerald-700">
                        {item.taxAmount != null
                          ? `+${formatMoney(currency, Number(item.taxAmount))} tax`
                          : `+${item.uiVatRate ?? 0}% VAT`}
                      </span>
                      {item.taxAmount == null && (
                        <span className="block text-amber-700">
                          -{item.uiWhtRate ?? 0}% WHT
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono font-bold text-[#10231d]">
                      {formatMoney(currency, sub)}
                    </td>
                    <td className="px-2.5 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Remove line item ${index + 1}`}
                        onClick={() =>
                          setLineItems((prev) =>
                            prev.filter((_, i) => i !== index),
                          )
                        }
                        className="rounded-md p-1 text-[#d33d44] hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Totals Breakdown Bar matching Demo */}
      <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-black/[0.06] bg-[#f7faf9] p-4 sm:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase text-[#68726d]">
            Subtotal
          </p>
          <p className="mt-0.5 text-[14px] font-bold text-[#10231d]">
            {formatMoney(currency, lineSubtotal)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-[#68726d]">
            Input VAT (+)
          </p>
          <p className="mt-0.5 text-[14px] font-bold text-emerald-700">
            +{formatMoney(currency, totals.vat)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-[#68726d]">
            WHT Retained (-)
          </p>
          <p className="mt-0.5 text-[14px] font-bold text-amber-700">
            -{formatMoney(currency, totals.wht)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-[#087f70]">
            Net Payable to Vendor
          </p>
          <p className="mt-0.5 text-[14px] font-extrabold text-[#087f70]">
            {formatMoney(currency, netPayable)}
          </p>
        </div>
      </div>

      {/* 2-Pane Staged Line Items Modal (Matches Bill Pay Demo Spec) */}
      <Dialog open={showStageModal} onOpenChange={handleModalOpenChange}>
        <DialogContent className="sm:max-w-3xl w-[95vw] rounded-[16px] p-6">
          <DialogHeader>
            <DialogTitle className="text-[16px] font-bold text-[#10231d]">
              Add Line Items
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[#68726d]">
              Stage one or more items below, then click Save All to Line Items.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-5 py-2 md:grid-cols-2">
            {/* Left Pane: New Item Form */}
            <div className="min-w-0 space-y-3">
              <p className="text-[12px] font-bold text-[#10231d]">
                New Item Details
              </p>

              <div className="space-y-1">
                <Label
                  htmlFor="stage-item-desc"
                  className="text-[12px] font-semibold text-[#10231d]"
                >
                  Item Description <span className="text-[#d33d44]">*</span>
                </Label>
                <Input
                  id="stage-item-desc"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  placeholder="e.g. Office Maintenance Service"
                  className="h-9 rounded-[10px] border-black/[0.08] text-[12px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <Label
                    htmlFor="stage-item-qty"
                    className="text-[12px] font-semibold text-[#10231d]"
                  >
                    Quantity <span className="text-[#d33d44]">*</span>
                  </Label>
                  <Input
                    id="stage-item-qty"
                    type="number"
                    min="0"
                    step="any"
                    value={itemQty}
                    onChange={(e) => setItemQty(e.target.value)}
                    className="h-9 rounded-[10px] border-black/[0.08] text-[12px]"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label
                    htmlFor="stage-item-price"
                    className="text-[12px] font-semibold text-[#10231d]"
                  >
                    Unit Price ({currency}){" "}
                    <span className="text-[#d33d44]">*</span>
                  </Label>
                  <Input
                    id="stage-item-price"
                    type="number"
                    min="0"
                    step="any"
                    value={itemUnitPrice}
                    onChange={(e) => setItemUnitPrice(e.target.value)}
                    placeholder="125000"
                    className="h-9 rounded-[10px] border-black/[0.08] text-[12px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <Label
                    htmlFor="stage-item-uom"
                    className="text-[12px] font-semibold text-[#10231d]"
                  >
                    Unit of Measure
                  </Label>
                  <Input
                    id="stage-item-uom"
                    value={itemUom}
                    onChange={(e) => setItemUom(e.target.value)}
                    placeholder="unit, kg, box"
                    className="h-9 rounded-[10px] border-black/[0.08] text-[12px]"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label className="text-[12px] font-semibold text-[#10231d]">
                    GL Ledger Account
                  </Label>
                  <Select
                    value={itemGlAccount}
                    onValueChange={setItemGlAccount}
                  >
                    <SelectTrigger className="h-9 w-full min-w-0 rounded-[10px] border-black/[0.08] bg-white text-[12px] [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-[10px]">
                      {UI_LEDGER_ACCOUNTS.map((gl) => (
                        <SelectItem key={gl} value={gl} className="text-[12px]">
                          {gl}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <Label className="text-[12px] font-semibold text-[#10231d]">
                    VAT
                  </Label>
                  <Select value={itemVatCode} onValueChange={setItemVatCode}>
                    <SelectTrigger className="h-9 w-full min-w-0 rounded-[10px] border-black/[0.08] bg-white text-[12px] [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-[10px]">
                      {UI_VAT_OPTIONS.map((t) => (
                        <SelectItem
                          key={t.code}
                          value={t.code}
                          className="text-[12px]"
                        >
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-1">
                  <Label className="text-[12px] font-semibold text-[#10231d]">
                    Withholding Tax (WHT)
                  </Label>
                  <Select value={itemWhtCode} onValueChange={setItemWhtCode}>
                    <SelectTrigger className="h-9 w-full min-w-0 rounded-[10px] border-black/[0.08] bg-white text-[12px] [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-[10px]">
                      {UI_WHT_OPTIONS.map((w) => (
                        <SelectItem
                          key={w.code}
                          value={w.code}
                          className="text-[12px]"
                        >
                          {w.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleStageItem}
                className="h-9 w-full gap-1.5 rounded-[10px] border-[#087f70]/50 text-[12px] font-semibold text-[#087f70] hover:bg-[#f0faf8]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add to Staged Items
              </Button>
            </div>

            {/* Right Pane: Staged Items List */}
            <div className="flex min-h-[260px] min-w-0 flex-col justify-between rounded-[12px] border border-black/[0.06] bg-[#f8fafa] p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#10231d]">
                    Staged Items
                  </span>
                  <span className="rounded-full bg-[#e7f6f2] px-2 py-0.5 text-[10px] font-bold text-[#087f70]">
                    {stagedItems.length}
                  </span>
                </div>

                {stagedItems.length === 0 ? (
                  <div className="space-y-1 py-12 text-center text-[#68726d]">
                    <Building2 className="mx-auto h-6 w-6 text-[#c2ccc8]" />
                    <p className="text-[12px] font-semibold text-[#10231d]">
                      No items staged yet
                    </p>
                    <p className="text-[11px]">
                      Fill out the form to add items to your staging list.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                    {stagedItems.map((s, idx) => (
                      <div
                        key={`${s.description}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-[10px] border border-black/[0.08] bg-white p-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-bold text-[#10231d]">
                            {s.description}
                          </p>
                          <p className="truncate text-[10px] text-[#68726d]">
                            {s.quantity} ×{" "}
                            {formatMoney(currency, s.unitPrice || 0)} ·{" "}
                            {s.uiGlAccount}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono text-[12px] font-bold text-[#087f70]">
                            {formatMoney(
                              currency,
                              s.quantity * (s.unitPrice || 0),
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setStagedItems((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="text-[#d33d44] hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-black/[0.06] pt-3">
            <span className="text-[12px] text-[#68726d]">
              {stagedItems.length === 0
                ? "No items staged yet"
                : `${stagedItems.length} item(s) ready to save`}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleModalOpenChange(false)}
                className="h-9 rounded-[10px] text-[12px]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={stagedItems.length === 0}
                onClick={handleCommitStagedItems}
                className="h-9 rounded-[10px] bg-[#087f70] text-[12px] font-semibold text-white hover:bg-[#076b5e]"
              >
                Save All to Line Items
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
