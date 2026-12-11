"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { RecurringBillForm } from "@/components/bill-pay/RecurringBillForm";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";

function AddRecurringBillPage() {
  const router = useRouter();
  const { setBackHandler, clearBackHandler } = useHeaderBackStore();

  useEffect(() => {
    setBackHandler(() => router.push("/bill-pay"));
    return () => clearBackHandler();
  }, [setBackHandler, clearBackHandler, router]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-1 flex-col px-1">
        <RecurringBillForm
          fullHeight
          onSaved={(id) => router.push(`/bill-pay/recurring/${id}`)}
          onCancel={() => router.push("/bill-pay")}
        />
      </div>
    </div>
  );
}

export default withPermissions(AddRecurringBillPage, [
  { resource: "bill_pay.invoice", action: "create" },
]);
