import { Suspense } from "react";
import { VendorAgreementsDemoWorkspace } from "@/features/vendors/demo/VendorAgreementsDemoWorkspace";

export default function VendorAgreementsDemoPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-[#68726d]">Loading Vendor Agreements…</div>
      }
    >
      <VendorAgreementsDemoWorkspace />
    </Suspense>
  );
}
