"use client";

import Link from "next/link";
import { useMemo } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  FileText,
  GitBranch,
  Landmark,
  Lock,
  Receipt,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { OwnershipScopeBadge } from "@/components/accounting/OwnershipScopeBadge";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DEMO_LEGAL_ENTITIES,
  DEMO_PERSONAS,
  SHARED_BUSINESS_CATEGORIES,
} from "./seed-data";
import {
  formatLocalDate,
  parseLocalDate,
  runPreActivationValidation,
} from "./resolution-engine";
import { useAccountingPhase1DemoStore } from "./useAccountingPhase1DemoStore";
import { InlineSetupGuideCard } from "./SetupGuide";
import type {
  ApprovalMode,
  DemoLegalEntityId,
  LedgerAuthorityMode,
} from "./types";

const PLAIN_CHECK_TITLES: Record<string, string> = {
  chk_roles: "Account roles assigned",
  chk_inst_tax: "Banks, wallets & tax accounts linked",
  chk_rule_versions: "Accounting rules active",
  chk_inactive_map: "Mapped GL accounts are active",
  chk_unmapped_cats: "All expense & bill categories mapped",
  chk_overlaps: "No overlapping mapping dates",
  chk_periods: "Fiscal calendar complete & open",
  chk_dims: "Department & cost center rules valid",
  chk_ext_ids: "External ERP account codes ready",
};

