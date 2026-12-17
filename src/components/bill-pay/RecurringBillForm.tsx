"use client";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type RecurringWizardStep } from "@/components/bill-pay/recurring-schedule-helpers";
import {
  useRecurringSetupState,
  type RecurringBillFormProps,
} from "./recurring-setup/use-recurring-setup";
import { ScheduleStep } from "./recurring-setup/ScheduleStep";
import { EstimateStep } from "./recurring-setup/EstimateStep";
import { ReviewStep } from "./recurring-setup/ReviewStep";
export function RecurringBillForm({
  profile,
  initialValues,
  lockSchedule = false,
  fullHeight = false,
  onSaved,
  onCancel,
}: RecurringBillFormProps) {
  const state = useRecurringSetupState({
    profile,
    initialValues,
    lockSchedule,
    fullHeight,
    onSaved,
    onCancel,
  });
  const {
    step,
    setStep,
    pending,
    isStep1Complete,
    isStep2Complete,
    canAccessStep,
    handleNextStep,
    submit,
    vendors,
  } = state;
  const RECURRING_WIZARD_STEPS = [
    { num: 1 as const, label: "Schedule & supplier" },
    { num: 2 as const, label: "Amount rules" },
    { num: 3 as const, label: "Review" },
  ];
  return (
    <form
      onSubmit={submit}
      className={
        fullHeight
          ? "flex h-full min-h-0 flex-1 flex-col overflow-hidden"
          : "space-y-6"
      }
    >
      {/* ── 3-Step Recurring Bill Wizard (Matches Standard Bill Fixed-Footer Scroll Layout) ── */}
      <div
        className={`bg-white rounded-[16px] border border-black/[0.08] shadow-sm overflow-hidden ${
          fullHeight ? "flex min-h-0 flex-1 flex-col" : ""
        }`}
      >
        {/* Fixed 3-Step Indicator Bar */}
        <div className="shrink-0 border-b border-black/[0.06] bg-[#f9fbfa] px-5 py-3.5 sm:px-7">
          <nav
            aria-label="Recurring bill creation steps"
            className="flex flex-wrap items-center gap-4 sm:gap-6"
          >
            {RECURRING_WIZARD_STEPS.map((s) => {
              const isActive = step === s.num;
              const isDone =
                (s.num === 1 && isStep1Complete && step > 1) ||
                (s.num === 2 && step > 2);
              const accessible = canAccessStep(s.num);
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!accessible}
                  onClick={() => accessible && setStep(s.num)}
                  className={`flex items-center gap-2 text-[13px] transition-colors ${
                    isActive
                      ? "font-bold text-[#087f70]"
                      : isDone
                        ? "font-semibold text-[#10231d] hover:text-[#087f70] cursor-pointer"
                        : accessible
                          ? "font-medium text-[#52605b] hover:text-[#10231d] cursor-pointer"
                          : "cursor-not-allowed font-medium text-[#a3aea9]"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                      isActive
                        ? "bg-[#087f70] text-white"
                        : isDone
                          ? "bg-[#e7f6f2] text-[#087f70]"
                          : "bg-[#eef1f0] text-[#68726d]"
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : s.num}
                  </span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Internally Scrollable Step Content */}
        <div
          className={`px-5 py-5 sm:px-7 sm:py-6 space-y-5 ${
            fullHeight ? "min-h-0 flex-1 overflow-y-auto" : ""
          }`}
        >
          {initialValues?.sourceInvoiceNumber && (
            <div className="rounded-xl border border-[#c8ece4] bg-[#f0faf8] px-4 py-3 text-xs text-[#087f70]">
              Pre-filled from invoice{" "}
              <strong className="font-bold">
                {initialValues.sourceInvoiceNumber}
              </strong>
              . Confirm the supplier, billing cadence, and expected amount
              before saving the draft agreement.
            </div>
          )}

          {/* ── STEP 1: Schedule & Billing Info ── */}
          {step === 1 && <ScheduleStep state={state} />}

          {/* ── STEP 2: Line Items (Optional — Standard Bill Pattern) ── */}
          {step === 2 && <EstimateStep state={state} />}

          {/* ── STEP 3: Payment & Review ── */}
          {step === 3 && <ReviewStep state={state} />}
        </div>

        {/* Fixed Footer Navigation (Always pinned at bottom) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-black/[0.08] bg-white px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                className="h-10 rounded-[10px] border-black/[0.08] px-5 text-[13px] font-semibold text-[#52605b]"
              >
                Cancel
              </Button>
            )}
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setStep((prev) => (prev - 1) as RecurringWizardStep)
                }
                className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] px-4 text-[13px] font-semibold text-[#10231d]"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </Button>
            )}
          </div>

          <div>
            {step < 3 ? (
              <Button
                key="next-step"
                type="button"
                onClick={handleNextStep}
                disabled={
                  (step === 1 && (!isStep1Complete || vendors.isError)) ||
                  (step === 2 && !isStep2Complete)
                }
                className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next: {step === 1 ? "Amount rules" : "Review"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                key="save-draft"
                type="submit"
                disabled={
                  pending || !isStep1Complete || !isStep2Complete || vendors.isError
                }
                className="h-10 min-w-44 gap-1.5 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving…
                  </span>
                ) : profile ? (
                  "Save Draft"
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Save Draft Agreement
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
