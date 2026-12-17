"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RecurringBillForm } from "@/components/bill-pay/RecurringBillForm";
import type { RecurringSetupPrefill } from "@/components/bill-pay/recurring-setup/use-recurring-setup";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";

function AddRecurringBillContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setBackHandler, clearBackHandler } = useHeaderBackStore();

  useEffect(() => {
    setBackHandler(() => router.push("/bill-pay"));
    return () => clearBackHandler();
  }, [setBackHandler, clearBackHandler, router]);

  const initialValues = useMemo<RecurringSetupPrefill | undefined>(() => {
    const vendorId = searchParams.get("vendorId") || undefined;
    const legalEntityId = searchParams.get("legalEntityId") || undefined;
    const description = searchParams.get("description") || undefined;
    const expectedAmount = searchParams.get("amount") || undefined;
    const firstDate = searchParams.get("firstDate") || undefined;
    const purchaseOrderId = searchParams.get("poId") || undefined;
    const billingReference = searchParams.get("billingRef") || undefined;
    const sourceInvoiceNumber = searchParams.get("fromInvoice") || undefined;

    if (
      !vendorId &&
      !legalEntityId &&
      !description &&
      !expectedAmount &&
      !firstDate &&
      !purchaseOrderId &&
      !billingReference &&
      !sourceInvoiceNumber
    ) {
      return undefined;
    }

    return {
      vendorId,
      legalEntityId,
      description,
      expectedAmount,
      firstDate,
      purchaseOrderId,
      billingReference,
      sourceInvoiceNumber,
    };
  }, [searchParams]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-1 flex-col px-1">
        <RecurringBillForm
          fullHeight
          initialValues={initialValues}
          onSaved={(id) => router.push(`/bill-pay/recurring/${id}`)}
          onCancel={() => router.push("/bill-pay")}
        />
      </div>
    </div>
  );
}

function AddRecurringBillPage() {
<<<<<<< Updated upstream
  return (
    <Suspense fallback={null}>
      <AddRecurringBillContent />
    </Suspense>
=======
  const router = useRouter();

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      {/* Page Header */}
      <div>
        <h1 className="text-xl font-semibold text-[#10231d]">Set Up Recurring Bill</h1>
        <p className="mt-1 text-xs text-[#68726d]">
          Set up scheduled vendor invoices or company card subscriptions to track expected expenses and review variances.
        </p>
      </div>

      {/* Form */}
      <RecurringBillForm
        onSaved={(id) => router.push(`/bill-pay/recurring/${id}`)}
        onCardSaved={(id) => router.push(`/bill-pay/recurring-card-subscriptions/${id}`)}
        onCancel={() => router.push("/bill-pay")}
      />
    </div>
>>>>>>> Stashed changes
  );
}

export default withPermissions(AddRecurringBillPage, [
  { resource: "bill_pay.invoice", action: "create" },
]);
