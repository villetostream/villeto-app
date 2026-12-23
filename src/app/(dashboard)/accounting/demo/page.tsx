"use client";

import { useState } from "react";
import { AccountingDemoShell } from "@/features/accounting/demo/AccountingDemoShell";
import {
  EntitySettingsScreen,
  OverviewScreen,
} from "@/features/accounting/demo/OverviewAndSettingsScreens";
import { ChartOfAccountsScreen } from "@/features/accounting/demo/ChartOfAccountsScreen";
import {
  CategoryMappingsScreen,
  EventRulesAndRolesScreen,
  FiscalPeriodsScreen,
} from "@/features/accounting/demo/WireframeConfigScreens";
import {
  AuditLogModal,
  DryRunSimulatorScreen,
  GovernanceQueueModal,
} from "@/features/accounting/demo/SimulatorAndGovernance";
import { SetupGuideModal } from "@/features/accounting/demo/SetupGuide";
import { useAccountingPhase1DemoStore } from "@/features/accounting/demo/useAccountingPhase1DemoStore";

export default function AccountingPhase1DemoPage() {
  const activeTab = useAccountingPhase1DemoStore((s) => s.activeTab);
  const [showGovernance, setShowGovernance] = useState(false);
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  return (
    <>
      <AccountingDemoShell
        onOpenGovernance={() => setShowGovernance(true)}
        onOpenAuditLog={() => setShowAuditLog(true)}
        onOpenGuide={() => setShowGuide(true)}
      >
        {activeTab === "overview" && <OverviewScreen />}
        {activeTab === "settings" && <EntitySettingsScreen />}
        {activeTab === "coa" && <ChartOfAccountsScreen />}
        {activeTab === "periods" && <FiscalPeriodsScreen />}
        {activeTab === "rules" && <EventRulesAndRolesScreen />}
        {activeTab === "mappings" && (
          <CategoryMappingsScreen
            onOpenApprovals={() => setShowGovernance(true)}
          />
        )}
        {activeTab === "simulator" && <DryRunSimulatorScreen />}
      </AccountingDemoShell>

      <GovernanceQueueModal
        open={showGovernance}
        onOpenChange={setShowGovernance}
      />
      <AuditLogModal open={showAuditLog} onOpenChange={setShowAuditLog} />
      <SetupGuideModal open={showGuide} onOpenChange={setShowGuide} />
    </>
  );
}
