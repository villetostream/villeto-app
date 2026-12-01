"use client";

import withPermissions from "@/components/permissions/permission-protected-routes";
import { DemoWorkspaceShell } from "@/features/bill-pay/demo/DemoWorkspaceShell";
import { DemoConfigurationTab } from "@/features/bill-pay/demo/DemoConfigurationTab";

function BillPayDemoConfigurationPage() {
  return (
    <DemoWorkspaceShell activePage="configuration">
      <DemoConfigurationTab />
    </DemoWorkspaceShell>
  );
}

export default withPermissions(BillPayDemoConfigurationPage, [
  { resource: "bill_pay.invoice", action: "view" },
  { resource: "bill_pay.intake", action: "view" },
]);
