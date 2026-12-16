"use client";

import { format } from "date-fns";
import { Building2, CheckCircle2, Landmark, ShieldAlert } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { useExternalSupplierInvitation } from "../../external-payees/queries";
import { ExternalSupplierDetailsRequest } from "../ExternalSupplierDetailsRequest";
import { BILL_TYPES } from "./bill-details";
import type { ManualBillEditorState } from "./useManualBillEditor";

export function ManualBillPaymentStep({
  editor,
}: {
  editor: ManualBillEditorState;
}) {
  const { billPay } = useAuthorizationPolicies();
  const {
    legalEntityId,
    legalEntities,
    selectedVendor,
    vendorSiteId,
    externalPayee,
    setVendorSelection,
    invoiceNumber,
    invoiceDate,
    dueDate,
    lineItems,
    lineSubtotal,
    currency,
    attachmentFile,
    existingAttachment,
    hasAttachment,
    submitEligibility,
  } = editor;

  const legalEntity = legalEntities.find(
    (entity) => entity.legalEntityId === legalEntityId,
  );
  const selectedSite = selectedVendor?.sites.find(
    (site) => site.vendorSiteId === vendorSiteId,
  );

  const invitationQuery = useExternalSupplierInvitation(
    legalEntityId,
    externalPayee?.externalPayeeId || "",
    Boolean(externalPayee && legalEntityId && billPay.canEditInvoice),
  );

  const maskedAccount =
    invitationQuery.data &&
    (invitationQuery.data.status === "submitted" ||
      invitationQuery.data.status === "manually_confirmed")
      ? invitationQuery.data.maskedIdentifier
      : null;

  const supplierName =
    externalPayee?.name || selectedVendor?.name || "Not selected";

  return (
    <section aria-labelledby="bill-payment-heading" className="space-y-5">
      <div>
        <h2
          id="bill-payment-heading"
          className="text-[16px] font-bold text-[#10231d]"
        >
          Payment Details &amp; Summary
        </h2>
        <p className="mt-0.5 text-[12px] text-[#68726d]">
          Review the settlement destination and bill summary before saving as
          draft or submitting for review.
        </p>
      </div>

      {/* Payment Method (UI aligned with demo; not sent in draft payload) */}
      <div className="space-y-1.5">
        <label className="text-[12px] font-semibold text-[#10231d]">
          Payment Method
        </label>
        <Select value="bank_transfer" onValueChange={() => undefined}>
          <SelectTrigger className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-[10px]">
            <SelectItem value="bank_transfer" className="text-[13px]">
              Bank Transfer
            </SelectItem>
            <SelectItem value="company_card" disabled className="text-[13px]">
              Company Card (Unavailable)
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Settlement Account Status Card */}
      {externalPayee ? (
        externalPayee.canSubmitBill ? (
          <div className="rounded-[12px] border border-[#c8ece4] bg-[#f0faf8]/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#087f70]">
                <CheckCircle2 className="h-4 w-4" />
                Confirmed External Supplier Settlement Account
              </span>
              <span className="rounded-full bg-[#e7f6f2] px-2.5 py-0.5 text-[10px] font-bold text-[#087f70]">
                Manually Confirmed
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-[#68726d]">Beneficiary</p>
                <p className="font-semibold text-[#10231d]">
                  {externalPayee.name}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#68726d]">Account</p>
                <p className="font-mono font-semibold text-[#10231d]">
                  {maskedAccount || "Confirmed on file"}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#68726d]">Currency</p>
                <p className="font-semibold text-[#10231d]">{currency}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-[12px] border border-amber-200 bg-amber-50/70 p-4 space-y-2 text-amber-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-amber-900">
                  <ShieldAlert className="h-4 w-4 text-amber-700" />
                  Bill Submission Blocked — Awaiting Confirmed Supplier Details
                </span>
                <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[10px] font-bold text-amber-950">
                  Draft Only
                </span>
              </div>
              <p className="text-[12px] leading-relaxed text-amber-900">
                <strong>{externalPayee.name}</strong> has not been manually
                confirmed by Finance yet. You can save this bill as a{" "}
                <strong>Draft</strong> now, and submit it once Finance confirms
                their bank details.
              </p>
            </div>

            {legalEntityId && billPay.canEditInvoice && (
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
        )
      ) : selectedVendor ? (
        <div className="rounded-[12px] border border-[#c8ece4] bg-[#f0faf8]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#087f70]">
              <Landmark className="h-4 w-4" />
              Villeto Vendor Settlement Account
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
              Verified Vendor
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-3">
            <div>
              <p className="text-[11px] text-[#68726d]">Beneficiary</p>
              <p className="font-semibold text-[#10231d]">
                {selectedVendor.name}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#68726d]">Invoicing Site</p>
              <p className="font-semibold text-[#10231d]">
                {selectedSite
                  ? selectedSite.name || selectedSite.code
                  : "Default"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#68726d]">Settlement Bank</p>
              <p className="text-[12px] text-[#52605b]">
                On file with vendor profile
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-[12px] border border-dashed border-black/[0.12] bg-[#f9faf9] p-4 text-[12px] text-[#68726d]">
          Select a vendor or external supplier in Step 1 to view payment
          destination details.
        </div>
      )}

      {/* Bill Review Summary */}
      <div className="rounded-[12px] border border-black/[0.06] bg-[#f8fafa] p-4 space-y-3">
        <div className="flex items-center gap-2 text-[12px] font-bold text-[#10231d]">
          <Building2 className="h-4 w-4 text-[#087f70]" />
          Standard Bill Summary
        </div>
        <dl className="grid grid-cols-2 gap-4 text-[12px] sm:grid-cols-4">
          <div>
            <dt className="text-[#68726d]">Legal Entity</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {legalEntity?.legalName || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Supplier</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {supplierName}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Invoice Number</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {invoiceNumber.trim() || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Invoice / Due Date</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {invoiceDate ? format(invoiceDate, "dd MMM yyyy") : "—"}
              {dueDate ? ` → ${format(dueDate, "dd MMM yyyy")}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Bill Type</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {BILL_TYPES.find(([value]) => value === editor.billType)?.[1] ||
                "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Department</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {editor.departments.data?.find(
                (d) => d.departmentId === editor.departmentId,
              )?.name || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Payment Terms</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {editor.paymentTermsName || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#68726d]">Classification</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {editor.purchaseOrderId ? "PO-backed" : "Non-PO"}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <dt className="text-[#68726d]">Invoice Document</dt>
            <dd className="mt-0.5 font-semibold text-[#10231d]">
              {attachmentFile?.name ||
                existingAttachment?.filename ||
                (submitEligibility.requiresDocument
                  ? "Not attached (draft only — attach in Billing Information to submit)"
                  : "Not attached (optional for PO-backed bills)")}
            </dd>
          </div>
        </dl>

        {!hasAttachment && submitEligibility.requiresDocument && (
          <p className="rounded-[8px] border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
            Only <strong>Save Draft</strong> is available without an invoice
            attachment. Go back to <strong>Billing Information</strong> to
            attach the invoice if you want to submit now.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3">
          <span className="text-[12px] text-[#68726d]">
            {lineItems.length} line item{lineItems.length === 1 ? "" : "s"} ·{" "}
            {editor.purchaseOrderId
              ? `PO-backed · ${editor.selectedPo?.poNumber || "Linked PO"}`
              : "Standalone (Non-PO)"}
          </span>
          <span className="text-[15px] font-bold text-[#087f70]">
            {currency}{" "}
            {lineSubtotal.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
      </div>
    </section>
  );
}
