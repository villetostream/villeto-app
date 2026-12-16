"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  CheckCircle2,
  FileText,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { ExternalSupplierDetailsRequest } from "../ExternalSupplierDetailsRequest";
import { getApiErrorMessage } from "@/lib/types/api-error";
import {
  BillClassificationAndTermsFields,
  BillProcurementBackingSection,
} from "./BillCaptureFields";
import { BillSupplierPicker } from "./BillSupplierPicker";
import { MANUAL_BILL_ATTACHMENT_ACCEPT } from "./save";
import type { ManualBillEditorState } from "./useManualBillEditor";

function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ManualBillDetails({
  editor,
}: {
  editor: ManualBillEditorState;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { billPay } = useAuthorizationPolicies();
  const {
    invoiceId,
    workspaceEnabled,
    legalEntities,
    selectedEntityId,
    setSelectedEntityId,
    setVendorSelection,
    legalEntityId,
    vendorId,
    externalPayee,
    selectedVendor,
    eligibleVendors,
    vendorsLoading,
    vendorsError,
    vendorsLoadError,
    entitiesLoading,
    entitiesError,
    invoiceNumber,
    setInvoiceNumber,
    invoiceDate,
    setInvoiceDate,
    dueDate,
    setDueDate,
    description,
    setDescription,
    attachmentFile,
    existingAttachment,
    hasAttachment,
    submitEligibility,
    selectAttachmentFile,
  } = editor;

  const [poModeVendorId, setPoModeVendorId] = useState<string | null>(() =>
    editor.purchaseOrderId && vendorId ? vendorId : null,
  );

  const hasSupplier = Boolean(selectedVendor || externalPayee);
  const isPoMode = Boolean(
    vendorId &&
      !externalPayee &&
      (editor.purchaseOrderId || poModeVendorId === vendorId),
  );
  const readyForBillDetails =
    hasSupplier && (!isPoMode || Boolean(editor.purchaseOrderId));

  const selectedBadge = externalPayee
    ? externalPayee.canSubmitBill
      ? "External · Confirmed"
      : "External · Draft Only"
    : selectedVendor
      ? "Villeto Network"
      : undefined;

  return (
    <section aria-labelledby="bill-details-heading" className="space-y-5">
      <div>
        <h2
          id="bill-details-heading"
          className="text-[16px] font-bold text-[#10231d]"
        >
          Billing Information
        </h2>
        <p className="mt-0.5 text-[12px] text-[#68726d]">
          Select your supplier first, choose procurement backing, then complete
          the bill header details.
        </p>
      </div>

      {/* Section 1: Legal Entity & Supplier Selection */}
      <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-white p-4">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
            1. Supplier
          </p>
        </div>

        {!workspaceEnabled && legalEntities.length > 1 && (
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#10231d]">
              Legal Entity <span className="text-[#d33d44]">*</span>
            </label>
            <Select
              value={selectedEntityId}
              disabled={Boolean(invoiceId)}
              onValueChange={(nextEntityId) => {
                setSelectedEntityId(nextEntityId);
                setPoModeVendorId(null);
                setVendorSelection({
                  entityId: nextEntityId,
                  vendorId: "",
                  vendorSiteId: "",
                  externalPayee: null,
                });
              }}
            >
              <SelectTrigger className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]">
                <SelectValue placeholder="Select a legal entity" />
              </SelectTrigger>
              <SelectContent className="rounded-[10px]">
                {legalEntities.map((entity) => (
                  <SelectItem
                    key={entity.legalEntityId}
                    value={entity.legalEntityId}
                  >
                    {entity.legalName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="bill-vendor"
              className="text-[12px] font-semibold text-[#10231d]"
            >
              Vendor / External Supplier{" "}
              <span className="text-[#d33d44]">*</span>
            </label>
            <span className="text-[11px] text-[#68726d]">
              {externalPayee
                ? "External Directory Supplier"
                : selectedVendor
                  ? "Villeto Vendor Network"
                  : "Search approved vendors or add an external supplier"}
            </span>
          </div>
          <BillSupplierPicker
            key={legalEntityId}
            legalEntityId={legalEntityId}
            selectedName={externalPayee?.name ?? selectedVendor?.name}
            selectedBadge={selectedBadge}
            vendors={eligibleVendors?.vendors ?? []}
            vendorsLoading={vendorsLoading}
            vendorError={
              vendorsError
                ? getApiErrorMessage(
                    vendorsLoadError,
                    "Could not load Villeto vendors.",
                  )
                : undefined
            }
            onSelectVendor={(vendor) => {
              setPoModeVendorId(null);
              setVendorSelection({
                entityId: legalEntityId,
                vendorId: vendor.vendorId,
                vendorSiteId:
                  vendor.sites.length === 1 ? vendor.sites[0].vendorSiteId : "",
                externalPayee: null,
              });
            }}
            onSelectExternal={(payee) => {
              setPoModeVendorId(null);
              setVendorSelection({
                entityId: legalEntityId,
                vendorId: "",
                vendorSiteId: "",
                externalPayee: payee,
              });
            }}
          />
          {!legalEntityId && !entitiesLoading && (
            <p className="text-[12px] text-[#68726d]">
              {entitiesError
                ? "Could not load eligible legal entities. Try refreshing this page."
                : "Select a legal entity with finance access to add a bill."}
            </p>
          )}
        </div>

        {/* Immediate Draft-Only Notice & Inline External Supplier Controls */}
        {externalPayee?.canSubmitBill === false && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[12px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-[12px] text-amber-950"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="space-y-0.5">
              <p className="font-bold text-amber-950">
                Draft Only — Bill Submission Blocked Pending Finance
                Confirmation
              </p>
              <p className="leading-relaxed text-amber-900">
                You can capture and save this bill as a <strong>Draft</strong>,
                but it cannot be submitted for review until{" "}
                <strong>{externalPayee.name}</strong> submits bank details and
                Finance confirms them.
              </p>
            </div>
          </div>
        )}

        {externalPayee?.canSubmitBill === false &&
          legalEntityId &&
          billPay.canEditInvoice && (
            <ExternalSupplierDetailsRequest
              key={`${legalEntityId}:${externalPayee.externalPayeeId}`}
              legalEntityId={legalEntityId}
              externalPayeeId={externalPayee.externalPayeeId}
              supplierName={externalPayee.name}
              onConfirmed={() =>
                setVendorSelection((current) => ({
                  ...current,
                  externalPayee:
                    current.externalPayee?.externalPayeeId ===
                    externalPayee.externalPayeeId
                      ? {
                          ...current.externalPayee,
                          status: "manually_confirmed",
                          canSubmitBill: true,
                          submissionBlockerCode: undefined,
                        }
                      : current.externalPayee,
                }))
              }
            />
          )}
      </div>

      {/* Progressive Gate 1: Prompt until supplier is chosen */}
      {!hasSupplier ? (
        <div className="flex items-center gap-3 rounded-[12px] border border-dashed border-black/[0.12] bg-[#f9faf9] px-4 py-4 text-[12px] text-[#68726d]">
          <ArrowDown className="h-4 w-4 shrink-0 text-[#087f70]" />
          <span>
            Select a <strong>Vendor or External Supplier</strong> above to
            choose procurement backing and enter bill details.
          </span>
        </div>
      ) : (
        <>
          {/* Section 2: Invoice Document */}
          <div className="space-y-3 rounded-[12px] border border-black/[0.07] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                    2. Invoice Document
                  </p>
                  {hasAttachment ? (
                    <span className="rounded-full bg-[#e7f6f2] px-2.5 py-0.5 text-[10px] font-bold text-[#087f70]">
                      Attached
                    </span>
                  ) : submitEligibility.requiresDocument ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                      Required to Submit
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#eef1f0] px-2.5 py-0.5 text-[10px] font-bold text-[#52605b]">
                      Optional (PO-backed)
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#68726d]">
                  {submitEligibility.requiresDocument
                    ? "Attach the invoice (PDF, JPG, or PNG up to 15 MB) to enable submission. Without it, you can only save as a draft."
                    : "Optional for PO-backed bills. Attach a PDF, JPG, or PNG (up to 15 MB) if you have the invoice file."}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="manual-bill-attachment-input"
                  type="file"
                  accept={MANUAL_BILL_ATTACHMENT_ACCEPT}
                  aria-label="Choose invoice document"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    if (file) selectAttachmentFile(file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-[10px] border-black/[0.08] px-3.5 text-[12px] font-semibold text-[#10231d]"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  {attachmentFile ? "Replace File" : "Attach Invoice"}
                </Button>
              </div>
            </div>

            {attachmentFile ? (
              <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#c8ece4] bg-[#f0faf8]/70 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-[#087f70]" />
                  <div className="min-w-0">
                    <p
                      className="truncate text-[12px] font-semibold text-[#10231d]"
                      title={attachmentFile.name}
                    >
                      {attachmentFile.name}
                    </p>
                    <p className="text-[11px] text-[#68726d]">
                      {formatAttachmentSize(attachmentFile.size)} · Ready to
                      upload
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Remove selected invoice document"
                  onClick={() => selectAttachmentFile(null)}
                  className="rounded-md p-1 text-[#68726d] hover:bg-black/[0.05] hover:text-[#10231d]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : existingAttachment ? (
              <div className="flex items-center gap-2.5 rounded-[10px] border border-[#c8ece4] bg-[#f0faf8]/70 px-3.5 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087f70]" />
                <div className="min-w-0">
                  <p
                    className="truncate text-[12px] font-semibold text-[#10231d]"
                    title={existingAttachment.filename}
                  >
                    {existingAttachment.filename}
                  </p>
                  <p className="text-[11px] text-[#68726d]">
                    Already attached to this draft
                  </p>
                </div>
              </div>
            ) : submitEligibility.requiresDocument ? (
              <div className="rounded-[10px] border border-dashed border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[12px] text-amber-900">
                No invoice attached yet — only <strong>Save Draft</strong> will
                be available at the final step until you attach the invoice
                document.
              </div>
            ) : null}
          </div>

          {/* Section 3: Procurement Backing (Non-PO vs PO-backed) */}
          <BillProcurementBackingSection
            editor={editor}
            isPoMode={isPoMode}
            onSelectMode={(mode) => {
              if (mode === "po_backed") {
                setPoModeVendorId(vendorId);
              } else {
                setPoModeVendorId(null);
                if (editor.purchaseOrderId) {
                  void editor.selectPurchaseOrder("non_po");
                }
              }
            }}
          />

          {/* Progressive Gate 2: When PO-backed is chosen, wait for PO selection */}
          {!readyForBillDetails ? (
            <div className="flex items-center gap-3 rounded-[12px] border border-dashed border-[#087f70]/30 bg-[#f0faf8]/60 px-4 py-4 text-[12px] text-[#087f70]">
              <ArrowDown className="h-4 w-4 shrink-0" />
              <span>
                Select an issued <strong>Purchase Order</strong> above to load
                its payment terms and line items, then complete the bill details.
              </span>
            </div>
          ) : (
            /* Section 4: Bill Details & Dates */
            <div className="space-y-4 rounded-[12px] border border-black/[0.07] bg-white p-4">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#087f70]">
                  4. Bill Details &amp; Dates
                </p>
                <p className="mt-0.5 text-[12px] text-[#68726d]">
                  Classify the bill, set payment terms, and confirm the invoice
                  dates.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                <BillClassificationAndTermsFields editor={editor} />

                <div className="space-y-1.5">
                  <label
                    htmlFor="bill-invoice-number"
                    className="text-[12px] font-semibold text-[#10231d]"
                  >
                    Invoice Number <span className="text-[#d33d44]">*</span>
                  </label>
                  <Input
                    id="bill-invoice-number"
                    value={invoiceNumber}
                    placeholder="e.g. INV-2026-1042"
                    onChange={(event) => setInvoiceNumber(event.target.value)}
                    className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-semibold text-[#10231d]">
                    Invoice Date <span className="text-[#d33d44]">*</span>
                  </label>
                  <DatePicker
                    date={invoiceDate}
                    setDate={setInvoiceDate}
                    placeholder="Select invoice date"
                    className="rounded-[10px] border-black/[0.08] text-[13px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[12px] font-semibold text-[#10231d]">
                      Due Date
                    </label>
                    {editor.dueDateOverridden && (
                      <button
                        type="button"
                        onClick={() => setDueDate(undefined)}
                        className="text-[11px] font-semibold text-[#087f70] hover:underline cursor-pointer"
                      >
                        Reset to calculated
                      </button>
                    )}
                  </div>
                  <DatePicker
                    date={dueDate}
                    setDate={setDueDate}
                    placeholder="Select due date"
                    className="rounded-[10px] border-black/[0.08] text-[13px]"
                  />
                  <p className="text-[11px] text-[#68726d]">
                    {editor.dueDateOverridden
                      ? "Due date manually overridden."
                      : "Auto-calculated from invoice date and payment terms."}
                  </p>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="bill-description"
                    className="text-[12px] font-semibold text-[#10231d]"
                  >
                    Description / Notes{" "}
                    <span className="font-normal text-[#84908a]">
                      (Optional)
                    </span>
                  </label>
                  <Input
                    id="bill-description"
                    placeholder="e.g. Monthly office maintenance services"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
