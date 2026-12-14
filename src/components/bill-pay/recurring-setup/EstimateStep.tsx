"use client";
import type { RecurringSetupState } from "./use-recurring-setup";
export function EstimateStep({ state: s }: { state: RecurringSetupState }) {
  return (
    <section className="space-y-5">
      <h2 className="font-bold text-[#10231d]">
        Expected amount and tolerance
      </h2>
      <p className="text-sm text-[#68726d]">
        These rules help identify invoices that need Finance review. Each
        invoice keeps its normal approval workflow.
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
          placeholder="Leave blank for a variable obligation"
        />
      </label>
      <label className="block text-sm font-semibold">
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
      </label>
      <p className="rounded-xl bg-[#f0faf8] p-4 text-sm text-[#087f70]">
        Automatic linking needs a verified reference, an exact service period,
        and an amount within the approved rules. Invoices without an expected
        amount require Finance review.
      </p>
    </section>
  );
}
