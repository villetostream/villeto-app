"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  XCircle,
} from "lucide-react";
import { Receipt2 } from "iconsax-reactjs";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetProcurementInvoiceById,
  useInvoiceAction,
  useInvoicePaymentAction,
} from "@/queries/procurement/invoices";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { format } from "date-fns";
import { toast } from "sonner";
import { InvoiceRejectDialog } from "@/features/bill-pay/invoices/InvoiceRejectDialog";

export default function ProcurementInvoiceDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const policies = useAuthorizationPolicies();
  const { setBackHandler, clearBackHandler } = useHeaderBackStore();

  const {
    data: invoiceResponse,
    isLoading,
    isError,
  } = useGetProcurementInvoiceById(id);
  const invoiceData = invoiceResponse?.data;

  const paymentAction = useInvoicePaymentAction();
  const action = useInvoiceAction();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);

  const runAction = async (
    next: "under-review" | "approve" | "reject",
    reason?: string,
  ) => {
    if (action.isPending) return;
    try {
      await action.mutateAsync({ invoiceId: id, action: next, reason });
      setRejectOpen(false);
      setApproveOpen(false);
      toast.success(
        next === "approve"
          ? "Invoice approved and posted"
          : next === "under-review"
            ? "Invoice moved into review"
            : "Invoice rejected",
      );
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Invoice action could not be completed"),
      );
    }
  };

  const recordPayment = async () => {
    try {
      await paymentAction.mutateAsync({ invoiceId: id, paymentStatus: "paid" });
      toast.success("Payment recorded successfully");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to record payment"));
    }
  };

  const currentStage =
    (invoiceData?.workflowStage || invoiceData?.status)?.toLowerCase() ||
    "awaiting_approval";

  const isSpecifyPerInvoice =
    invoiceData?.paymentTerms?.code === "CUSTOM_0" ||
    invoiceData?.paymentTerms?.code === "VENDOR_SELECTS_DUE_DATE" ||
    (invoiceData?.paymentTerms?.name &&
      /specify terms per invoice|vendor select/i.test(
        invoiceData.paymentTerms.name,
      ));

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
    new Date(invoiceData.dueDate).getTime() < new Date().setHours(0, 0, 0, 0)
  );

  const canApprove = Boolean(policies.vendorInvoices?.canApprove);
  const canReview = Boolean(policies.vendorInvoices?.canReview);
  const isReviewableStage =
    currentStage === "submitted" || currentStage === "under_review";

  useEffect(() => {
    setBackHandler(() => router.back());
    return () => clearBackHandler();
  }, [setBackHandler, clearBackHandler, router]);

  const baseCurrency = invoiceData?.currency || "NGN";
  const formatter = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: baseCurrency,
  });

  const totalAmount =
    invoiceData?.totalAmount != null
      ? formatter.format(parseFloat(String(invoiceData.totalAmount)))
      : "—";

  const relatedPoNumber =
    invoiceData?.purchaseOrder?.poNumber || invoiceData?.poNumber;
  const relatedPoId =
    invoiceData?.purchaseOrder?.purchaseOrderId || invoiceData?.purchaseOrderId;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#087f70]" />
        Loading vendor invoice…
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

  const vendorName =
    invoiceData.vendor?.displayName ||
    invoiceData.vendor?.legalName ||
    "N/A";
  const invoiceDisplayNumber =
    invoiceData.invoiceNumber ||
    (id.startsWith("In-") ? id : `INV-${id.substring(0, 6).toUpperCase()}`);
  const subtotalFormatted =
    invoiceData.subtotal != null
      ? formatter.format(parseFloat(String(invoiceData.subtotal)))
      : "—";
  const taxFormatted =
    invoiceData.taxAmount != null &&
    parseFloat(String(invoiceData.taxAmount)) > 0
      ? formatter.format(parseFloat(String(invoiceData.taxAmount)))
      : null;
  const outstandingFormatted =
    invoiceData.outstandingAmount != null
      ? formatter.format(parseFloat(String(invoiceData.outstandingAmount)))
      : "—";
  const isApproved =
    currentStage === "approved" ||
    invoiceData.status === "approved" ||
    currentStage === "paid";
  const isRejected =
    currentStage === "rejected" || invoiceData.status === "rejected";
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
                .replace(/\b\w/g, (c: string) => c.toUpperCase())}
            />
            {termsBadgeLabel && (
              <span className="rounded-full border border-[#c8ece4] bg-[#f0faf8] px-2.5 py-0.5 text-[11px] font-semibold text-[#087f70]">
                {termsBadgeLabel}
              </span>
            )}
            <span className="rounded-full border border-black/[0.08] bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#52605b]">
              {relatedPoId ? "PO-backed" : "Vendor Invoice"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#68726d]">
            {vendorName}
            {invoiceData.legalEntity?.legalName
              ? ` · ${invoiceData.legalEntity.legalName}`
              : ""}
            {invoiceData.notes ? ` · ${invoiceData.notes}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentStage === "submitted" && !canApprove && canReview && (
            <Button
              type="button"
              disabled={action.isPending}
              onClick={() => void runAction("under-review")}
              className="bg-[#087f70] text-white hover:bg-[#076b5e]"
            >
              {action.isPending ? "Updating..." : "Move to Review"}
            </Button>
          )}
          {isReviewableStage && canApprove && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={action.isPending}
                onClick={() => setRejectOpen(true)}
                className="border-red-200 text-[#d33d44] hover:bg-red-50 hover:text-red-700"
              >
                Reject Invoice
              </Button>
              <Button
                type="button"
                disabled={action.isPending}
                onClick={() => setApproveOpen(true)}
                className="bg-[#087f70] text-white hover:bg-[#076b5e]"
              >
                {action.isPending ? "Approving..." : "Approve Invoice"}
              </Button>
            </>
          )}
          {currentStage === "approved" &&
            !isPaid &&
            policies.vendorInvoices?.canUpdatePaymentStatus && (
              <Button
                type="button"
                disabled={paymentAction.isPending}
                onClick={() => void recordPayment()}
                className="bg-[#087f70] text-white hover:bg-[#076b5e]"
              >
                {paymentAction.isPending ? "Recording..." : "Record Payment"}
              </Button>
            )}
        </div>
      </div>

      {/* Two-Column Overview & Sidebar */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        {/* Main Content Area */}
        <div className="min-w-0 space-y-6">
          {/* Hero Amount & Key Details Card */}
          <div className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Total Invoice Amount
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
                  Vendor
                </p>
                <p
                  className="mt-1 truncate text-xs font-semibold text-gray-900"
                  title={vendorName}
                >
                  {vendorName}
                </p>
                {invoiceData.vendor?.email && (
                  <p
                    className="mt-0.5 truncate text-[11px] text-gray-500"
                    title={invoiceData.vendor.email}
                  >
                    {invoiceData.vendor.email}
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
                        router.push(
                          `/procurement/purchase-order/${relatedPoId}`,
                        )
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
                    ? format(new Date(invoiceData.invoiceDate), "dd-MM-yyyy")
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
                      ? format(new Date(invoiceData.dueDate), "dd-MM-yyyy")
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
                  Delivery Date
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-900">
                  {invoiceData.deliveryDate
                    ? format(new Date(invoiceData.deliveryDate), "dd-MM-yyyy")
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
                  Line-level breakdown submitted on this vendor invoice.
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
                  <TableHead className="h-10 w-[44%] pl-6 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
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
                  invoiceData.lineItems.map(
                    (
                      row: {
                        name?: string;
                        description?: string | null;
                        quantity?: number | string;
                        unitPrice?: number | string;
                        lineTotal?: number | string;
                        subtotal?: number | string;
                      },
                      i: number,
                    ) => (
                      <TableRow
                        key={i}
                        className="border-black/[0.04] transition-colors hover:bg-[#f9faf9]/60"
                      >
                        <TableCell className="py-3.5 pl-6 text-xs font-semibold text-[#10231d]">
                          {row.name || row.description}
                        </TableCell>
                        <TableCell className="py-3.5 text-xs text-[#68726d]">
                          {row.quantity
                            ? parseFloat(String(row.quantity))
                            : "0"}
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
                    ),
                  )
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

          {/* Accounting Sync Card */}
          <div className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#10231d]">
                  Accounting Sync
                </h2>
                <p className="text-xs text-[#68726d]">
                  Ledger synchronization status for this invoice.
                </p>
              </div>
              <StatusBadge
                status={invoiceData.accountingSyncStatus || "pending"}
                label={
                  invoiceData.accountingSyncStatus
                    ? invoiceData.accountingSyncStatus.replace(/_/g, " ")
                    : "Pending"
                }
                className="capitalize"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-gray-100 pt-4 sm:grid-cols-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Sync Status
                </p>
                <p className="mt-1 text-xs font-semibold capitalize text-gray-900">
                  {invoiceData.accountingSyncStatus
                    ? invoiceData.accountingSyncStatus.replace(/_/g, " ")
                    : "N/A"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Synced At
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-900">
                  {invoiceData.accountingSyncedAt
                    ? format(
                        new Date(invoiceData.accountingSyncedAt),
                        "dd-MM-yyyy hh:mm a",
                      )
                    : "—"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  External Reference
                </p>
                <p className="mt-1 break-all text-xs font-semibold text-gray-900">
                  {invoiceData.externalAccountingRef || "—"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Sync Error
                </p>
                <p
                  className={`mt-1 text-xs font-semibold ${
                    invoiceData.accountingSyncError
                      ? "text-[#d33d44]"
                      : "text-gray-900"
                  }`}
                >
                  {invoiceData.accountingSyncError || "None"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <aside className="min-w-0 space-y-6">
          {/* Platform Standard Dark Progress Card */}
          <div className="rounded-2xl bg-[#10231d] p-5 text-white shadow-sm space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Invoice Progress
            </h3>

            <div className="space-y-4">
              {/* Step 1: Submitted */}
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087f70]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Submitted</p>
                  <p className="text-[11px] text-gray-300">
                    {invoiceData.submittedAt
                      ? format(
                          new Date(invoiceData.submittedAt),
                          "dd-MM-yyyy hh:mm a",
                        )
                      : invoiceData.createdAt
                        ? format(
                            new Date(invoiceData.createdAt),
                            "dd-MM-yyyy hh:mm a",
                          )
                        : "—"}
                  </p>
                </div>
              </div>

              {/* Step 2: Approval */}
              <div className="flex items-start gap-3">
                {isRejected ? (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-red-400 bg-red-500/20">
                    <XCircle className="h-3.5 w-3.5 text-red-400" />
                  </div>
                ) : isApproved ? (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087f70]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                  </div>
                ) : (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#087f70] bg-[#087f70]/30">
                    <Clock className="h-3.5 w-3.5 text-[#4ee3cc]" />
                  </div>
                )}
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold ${
                      isRejected ? "text-red-300" : "text-white"
                    }`}
                  >
                    {isRejected
                      ? "Rejected"
                      : isApproved
                        ? "Approved"
                        : currentStage === "under_review"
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
                        : "Awaiting approval"}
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
        </aside>
      </div>

      <ConfirmDialog
        open={approveOpen}
        onOpenChange={(open) => {
          if (!open && !action.isPending) setApproveOpen(false);
        }}
        title="Approve invoice?"
        description="Approval posts this vendor invoice to accounts payable and creates the obligation."
        confirmText="Approve invoice"
        loadingText="Approving..."
        loading={action.isPending}
        onConfirm={() => void runAction("approve")}
      />

      {rejectOpen && (
        <InvoiceRejectDialog
          open
          pending={action.isPending}
          onOpenChange={setRejectOpen}
          onConfirm={(reason) => void runAction("reject", reason)}
        />
      )}
    </div>
  );
}
