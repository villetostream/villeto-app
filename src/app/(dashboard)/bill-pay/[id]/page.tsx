"use client";

import {InvoiceRecurringReview} from "@/features/bill-pay/recurring/InvoiceRecurringReview";
import { BILL_TYPES } from "@/features/bill-pay/intake/manual/bill-details";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Repeat,
  XCircle,
} from "lucide-react";
import { Receipt2 } from "iconsax-reactjs";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { ExternalSupplierDetailsRequest } from "@/features/bill-pay/intake/ExternalSupplierDetailsRequest";
import { requiresInvoiceDocument } from "@/features/bill-pay/invoices/invoice-document-requirement";
import { InvoiceDocumentPanel } from "@/features/bill-pay/invoices/InvoiceDocumentPanel";
import { BillPayInvoiceReviewActions } from "@/features/bill-pay/invoices/BillPayInvoiceReviewActions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useGetBillPayInvoiceById, useSubmitBillPayIntake } from "@/queries/bill-pay";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";

function formatInvoiceDate(value?: string | null) {
  return value ? format(parseISO(value.slice(0, 10)), "dd-MM-yyyy") : "—";
}

function RegularBillDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const policies = useAuthorizationPolicies();
  const { setBackHandler, clearBackHandler } = useHeaderBackStore();

  const { data: invoiceResponse, isLoading, isError } = useGetBillPayInvoiceById(id);
  const submitIntake = useSubmitBillPayIntake();
  const invoiceData = invoiceResponse?.data;
  const isDraft = invoiceData?.status === "draft";
  const externalPayee = invoiceData?.externalPayee;
  const legalEntityId = invoiceData?.legalEntity?.legalEntityId;
  const supplierBlocksSubmission = externalPayee?.canSubmitBill === false;
  const vendorName =
    externalPayee?.name || invoiceData?.vendor?.displayName || invoiceData?.vendor?.legalName || "N/A";
  const isManualDraft = isDraft && invoiceData?.intake?.source === "manual_entry";
  const invoiceDocumentRequired = requiresInvoiceDocument(invoiceData);
  const hasInvoiceDocument = invoiceData?.intake?.documents?.some(
    (document) =>
      document.documentType === "invoice" &&
      document.malwareScanStatus === "clean",
  ) ?? false;

  const submitForReview = async () => {
    const intakeId = invoiceData?.intake?.invoiceIntakeId;
    if (!intakeId || !isDraft || supplierBlocksSubmission) return;
    try {
      const result = await submitIntake.mutateAsync(intakeId);
      if (!result.submitted) {
        toast.error(result.blockers[0]?.message || "Resolve the invoice blockers before submitting.");
        return;
      }
      toast.success("Bill submitted for review.");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Could not submit the bill for review."));
    }
  };

  // Use the API's workflowStage for the status badge, fallback to pending logic
  const currentStage = invoiceData?.workflowStage?.toLowerCase() || "draft";

  const isSpecifyPerInvoice = 
    invoiceData?.paymentTerms?.code === "CUSTOM_0" ||
    invoiceData?.paymentTerms?.code === "VENDOR_SELECTS_DUE_DATE" ||
    (invoiceData?.paymentTerms?.name && /specify terms per invoice|vendor select/i.test(invoiceData.paymentTerms.name));

  const termsBadgeLabel = invoiceData?.paymentTerms
    ? isSpecifyPerInvoice
      ? invoiceData.paymentTerms.name || "Specify terms per invoice"
      : invoiceData.paymentTerms.days && invoiceData.paymentTerms.days > 0
        ? `${invoiceData.paymentTerms.name || `Net ${invoiceData.paymentTerms.days}`} (${invoiceData.paymentTerms.days} days)`
        : invoiceData.paymentTerms.name || "—"
    : null;

  const isOverdue = !!(
    invoiceData?.dueDate &&
    currentStage !== "paid" &&
    invoiceData?.paymentStatus !== "paid" &&
    invoiceData.dueDate.slice(0, 10) < format(new Date(), "yyyy-MM-dd")
  );

  useEffect(() => {
    setBackHandler(() => router.back());
    return () => clearBackHandler();
  }, [setBackHandler, clearBackHandler, router]);

  const baseCurrency = invoiceData?.currency || "NGN";
  const formatter = new Intl.NumberFormat("en-NG", { style: "currency", currency: baseCurrency });

  const totalAmount = invoiceData?.totalAmount 
    ? formatter.format(parseFloat(String(invoiceData.totalAmount))) 
    : "—";

  const relatedPoNumber = invoiceData?.purchaseOrder?.poNumber || invoiceData?.poNumber;
  const relatedPoId = invoiceData?.purchaseOrder?.purchaseOrderId || invoiceData?.purchaseOrderId;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#087f70]" />
        Loading standard bill…
      </div>
    );
  }

  if (isError || !invoiceData) {
    return (
      <div className="py-20 text-center text-sm text-gray-600">
        Invoice unavailable in this legal entity workspace.
      </div>
    );
  }

  const invoiceDisplayNumber =
    invoiceData.invoiceNumber ||
    (id.startsWith("In-") ? id : `INV-${id.substring(0, 6).toUpperCase()}`);
  const subtotalFormatted =
    invoiceData.subtotal != null
      ? formatter.format(parseFloat(String(invoiceData.subtotal)))
      : "—";
  const taxFormatted =
    invoiceData.taxAmount != null && parseFloat(String(invoiceData.taxAmount)) > 0
      ? formatter.format(parseFloat(String(invoiceData.taxAmount)))
      : null;
  const outstandingFormatted =
    invoiceData.outstandingAmount != null
      ? formatter.format(parseFloat(String(invoiceData.outstandingAmount)))
      : "—";
  const billTypeLabel =
    BILL_TYPES.find(([value]) => value === invoiceData.billType)?.[1] || "—";
  const isApproved =
    invoiceData.status === "approved" || currentStage === "paid";
  const isRejected = currentStage === "rejected" || invoiceData.status === "rejected";
  const isPaid =
    currentStage === "paid" || invoiceData.paymentStatus === "paid";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#10231d]">
              {invoiceDisplayNumber}
            </h1>
            <StatusBadge
              status={currentStage}
              label={currentStage
                .replace(/_/g, " ")
                .replace(/\b\w/g, (c) => c.toUpperCase())}
            />
            {termsBadgeLabel && (
              <span className="rounded-full border border-[#c8ece4] bg-[#f0faf8] px-2.5 py-0.5 text-[11px] font-semibold text-[#087f70]">
                {termsBadgeLabel}
              </span>
            )}
            <span className="rounded-full border border-black/[0.08] bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#52605b]">
              {relatedPoId ? "PO-backed" : "Non-PO"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#68726d]">
            {vendorName}
            {invoiceData.legalEntity?.legalName
              ? ` · ${invoiceData.legalEntity.legalName}`
              : ""}
            {invoiceData.description ? ` · ${invoiceData.description}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoiceData.vendor?.vendorId && policies.billPay.canCreateInvoice && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const qs = new URLSearchParams();
                if (invoiceData.vendor?.vendorId)
                  qs.set("vendorId", invoiceData.vendor.vendorId);
                if (legalEntityId) qs.set("legalEntityId", legalEntityId);
                if (invoiceData.description)
                  qs.set("description", invoiceData.description);
                if (invoiceData.totalAmount != null)
                  qs.set("amount", String(invoiceData.totalAmount));
                if (invoiceData.invoiceDate)
                  qs.set("firstDate", String(invoiceData.invoiceDate).slice(0, 10));
                if (relatedPoId) qs.set("poId", relatedPoId);
                if (invoiceData.invoiceNumber)
                  qs.set("fromInvoice", invoiceData.invoiceNumber);
                router.push(`/bill-pay/add-recurring?${qs.toString()}`);
              }}
              className="gap-1.5 border-black/10 bg-white text-[#10231d] hover:border-[#087f70]/40 hover:bg-[#f0faf8] hover:text-[#087f70]"
            >
              <Repeat className="h-3.5 w-3.5 text-[#087f70]" />
              Create Recurring Agreement
            </Button>
          )}
          {isDraft &&
            invoiceData.intake?.source === "manual_entry" &&
            policies.billPay.canEditInvoice && (
              <Button
                variant="outline"
                onClick={() => router.push(`/bill-pay/${id}/edit`)}
              >
                Edit Draft
              </Button>
            )}
          {isDraft &&
            invoiceData.intake?.invoiceIntakeId &&
            policies.billPay.canEditInvoice && (
              <Button
                onClick={() => void submitForReview()}
                disabled={
                  submitIntake.isPending ||
                  supplierBlocksSubmission ||
                  (invoiceDocumentRequired && !hasInvoiceDocument)
                }
                className="bg-[#087f70] text-white hover:bg-[#076b5e]"
              >
                {submitIntake.isPending ? "Submitting..." : "Submit for review"}
              </Button>
            )}
          <BillPayInvoiceReviewActions
            invoiceId={id}
            status={invoiceData.status}
          />
        </div>
      </div>

      {/* Draft-only External Supplier Banner */}
      {isDraft && supplierBlocksSubmission && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950"
        >
          Draft only. This bill can be submitted after the external supplier is
          manually confirmed by Finance.
        </p>
      )}
      {isDraft &&
        externalPayee &&
        legalEntityId &&
        supplierBlocksSubmission &&
        policies.billPay.canEditInvoice && (
          <ExternalSupplierDetailsRequest
            key={`${legalEntityId}:${externalPayee.externalPayeeId}`}
            legalEntityId={legalEntityId}
            externalPayeeId={externalPayee.externalPayeeId}
            supplierName={externalPayee.name}
          />
        )}

      {/* Two-Column Overview & Sidebar (Aligned with Recurring Bill Details) */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Main Content Area */}
        <div className="min-w-0 space-y-6">
          {/* Hero Amount & Key Details Card */}
          <div className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Total Bill Amount
                </p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight text-[#087f70]">
                  {totalAmount}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 rounded-xl border border-black/[0.05] bg-[#f8fafa] px-4 py-2.5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Subtotal
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[#10231d]">
                    {subtotalFormatted}
                  </p>
                </div>
                {taxFormatted && (
                  <div className="border-l border-black/[0.06] pl-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                      Tax
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#10231d]">
                      {taxFormatted}
                    </p>
                  </div>
                )}
                <div className="border-l border-black/[0.06] pl-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Outstanding
                  </p>
                  <p
                    className={`mt-0.5 text-xs font-bold ${
                      isPaid ? "text-[#087f70]" : "text-[#d33d44]"
                    }`}
                  >
                    {outstandingFormatted}
                  </p>
                </div>
                <div className="border-l border-black/[0.06] pl-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Payment
                  </p>
                  <div className="mt-0.5">
                    <StatusBadge
                      status={invoiceData.paymentStatus || "pending"}
                      label={(invoiceData.paymentStatus || "pending")
                        .replace(/_/g, " ")
                        .replace(/\b\w/g, (c: string) => c.toUpperCase())}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-gray-100 pt-5 sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Supplier
                </p>
                <p
                  className="mt-1 truncate text-xs font-semibold text-gray-900"
                  title={vendorName}
                >
                  {vendorName}
                </p>
                {invoiceData.vendor?.displayName &&
                  invoiceData.vendor?.legalName &&
                  invoiceData.vendor.displayName !==
                    invoiceData.vendor.legalName && (
                    <p
                      className="mt-0.5 truncate text-[11px] text-gray-500"
                      title={invoiceData.vendor.legalName}
                    >
                      {invoiceData.vendor.legalName}
                    </p>
                  )}
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Legal Entity
                </p>
                <p
                  className="mt-1 truncate text-xs font-semibold text-gray-900"
                  title={invoiceData.legalEntity?.legalName || "—"}
                >
                  {invoiceData.legalEntity?.legalName || "—"}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Related PO
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className="truncate text-xs font-semibold text-gray-900"
                    title={relatedPoNumber || "None"}
                  >
                    {relatedPoNumber || "None"}
                  </span>
                  {relatedPoId && (
                    <button
                      type="button"
                      onClick={() =>
                        router.push(`/procurement/purchase-order/${relatedPoId}`)
                      }
                      className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[#087f70] hover:underline"
                    >
                      View
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Invoice Date
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-900">
                  {invoiceData.invoiceDate
                    ? formatInvoiceDate(invoiceData.invoiceDate)
                    : "—"}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Due Date
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-gray-900">
                    {invoiceData.dueDate
                      ? formatInvoiceDate(invoiceData.dueDate)
                      : "—"}
                  </span>
                  {isOverdue && (
                    <span className="shrink-0 rounded border border-[#fbd5d5] bg-[#fdf2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#d33d44]">
                      Overdue
                    </span>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Payment Terms
                </p>
                <p
                  className="mt-1 truncate text-xs font-semibold text-gray-900"
                  title={invoiceData.paymentTerms?.name || "—"}
                >
                  {invoiceData.paymentTerms?.name || "—"}
                </p>
                {isSpecifyPerInvoice ? (
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[#087f70]">
                    Specified per invoice
                  </p>
                ) : invoiceData.paymentTerms?.days ? (
                  <p className="mt-0.5 truncate text-[11px] text-gray-500">
                    {invoiceData.paymentTerms.days} days term
                  </p>
                ) : null}
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Bill Type
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-900">
                  {billTypeLabel}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Department
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-900">
                  {invoiceData.department?.name || "—"}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Delivery Date
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-900">
                  {invoiceData.deliveryDate
                    ? formatInvoiceDate(invoiceData.deliveryDate)
                    : "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Line Items Card */}
          <div className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <h2 className="text-sm font-bold text-[#10231d]">
                  Invoice Items
                </h2>
                <p className="text-xs text-[#68726d]">
                  Line-level breakdown billed on this invoice.
                </p>
              </div>
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
                {invoiceData.lineItems?.length || 0}{" "}
                {(invoiceData.lineItems?.length || 0) === 1 ? "item" : "items"}
              </span>
            </div>

            <Table>
              <TableHeader className="bg-[#f9faf9]">
                <TableRow className="border-black/[0.06] hover:bg-transparent">
                  <TableHead className="h-10 pl-6 text-[11px] font-semibold uppercase tracking-wider text-gray-400 w-[44%]">
                    Description
                  </TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Qty
                  </TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Unit Price
                  </TableHead>
                  <TableHead className="h-10 pr-6 text-right text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Total
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoiceData.lineItems?.length ? (
                  invoiceData.lineItems.map((row, i) => (
                    <TableRow
                      key={i}
                      className="border-black/[0.04] hover:bg-[#f9faf9]/60 transition-colors"
                    >
                      <TableCell className="py-3.5 pl-6 text-xs font-semibold text-[#10231d]">
                        {row.name || row.description}
                      </TableCell>
                      <TableCell className="py-3.5 text-xs text-[#68726d]">
                        {row.quantity ? parseFloat(String(row.quantity)) : "0"}
                      </TableCell>
                      <TableCell className="py-3.5 text-xs text-[#68726d]">
                        {formatter.format(
                          parseFloat(String(row.unitPrice || "0")),
                        )}
                      </TableCell>
                      <TableCell className="py-3.5 pr-6 text-right text-xs font-semibold text-[#10231d]">
                        {formatter.format(
                          parseFloat(
                            String(row.lineTotal || row.subtotal || "0"),
                          ),
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-8 text-center text-xs text-gray-500"
                    >
                      No line items found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>

            <div className="flex flex-wrap items-center justify-end gap-6 border-t border-gray-100 bg-[#f9fbfa] px-6 py-4">
              {taxFormatted && (
                <div className="text-right">
                  <p className="text-[11px] text-[#68726d]">Tax</p>
                  <p className="text-xs font-semibold text-[#10231d]">
                    {taxFormatted}
                  </p>
                </div>
              )}
              <div className="text-right">
                <p className="text-[11px] text-[#68726d]">Total Amount</p>
                <p className="text-base font-extrabold text-[#087f70]">
                  {totalAmount}
                </p>
              </div>
            </div>
          </div>

          {/* Recurring Association (when applicable) */}
          {invoiceData.vendor && (
            <InvoiceRecurringReview
              key={id}
              invoiceId={id}
              invoiceStatus={invoiceData.status}
            />
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="min-w-0 space-y-6">
          {/* Platform Standard Dark Progress Card */}
          <div className="rounded-2xl bg-[#10231d] p-5 text-white shadow-sm space-y-4">
            <h3 className="text-sm font-semibold text-white">Bill Progress</h3>

            <div className="space-y-4">
              {/* Step 1: Draft / Submitted */}
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087f70]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">
                    {isDraft ? "Draft saved" : "Submitted for review"}
                  </p>
                  <p className="text-[11px] text-gray-300">
                    {isDraft
                      ? invoiceData.createdAt
                        ? format(
                            new Date(invoiceData.createdAt),
                            "dd-MM-yyyy hh:mm a",
                          )
                        : "Saved as draft"
                      : invoiceData.submittedAt
                        ? format(
                            new Date(invoiceData.submittedAt),
                            "dd-MM-yyyy hh:mm a",
                          )
                        : "Submitted"}
                  </p>
                </div>
              </div>

              {/* Step 2: Approval */}
              <div className="flex items-start gap-3">
                {isRejected ? (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-500/20 border border-red-400">
                    <XCircle className="h-3.5 w-3.5 text-red-400" />
                  </div>
                ) : isApproved ? (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087f70]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                  </div>
                ) : (
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      isDraft
                        ? "bg-white/10"
                        : "border border-[#087f70] bg-[#087f70]/30"
                    }`}
                  >
                    <Clock
                      className={`h-3.5 w-3.5 ${
                        isDraft ? "text-gray-400" : "text-[#4ee3cc]"
                      }`}
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold ${
                      isRejected
                        ? "text-red-300"
                        : isDraft
                          ? "text-white/70"
                          : "text-white"
                    }`}
                  >
                    {isRejected
                      ? "Rejected"
                      : isApproved
                        ? "Approved"
                        : invoiceData.status === "under_review"
                          ? "Under review"
                          : "Approval"}
                  </p>
                  <p className="text-[11px] text-gray-300">
                    {isRejected
                      ? invoiceData.rejectedAt
                        ? format(
                            new Date(invoiceData.rejectedAt),
                            "dd-MM-yyyy hh:mm a",
                          )
                        : "Returned by reviewer"
                      : isApproved
                        ? invoiceData.approvedAt
                          ? format(
                              new Date(invoiceData.approvedAt),
                              "dd-MM-yyyy hh:mm a",
                            )
                          : "Posted to AP"
                        : isDraft
                          ? "Awaiting submission"
                          : "Awaiting Finance approval"}
                  </p>
                  {isRejected && invoiceData.rejectionReason && (
                    <p className="mt-1 text-[11px] text-red-200">
                      Reason: {invoiceData.rejectionReason}
                    </p>
                  )}
                </div>
              </div>

              {/* Step 3: Payment */}
              <div className="flex items-start gap-3">
                {isPaid ? (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087f70]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                  </div>
                ) : (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <Receipt2 className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                )}
                <div>
                  <p
                    className={`text-xs font-semibold ${
                      isPaid ? "text-white" : "text-white/70"
                    }`}
                  >
                    {isPaid ? "Paid" : "Payment"}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {isPaid
                      ? invoiceData.paidAt
                        ? format(
                            new Date(invoiceData.paidAt),
                            "dd-MM-yyyy hh:mm a",
                          )
                        : "Settled"
                      : (invoiceData.paymentStatus || "pending")
                          .replace(/_/g, " ")
                          .replace(/\b\w/g, (c: string) => c.toUpperCase())}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Invoice Document Preview / Upload */}
          <InvoiceDocumentPanel
            intake={invoiceData.intake}
            invoiceId={id}
            isDraft={isDraft}
            documentRequired={invoiceDocumentRequired}
            canAttach={
              !!isManualDraft &&
              (policies.billPay.canCreateInvoice ||
                policies.billPay.canEditInvoice)
            }
          />
        </aside>
      </div>
    </div>
  );
}

export default withPermissions(RegularBillDetailsPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
