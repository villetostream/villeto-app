"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import withPermissions from "@/components/permissions/permission-protected-routes";
import {
  formatCurrency,
  formatDate,
  formatIsoDate,
  parseIsoDate,
} from "@/features/bill-pay/recurring/format";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useGetPaymentRequestById } from "@/queries/bill-pay/payment-requests";
import {
  useAuthorizePaymentRequest,
  useRecordExternalPayment,
  useSubmitPaymentRequest,
} from "@/queries/bill-pay/payment-request-lifecycle";
import {
  useGetBankTransactions,
  useImportBankTransactions,
} from "@/queries/bill-pay/bank-transactions";
import {
  useReconcilePayment,
  useReversePaymentReconciliation,
} from "@/queries/bill-pay/payments";

function InternalBillPaymentRequestPage() {
  const id = useParams().id as string;
  const requestQuery = useGetPaymentRequestById(id);
  const request = requestQuery.data?.data;
  const policies = useAuthorizationPolicies().billPay;
  const entityId = request?.legalEntity?.legalEntityId || "";
  const [bankPage, setBankPage] = useState(1);
  const [bankTransactionId, setBankTransactionId] = useState("");
  const [executionDate, setExecutionDate] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [bankCsv, setBankCsv] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const recordKey = useRef(`internal-record-${id}-${crypto.randomUUID()}`);
  const payment =
    request?.payments?.find((item) => item.status === "externally_recorded") ||
    request?.payments?.find((item) => item.status === "completed") ||
    request?.payments?.find((item) => item.status === "reversed");
  const canReconcileBank = Boolean(
    payment?.status === "externally_recorded" &&
      policies.canManageReconciliation,
  );
  const bankQuery = useGetBankTransactions(entityId, bankPage, 20, {
    enabled: canReconcileBank,
  });
  const submit = useSubmitPaymentRequest();
  const authorize = useAuthorizePaymentRequest();
  const record = useRecordExternalPayment();
  const importBank = useImportBankTransactions();
  const reconcile = useReconcilePayment();
  const reverse = useReversePaymentReconciliation();
  const billId = request?.allocations?.[0]?.financialObligation.sourceId;
  const matchingBank = (bankQuery.data?.data || []).filter(
    (item) =>
      item.reference === payment?.externalBankReference &&
      item.currency === payment.currency &&
      Number(item.amount) === Number(payment.amount) &&
      item.fundingAccount?.fundingAccountId === request?.fundingAccountId &&
      ["unmatched", "matched"].includes(item.matchStatus) &&
      (!item.matchedPayment?.paymentId ||
        item.matchedPayment.paymentId === payment.paymentId),
  );

  async function run(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      toast.success(success);
      await requestQuery.refetch();
      await bankQuery.refetch();
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not complete the payment action"),
      );
    }
  }

  if (requestQuery.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-[#68726d]">
        <Loader2 className="h-4 w-4 animate-spin text-[#087f70]" />
        Loading payment request…
      </div>
    );
  }
  if (
    !request ||
    request.allocations?.[0]?.financialObligation.sourceType !== "internal_bill"
  ) {
    return (
      <p className="py-16 text-center text-sm text-red-700">
        Internal bill payment request is unavailable.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12">
      {billId && (
        <Link
          href={`/bill-pay/internal-bills/${billId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Generated internal bill
        </Link>
      )}

      <header className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              Manual bank payment request
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#10231d]">
              {formatCurrency(request.amount, request.currency)}
            </h1>
          </div>
          <StatusBadge status={request.status} />
        </div>
        <dl className="mt-5 grid gap-4 border-t border-gray-100 pt-5 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              Legal entity
            </dt>
            <dd className="mt-1 font-semibold text-[#10231d]">
              {request.legalEntity?.legalName || entityId}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              Vendor
            </dt>
            <dd className="mt-1 font-semibold text-[#10231d]">
              {request.vendor?.displayName || request.vendor?.legalName || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              Requested date
            </dt>
            <dd className="mt-1 font-semibold text-[#10231d]">
              {formatDate(request.requestedExecutionDate || null)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              Funding and beneficiary
            </dt>
            <dd className="mt-1 break-all font-semibold text-[#10231d]">
              {request.fundingAccountId} → {request.destinationAccountId}
            </dd>
          </div>
        </dl>
      </header>

      {request.status === "draft" && policies.canPreparePayment && (
        <section className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold text-[#10231d]">
            Submit for payment authorization
          </h2>
          <p className="text-xs text-[#68726d]">
            A different authorized checker must approve this request.
          </p>
          <Button
            type="button"
            disabled={submit.isPending}
            onClick={() =>
              void run(
                () => submit.mutateAsync(id),
                "Payment request submitted",
              )
            }
            className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
          >
            Submit request
          </Button>
        </section>
      )}

      {["pending_authorization", "partially_authorized"].includes(
        request.status,
      ) &&
        policies.canAuthorizePayment && (
          <section className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold text-[#10231d]">
              Separate checker authorization
            </h2>
            <p className="text-xs text-[#68726d]">
              Review the bill, funding account, beneficiary, and amount before
              approval. The maker cannot approve their own request.
            </p>
            <Button
              type="button"
              disabled={authorize.isPending}
              onClick={() =>
                void run(
                  () =>
                    authorize.mutateAsync({
                      id,
                      payload: {
                        reason: "Internal bill manual bank payment reviewed",
                      },
                    }),
                  "Payment request authorized",
                )
              }
              className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
            >
              Authorize request
            </Button>
          </section>
        )}

      {["authorized", "scheduled"].includes(request.status) &&
        !["externally_recorded", "completed"].includes(payment?.status || "") &&
        policies.canRecordExternalPayment && (
          <section className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-sm font-bold text-[#10231d]">
                Record payment completed outside Villeto
              </h2>
              <p className="mt-1 text-xs text-[#68726d]">
                Complete the bank transfer outside Villeto first. Recording here
                does not send funds or settle the obligation.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#10231d]">
                  Actual execution date <span className="text-red-500">*</span>
                </label>
                <div className="mt-1.5">
                  <DatePicker
                    date={parseIsoDate(executionDate)}
                    setDate={(d) => setExecutionDate(formatIsoDate(d))}
                    placeholder="Pick execution date"
                    className="rounded-[10px] border-black/10 bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10231d]">
                  Bank reference <span className="text-red-500">*</span>
                </label>
                <input
                  value={bankReference}
                  onChange={(event) => setBankReference(event.target.value)}
                  maxLength={255}
                  placeholder="Enter bank transfer reference"
                  className="mt-1.5 h-10 w-full rounded-[10px] border border-black/10 bg-white px-3 text-sm text-[#10231d] focus:border-[#087f70] focus:outline-none"
                />
              </div>
            </div>
            <Button
              type="button"
              disabled={
                record.isPending ||
                !executionDate ||
                !bankReference.trim() ||
                !request.fundingAccountId ||
                !request.destinationAccountId
              }
              onClick={() =>
                void run(async () => {
                  await record.mutateAsync({
                    id,
                    payload: {
                      fundingAccountId: request.fundingAccountId,
                      beneficiaryId: request.destinationAccountId,
                      executionDate,
                      amount: request.amount,
                      bankReference: bankReference.trim(),
                      idempotencyKey: recordKey.current,
                    },
                  });
                  recordKey.current = `internal-record-${id}-${crypto.randomUUID()}`;
                }, "External payment recorded; reconciliation is still required")
              }
              className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
            >
              Record external payment
            </Button>
          </section>
        )}

      {payment?.status === "externally_recorded" &&
        policies.canManageReconciliation && (
          <section className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-sm font-bold text-[#10231d]">
                Match bank evidence and reconcile
              </h2>
              <p className="mt-1 text-xs text-[#68726d]">
                A matching imported bank transaction is required. Reconciliation
                posts the cash journal and reduces the bill balance.
              </p>
              <p className="mt-2 text-xs text-[#52605b]">
                Recorded reference:{" "}
                <strong className="text-[#10231d]">
                  {payment.externalBankReference}
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10231d]">
                Matching bank transaction
              </label>
              <Select
                value={bankTransactionId}
                onValueChange={setBankTransactionId}
              >
                <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-xs">
                  <SelectValue placeholder="Select imported transaction" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {matchingBank.map((item) => (
                    <SelectItem
                      key={item.bankTransactionId}
                      value={item.bankTransactionId}
                    >
                      {formatDate(item.transactionDate)} · {item.reference} ·{" "}
                      {formatCurrency(item.amount, item.currency)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {bankQuery.data?.meta && bankQuery.data.meta.totalPages > 1 && (
              <div className="flex items-center gap-2 text-xs text-[#68726d]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={bankPage === 1}
                  onClick={() => setBankPage(bankPage - 1)}
                  className="h-7.5 rounded-lg border-black/10 text-xs"
                >
                  Previous
                </Button>
                <span>
                  {bankPage} / {bankQuery.data.meta.totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={bankPage >= bankQuery.data.meta.totalPages}
                  onClick={() => setBankPage(bankPage + 1)}
                  className="h-7.5 rounded-lg border-black/10 text-xs"
                >
                  Next
                </Button>
              </div>
            )}

            <Button
              type="button"
              disabled={reconcile.isPending || !bankTransactionId}
              onClick={() =>
                void run(
                  () =>
                    reconcile.mutateAsync({
                      id: payment.paymentId,
                      payload: { bankTransactionId },
                    }),
                  "Payment reconciled and obligation updated",
                )
              }
              className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
            >
              Reconcile payment
            </Button>

            <details className="rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-4 text-xs text-[#52605b]">
              <summary className="cursor-pointer font-semibold text-[#10231d]">
                Import bank CSV evidence
              </summary>
              <p className="mt-2">
                Paste a bank export with{" "}
                <code className="rounded bg-white px-1 py-0.5 text-[11px]">
                  date,amount,currency,reference
                </code>{" "}
                columns.
              </p>
              <textarea
                value={bankCsv}
                onChange={(event) => setBankCsv(event.target.value)}
                className="mt-2 min-h-24 w-full rounded-[10px] border border-black/10 bg-white p-3 font-mono text-xs focus:border-[#087f70] focus:outline-none"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  importBank.isPending ||
                  !bankCsv.trim() ||
                  !request.fundingAccountId
                }
                onClick={() =>
                  void run(
                    () =>
                      importBank.mutateAsync({
                        legalEntityId: entityId,
                        fundingAccountId: request.fundingAccountId,
                        csv: bankCsv,
                      }),
                    "Bank transactions imported",
                  )
                }
                className="mt-2 h-8.5 rounded-[10px] border-black/10 text-xs font-semibold"
              >
                Import CSV
              </Button>
            </details>
          </section>
        )}

      {payment?.status === "completed" && policies.canManageReconciliation && (
        <section className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold text-[#10231d]">
            Correct reconciliation
          </h2>
          <p className="text-xs text-[#68726d]">
            A correction posts a reversing journal, restores the obligation
            balance, and releases the bank match.
          </p>
          <textarea
            value={correctionReason}
            onChange={(event) => setCorrectionReason(event.target.value)}
            placeholder="Correction reason"
            className="min-h-20 w-full rounded-[10px] border border-black/10 bg-white p-3 text-xs focus:border-[#087f70] focus:outline-none"
          />
          <Button
            type="button"
            variant="outline"
            disabled={reverse.isPending || !correctionReason.trim()}
            onClick={() =>
              void run(
                () =>
                  reverse.mutateAsync({
                    id: payment.paymentId,
                    payload: { reason: correctionReason },
                  }),
                "Reconciliation reversed",
              )
            }
            className="h-9.5 rounded-[10px] border-amber-300 px-5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
          >
            Reverse reconciliation
          </Button>
        </section>
      )}

      {payment && (
        <div className="flex items-center gap-2 text-xs text-[#68726d]">
          <span>Payment {payment.paymentId}</span>
          <StatusBadge status={payment.status} />
        </div>
      )}
    </div>
  );
}

export default withPermissions(InternalBillPaymentRequestPage, [
  { resource: "bill_pay.payment_request", action: "view" },
]);
