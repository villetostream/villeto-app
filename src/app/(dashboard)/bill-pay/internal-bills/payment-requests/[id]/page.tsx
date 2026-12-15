"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import withPermissions from "@/components/permissions/permission-protected-routes";
import {
  formatCurrency,
  formatDate,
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
  const bankQuery = useGetBankTransactions(entityId, bankPage);
  const submit = useSubmitPaymentRequest();
  const authorize = useAuthorizePaymentRequest();
  const record = useRecordExternalPayment();
  const importBank = useImportBankTransactions();
  const reconcile = useReconcilePayment();
  const reverse = useReversePaymentReconciliation();
  const payment =
    request?.payments?.find((item) => item.status === "externally_recorded") ||
    request?.payments?.find((item) => item.status === "completed") ||
    request?.payments?.find((item) => item.status === "reversed");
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

  if (requestQuery.isLoading)
    return (
      <p className="py-16 text-sm text-gray-600">Loading payment request…</p>
    );
  if (
    !request ||
    request.allocations?.[0]?.financialObligation.sourceType !== "internal_bill"
  )
    return (
      <p className="py-16 text-sm text-red-700">
        Internal bill payment request is unavailable.
      </p>
    );

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12">
      {billId && (
        <Link
          href={`/bill-pay/internal-bills/${billId}`}
          className="text-xs font-semibold text-[#087f70]"
        >
          ← Generated internal bill
        </Link>
      )}
      <header className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
        <p className="text-xs uppercase text-gray-500">
          Manual bank payment request
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#10231d]">
          {formatCurrency(request.amount, request.currency)}
        </h1>
        <p className="mt-2 text-sm capitalize text-gray-700">
          {request.status.replaceAll("_", " ")}
        </p>
        <dl className="mt-5 grid gap-3 border-t pt-5 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-gray-500">Legal entity</dt>
            <dd>{request.legalEntity?.legalName || entityId}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Vendor</dt>
            <dd>
              {request.vendor?.displayName || request.vendor?.legalName || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">Requested date</dt>
            <dd>{formatDate(request.requestedExecutionDate || null)}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Funding and beneficiary</dt>
            <dd className="break-all">
              {request.fundingAccountId} → {request.destinationAccountId}
            </dd>
          </div>
        </dl>
      </header>

      {request.status === "draft" && policies.canPreparePayment && (
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-sm font-bold">
            Submit for payment authorization
          </h2>
          <p className="mt-2 text-xs text-gray-600">
            A different authorized checker must approve this request.
          </p>
          <button
            type="button"
            disabled={submit.isPending}
            onClick={() =>
              void run(
                () => submit.mutateAsync(id),
                "Payment request submitted",
              )
            }
            className="mt-4 rounded-lg bg-[#087f70] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Submit request
          </button>
        </section>
      )}
      {["pending_authorization", "partially_authorized"].includes(
        request.status,
      ) &&
        policies.canAuthorizePayment && (
          <section className="rounded-2xl border bg-white p-6">
            <h2 className="text-sm font-bold">
              Separate checker authorization
            </h2>
            <p className="mt-2 text-xs text-gray-600">
              Review the bill, funding account, beneficiary, and amount before
              approval. The maker cannot approve their own request.
            </p>
            <button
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
              className="mt-4 rounded-lg bg-[#087f70] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Authorize request
            </button>
          </section>
        )}
      {["authorized", "scheduled"].includes(request.status) &&
        !["externally_recorded", "completed"].includes(payment?.status || "") &&
        policies.canRecordExternalPayment && (
          <section className="rounded-2xl border bg-white p-6">
            <h2 className="text-sm font-bold">
              Record payment completed outside Villeto
            </h2>
            <p className="mt-2 text-xs text-gray-600">
              Complete the bank transfer outside Villeto first. Recording here
              does not send funds or settle the obligation.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold">
                Actual execution date
                <input
                  type="date"
                  value={executionDate}
                  onChange={(event) => setExecutionDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border p-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold">
                Bank reference
                <input
                  value={bankReference}
                  onChange={(event) => setBankReference(event.target.value)}
                  maxLength={255}
                  className="mt-1 w-full rounded-lg border p-2 text-sm"
                />
              </label>
            </div>
            <button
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
              className="mt-4 rounded-lg bg-[#087f70] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Record external payment
            </button>
          </section>
        )}

      {payment?.status === "externally_recorded" &&
        policies.canManageReconciliation && (
          <section className="rounded-2xl border bg-white p-6">
            <h2 className="text-sm font-bold">
              Match bank evidence and reconcile
            </h2>
            <p className="mt-2 text-xs text-gray-600">
              A matching imported bank transaction is required. Reconciliation
              posts the cash journal and reduces the bill balance.
            </p>
            <p className="mt-2 text-xs text-gray-600">
              Recorded reference: {payment.externalBankReference}
            </p>
            <label className="mt-4 block text-xs font-semibold">
              Matching bank transaction
              <select
                value={bankTransactionId}
                onChange={(event) => setBankTransactionId(event.target.value)}
                className="mt-1 w-full rounded-lg border p-2 text-sm"
              >
                <option value="">Select imported transaction</option>
                {matchingBank.map((item) => (
                  <option
                    key={item.bankTransactionId}
                    value={item.bankTransactionId}
                  >
                    {formatDate(item.transactionDate)} · {item.reference} ·{" "}
                    {formatCurrency(item.amount, item.currency)}
                  </option>
                ))}
              </select>
            </label>
            {bankQuery.data?.meta && bankQuery.data.meta.totalPages > 1 && (
              <div className="mt-2 flex gap-3 text-xs">
                <button
                  type="button"
                  disabled={bankPage === 1}
                  onClick={() => setBankPage(bankPage - 1)}
                >
                  Previous
                </button>
                <span>
                  {bankPage} / {bankQuery.data.meta.totalPages}
                </span>
                <button
                  type="button"
                  disabled={bankPage >= bankQuery.data.meta.totalPages}
                  onClick={() => setBankPage(bankPage + 1)}
                >
                  Next
                </button>
              </div>
            )}
            <button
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
              className="mt-4 rounded-lg bg-[#087f70] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Reconcile payment
            </button>
            <details className="mt-5 text-xs text-gray-700">
              <summary className="cursor-pointer font-semibold">
                Import bank CSV evidence
              </summary>
              <p className="mt-2">
                Paste a bank export with
                transactionDate,amount,currency,reference columns.
              </p>
              <textarea
                value={bankCsv}
                onChange={(event) => setBankCsv(event.target.value)}
                className="mt-2 min-h-24 w-full rounded-lg border p-2 font-mono"
              />
              <button
                type="button"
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
                className="mt-2 rounded-lg border px-3 py-2 font-semibold disabled:opacity-50"
              >
                Import CSV
              </button>
            </details>
          </section>
        )}
      {payment?.status === "completed" && policies.canManageReconciliation && (
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-sm font-bold">Correct reconciliation</h2>
          <p className="mt-2 text-xs text-gray-600">
            A correction posts a reversing journal, restores the obligation
            balance, and releases the bank match.
          </p>
          <textarea
            value={correctionReason}
            onChange={(event) => setCorrectionReason(event.target.value)}
            placeholder="Correction reason"
            className="mt-3 min-h-20 w-full rounded-lg border p-3 text-xs"
          />
          <button
            type="button"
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
            className="mt-3 rounded-lg border border-amber-300 px-4 py-2 text-xs font-semibold text-amber-900 disabled:opacity-50"
          >
            Reverse reconciliation
          </button>
        </section>
      )}
      {payment && (
        <p className="text-xs text-gray-600">
          Payment {payment.paymentId} · {payment.status.replaceAll("_", " ")}
        </p>
      )}
    </div>
  );
}

export default withPermissions(InternalBillPaymentRequestPage, [
  { resource: "bill_pay.payment_request", action: "view" },
]);
