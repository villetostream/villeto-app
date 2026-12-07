"use client";

import { ShieldAlert } from "lucide-react";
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
import { BillSupplierPicker } from "./BillSupplierPicker";
import type { ManualBillEditorState } from "./useManualBillEditor";

export function ManualBillDetails({
  editor,
}: {
  editor: ManualBillEditorState;
}) {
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
    vendorSiteId,
    externalPayee,
    nonPoReason,
    setNonPoReason,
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
  } = editor;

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
          Select a Villeto vendor or external supplier and enter the standard
          bill header details.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        {!workspaceEnabled && legalEntities.length > 1 && (
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-[12px] font-semibold text-[#10231d]">
              Legal Entity <span className="text-[#d33d44]">*</span>
            </label>
            <Select
              value={selectedEntityId}
              disabled={Boolean(invoiceId)}
              onValueChange={(nextEntityId) => {
                setSelectedEntityId(nextEntityId);
                setVendorSelection({
                  entityId: nextEntityId,
                  vendorId: "",
                  vendorSiteId: "",
                  externalPayee: null,
                });
              }}
            >
              <SelectTrigger className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px]">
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

        {/* Vendor / External Supplier Picker */}
        <div className="space-y-1.5 sm:col-span-2">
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
            onSelectVendor={(vendor) =>
              setVendorSelection({
                entityId: legalEntityId,
                vendorId: vendor.vendorId,
                vendorSiteId:
                  vendor.sites.length === 1 ? vendor.sites[0].vendorSiteId : "",
                externalPayee: null,
              })
            }
            onSelectExternal={(payee) =>
              setVendorSelection({
                entityId: legalEntityId,
                vendorId: "",
                vendorSiteId: "",
                externalPayee: payee,
              })
            }
          />
          {!legalEntityId && !entitiesLoading && (
            <p className="text-[12px] text-[#68726d]">
              {entitiesError
                ? "Could not load eligible legal entities. Try refreshing this page."
                : "Select a legal entity with finance access to add a bill."}
            </p>
          )}
        </div>

        {/* Draft-only notice & inline external supplier link/review controls */}
        {externalPayee?.canSubmitBill === false && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[12px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-[12px] text-amber-950 sm:col-span-2"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="space-y-0.5">
              <p className="font-bold text-amber-950">
                Draft Only — Bill Submission Blocked Pending Finance Confirmation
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
              className="sm:col-span-2"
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

        {/* Procurement Backing Type (UI-aligned with demo; non-PO active until backend backing types are enabled) */}
        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-[#10231d]">
            Procurement Backing
          </label>
          <Select value="non_po" onValueChange={() => undefined}>
            <SelectTrigger className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-[10px]">
              <SelectItem value="non_po" className="text-[13px]">
                Standalone (Non-PO)
              </SelectItem>
              {!externalPayee && (
                <SelectItem
                  value="po_backed"
                  disabled
                  className="text-[13px]"
                >
                  Match Approved Purchase Order (Coming Soon)
                </SelectItem>
              )}
              {externalPayee && (
                <SelectItem
                  value="internal_purchase_approval"
                  disabled
                  className="text-[13px]"
                >
                  Link Internal Purchase Approval (Coming Soon)
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Vendor Site (when siteRequired for network vendor) */}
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
              <SelectTrigger className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px]">
                <SelectValue placeholder="Select an invoicing site" />
              </SelectTrigger>
              <SelectContent className="rounded-[10px]">
                {selectedVendor?.sites.map((site) => (
                  <SelectItem key={site.vendorSiteId} value={site.vendorSiteId}>
                    {site.name || site.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Reason for No Purchase Order (External Suppliers) */}
        {externalPayee && (
          <div className="space-y-1.5">
            <label
              htmlFor="external-bill-no-po"
              className="text-[12px] font-semibold text-[#10231d]"
            >
              Reason for No Purchase Order
            </label>
            <Input
              id="external-bill-no-po"
              value={nonPoReason}
              maxLength={1000}
              placeholder="e.g. One-off service engagement without PO"
              onChange={(event) => setNonPoReason(event.target.value)}
              className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
            />
          </div>
        )}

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
          <label className="text-[12px] font-semibold text-[#10231d]">
            Due Date{" "}
            <span className="font-normal text-[#84908a]">(Optional)</span>
          </label>
          <DatePicker
            date={dueDate}
            setDate={setDueDate}
            placeholder="Select due date"
            className="rounded-[10px] border-black/[0.08] text-[13px]"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor="bill-description"
            className="text-[12px] font-semibold text-[#10231d]"
          >
            Description / Notes{" "}
            <span className="font-normal text-[#84908a]">(Optional)</span>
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
    </section>
  );
}
