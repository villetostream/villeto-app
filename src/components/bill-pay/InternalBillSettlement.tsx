"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { formatCurrency } from "@/features/bill-pay/recurring/format";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useCreatePaymentRequest } from "@/queries/bill-pay/payment-requests";
import {
  useInternalBillPaymentOptions,
  type InternalBillDetail,
} from "@/queries/bill-pay/internal-bills";

export function InternalBillSettlement({
  bill,
  canPrepare,
}: {
  bill: InternalBillDetail;
  canPrepare: boolean;
}) {
  const router = useRouter();
  const [fundingPage, setFundingPage] = useState(1);
  const [beneficiaryPage, setBeneficiaryPage] = useState(1);
  const [sitePage, setSitePage] = useState(1);
  const [fundingAccountId, setFundingAccountId] = useState("");
  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [vendorSiteId, setVendorSiteId] = useState("");
  const [amount, setAmount] = useState(bill.outstandingAmount || "0");
  const [requestedDate, setRequestedDate] = useState("");
  const idempotencyKey = useRef(
    `internal-bill-${bill.internalBillId}-${crypto.randomUUID()}`,
  );
  const funding = useInternalBillPaymentOptions(
    bill.internalBillId,
    "funding",
    fundingPage,
    canPrepare,
  );
  const beneficiaries = useInternalBillPaymentOptions(
    bill.internalBillId,
    "beneficiary",
    beneficiaryPage,
    canPrepare,
  );
  const sites = useInternalBillPaymentOptions(
    bill.internalBillId,
    "site",
    sitePage,
    canPrepare,
  );
  const createRequest = useCreatePaymentRequest();
  const eligibleFunding = funding.data?.data || [];
  const eligibleBeneficiaries = beneficiaries.data?.data || [];
  const eligibleSites = sites.data?.data || [];
  const hasOutstanding = Number(bill.outstandingAmount || 0) > 0;

  async function create() {
    if (!bill.financialObligationId) return;
    try {
      const result = await createRequest.mutateAsync({
        legalEntityId: bill.legalEntityId,
        fundingAccountId,
        beneficiaryId,
        ...(vendorSiteId ? { vendorSiteId } : {}),
        currency: bill.currency,
        amount,
        paymentMethod: "bank_transfer",
        ...(requestedDate ? { requestedExecutionDate: requestedDate } : {}),
        idempotencyKey: idempotencyKey.current,
        allocations: [
          { financialObligationId: bill.financialObligationId, amount },
        ],
      });
      toast.success("Draft payment request created");
      router.push(
        `/bill-pay/internal-bills/payment-requests/${result.data.paymentRequestId}`,
      );
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not create a payment request"),
      );
    }
  }

  return (
    <section className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <h2 className="text-sm font-bold text-[#10231d]">
        Manual bank settlement
      </h2>
      <p className="mt-2 text-xs text-gray-600">
        Create a payment request for approval. After authorization, pay outside
        Villeto, then record the bank reference and reconcile the payment. Bill
        approval does not move money.
      </p>
      <p className="mt-3 text-sm font-semibold text-[#10231d]">
        {formatCurrency(bill.outstandingAmount, bill.currency)} outstanding
      </p>
      {bill.paymentRequests?.length > 0 && (
        <div className="mt-4 space-y-2">
          <h3 className="text-xs font-semibold text-gray-600">
            Recent payment requests
          </h3>
          {bill.paymentRequests.map((request) => (
            <div
              key={request.paymentRequestId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"
            >
              <span>
                {formatCurrency(request.amount, bill.currency)} ·{" "}
                {request.status.replaceAll("_", " ")}
                {request.paymentStatus
                  ? ` · payment ${request.paymentStatus.replaceAll("_", " ")}`
                  : ""}
              </span>
              <Link
                href={`/bill-pay/internal-bills/payment-requests/${request.paymentRequestId}`}
                className="font-semibold text-[#087f70] underline"
              >
                Open request
              </Link>
            </div>
          ))}
        </div>
      )}
      {canPrepare && hasOutstanding && bill.financialObligationId && (
        <div className="mt-5 grid gap-3 border-t pt-5 sm:grid-cols-2">
          <label className="text-xs font-semibold text-gray-700">
            Funding account
            <select
              value={fundingAccountId}
              onChange={(event) => setFundingAccountId(event.target.value)}
              className="mt-1 w-full rounded-lg border p-2 text-sm"
            >
              <option value="">Select account</option>
              {eligibleFunding.map((account) => (
                <option
                  key={account.fundingAccountId}
                  value={account.fundingAccountId}
                >
                  {account.name} · {account.maskedIdentifier}
                </option>
              ))}
            </select>
            {funding.data?.meta && funding.data.meta.totalPages > 1 && (
              <span className="mt-1 flex gap-3 font-normal">
                <button
                  type="button"
                  disabled={fundingPage === 1}
                  onClick={() => setFundingPage(fundingPage - 1)}
                >
                  Previous
                </button>
                <span>
                  {fundingPage} / {funding.data.meta.totalPages}
                </span>
                <button
                  type="button"
                  disabled={fundingPage >= funding.data.meta.totalPages}
                  onClick={() => setFundingPage(fundingPage + 1)}
                >
                  Next
                </button>
              </span>
            )}
          </label>
          <label className="text-xs font-semibold text-gray-700">
            Vendor beneficiary
            <select
              value={beneficiaryId}
              onChange={(event) => setBeneficiaryId(event.target.value)}
              className="mt-1 w-full rounded-lg border p-2 text-sm"
            >
              <option value="">Select verified account</option>
              {eligibleBeneficiaries.map((item) => (
                <option
                  key={item.vendorBeneficiaryId}
                  value={item.vendorBeneficiaryId}
                >
                  {item.name} · {item.maskedIdentifier}
                </option>
              ))}
            </select>
            {beneficiaries.data?.meta &&
              beneficiaries.data.meta.totalPages > 1 && (
                <span className="mt-1 flex gap-3 font-normal">
                  <button
                    type="button"
                    disabled={beneficiaryPage === 1}
                    onClick={() => setBeneficiaryPage(beneficiaryPage - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    {beneficiaryPage} / {beneficiaries.data.meta.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      beneficiaryPage >= beneficiaries.data.meta.totalPages
                    }
                    onClick={() => setBeneficiaryPage(beneficiaryPage + 1)}
                  >
                    Next
                  </button>
                </span>
              )}
          </label>
          <label className="text-xs font-semibold text-gray-700">
            Remit-to site{" "}
            {sites.data?.meta.totalCount === 1 ? "(optional)" : ""}
            <select
              value={vendorSiteId}
              onChange={(event) => setVendorSiteId(event.target.value)}
              className="mt-1 w-full rounded-lg border p-2 text-sm"
            >
              <option value="">
                {sites.data?.meta.totalCount === 1
                  ? "Use sole eligible site"
                  : "Select site"}
              </option>
              {eligibleSites.map((site) => (
                <option key={site.vendorSiteId} value={site.vendorSiteId}>
                  {site.name} {site.code ? `· ${site.code}` : ""}
                </option>
              ))}
            </select>
            {sites.data?.meta && sites.data.meta.totalPages > 1 && (
              <span className="mt-1 flex gap-3 font-normal">
                <button
                  type="button"
                  disabled={sitePage === 1}
                  onClick={() => setSitePage(sitePage - 1)}
                >
                  Previous
                </button>
                <span>
                  {sitePage} / {sites.data.meta.totalPages}
                </span>
                <button
                  type="button"
                  disabled={sitePage >= sites.data.meta.totalPages}
                  onClick={() => setSitePage(sitePage + 1)}
                >
                  Next
                </button>
              </span>
            )}
          </label>
          <label className="text-xs font-semibold text-gray-700">
            Amount ({bill.currency})
            <input
              type="number"
              min="0.0001"
              max={bill.outstandingAmount || undefined}
              step="0.0001"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="mt-1 w-full rounded-lg border p-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-700">
            Requested payment date (optional)
            <input
              type="date"
              value={requestedDate}
              onChange={(event) => setRequestedDate(event.target.value)}
              className="mt-1 w-full rounded-lg border p-2 text-sm"
            />
          </label>
          <div className="sm:col-span-2">
            {(!eligibleFunding.length || !eligibleBeneficiaries.length) && (
              <p className="mb-3 text-xs text-amber-800">
                Payment setup needs an active funding account and a verified
                beneficiary for this vendor and entity. Review{" "}
                <Link href="/bill-pay/settings" className="underline">
                  Bill Pay settings
                </Link>
                .
              </p>
            )}
            {sites.isError && (
              <p className="mb-3 text-xs text-amber-800">
                Could not load remit-to sites. Refresh the bill and check vendor
                payment setup.
              </p>
            )}
            <button
              type="button"
              disabled={
                createRequest.isPending ||
                !fundingAccountId ||
                !beneficiaryId ||
                (Boolean(sites.data && sites.data.meta.totalCount > 1) &&
                  !vendorSiteId) ||
                sites.isError ||
                Number(amount) <= 0 ||
                Number(amount) > Number(bill.outstandingAmount)
              }
              onClick={() => void create()}
              className="rounded-lg bg-[#087f70] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Create payment request
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
