"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  useGetBillPayInvoiceById,
  type BillPayInvoiceDetail,
} from "@/queries/bill-pay/invoices";
import { ManualBillDetails } from "./ManualBillDetails";
import { ManualBillLines } from "./ManualBillLines";
import { ManualBillPaymentStep } from "./ManualBillPaymentStep";
import { useManualBillEditor } from "./useManualBillEditor";

const STEPS = [
  { num: 1 as const, label: "Billing Information" },
  { num: 2 as const, label: "Line Items" },
  { num: 3 as const, label: "Payment Details" },
];

export default function ManualBillForm({ invoiceId }: { invoiceId?: string }) {
  const draftQuery = useGetBillPayInvoiceById(invoiceId || "");
  const draft = draftQuery.data?.data;
  if (invoiceId && draftQuery.isLoading) {
    return (
      <div className="p-8 text-sm text-[#68726d]">Loading draft bill...</div>
    );
  }
  if (
    invoiceId &&
    (draftQuery.isError ||
      !draft ||
      draft.status !== "draft" ||
      draft.intake?.source !== "manual_entry")
  ) {
    return (
      <div className="p-8 text-sm text-[#68726d]">
        This manual bill draft is unavailable for editing.
      </div>
    );
  }
  return (
    <ManualBillEditor
      key={invoiceId || "new"}
      invoiceId={invoiceId}
      draft={draft}
    />
  );
}

