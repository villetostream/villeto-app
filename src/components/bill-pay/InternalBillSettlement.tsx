"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Landmark } from "lucide-react";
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
import {
  formatAmountWithCommas,
  stripAmountCommas,
} from "@/components/bill-pay/recurring-schedule-helpers";
import {
  formatCurrency,
  formatIsoDate,
  parseIsoDate,
} from "@/features/bill-pay/recurring/format";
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
    <section className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Landmark className="h-4 w-4 text-[#087f70]" />
          <h2 className="text-sm font-bold text-[#10231d]">
            Manual bank settlement
          </h2>
        </div>
        <span className="rounded-full bg-[#f0faf8] border border-[#c8ece4] px-3 py-1 text-xs font-bold text-[#087f70]">
          {formatCurrency(bill.outstandingAmount, bill.currency)} outstanding
        </span>
      </div>

      <p className="text-xs text-[#68726d]">
        Create a payment request for checker authorization. After approval, pay
        outside Villeto, then record the bank reference and reconcile. Bill
        approval does not move money.
      </p>

      {bill.paymentRequests?.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
            Recent payment requests
          </h3>
          {bill.paymentRequests.map((request) => (
            <div
              key={request.paymentRequestId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-[#fbfcfb] px-4 py-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#10231d]">
                  {formatCurrency(request.amount, bill.currency)}
                </span>
                <StatusBadge status={request.status} />
                {request.paymentStatus && (
                  <StatusBadge
                    status={request.paymentStatus}
                    label={`Payment: ${request.paymentStatus.replaceAll("_", " ")}`}
                  />
                )}
              </div>
              <Link
                href={`/bill-pay/internal-bills/payment-requests/${request.paymentRequestId}`}
                className="inline-flex items-center gap-1 font-semibold text-[#087f70] hover:underline"
              >
                Open request
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}

      {canPrepare && hasOutstanding && bill.financialObligationId && (
        <div className="grid gap-4 border-t border-gray-100 pt-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              Funding account <span className="text-red-500">*</span>
            </label>
            <Select
              value={fundingAccountId}
              onValueChange={setFundingAccountId}
            >
              <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-xs">
                <SelectValue placeholder="Select funding account" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {eligibleFunding.map((account) => (
                  <SelectItem
                    key={account.fundingAccountId}
                    value={account.fundingAccountId || ""}
                  >
                    {account.name} · {account.maskedIdentifier}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {funding.data?.meta && funding.data.meta.totalPages > 1 && (
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#68726d]">
                <button
                  type="button"
                  className="font-semibold underline disabled:opacity-40"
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
                  className="font-semibold underline disabled:opacity-40"
                  disabled={fundingPage >= funding.data.meta.totalPages}
                  onClick={() => setFundingPage(fundingPage + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              Vendor beneficiary <span className="text-red-500">*</span>
            </label>
            <Select value={beneficiaryId} onValueChange={setBeneficiaryId}>
              <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-xs">
                <SelectValue placeholder="Select verified account" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {eligibleBeneficiaries.map((item) => (
                  <SelectItem
                    key={item.vendorBeneficiaryId}
                    value={item.vendorBeneficiaryId || ""}
                  >
                    {item.name} · {item.maskedIdentifier}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {beneficiaries.data?.meta &&
              beneficiaries.data.meta.totalPages > 1 && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#68726d]">
                  <button
                    type="button"
                    className="font-semibold underline disabled:opacity-40"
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
                    className="font-semibold underline disabled:opacity-40"
                    disabled={
                      beneficiaryPage >= beneficiaries.data.meta.totalPages
                    }
                    onClick={() => setBeneficiaryPage(beneficiaryPage + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              Remit-to site{" "}
              {sites.data?.meta.totalCount === 1 ? "(optional)" : ""}
            </label>
            <Select value={vendorSiteId} onValueChange={setVendorSiteId}>
              <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-xs">
                <SelectValue
                  placeholder={
                    sites.data?.meta.totalCount === 1
                      ? "Use sole eligible site"
                      : "Select site"
                  }
                />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {eligibleSites.map((site) => (
                  <SelectItem
                    key={site.vendorSiteId}
                    value={site.vendorSiteId || ""}
                  >
                    {site.name} {site.code ? `· ${site.code}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {sites.data?.meta && sites.data.meta.totalPages > 1 && (
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#68726d]">
                <button
                  type="button"
                  className="font-semibold underline disabled:opacity-40"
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
                  className="font-semibold underline disabled:opacity-40"
                  disabled={sitePage >= sites.data.meta.totalPages}
                  onClick={() => setSitePage(sitePage + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              Amount ({bill.currency}) <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={amount ? formatAmountWithCommas(amount) : ""}
              onChange={(event) => {
                const raw = stripAmountCommas(event.target.value);
                if (raw === "" || /^[0-9]+(\.[0-9]{0,4})?$/.test(raw)) {
                  setAmount(raw);
                }
              }}
              className="mt-1.5 h-10 w-full rounded-[10px] border border-black/10 bg-white px-3 text-sm font-semibold text-[#10231d] focus:border-[#087f70] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              Requested payment date (optional)
            </label>
            <div className="mt-1.5">
              <DatePicker
                date={parseIsoDate(requestedDate)}
                setDate={(d) => setRequestedDate(formatIsoDate(d))}
                placeholder="Pick payment date"
                className="rounded-[10px] border-black/10 bg-white"
              />
            </div>
          </div>

          <div className="sm:col-span-2 space-y-3">
            {(!eligibleFunding.length || !eligibleBeneficiaries.length) && (
              <p className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
                Payment setup needs an active funding account and a verified
                beneficiary for this vendor and entity. Review{" "}
                <Link
                  href="/bill-pay/settings"
                  className="font-semibold underline"
                >
                  Bill Pay settings
                </Link>
                .
              </p>
            )}
            {sites.isError && (
              <p className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
                Could not load remit-to sites. Refresh the bill and check vendor
                payment setup.
              </p>
            )}
            <Button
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
              className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
            >
              {createRequest.isPending
                ? "Creating…"
                : "Create payment request"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
