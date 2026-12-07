"use client";

import { BillCaptureFields } from "./BillCaptureFields";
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

  return (
    <section aria-labelledby="bill-details-heading">
      <h2
        id="bill-details-heading"
        className="mb-5 text-[18px] font-bold text-[#10231d]"
      >
        Bill details
      </h2>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        {!workspaceEnabled && legalEntities.length > 1 && (
          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-[#10231d]">
              Legal Entity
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
              <SelectTrigger className="h-10 rounded-[8px] border-black/[0.08] text-[13px]">
                <SelectValue placeholder="Select a legal entity" />
              </SelectTrigger>
              <SelectContent>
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
          <label
            htmlFor="bill-vendor"
            className="text-[13px] font-medium text-[#10231d]"
          >
            Vendor
          </label>
          <BillSupplierPicker
            key={legalEntityId}
            legalEntityId={legalEntityId}
            selectedName={externalPayee?.name ?? selectedVendor?.name}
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
            <p className="text-xs text-[#68726d]">
              {entitiesError
                ? "Could not load eligible legal entities. Try refreshing this page."
                : "Select a legal entity with finance access to add a bill."}
            </p>
          )}
        </div>

        <BillCaptureFields editor={editor} />

        {externalPayee && (
          <div className="space-y-1.5">
            <label
              htmlFor="external-bill-no-po"
              className="text-[13px] font-medium text-[#10231d]"
            >
              Reason for no purchase order
            </label>
            <Input
              id="external-bill-no-po"
              value={nonPoReason}
              maxLength={1000}
              onChange={(event) => setNonPoReason(event.target.value)}
            />
          </div>
        )}

        {externalPayee?.canSubmitBill === false && (
          <p
            role="status"
            className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 sm:col-span-2"
          >
            Draft only. This bill can be submitted after the external supplier
            is manually confirmed by Finance.
          </p>
        )}

        {externalPayee?.canSubmitBill === false &&
          legalEntityId &&
          billPay.canEditInvoice && (
            <ExternalSupplierDetailsRequest
              className="sm:col-span-2"
              key={`${legalEntityId}:${externalPayee.externalPayeeId}`}
              legalEntityId={legalEntityId}
              externalPayeeId={externalPayee.externalPayeeId}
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

        {eligibleVendors?.siteRequired &&
          vendorId &&
          !editor.purchaseOrderId && (
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#10231d]">
                Vendor Site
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
                <SelectTrigger className="h-10 rounded-[8px] border-black/[0.08] text-[13px]">
                  <SelectValue placeholder="Select an invoicing site" />
                </SelectTrigger>
                <SelectContent>
                  {selectedVendor?.sites.map((site) => (
                    <SelectItem
                      key={site.vendorSiteId}
                      value={site.vendorSiteId}
                    >
                      {site.name || site.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

        <div className="space-y-1.5">
          <label
            htmlFor="bill-invoice-number"
            className="text-[13px] font-medium text-[#10231d]"
          >
            Invoice Number
          </label>
          <Input
            id="bill-invoice-number"
            value={invoiceNumber}
            onChange={(event) => setInvoiceNumber(event.target.value)}
            className="h-10 rounded-[8px] border-black/[0.08] text-[13px]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[13px] font-medium text-[#10231d]">
            Invoice Date
          </label>
          <DatePicker
            date={invoiceDate}
            setDate={setInvoiceDate}
            className="rounded-[8px] border-black/[0.08] text-[13px]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[13px] font-medium text-[#10231d]">
            Due Date
          </label>
          <DatePicker
            date={dueDate}
            setDate={setDueDate}
            className="rounded-[8px] border-black/[0.08] text-[13px]"
          />
          <p className="text-xs text-[#68726d]">
            {editor.dueDateOverridden
              ? "Due date manually overridden."
              : "Calculated from invoice date and payment terms. You can change it."}
          </p>
          {editor.dueDateOverridden && (
            <button
              type="button"
              onClick={() => setDueDate(undefined)}
              className="text-xs text-[#087f70] underline"
            >
              Use calculated due date
            </button>
          )}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor="bill-description"
            className="text-[13px] font-medium text-[#10231d]"
          >
            Description (Optional)
          </label>
          <Input
            id="bill-description"
            placeholder="e.g. Office supplies"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="h-10 rounded-[8px] border-black/[0.08] text-[13px]"
          />
        </div>
      </div>
    </section>
  );
}
