"use client";

import {InvoiceRecurringReview} from "@/features/bill-pay/recurring/InvoiceRecurringReview";
import { BILL_TYPES } from "@/features/bill-pay/intake/manual/bill-details";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
      <div className="flex-1 p-8 flex items-center justify-center">
        <p className="text-gray-500">Loading invoice details...</p>
      </div>
    );
  }

  if (isError || !invoiceData) {
    return <div className="flex-1 p-8 text-gray-600">Invoice unavailable in this legal entity workspace.</div>;
  }

  return (
    <div className="flex-1 pb-8 flex flex-col">
      <div className="sticky -top-3 sm:-top-5 lg:-top-6 z-10 bg-[#f4f7f5] pb-4 mb-8 px-6 lg:px-8 pt-5 sm:pt-7 lg:pt-8 -mt-3 sm:-mt-5 lg:-mt-6 border-b border-black/[0.04]">
        <div className="max-w-[1440px] mx-auto w-full flex flex-col sm:flex-row justify-between items-start gap-4">
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#087f70]">Standard bill</p>
            <div className="flex items-center gap-3 mb-1.5 flex-wrap">
              <h1 className="text-[26px] font-bold tracking-tight text-[#10231d]">
                {invoiceData?.invoiceNumber || (id.startsWith('In-') ? id : `INV-${id.substring(0,6).toUpperCase()}`)}
              </h1>
              <StatusBadge 
                status={currentStage} 
                label={currentStage.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())} 
              />
              {termsBadgeLabel && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#f0faf8] text-[#087f70] border border-[#c8ece4]">
                  Terms: {termsBadgeLabel}
                </span>
              )}
            </div>
            <p className="text-[13px] text-[#68726d]">Review the bill details and original invoice together.</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
             {invoiceData.vendor?.vendorId && policies.billPay.canCreateInvoice && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const qs = new URLSearchParams();
                    if (invoiceData.vendor?.vendorId) qs.set("vendorId", invoiceData.vendor.vendorId);
                    if (legalEntityId) qs.set("legalEntityId", legalEntityId);
                    if (invoiceData.description) qs.set("description", invoiceData.description);
                    if (invoiceData.totalAmount != null) qs.set("amount", String(invoiceData.totalAmount));
                    if (invoiceData.invoiceDate) qs.set("firstDate", String(invoiceData.invoiceDate).slice(0, 10));
                    if (relatedPoId) qs.set("poId", relatedPoId);
                    if (invoiceData.invoiceNumber) qs.set("fromInvoice", invoiceData.invoiceNumber);
                    router.push(`/bill-pay/add-recurring?${qs.toString()}`);
                  }}
                  className="h-10 gap-1.5 rounded-[8px] border-black/10 bg-white px-4 text-[13px] font-semibold text-[#10231d] hover:border-[#087f70]/40 hover:bg-[#f0faf8] hover:text-[#087f70]"
                >
                  <Repeat className="h-3.5 w-3.5 text-[#087f70]" />
                  Create Recurring Agreement
                </Button>
             )}
             {isDraft && invoiceData?.intake?.source === "manual_entry" && policies.billPay.canEditInvoice && (
                <Button variant="outline" onClick={() => router.push(`/bill-pay/${id}/edit`)} className="h-10 rounded-[8px] font-semibold text-[13px] px-6">
                   Edit Draft
                </Button>
             )}
             {isDraft && invoiceData?.intake?.invoiceIntakeId && policies.billPay.canEditInvoice && (
                <Button onClick={() => void submitForReview()} disabled={submitIntake.isPending || supplierBlocksSubmission || (invoiceDocumentRequired && !hasInvoiceDocument)} className="bg-[#087f70] hover:bg-[#076b5e] text-white h-10 rounded-[8px] font-semibold text-[13px] px-6">
                   {submitIntake.isPending ? "Submitting..." : "Submit for review"}
                </Button>
             )}
             <BillPayInvoiceReviewActions
               invoiceId={id}
               status={invoiceData.status}
             />
          </div>
        </div>
      </div>

      <div className="px-6 lg:px-8 max-w-[1440px] mx-auto w-full">
        {isDraft && supplierBlocksSubmission && (
          <p role="status" className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Draft only. This bill can be submitted after the external supplier is manually confirmed by Finance.
          </p>
        )}
        {isDraft && externalPayee && legalEntityId && supplierBlocksSubmission && policies.billPay.canEditInvoice && (
          <ExternalSupplierDetailsRequest
            className="mb-4"
            key={`${legalEntityId}:${externalPayee.externalPayeeId}`}
            legalEntityId={legalEntityId}
            externalPayeeId={externalPayee.externalPayeeId}
            supplierName={externalPayee.name}
          />
        )}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)] xl:items-start">
           
           {/* Main Content (Left) */}
           <div className="min-w-0 space-y-6">
              
              {invoiceData.vendor && <InvoiceRecurringReview key={id} invoiceId={id} invoiceStatus={invoiceData.status} />}
              {/* Summary */}
              <Card className="rounded-[14px] shadow-sm border-black/[0.08] overflow-hidden">
                 <CardHeader className="p-6 border-b border-black/[0.04]">
                    <h3 className="text-[15px] font-bold text-[#10231d]">Summary</h3>
                 </CardHeader>
                 <CardContent className="p-6">
                    <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
                       {/* Row 1: Vendor, Related PO, Payment Terms, Payment Status */}
                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Vendor</p>
                          <p className="text-[13px] font-bold text-[#10231d] truncate" title={vendorName}>
                            {vendorName}
                          </p>
                          {invoiceData?.vendor?.displayName && invoiceData?.vendor?.legalName && (
                            <p className="text-[11px] text-[#84908a] mt-0.5 truncate" title={invoiceData.vendor.legalName}>
                              {invoiceData.vendor.legalName}
                            </p>
                          )}
                       </div>

                       <div className="min-w-0">
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                             <p className="text-[12px] font-medium text-[#68726d]">Related PO</p>
                             {relatedPoId && (
                                <button
                                   type="button"
                                   onClick={() => router.push(`/procurement/purchase-order/${relatedPoId}`)}
                                   className="text-[#087f70] hover:text-[#076b5e] font-semibold text-[12px] hover:underline shrink-0"
                                >
                                   View
                                </button>
                             )}
                          </div>
                          <p className="text-[13px] font-bold text-[#10231d] truncate" title={relatedPoNumber || "N/A"}>
                             {relatedPoNumber || "N/A"}
                          </p>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Payment Terms</p>
                          <p className="text-[13px] font-bold text-[#10231d] truncate" title={invoiceData?.paymentTerms?.name || "—"}>
                             {invoiceData?.paymentTerms?.name || "—"}
                          </p>
                          {isSpecifyPerInvoice ? (
                             <p className="text-[11px] text-[#087f70] font-medium mt-0.5 truncate">Specified per invoice</p>
                          ) : invoiceData?.paymentTerms?.days ? (
                             <p className="text-[11px] text-[#68726d] mt-0.5 truncate">{invoiceData.paymentTerms.days} days term</p>
                          ) : null}
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Payment Status</p>
                          <div className="mt-0.5">
                             <StatusBadge 
                                status={invoiceData?.paymentStatus || "pending"} 
                                label={(invoiceData?.paymentStatus || "pending").replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase())} 
                             />
                          </div>
                       </div>
                       
                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Bill type</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{BILL_TYPES.find(([value]) => value === invoiceData.billType)?.[1] || "—"}</p>
                       </div>
                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Department</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{invoiceData.department?.name || "—"}</p>
                       </div>
                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Classification</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{relatedPoId ? "PO-backed" : "Non-PO"}</p>
                       </div>
                       {/* Row 2: Dates and Legal Entity */}
                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Invoice Date</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{invoiceData?.invoiceDate ? formatInvoiceDate(invoiceData.invoiceDate) : "—"}</p>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Due Date</p>
                          <div className="flex items-center gap-1.5 flex-wrap">
                             <span className="text-[13px] font-bold text-[#10231d]">
                                {invoiceData?.dueDate ? formatInvoiceDate(invoiceData.dueDate) : "—"}
                             </span>
                             {isOverdue && (
                                <span className="text-[10px] font-semibold text-[#d33d44] bg-[#fdf2f2] px-1.5 py-0.5 rounded border border-[#fbd5d5] shrink-0">
                                   Overdue
                                </span>
                             )}
                          </div>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Delivery Date</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{invoiceData?.deliveryDate ? formatInvoiceDate(invoiceData.deliveryDate) : "—"}</p>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Legal Entity</p>
                          <p className="text-[13px] font-bold text-[#10231d] truncate" title={invoiceData?.legalEntity?.legalName || "—"}>
                            {invoiceData?.legalEntity?.legalName || "—"}
                          </p>
                       </div>
                       
                       {/* Row 3: Financials */}
                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Subtotal</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{invoiceData?.subtotal != null ? formatter.format(parseFloat(String(invoiceData.subtotal))) : "—"}</p>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Tax Amount</p>
                          <p className="text-[13px] font-bold text-[#10231d]">{invoiceData?.taxAmount ? formatter.format(parseFloat(String(invoiceData.taxAmount))) : "—"}</p>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Total Amount</p>
                          <p className="text-[13px] font-bold text-[#087f70]">{totalAmount}</p>
                       </div>

                       <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#68726d] mb-1.5">Outstanding</p>
                          <p className="text-[13px] font-bold text-[#d33d44]">{invoiceData?.outstandingAmount ? formatter.format(parseFloat(String(invoiceData.outstandingAmount))) : "—"}</p>
                       </div>
                    </div>
                 </CardContent>
              </Card>

              {/* Invoice Items */}
              <Card className="rounded-[14px] shadow-sm border-black/[0.08] overflow-hidden">
                 <CardHeader className="p-6 border-b border-black/[0.04]">
                    <div className="flex items-center gap-3">
                       <h3 className="text-[15px] font-bold text-[#10231d]">Invoice Items</h3>
                       <StatusBadge status="provisional" label={(invoiceData?.lineItems?.length || 0).toString()} className="bg-[#f4f7f5] text-[#10231d] border-transparent" />
                    </div>
                 </CardHeader>
                 <CardContent className="p-0">
                    <Table>
                      <TableHeader className="bg-[#f9faf9]">
                        <TableRow className="border-black/[0.08] hover:bg-transparent">
                          <TableHead className="h-11 text-[12px] font-semibold text-[#68726d] pl-6 w-[40%]">Name</TableHead>
                          <TableHead className="h-11 text-[12px] font-semibold text-[#68726d]">Quantity</TableHead>
                          <TableHead className="h-11 text-[12px] font-semibold text-[#68726d]">Unit Price</TableHead>
                          <TableHead className="h-11 text-[12px] font-semibold text-[#68726d] pr-6 text-right">Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invoiceData?.lineItems?.length ? invoiceData.lineItems.map((row, i) => (
                           <TableRow key={i} className="border-black/[0.04] hover:bg-[#f9faf9]/50 transition-colors">
                             <TableCell className="text-[13px] font-semibold text-[#10231d] pl-6 py-4">{row.name || row.description}</TableCell>
                             <TableCell className="text-[13px] text-[#68726d] py-4">{row.quantity ? parseFloat(String(row.quantity)) : "0"}</TableCell>
                             <TableCell className="text-[13px] text-[#68726d] py-4">{formatter.format(parseFloat(String(row.unitPrice || "0")))}</TableCell>
                             <TableCell className="text-[13px] font-semibold text-[#10231d] py-4 pr-6 text-right">{formatter.format(parseFloat(String(row.lineTotal || row.subtotal || "0")))}</TableCell>
                           </TableRow>
                        )) : (
                          <TableRow>
                            <TableCell colSpan={4} className="text-center py-6 text-gray-500">No items found</TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                    
                    <div className="p-6 flex justify-end items-center gap-6 border-t border-black/[0.08]">
                       <span className="text-[14px] font-semibold text-[#68726d]">Total Amount</span>
                       <span className="text-[18px] font-bold text-[#10231d]">{totalAmount}</span>
                    </div>
                 </CardContent>
              </Card>

           </div>

           <aside className="min-w-0 space-y-6">
              <InvoiceDocumentPanel
                intake={invoiceData.intake}
                invoiceId={id}
                isDraft={isDraft}
                documentRequired={invoiceDocumentRequired}
                canAttach={!!isManualDraft && (policies.billPay.canCreateInvoice || policies.billPay.canEditInvoice)}
              />
              <Card className="rounded-[14px] shadow-sm border-black/[0.08] overflow-hidden">
                 <div className="px-6 py-5 border-b border-black/[0.04]">
                    <h3 className="text-[15px] font-bold text-[#10231d]">Payment flow</h3>
                 </div>
                 <CardContent className="p-6">
                    <div className="space-y-0">
                       
                       {/* Step 1: Submitted */}
                       <div className="flex gap-4 min-h-[72px]">
                          <div className="flex flex-col items-center">
                             <div className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                <svg className="w-[18px] h-[18px] text-[#087f70]" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                             </div>
                             <div className="w-px bg-black/[0.06] flex-1 my-1"></div>
                          </div>
                          <div className="pb-6">
                             <p className="text-[13px] font-bold text-[#10231d]">{isDraft ? "Draft saved" : "Submitted"}</p>
                             <p className="text-[12px] text-[#84908a] mt-1">{isDraft ? (invoiceData?.createdAt ? format(new Date(invoiceData.createdAt), "dd-MM-yyyy hh:mm a") : "—") : (invoiceData?.submittedAt ? format(new Date(invoiceData.submittedAt), "dd-MM-yyyy hh:mm a") : "—")}</p>
                          </div>
                       </div>
                       
                       {/* Step 2: Under Review / Approved / Rejected */}
                       {currentStage === "rejected" ? (
                           <div className="flex gap-4 min-h-[72px]">
                              <div className="flex flex-col items-center">
                                 <div className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                    <svg className="w-[18px] h-[18px] text-[#d33d44]" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                 </div>
                                 <div className="w-px bg-black/[0.06] flex-1 my-1"></div>
                              </div>
                              <div className="pb-6">
                                 <p className="text-[13px] font-bold text-[#d33d44]">Rejected</p>
                                 <p className="text-[12px] text-[#84908a] mt-1">{invoiceData?.rejectedAt ? format(new Date(invoiceData.rejectedAt), "dd-MM-yyyy hh:mm a") : "—"}</p>
                                 {invoiceData?.rejectionReason && <p className="mt-2 text-[13px] text-[#68726d]">Reason: {invoiceData.rejectionReason}</p>}
                              </div>
                           </div>
                       ) : invoiceData?.status === "approved" || currentStage === "paid" ? (
                           <div className="flex gap-4 min-h-[72px]">
                              <div className="flex flex-col items-center">
                                 <div className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                    <svg className="w-[18px] h-[18px] text-[#087f70]" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                 </div>
                                 <div className="w-px bg-black/[0.06] flex-1 my-1"></div>
                              </div>
                              <div className="pb-6">
                                 <p className="text-[13px] font-bold text-[#10231d]">Approved</p>
                                 <p className="text-[12px] text-[#84908a] mt-1">{invoiceData?.approvedAt ? format(new Date(invoiceData.approvedAt), "dd-MM-yyyy hh:mm a") : "—"}</p>
                              </div>
                           </div>
                       ) : invoiceData.status === "under_review" ? (
                           <div className="flex gap-4 min-h-[72px]">
                              <div className="flex flex-col items-center">
                                 <div className="w-[18px] h-[18px] rounded-full border-[2px] border-[#087f70] flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                 </div>
                                 <div className="w-px bg-black/[0.06] flex-1 my-1"></div>
                              </div>
                              <div className="pb-6">
                                 <p className="text-[13px] font-bold text-[#10231d]">Under Review</p>
                                 <StatusBadge status="under_review" className="mt-1.5" />
                              </div>
                           </div>
                       ) : (
                           <div className="flex gap-4 min-h-[72px]">
                              <div className="flex flex-col items-center">
                                 <div className="w-[18px] h-[18px] rounded-full border-[2px] border-[#68726d]/40 flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                 </div>
                                 <div className="w-px bg-black/[0.06] flex-1 my-1"></div>
                              </div>
                              <div className="pb-6">
                                 <p className="text-[13px] font-bold text-[#68726d]">Approval</p>
                                 {isDraft ? <p className="text-[12px] text-[#84908a] mt-1">Not submitted</p> : <StatusBadge status="pending" className="mt-1.5" />}
                              </div>
                           </div>
                       )}

                       {/* Step 3: Paid */}
                       {currentStage === "paid" || invoiceData?.paymentStatus === "paid" ? (
                           <div className="flex gap-4 min-h-[40px]">
                              <div className="flex flex-col items-center">
                                 <div className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                    <svg className="w-[18px] h-[18px] text-[#087f70]" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                 </div>
                              </div>
                              <div className="pb-0">
                                 <p className="text-[13px] font-bold text-[#10231d]">Paid</p>
                                 <p className="text-[12px] text-[#84908a] mt-1">{invoiceData?.paidAt ? format(new Date(invoiceData.paidAt), "dd-MM-yyyy hh:mm a") : "—"}</p>
                              </div>
                           </div>
                       ) : (
                           <div className="flex gap-4 min-h-[40px]">
                              <div className="flex flex-col items-center">
                                 <div className="w-[18px] h-[18px] rounded-full border-[2px] border-[#68726d]/40 flex items-center justify-center shrink-0 bg-white z-10 mt-0.5">
                                 </div>
                              </div>
                              <div className="pb-0">
                                 <p className="text-[13px] font-bold text-[#68726d]">Payment</p>
                                 <StatusBadge status={invoiceData?.paymentStatus || "pending"} className="mt-1.5" />
                              </div>
                           </div>
                       )}

                    </div>
                 </CardContent>
              </Card>

           </aside>
        </div>
      </div>
    </div>
  );
}

export default withPermissions(RegularBillDetailsPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
