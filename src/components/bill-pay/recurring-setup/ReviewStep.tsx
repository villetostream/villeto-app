"use client";

import { ShieldCheck } from "lucide-react";
import {
  formatCurrency,
  formatDate,
} from "@/features/bill-pay/recurring/format";
import type { RecurringSetupState } from "./use-recurring-setup";

export function ReviewStep({ state: s }: { state: RecurringSetupState }) {
  const currency = s.entity.entity?.baseCurrency || s.profile?.currency || "NGN";
  const isGenerated = s.billingMode === "schedule_generated";
  const supplierName =
    s.selectedSupplierName ||
    s.vendors.data?.vendors.find((v) => v.vendorId === s.vendorId)?.name ||
    s.profile?.vendorName ||
    s.vendorId;

  const items: Array<[string, string]> = [
    ["Schedule name", s.description],
    [
      "Billing mode",
      isGenerated ? "Generate internal bills" : "Expect supplier invoices",
    ],
    ["Legal entity", s.entity.entity?.legalName || s.selectedEntityId],
    ["Supplier", supplierName],
    ["Billing reference", s.billingReference || "Not set"],
    [
      "Frequency",
      s.cadence.charAt(0).toUpperCase() + s.cadence.slice(1),
    ],
    ["First billing date", formatDate(s.firstDate)],
    ["End date", s.endDate ? formatDate(s.endDate) : "Ongoing (no end date)"],
    [
      "Expected amount",
      s.expectedAmount ? formatCurrency(s.expectedAmount, currency) : "Variable",
    ],
    ...(!isGenerated
      ? [
          [
            "Allowed tolerance",
            s.variancePercent ? `±${s.variancePercent}%` : "Exact amount",
          ] as [string, string],
        ]
      : []),
    [
      "Authorization source",
      s.purchaseOrderId
        ? s.selectedPo
          ? `${s.selectedPo.poNumber}${
              s.selectedPo.remainingAmount != null && s.selectedPo.totalAmount != null
                ? ` (${formatCurrency(s.selectedPo.remainingAmount, s.selectedPo.currency)} remaining of ${formatCurrency(s.selectedPo.totalAmount, s.selectedPo.currency)})`
                : ""
            }`
          : s.profile?.poNumber || "Issued purchase order"
        : "Standalone agreement",
    ],
  ];

  return (
    <section className="space-y-5 text-[#10231d]">
      <div>
        <h2 className="text-base font-bold text-[#10231d]">
          Review recurring agreement
        </h2>
        <p className="mt-0.5 text-xs text-[#68726d]">
          Confirm the schedule and commitment rules before saving as a draft.
        </p>
      </div>

      <dl className="grid gap-4 rounded-2xl border border-black/[0.08] bg-white p-5 sm:grid-cols-2">
        {items.map(([label, value]) => (
          <div key={label} className="space-y-0.5">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              {label}
            </dt>
            <dd className="break-words text-sm font-semibold text-[#10231d]">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#c8ece4] bg-[#f0faf8] p-4 text-xs text-[#087f70]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          {isGenerated
            ? "Saving creates a draft agreement with zero payables. After agreement approval, each generated internal bill still requires separate Finance coding, bill approval, and maker-checker payment authorization."
            : "Saving creates a draft agreement with zero payables. After agreement approval, incoming supplier invoices remain in Standard Bills for matching review, bill approval, and payment."}
        </p>
      </div>
    </section>
  );
}
