"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import withPermissions from "@/components/permissions/permission-protected-routes";
import {
  formatCurrency,
  formatDate,
} from "@/features/bill-pay/recurring/format";
import { useInternalBill } from "@/queries/bill-pay/internal-bills";
import { InternalBillReceiptPicker } from "@/components/bill-pay/InternalBillReceiptPicker";
import { InternalBillCodingEditor } from "@/components/bill-pay/InternalBillCodingEditor";
import { InternalBillActions } from "@/components/bill-pay/InternalBillActions";
import { InternalBillSettlement } from "@/components/bill-pay/InternalBillSettlement";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";

function InternalBillDetailPage() {
  const id = useParams().id as string;
  const query = useInternalBill(id);
  const bill = query.data;
  const policies = useAuthorizationPolicies().billPay;
  const canEdit = policies.canEditInvoice;

  if (query.isLoading) {
    return (
      <p className="flex items-center gap-2 py-16 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading internal bill…
      </p>
    );
  }
  if (query.isError || !bill) {
    return (
      <div className="py-16 text-sm text-red-600">
        Could not load this internal bill.{" "}
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="font-semibold underline"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12">
      <Link
        href="/bill-pay/internal-bills"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Generated internal bills
      </Link>
      <div className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              Generated internal bill{bill.billNumber ? ` · ${bill.billNumber}` : ""}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#10231d]">
              {bill.scheduleName || bill.description}
            </h1>
            <p className="mt-1 text-xs text-[#68726d]">
              {bill.vendorName ? `${bill.vendorName} · ` : ""}
              ID: {bill.internalBillId}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-black/[0.08] bg-gray-100 px-2.5 py-0.5 text-[11px] font-bold text-[#52605b]">
              Agreement v{bill.agreementVersionNumber}
            </span>
            <StatusBadge status={bill.status} />
          </div>
        </div>
        <p className="mt-6 text-3xl font-bold text-[#087f70]">
          {formatCurrency(bill.amount, bill.currency)}
        </p>
        <dl className="mt-6 grid gap-4 border-t pt-6 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-gray-500">Due date</dt>
            <dd className="font-semibold">{formatDate(bill.dueDate)}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Service period</dt>
            <dd className="font-semibold">
              {formatDate(bill.periodStart)} – {formatDate(bill.periodEnd)}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">Billing reference</dt>
            <dd className="font-semibold">{bill.billingReference || "—"}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Approved agreement version</dt>
            <dd className="font-semibold">{bill.agreementVersionNumber}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Purchase order</dt>
            <dd className="break-all font-semibold">
              {bill.poNumber || bill.purchaseOrderId || "Standalone"}
              {bill.poRemainingAmount != null
                ? ` (${formatCurrency(bill.poRemainingAmount, bill.currency)} remaining)`
                : ""}
            </dd>
          </div>
          {bill.purchaseOrderId && (
            <div>
              <dt className="text-gray-500">Confirmed service receipt</dt>
              <dd className="break-all font-semibold">
                {bill.serviceReceiptId ||
                  "Awaiting a distinct confirmed receipt for this cycle"}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-gray-500">Status</dt>
            <dd className="font-semibold capitalize">
              {bill.status.replaceAll("_", " ")}
            </dd>
          </div>
          {bill.approvalJournalEntryId && (
            <div>
              <dt className="text-gray-500">AP journal</dt>
              <dd className="break-all font-semibold">
                {bill.approvalJournalEntryId}
              </dd>
            </div>
          )}
          {bill.reversalJournalEntryId && (
            <div>
              <dt className="text-gray-500">Reversal journal</dt>
              <dd className="break-all font-semibold">
                {bill.reversalJournalEntryId}
              </dd>
            </div>
          )}
          {bill.financialObligationId && (
            <div>
              <dt className="text-gray-500">Obligation</dt>
              <dd className="break-all font-semibold">
                {bill.financialObligationId} · {bill.obligationStatus} ·{" "}
                {formatCurrency(bill.outstandingAmount || "0", bill.currency)}{" "}
                outstanding
              </dd>
            </div>
          )}
        </dl>
        {bill.rejectionReason && (
          <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            Rejection reason: {bill.rejectionReason}
          </p>
        )}
        {bill.voidReason && (
          <p className="mt-6 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
            Void reason: {bill.voidReason}
          </p>
        )}
        <Link
          href={`/bill-pay/recurring/${bill.recurringBillId}`}
          className="mt-6 inline-block text-xs font-semibold text-[#087f70] underline"
        >
          View recurring agreement
        </Link>
      </div>
      {bill.status === "draft" && bill.purchaseOrderId && canEdit && (
        <InternalBillReceiptPicker
          billId={bill.internalBillId}
          purchaseOrderId={bill.purchaseOrderId}
          version={bill.version}
          linkedReceiptId={bill.serviceReceiptId}
        />
      )}
      {bill.status === "draft" && canEdit && (
        <InternalBillCodingEditor
          key={`${bill.internalBillId}-${bill.version}`}
          billId={bill.internalBillId}
          version={bill.version}
          amount={bill.amount}
          currency={bill.currency}
          initialLines={bill.accountingCoding}
        />
      )}
      <InternalBillActions
        bill={bill}
        canEdit={canEdit}
        canApprove={policies.canApproveInvoice}
      />
      {bill.status === "approved" && (
        <InternalBillSettlement
          bill={bill}
          canPrepare={policies.canPreparePayment}
        />
      )}
    </div>
  );
}

export default withPermissions(InternalBillDetailPage, [
  { resource: "bill_pay.invoice", action: "view" },
]);
