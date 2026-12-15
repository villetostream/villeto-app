"use client";

import { Info } from "lucide-react";
import {
  formatAmountWithCommas,
  stripAmountCommas,
} from "@/components/bill-pay/recurring-schedule-helpers";
import type { RecurringSetupState } from "./use-recurring-setup";

export function EstimateStep({ state: s }: { state: RecurringSetupState }) {
  const currency = s.entity.entity?.baseCurrency || s.profile?.currency || "NGN";
  const isGenerated = s.billingMode === "schedule_generated";
  const displayAmount = s.expectedAmount
    ? formatAmountWithCommas(s.expectedAmount)
    : "";

  return (
    <section className="space-y-5 text-[#10231d]">
      <div>
        <h2 className="text-base font-bold text-[#10231d]">
          {isGenerated
            ? "Amount per generated bill"
            : "Expected amount & tolerance"}
        </h2>
        <p className="mt-0.5 text-xs text-[#68726d]">
          {isGenerated
            ? "Each due period creates one draft internal bill for this exact amount. Finance codes and submits each bill, and an approver reviews it separately."
            : "These rules identify invoices that need Finance review. Each invoice still follows its standard Bill Pay approval workflow."}
        </p>
      </div>

      <div className="grid gap-4 rounded-2xl border border-black/[0.08] bg-white p-4 sm:grid-cols-2 sm:p-5">
        <div className={isGenerated ? "sm:col-span-2" : ""}>
          <label
            htmlFor="recurring-expected-amount"
            className="block text-xs font-semibold text-[#10231d]"
          >
            Expected amount ({currency}){" "}
            {isGenerated && <span className="text-red-500">*</span>}
          </label>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#68726d]">
              {currency}
            </span>
            <input
              id="recurring-expected-amount"
              className="h-10 w-full rounded-[10px] border border-black/10 bg-white pl-12 pr-3 text-sm font-semibold text-[#10231d] placeholder:font-normal placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
              type="text"
              inputMode="decimal"
              maxLength={24}
              value={displayAmount}
              onChange={(e) => {
                const raw = stripAmountCommas(e.target.value);
                if (raw === "" || /^[0-9]+(\.[0-9]{0,4})?$/.test(raw)) {
                  s.setExpectedAmount(raw);
                }
              }}
              required={isGenerated}
              placeholder={
                isGenerated
                  ? "Required for generated internal bills"
                  : "Leave blank for a variable obligation"
              }
            />
          </div>
          {!isGenerated && (
            <p className="mt-1 text-[11px] text-[#68726d]">
              Leave blank if the billed amount varies every cycle and should always
              be reviewed by Finance.
            </p>
          )}
        </div>

        {!isGenerated && (
          <div>
            <label
              htmlFor="recurring-variance-percent"
              className="block text-xs font-semibold text-[#10231d]"
            >
              Allowed variance (%)
            </label>
            <div className="relative mt-1.5">
              <input
                id="recurring-variance-percent"
                className="h-10 w-full rounded-[10px] border border-black/10 bg-white pl-3 pr-9 text-sm font-semibold text-[#10231d] placeholder:font-normal placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={s.variancePercent}
                onChange={(e) => s.setVariancePercent(e.target.value)}
                disabled={!s.expectedAmount}
                placeholder="e.g. 5"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#68726d]">
                %
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#68726d]">
              Leave blank to require an exact match against the expected amount.
            </p>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#c8ece4] bg-[#f0faf8] p-4 text-xs text-[#087f70]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          {isGenerated
            ? "Generated internal bills require Finance accounting coding before submission. PO-backed bills also require linking a distinct confirmed service receipt for each period. Payment initiation remains separate and manual."
            : "Automatic linking requires a Finance-verified billing reference, an exact service period, and an amount within approved tolerance. Variable invoices without an expected amount always route to Finance review."}
        </p>
      </div>
    </section>
  );
}
