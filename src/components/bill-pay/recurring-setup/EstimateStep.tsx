"use client";
import type { RecurringSetupState } from "./use-recurring-setup";
export function EstimateStep({ state: s }: { state: RecurringSetupState }) {
  return (
    <section className="space-y-5">
      <h2 className="font-bold text-[#10231d]">
        {s.billingMode === "schedule_generated"
          ? "Amount per generated bill"
          : "Expected amount and tolerance"}
      </h2>
      <p className="text-sm text-[#68726d]">
        {s.billingMode === "schedule_generated"
          ? "Each due period creates one draft internal bill for this exact amount. Finance codes and submits each bill, and an approver reviews it separately."
          : "These rules help identify invoices that need Finance review. Each invoice keeps its normal approval workflow."}
      </p>
      <label className="block text-sm font-semibold">
        Expected amount (
        {s.entity.entity?.baseCurrency || s.profile?.currency || "—"})
        <input
          className="mt-1 w-full rounded-lg border p-3"
          type="text"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]{1,4})?"
          maxLength={20}
          value={s.expectedAmount}
          onChange={(e) => s.setExpectedAmount(e.target.value)}
          required={s.billingMode === "schedule_generated"}
          placeholder={
            s.billingMode === "schedule_generated"
              ? "Required for generated bills"
              : "Leave blank for a variable obligation"
          }
        />
      </label>
      {s.billingMode === "invoice_driven" && <label className="block text-sm font-semibold">
        Allowed variance (%)
        <input
          className="mt-1 w-full rounded-lg border p-3"
          type="number"
          min={0}
          max={100}
          step="0.01"
          value={s.variancePercent}
          onChange={(e) => s.setVariancePercent(e.target.value)}
          disabled={!s.expectedAmount}
        />
      </label>}
      <p className="rounded-xl bg-[#f0faf8] p-4 text-sm text-[#087f70]">
        {s.billingMode === "schedule_generated"
          ? "Generated bills need Finance coding before submission. PO-backed bills also need a distinct confirmed service receipt for each period. Payment initiation remains manual."
          : "Automatic linking needs a verified reference, an exact service period, and an amount within the approved rules. Invoices without an expected amount require Finance review."}
      </p>
    </section>
  );
}
