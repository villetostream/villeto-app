"use client";
import type { RecurringSetupState } from "./use-recurring-setup";
export function ReviewStep({ state: s }: { state: RecurringSetupState }) {
  const items = [
    ["Schedule", s.description],
    [
      "Billing mode",
      s.billingMode === "schedule_generated"
        ? "Generate internal bills"
        : "Expect supplier invoices",
    ],
    ["Legal entity", s.entity.entity?.legalName || s.selectedEntityId],
    [
      "Supplier",
      s.vendors.data?.vendors.find((v) => v.vendorId === s.vendorId)?.name ||
        s.vendorId,
    ],
    ["Billing reference", s.billingReference || "Not set"],
    ["Frequency", s.cadence],
    ["First billing date", s.firstDate],
    ["End date", s.endDate || "No end date"],
    [
      "Expected amount",
      s.expectedAmount
        ? `${s.entity.entity?.baseCurrency || s.profile?.currency || ""} ${s.expectedAmount}`
        : "Variable",
    ],
    ...(s.billingMode === "invoice_driven"
      ? [["Tolerance", s.variancePercent ? `${s.variancePercent}%` : "Exact amount"]]
      : []),
    [
      "Authorization",
      s.purchaseOrderId ? "Issued purchase order" : "Standalone agreement",
    ],
  ];
  return (
    <section className="space-y-5">
      <h2 className="font-bold">Review recurring agreement</h2>
      <dl className="grid gap-4 rounded-xl border p-5 sm:grid-cols-2">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#68726d]">{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold text-[#10231d]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="rounded-xl bg-[#f0faf8] p-4 text-sm">
        {s.billingMode === "schedule_generated"
          ? "Save the draft, then submit it for agreement approval. Each generated internal bill requires its own coding, submission, and approval. Supplier invoices remain in Standard Bills."
          : "Save the draft, then submit it for agreement approval. Received invoices remain in Standard Bills for review, approval, and payment."}
      </p>
    </section>
  );
}
