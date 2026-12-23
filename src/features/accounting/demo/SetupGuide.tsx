"use client";

import { ArrowRight, CheckCircle2, Circle, Compass, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DEMO_LEGAL_ENTITIES, SHARED_BUSINESS_CATEGORIES } from "./seed-data";
import {
  useAccountingPhase1DemoStore,
  type DemoTabKey,
} from "./useAccountingPhase1DemoStore";

export interface GuidedStep {
  number: number;
  title: string;
  instruction: string;
  done: boolean;
  tab: DemoTabKey;
  actionLabel: string;
}

export function useGuidedSetupSteps(): GuidedStep[] {
  const store = useAccountingPhase1DemoStore();
  const entityId =
    store.activeEntitySelection === "all"
      ? "le_ng"
      : store.activeEntitySelection;
  const settings = store.settingsByEntity[entityId];
  const entityAccounts = store.accounts.filter(
    (a) => a.legalEntityId === entityId && a.isActive
  );
  const entityPeriods = store.periods.filter(
    (p) => p.legalEntityId === entityId
  );
  const hasOpenPeriod = entityPeriods.some((p) => p.status === "OPEN");
  const enabledRules = store.entityRules.filter(
    (r) => r.legalEntityId === entityId && r.enabled
  );
  const rolesBound = store.roleAssignments.filter(
    (r) => r.legalEntityId === entityId && Boolean(r.accountId)
  );
  const activeMappings = store.mappings.filter(
    (m) => m.legalEntityId === entityId && m.versionStatus === "ACTIVE"
  );
  const mappedCategories = SHARED_BUSINESS_CATEGORIES.filter((cat) =>
    activeMappings.some((m) => m.categoryId === cat.id)
  );

  return [
    {
      number: 1,
      title: "Review entity settings",
      instruction:
        "Confirm your functional currency, cutover date, ledger mode, and tracking dimensions (Department / Cost Center).",
      done: Boolean(settings.goLiveCutoffDate && settings.functionalCurrency),
      tab: "settings",
      actionLabel: "Open Settings",
    },
    {
      number: 2,
      title: "Add your Chart of Accounts",
      instruction:
        "Create GL accounts manually or click Import CSV to load a starter chart of accounts (Bank, Payables, VAT/WHT, Expenses).",
      done: entityAccounts.length >= 4,
      tab: "coa",
      actionLabel: "Go to Chart of Accounts",
    },
    {
      number: 3,
      title: "Create your fiscal calendar & open a period",
      instruction:
        "Click Generate Fiscal Year for 2026, then open December 2026 so transactions can be dated into an open accounting period.",
      done: entityPeriods.length >= 12 && hasOpenPeriod,
      tab: "periods",
      actionLabel: "Set Up Periods",
    },
    {
      number: 4,
      title: "Enable accounting rules & link key accounts",
      instruction:
        "Turn on the events you need (e.g., Employee Expense Approved, Vendor Bill Approved) and assign Employee Payable, Vendor Payable, Bank, and Tax GL accounts.",
      done: enabledRules.length > 0 && rolesBound.length >= 2,
      tab: "rules",
      actionLabel: "Configure Rules & Roles",
    },
    {
      number: 5,
      title: "Map expense & bill categories to GL accounts",
      instruction:
        "Connect Travel, Corporate Lodging, Cloud Hosting, and Office Supplies to your expense GL accounts. If Dual Approval is on, switch to Chidi Okafor (Controller) to approve.",
      done: mappedCategories.length === SHARED_BUSINESS_CATEGORIES.length,
      tab: "mappings",
      actionLabel: "Map Categories",
    },
    {
      number: 6,
      title: "Test a transaction & approve setup",
      instruction:
        "Run a quick test in Test Posting to verify balanced entries, then switch to Chidi Okafor (Controller) and click Approve Setup on Overview.",
      done: settings.configMilestone === "CONFIG_APPROVED",
      tab: "simulator",
      actionLabel: "Run Test Posting",
    },
  ];
}

export function InlineSetupGuideCard() {
  const store = useAccountingPhase1DemoStore();
  const steps = useGuidedSetupSteps();
  const completedCount = steps.filter((s) => s.done).length;
  const nextStep = steps.find((s) => !s.done);
  const entityName =
    DEMO_LEGAL_ENTITIES.find((e) => e.id === store.activeEntitySelection)
      ?.legalName || "Villeto Nigeria Ltd";

  return (
    <section className="rounded-2xl border border-primary/20 bg-gradient-to-br from-[#f3faf7] via-white to-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Compass className="size-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#10231d]">
              Get started with {entityName}
            </h2>
            <p className="mt-0.5 text-xs text-[#586660]">
              Follow these 6 steps to configure accounting from scratch — or
              load sample data anytime to explore a pre-filled setup.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#edf7f4] px-3 py-1 text-xs font-semibold text-primary">
            {completedCount} of {steps.length} complete
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => store.resetDemo()}
            className="text-xs"
          >
            <Database className="size-3.5 text-primary" />
            Load Sample Data
          </Button>
        </div>
      </div>

      <div className="grid gap-2.5 md:grid-cols-2">
        {steps.map((step) => {
          const isNext = nextStep?.number === step.number;
          return (
            <div
              key={step.number}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-all ${
                step.done
                  ? "border-emerald-200 bg-emerald-50/40"
                  : isNext
                  ? "border-primary/40 bg-white shadow-2xs"
                  : "border-black/[0.06] bg-white/80"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {step.done ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle
                    className={`mt-0.5 size-4 shrink-0 ${
                      isNext ? "text-primary" : "text-slate-300"
                    }`}
                  />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-[#10231d]">
                      Step {step.number}: {step.title}
                    </p>
                    {isNext && (
                      <span className="rounded-full bg-primary px-2 py-0.2 text-[10px] font-semibold text-white">
                        Next
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#586660]">
                    {step.instruction}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  variant={isNext ? "default" : "outline"}
                  size="sm"
                  onClick={() => store.setActiveTab(step.tab)}
                  className="text-xs"
                >
                  {step.actionLabel}
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SetupGuideModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const store = useAccountingPhase1DemoStore();
  const steps = useGuidedSetupSteps();
  const nextStep = steps.find((s) => !s.done);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Compass className="size-5 text-primary" />
            Accounting Setup Guide
          </DialogTitle>
          <DialogDescription className="text-xs">
            Complete each step below to configure your legal entity from an
            empty workspace to approved setup.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 py-2">
          {steps.map((step) => {
            const isNext = nextStep?.number === step.number;
            return (
              <div
                key={step.number}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                  step.done
                    ? "border-emerald-200 bg-emerald-50/40"
                    : isNext
                    ? "border-primary/40 bg-[#f6fbf9]"
                    : "border-black/[0.06] bg-white"
                }`}
              >
                <div className="flex max-w-md items-start gap-2.5">
                  {step.done ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle
                      className={`mt-0.5 size-4 shrink-0 ${
                        isNext ? "text-primary" : "text-slate-300"
                      }`}
                    />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#10231d]">
                      Step {step.number}: {step.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#586660]">
                      {step.instruction}
                    </p>
                  </div>
                </div>
                <Button
                  variant={isNext ? "default" : "outline"}
                  size="sm"
                  className="text-xs"
                  onClick={() => {
                    store.setActiveTab(step.tab);
                    onOpenChange(false);
                  }}
                >
                  {step.actionLabel}
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