function ManualBillEditor({
  invoiceId,
  draft,
}: {
  invoiceId?: string;
  draft?: BillPayInvoiceDetail;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const editor = useManualBillEditor(invoiceId, draft);
  const {
    legalEntityId,
    entitiesLoading,
    financeEntityEligible,
    financeEntitiesLoading,
    financeEntitiesError,
    refetchFinanceEntities,
    selectedVendor,
    externalPayee,
    eligibleVendors,
    vendorSiteId,
    purchaseOrderId,
    billType,
    departmentId,
    paymentTermsDays,
    poLoading,
    invoiceNumber,
    invoiceDate,
    dueDate,
    lineItems,
    handleSaveDraft,
    handleSubmitForReview,
    submissionBlocker,
    isSubmitting,
    error,
    isSaving,
    cancel,
  } = editor;

  if (invoiceId && entitiesLoading) {
    return (
      <div className="p-8 text-sm text-[#68726d]">
        Loading legal entity access...
      </div>
    );
  }
  if (
    invoiceId &&
    draft &&
    draft.legalEntity?.legalEntityId !== legalEntityId
  ) {
    return (
      <div className="p-8 text-sm text-[#68726d]">
        Select {draft.legalEntity?.legalName || "the bill's legal entity"} in
        the workspace to edit this draft.
      </div>
    );
  }

  const isStep1Complete = Boolean(
    legalEntityId &&
      (selectedVendor || externalPayee) &&
      (externalPayee ||
        purchaseOrderId ||
        !eligibleVendors?.siteRequired ||
        vendorSiteId) &&
      billType &&
      departmentId &&
      paymentTermsDays != null &&
      Number.isInteger(paymentTermsDays) &&
      paymentTermsDays >= 0 &&
      paymentTermsDays <= 3650 &&
      !poLoading &&
      invoiceNumber.trim() &&
      invoiceDate &&
      (!dueDate || dueDate >= invoiceDate),
  );

  const isStep2Complete =
    lineItems.length > 0 &&
    lineItems.every(
      (item) =>
        Boolean(item.description.trim()) &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0 &&
        Number.isFinite(item.unitPrice) &&
        (item.unitPrice ?? 0) > 0 &&
        (!purchaseOrderId ||
          (Boolean(item.purchaseOrderLineItemId) &&
            (item.remainingQuantity == null ||
              item.quantity <= item.remainingQuantity))),
    );

  function canAccessStep(target: 1 | 2 | 3): boolean {
    if (target === 1) return true;
    if (target === 2) return isStep1Complete;
    return isStep1Complete && isStep2Complete;
  }

  function handleStepSelect(target: 1 | 2 | 3) {
    if (!canAccessStep(target)) return;
    setStep(target);
  }

  function handleNext() {
    if (step === 1 && isStep1Complete) {
      setStep(2);
    } else if (step === 2 && isStep1Complete && isStep2Complete) {
      setStep(3);
    }
  }

  const nextDisabled =
    (step === 1 && !isStep1Complete) ||
    (step === 2 && (!isStep1Complete || !isStep2Complete));

  const saveDisabled =
    isSaving ||
    financeEntitiesLoading ||
    financeEntitiesError ||
    !financeEntityEligible ||
    !isStep1Complete ||
    !isStep2Complete;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-1 flex-col px-1">
        <Card className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden rounded-[16px] border-black/[0.08] py-0 shadow-sm">
          {/* Fixed 3-Step Indicator Bar */}
          <div className="shrink-0 border-b border-black/[0.06] bg-[#f9fbfa] px-5 py-3.5 sm:px-7">
            <nav
              aria-label="Bill creation steps"
              className="flex flex-wrap items-center gap-4 sm:gap-6"
            >
              {STEPS.map((s) => {
                const isActive = step === s.num;
                const isDone =
                  (s.num === 1 && isStep1Complete && step > 1) ||
                  (s.num === 2 && isStep2Complete && step > 2);
                const accessible = canAccessStep(s.num);

                return (
                  <button
                    key={s.num}
                    type="button"
                    disabled={isSaving || !accessible}
                    onClick={() => handleStepSelect(s.num)}
                    className={`flex items-center gap-2 text-[13px] transition-colors ${
                      isActive
                        ? "font-bold text-[#087f70]"
                        : isDone
                          ? "font-semibold text-[#10231d] hover:text-[#087f70]"
                          : accessible
                            ? "font-medium text-[#52605b] hover:text-[#10231d]"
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
          <fieldset
            disabled={isSaving}
            className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6"
          >
            {financeEntitiesError && (
              <button
                type="button"
                className="mb-4 text-[12px] text-[#d33d44] underline"
                onClick={() => void refetchFinanceEntities()}
              >
                Could not check finance entity access. Retry
              </button>
            )}

            {step === 1 && <ManualBillDetails editor={editor} />}
            {step === 2 && <ManualBillLines editor={editor} />}
            {step === 3 && <ManualBillPaymentStep editor={editor} />}
            {error && (
              <p role="alert" className="mt-4 text-[12px] text-red-700">
                {error}
              </p>
            )}
          </fieldset>

          {/* Fixed Footer Navigation */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-black/[0.08] bg-white px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-[10px] border-black/[0.08] px-5 text-[13px] font-semibold text-[#52605b]"
                disabled={isSaving}
                onClick={cancel}
              >
                Cancel
              </Button>
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 gap-1.5 rounded-[10px] border-black/[0.08] px-4 text-[13px] font-semibold text-[#10231d]"
                  disabled={isSaving}
                  onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Previous
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step < 3 ? (
                <>
                  {step === 2 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 min-w-32 rounded-[10px] border-black/[0.08] px-5 text-[13px] font-semibold text-[#10231d] disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => void handleSaveDraft()}
                      disabled={saveDisabled}
                    >
                      {isSaving && !isSubmitting
                        ? "Saving..."
                        : invoiceId
                          ? "Save Changes"
                          : "Save Draft"}
                    </Button>
                  )}
                  <Button
                    type="button"
                    disabled={isSaving || nextDisabled}
                    className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={handleNext}
                  >
                    Next: {step === 1 ? "Line Items" : "Payment Details"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant={submissionBlocker ? "default" : "outline"}
                    className={
                      submissionBlocker
                        ? "h-10 min-w-36 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
                        : "h-10 min-w-32 rounded-[10px] border-black/[0.08] px-5 text-[13px] font-semibold text-[#10231d] disabled:cursor-not-allowed disabled:opacity-50"
                    }
                    onClick={() => void handleSaveDraft()}
                    disabled={saveDisabled}
                  >
                    {isSaving && !isSubmitting
                      ? "Saving..."
                      : invoiceId
                        ? "Save Changes"
                        : "Save Draft"}
                  </Button>
                  {!submissionBlocker && (
                    <Button
                      type="button"
                      className="h-10 min-w-36 rounded-[10px] bg-[#087f70] px-6 text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => void handleSubmitForReview()}
                      disabled={saveDisabled}
                    >
                      {isSubmitting ? "Submitting..." : "Submit Bill"}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