export function OverviewScreen() {
  const store = useAccountingPhase1DemoStore();
  const { activeEntitySelection, setActiveEntitySelection, setActiveTab } =
    store;

  const activePersona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];

  const singleEntityId: DemoLegalEntityId | null =
    activeEntitySelection === "all" ? null : activeEntitySelection;
  const singleSettings = singleEntityId
    ? store.settingsByEntity[singleEntityId]
    : null;

  const checks = useMemo(() => {
    if (!singleEntityId || !singleSettings) return [];
    return runPreActivationValidation(singleEntityId, {
      settings: singleSettings,
      accounts: store.accounts,
      roleAssignments: store.roleAssignments,
      instruments: store.instruments,
      taxCodes: store.taxCodes,
      entityRules: store.entityRules,
      mappings: store.mappings,
      periods: store.periods,
    });
  }, [singleEntityId, singleSettings, store]);

  // All Entities View (Read-Only)
  if (activeEntitySelection === "all") {
    return (
      <div className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#10231d]">
              Legal Entities Overview
            </h2>
            <p className="mt-1 text-xs text-[#68726d]">
              All legal entities share the Organization Master Chart of Accounts
              (codes, names, classifications, hierarchy), while managing account
              availability, mappings, posting rules, banks, tax, currency, and
              ledgers independently.
            </p>
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-medium text-amber-800">
            Read-Only
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {DEMO_LEGAL_ENTITIES.map((ent) => {
            const settings = store.settingsByEntity[ent.id];
            const entChecks = runPreActivationValidation(ent.id, {
              settings,
              accounts: store.accounts,
              roleAssignments: store.roleAssignments,
              instruments: store.instruments,
              taxCodes: store.taxCodes,
              entityRules: store.entityRules,
              mappings: store.mappings,
              periods: store.periods,
            });
            const blockers = entChecks.filter((c) => c.severity === "BLOCKER");
            const openPeriods = store.periods.filter(
              (p) => p.legalEntityId === ent.id && p.status === "OPEN"
            );
            const entityAccounts = store.accounts.filter(
              (a) => a.legalEntityId === ent.id && a.isActive
            );
            const pendingCrs = store.changeRequests.filter(
              (c) =>
                c.legalEntityId === ent.id && c.status === "PENDING_APPROVAL"
            );

            return (
              <div
                key={ent.id}
                className="space-y-4 rounded-2xl border border-black/[0.07] bg-[#fbfcfb] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-[#e8f8f5] text-primary">
                      <Landmark className="size-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#10231d]">
                        {ent.legalName}
                      </h3>
                      <p className="text-xs text-[#68726d]">
                        {ent.code} · {ent.functionalCurrency}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      settings.configMilestone === "CONFIG_APPROVED"
                        ? "bg-emerald-100 text-emerald-800"
                        : blockers.length === 0
                        ? "bg-sky-100 text-sky-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {settings.configMilestone === "CONFIG_APPROVED"
                      ? "Approved"
                      : blockers.length === 0
                      ? "Ready"
                      : `${blockers.length} Action Needed`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-black/[0.06] bg-white p-2.5">
                    <p className="text-[11px] text-[#68726d]">Active GLs</p>
                    <p className="mt-0.5 text-base font-bold text-[#10231d]">
                      {entityAccounts.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-black/[0.06] bg-white p-2.5">
                    <p className="text-[11px] text-[#68726d]">Open Periods</p>
                    <p className="mt-0.5 text-base font-bold text-[#10231d]">
                      {openPeriods.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-black/[0.06] bg-white p-2.5">
                    <p className="text-[11px] text-[#68726d]">Approvals</p>
                    <p className="mt-0.5 text-base font-bold text-[#10231d]">
                      {pendingCrs.length}
                    </p>
                  </div>
                </div>

                <Button
                  variant="outlinePrimary"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => setActiveEntitySelection(ent.id)}
                >
                  Manage {ent.legalName}
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const entityId: DemoLegalEntityId = activeEntitySelection;
  const entity = DEMO_LEGAL_ENTITIES.find((e) => e.id === entityId)!;
  const settings = store.settingsByEntity[entityId];

  const blockers = checks.filter((c) => c.severity === "BLOCKER");
  const passedChecks = checks.filter((c) => c.severity === "PASS");
  const entityAccounts = store.accounts.filter(
    (a) => a.legalEntityId === entityId
  );
  const entityPeriods = store.periods.filter(
    (p) => p.legalEntityId === entityId
  );
  const entityRules = store.entityRules.filter(
    (r) => r.legalEntityId === entityId && r.enabled
  );
  const activeMappings = store.mappings.filter(
    (m) => m.legalEntityId === entityId && m.versionStatus === "ACTIVE"
  );
  const mappedCategoryCount = SHARED_BUSINESS_CATEGORIES.filter((cat) =>
    activeMappings.some((m) => m.categoryId === cat.id)
  ).length;
  const pendingApprovals = store.changeRequests.filter(
    (c) => c.legalEntityId === entityId && c.status === "PENDING_APPROVAL"
  );

  function handleApproveEntityConfig() {
    const res = store.approveEntityConfiguration(entityId);
    if (!res.ok) {
      toast.error(res.error);
    } else {
      toast.success(`Accounting setup approved for ${entity.legalName}`);
    }
  }

  return (
    <div className="space-y-5">
      {/* Guided Setup Card (Shown automatically in Empty State or when accounts/periods are not yet set up) */}
      {(store.isEmptyMode || entityAccounts.length === 0 || entityPeriods.length === 0) && (
        <InlineSetupGuideCard />
      )}

      {/* Entity Header & Approval Gate */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#e8f8f5] text-primary">
              <Landmark className="size-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#10231d]">
                  {entity.legalName}
                </h2>
                <span className="rounded-full bg-[#edf7f4] px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {settings.functionalCurrency}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {settings.ledgerAuthorityMode === "SUBLEDGER_EXPORT"
                    ? "External ERP Sync Mode"
                    : "Standalone Ledger"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#68726d]">
                Cutover date: {settings.goLiveCutoffDate} · Approval:{" "}
                {settings.approvalMode === "MAKER_CHECKER"
                  ? "Dual Approval"
                  : "Direct"}
              </p>
            </div>
          </div>

          <Button
            size="md"
            onClick={handleApproveEntityConfig}
            disabled={
              blockers.length > 0 ||
              settings.configMilestone === "CONFIG_APPROVED" ||
              !activePersona.permissions.canApproveEntityConfig
            }
            className="text-xs font-semibold"
          >
            <ShieldCheck className="size-4" />
            {settings.configMilestone === "CONFIG_APPROVED"
              ? "Setup Approved"
              : "Approve Setup"}
          </Button>
        </div>

        {/* Clean 3-Step Status Bar */}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <StatusStepCard
            step="1"
            title="Setup Checks"
            status={blockers.length === 0 ? "done" : "pending"}
            description={
              blockers.length === 0
                ? "All checks complete"
                : `${blockers.length} item left to fix`
            }
          />
          <StatusStepCard
            step="2"
            title="Controller Approval"
            status={
              settings.configMilestone === "CONFIG_APPROVED"
                ? "done"
                : "waiting"
            }
            description={
              settings.configMilestone === "CONFIG_APPROVED"
                ? `Approved by ${settings.configApprovedBy}`
                : "Waiting for Controller sign-off"
            }
          />
          <StatusStepCard
            step="3"
            title="Live Posting"
            status="locked"
            description="Unlocks when posting engine & opening balances are live"
          />
        </div>
      </section>

      {/* Setup Checklist (Clear, Actionable Replacement for Validation Wall) */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#10231d]">
              Setup Checklist
            </h3>
            <p className="text-xs text-[#68726d]">
              {blockers.length === 0
                ? "Everything is configured and ready for Controller approval."
                : `Fix ${blockers.length} required item${blockers.length > 1 ? "s" : ""} below before approving setup.`}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              blockers.length === 0
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {passedChecks.length} of {checks.length} Ready
          </span>
        </div>

        {/* Action Needed Items (Highlighted First) */}
        {blockers.length > 0 && (
          <div className="space-y-2">
            {blockers.map((chk) => (
              <div
                key={chk.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/60 px-4 py-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                  <div>
                    <p className="text-xs font-semibold text-[#10231d]">
                      {PLAIN_CHECK_TITLES[chk.id] || chk.title}
                    </p>
                    <p className="text-xs text-red-800/90">{chk.detail}</p>
                  </div>
                </div>
                <Button
                  variant="outlinePrimary"
                  size="sm"
                  onClick={() => setActiveTab(chk.targetTab)}
                  className="bg-white text-xs"
                >
                  Fix Now
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Passing Checks (Compact 3-column summary grid) */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {passedChecks.map((chk) => (
            <div
              key={chk.id}
              className="flex items-center gap-2 rounded-xl border border-black/[0.05] bg-[#fbfcfb] px-3 py-2.5"
            >
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <span className="text-xs font-medium text-[#10231d]">
                {PLAIN_CHECK_TITLES[chk.id] || chk.title}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Connected Modules Flow: Expenses, Procurement & Bill Pay -> Accounting */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#10231d]">
              How Villeto Modules Feed This Accounting Setup
            </h3>
            <p className="text-xs text-[#68726d]">
              Expenses, Procurement, and Bill Pay all read their GL accounts,
              tax codes, and open periods from here automatically.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild className="text-xs">
            <Link href="/bill-pay/demo">
              Open Bill Pay Demo
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#e8f8f5] text-primary">
                <Receipt className="size-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#10231d]">
                  Employee Expenses
                </p>
                <p className="mt-0.5 text-[11px] text-[#586660]">
                  Uses Travel &amp; Lodging mappings + Employee Payable + Bank /
                  Wallet accounts.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={() =>
                store.openMappingInPreview({
                  eventType: "EMPLOYEE_EXPENSE_APPROVED",
                  categoryId: "cat_travel",
                  departmentId: "dept_ops",
                  costCenterId: "cc_field",
                })
              }
            >
              Preview Expense Entry
              <ArrowRight className="size-3.5" />
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#e8f8f5] text-primary">
                <ShoppingCart className="size-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#10231d]">
                  Procurement (POs &amp; Categories)
                </p>
                <p className="mt-0.5 text-[11px] text-[#586660]">
                  Shares Procurement categories (Cloud Hosting, Office Supplies)
                  directly with Category Mappings.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={() =>
                store.openMappingInPreview({
                  eventType: "VENDOR_BILL_APPROVED",
                  categoryId: "cat_cloud",
                  departmentId: "dept_eng",
                })
              }
            >
              Preview PO Bill Entry
              <ArrowRight className="size-3.5" />
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#e8f8f5] text-primary">
                <FileText className="size-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#10231d]">
                  Bill Pay (AP &amp; Payouts)
                </p>
                <p className="mt-0.5 text-[11px] text-[#586660]">
                  Books Vendor Payable, Input VAT (7.5%), WHT (5%/10%), and
                  bank/wallet settlement payouts.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={() =>
                store.openMappingInPreview({
                  eventType: "VENDOR_PAYMENT_SETTLED",
                  categoryId: "cat_cloud",
                })
              }
            >
              Preview Vendor Payout
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </section>

      {/* Quick Navigation Summary Cards */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <PillarCard
          icon={<Settings2 className="size-4" />}
          title="Settings"
          value={settings.functionalCurrency}
          detail={`Cutover ${settings.goLiveCutoffDate}`}
          onClick={() => setActiveTab("settings")}
        />
        <PillarCard
          icon={<BookOpen className="size-4" />}
          title="Chart of Accounts"
          value={`${entityAccounts.filter((a) => a.isActive).length} Active`}
          detail={`${entityAccounts.length} total accounts`}
          onClick={() => setActiveTab("coa")}
        />
        <PillarCard
          icon={<CalendarRange className="size-4" />}
          title="Fiscal Periods"
          value={`${entityPeriods.filter((p) => p.status === "OPEN").length} Open`}
          detail={`${entityPeriods.length} periods configured`}
          onClick={() => setActiveTab("periods")}
        />
        <PillarCard
          icon={<GitBranch className="size-4" />}
          title="Rules & Roles"
          value={`${entityRules.length} Active Rules`}
          detail="Templates, banks & tax accounts"
          onClick={() => setActiveTab("rules")}
        />
        <PillarCard
          icon={<SlidersHorizontal className="size-4" />}
          title="Category Mappings"
          value={`${mappedCategoryCount} / ${SHARED_BUSINESS_CATEGORIES.length} Mapped`}
          detail={
            mappedCategoryCount < SHARED_BUSINESS_CATEGORIES.length
              ? "1 category needs a GL account"
              : "All categories mapped"
          }
          alert={mappedCategoryCount < SHARED_BUSINESS_CATEGORIES.length}
          onClick={() => setActiveTab("mappings")}
        />
        <PillarCard
          icon={<CheckCircle2 className="size-4" />}
          title="Pending Approvals"
          value={`${pendingApprovals.length} Pending`}
          detail="Review submitted config edits"
          alert={pendingApprovals.length > 0}
          onClick={() => setActiveTab("mappings")}
        />
      </section>
    </div>
  );
}

function StatusStepCard({
  step,
  title,
  status,
  description,
}: {
  step: string;
  title: string;
  status: "done" | "pending" | "waiting" | "locked";
  description: string;
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 ${
        status === "done"
          ? "border-emerald-200 bg-emerald-50/50"
          : status === "pending"
          ? "border-amber-200 bg-amber-50/50"
          : status === "locked"
          ? "border-dashed border-slate-200 bg-slate-50/70"
          : "border-black/[0.07] bg-[#fbfcfb]"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#10231d]">
          {step}. {title}
        </span>
        {status === "done" ? (
          <CheckCircle2 className="size-4 text-emerald-600" />
        ) : status === "pending" ? (
          <AlertCircle className="size-4 text-amber-600" />
        ) : status === "locked" ? (
          <Lock className="size-3.5 text-slate-400" />
        ) : (
          <ShieldCheck className="size-4 text-slate-400" />
        )}
      </div>
      <p className="mt-1 text-xs text-[#586660]">{description}</p>
    </div>
  );
}

function PillarCard({
  icon,
  title,
  value,
  detail,
  alert,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  detail: string;
  alert?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group rounded-2xl border p-4 text-left transition-all hover:border-primary/40 ${
        alert
          ? "border-amber-200 bg-amber-50/40"
          : "border-black/[0.07] bg-white"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f8f5] text-primary">
          {icon}
        </span>
        <ArrowRight className="size-3.5 text-[#82908a] transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>
      <p className="mt-3 text-xs text-[#68726d]">{title}</p>
      <p className="mt-0.5 text-base font-bold text-[#10231d]">{value}</p>
      <p className="mt-1 text-xs text-[#718079]">{detail}</p>
    </button>
  );
}

export function EntitySettingsScreen() {
  const store = useAccountingPhase1DemoStore();
  if (store.activeEntitySelection === "all") {
    return (
      <div className="rounded-2xl border border-black/[0.07] bg-white p-8 text-center text-xs text-[#68726d]">
        Select a single legal entity above to view or edit its accounting
        settings.
      </div>
    );
  }

  const entityId = store.activeEntitySelection;
  const entity = DEMO_LEGAL_ENTITIES.find((e) => e.id === entityId)!;
  const settings = store.settingsByEntity[entityId];
  const persona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];
  const disabled = !persona.permissions.canEditConfig;

  const update = (patch: Partial<typeof settings>) => {
    const res = store.updateEntitySettings(entityId, patch);
    if (!res.ok) toast.error(res.error);
    else toast.success("Settings saved");
  };

  return (
    <div className="rounded-2xl border border-black/[0.07] bg-white p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[#10231d]">
              Accounting Settings — {entity.legalName}
            </h2>
            <OwnershipScopeBadge scope="legal_entity" />
          </div>
          <p className="mt-0.5 text-xs text-[#68726d]">
            Controls functional currency, fiscal period scope, cutover date,
            approvals, and dimensions for this legal entity.
          </p>
        </div>
        <span className="rounded-full bg-[#edf7f4] px-3 py-1 text-xs font-semibold text-primary">
          {entity.code} · {settings.functionalCurrency}
        </span>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <Label className="text-xs font-semibold text-[#10231d]">
            Functional Currency
          </Label>
          <div className="flex items-center gap-2">
            <Select
              value={settings.functionalCurrency}
              disabled={disabled || settings.currencyLocked}
              onValueChange={(val) =>
                update({ functionalCurrency: val as "NGN" | "GHS" })
              }
            >
              <SelectTrigger className="h-10 rounded-xl border-black/[0.08] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NGN">NGN — Nigerian Naira</SelectItem>
                <SelectItem value="GHS">GHS — Ghanaian Cedi</SelectItem>
              </SelectContent>
            </Select>
            {settings.currencyLocked && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-2 text-[11px] font-medium text-slate-600">
                <Lock className="size-3" />
                Locked
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#68726d]">
            {settings.currencyLocked
              ? "Locked because this entity already has posted history."
              : "Editable until first posting."}
          </p>
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-[#10231d]">
            Go-Live Cutover Date
          </Label>
          <DatePicker
            date={parseLocalDate(settings.goLiveCutoffDate)}
            setDate={(d) => {
              if (d) update({ goLiveCutoffDate: formatLocalDate(d) });
            }}
            disabled={disabled}
            className="rounded-xl border-black/[0.08] text-xs"
          />
          <p className="text-[11px] text-[#68726d]">
            Transactions dated before this cutover will not generate ledger
            entries.
          </p>
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-[#10231d]">
            Fiscal Period Scope
          </Label>
          <Select
            value={settings.fiscalPeriodScope ?? "LEGAL_ENTITY"}
            disabled={disabled}
            onValueChange={(val) =>
              update({
                fiscalPeriodScope: val as "LEGAL_ENTITY" | "SHARED_LEDGER",
              })
            }
          >
            <SelectTrigger className="h-10 w-full rounded-xl border-black/[0.08] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="LEGAL_ENTITY">
                Legal entity (independent close calendar)
              </SelectItem>
              <SelectItem value="SHARED_LEDGER">
                Shared ledger (organization-aligned close calendar)
              </SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[11px] text-[#68726d]">
            Choose whether fiscal periods are controlled per legal entity or
            shared across the organization ledger.
          </p>
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-[#10231d]">
            Fiscal Year Cycle (Start – End Month)
          </Label>
          <Select
            value={String(settings.fiscalYearStartMonth ?? (settings.fiscalCalendarType === "APR_MAR" ? 4 : 1))}
            disabled={disabled}
            onValueChange={(val) => {
              const startMonth = Number(val);
              update({
                fiscalYearStartMonth: startMonth,
                fiscalCalendarType:
                  startMonth === 1
                    ? "JAN_DEC"
                    : startMonth === 4
                    ? "APR_MAR"
                    : "CUSTOM",
              });
            }}
          >
            <SelectTrigger className="h-10 w-full rounded-xl border-black/[0.08] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">January – December (Calendar Year)</SelectItem>
              <SelectItem value="2">February – January</SelectItem>
              <SelectItem value="3">March – February</SelectItem>
              <SelectItem value="4">April – March</SelectItem>
              <SelectItem value="5">May – April</SelectItem>
              <SelectItem value="6">June – May</SelectItem>
              <SelectItem value="7">July – June</SelectItem>
              <SelectItem value="8">August – July</SelectItem>
              <SelectItem value="9">September – August</SelectItem>
              <SelectItem value="10">October – September</SelectItem>
              <SelectItem value="11">November – October</SelectItem>
              <SelectItem value="12">December – November</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[11px] text-[#68726d]">
            Defines the 12-month start and end boundaries when generating fiscal
            periods (e.g., Feb–Jan).
          </p>
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-[#10231d]">
            Ledger Mode
          </Label>
          <Select
            value={settings.ledgerAuthorityMode}
            disabled={disabled}
            onValueChange={(val) => {
              const mode = val as LedgerAuthorityMode;
              update({
                ledgerAuthorityMode: mode,
                externalConnectorId:
                  mode === "SUBLEDGER_EXPORT"
                    ? settings.externalConnectorId || "ORACLE_FUSION"
                    : undefined,
              });
            }}
          >
            <SelectTrigger className="h-10 w-full rounded-xl border-black/[0.08] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SUBLEDGER_EXPORT">
                External ERP Sync (Show Optional External ERP Ref)
              </SelectItem>
              <SelectItem value="STANDALONE_GL">
                Standalone Ledger (Hide External ERP Ref)
              </SelectItem>
            </SelectContent>
          </Select>
          {settings.ledgerAuthorityMode === "SUBLEDGER_EXPORT" ? (
            <div className="space-y-2 rounded-xl border border-primary/20 bg-[#f3faf7] p-3 text-xs">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold text-[#10231d]">
                  Target External ERP System
                </Label>
                <Select
                  value={settings.externalConnectorId || "ORACLE_FUSION"}
                  disabled={disabled}
                  onValueChange={(val) => update({ externalConnectorId: val })}
                >
                  <SelectTrigger className="h-8.5 w-full bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ORACLE_FUSION">
                      Oracle Fusion Cloud ERP
                    </SelectItem>
                    <SelectItem value="QUICKBOOKS">
                      QuickBooks Online
                    </SelectItem>
                    <SelectItem value="SAP_S4HANA">SAP S/4HANA</SelectItem>
                    <SelectItem value="DYNAMICS_365">
                      Microsoft Dynamics 365
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <p className="text-[11px] text-[#586660]">
                Shows the optional <strong>External ERP Ref</strong> column in
                Chart of Accounts so Finance can store or clear external ERP
                account IDs whenever available.
              </p>
            </div>
          ) : (
            <p className="rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-2.5 text-[11px] text-[#586660]">
              Villeto acts as your primary General Ledger. The{" "}
              <strong>External Ref</strong> column is hidden in Chart of
              Accounts and external ERP IDs are optional.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-[#10231d]">
            Change Approval Policy
          </Label>
          <Select
            value={settings.approvalMode}
            disabled={disabled}
            onValueChange={(val) =>
              update({ approvalMode: val as ApprovalMode })
            }
          >
            <SelectTrigger className="h-10 rounded-xl border-black/[0.08] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MAKER_CHECKER">
                Dual Approval (Manager submits, Controller approves)
              </SelectItem>
              <SelectItem value="DIRECT_AUDITED">
                Direct Save (Logged in Activity Log)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-4">
          <p className="text-xs font-semibold text-[#10231d]">
            Future Period Controls
          </p>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#10231d]">
                Allow opening future periods early
              </p>
              <p className="text-[11px] text-[#68726d]">
                Let Finance open next month before the current month closes.
              </p>
            </div>
            <Switch
              checked={settings.allowFuturePeriodEarlyOpen}
              disabled={disabled}
              onCheckedChange={(checked) =>
                update({ allowFuturePeriodEarlyOpen: checked })
              }
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#10231d]">
                Allow posting to future dates
              </p>
              <p className="text-[11px] text-[#68726d]">
                Off by default to prevent premature revenue or expense booking.
              </p>
            </div>
            <Switch
              checked={settings.allowFutureDatePosting}
              disabled={disabled}
              onCheckedChange={(checked) =>
                update({ allowFutureDatePosting: checked })
              }
            />
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-4">
          <p className="text-xs font-semibold text-[#10231d]">
            Tracking Dimensions
          </p>
          <div className="flex items-center space-x-2.5">
            <Checkbox
              id="dim_dept"
              checked={settings.supportedDimensions.department}
              disabled={disabled}
              onCheckedChange={(checked) =>
                update({
                  supportedDimensions: {
                    ...settings.supportedDimensions,
                    department: Boolean(checked),
                  },
                })
              }
            />
            <Label htmlFor="dim_dept" className="text-xs text-[#10231d]">
              Department (Operations, Engineering, Finance)
            </Label>
          </div>
          <div className="flex items-center space-x-2.5">
            <Checkbox
              id="dim_cc"
              checked={settings.supportedDimensions.costCenter}
              disabled={disabled}
              onCheckedChange={(checked) =>
                update({
                  supportedDimensions: {
                    ...settings.supportedDimensions,
                    costCenter: Boolean(checked),
                  },
                })
              }
            />
            <Label htmlFor="dim_cc" className="text-xs text-[#10231d]">
              Cost Center (Field Ops Lagos, HQ Corporate)
            </Label>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900">
        <strong>Closed-Period Rule:</strong> Transactions dated in a closed
        period are held for Finance review by default. You can test both Hold
        and Auto-Roll behavior in the <strong>Test Simulator</strong> tab.
      </div>
    </div>
  );
}
