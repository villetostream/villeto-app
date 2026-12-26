"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarRange,
  CheckCircle2,
  Compass,
  Database,
  Eraser,
  FlaskConical,
  GitBranch,
  History,
  LayoutDashboard,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEMO_LEGAL_ENTITIES, DEMO_PERSONAS } from "./seed-data";
import {
  useAccountingPhase1DemoStore,
  type DemoTabKey,
} from "./useAccountingPhase1DemoStore";
import type { WorkspaceSelection } from "./types";

interface AccountingDemoShellProps {
  onOpenGovernance: () => void;
  onOpenAuditLog: () => void;
  onOpenGuide: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  key: DemoTabKey;
  label: string;
  icon: ReactNode;
}> = [
  { key: "overview", label: "Overview", icon: <LayoutDashboard className="size-3.5" /> },
  { key: "settings", label: "Settings", icon: <Settings2 className="size-3.5" /> },
  { key: "coa", label: "Chart of Accounts", icon: <BookOpen className="size-3.5" /> },
  { key: "periods", label: "Fiscal Periods", icon: <CalendarRange className="size-3.5" /> },
  { key: "rules", label: "Rules & Roles", icon: <GitBranch className="size-3.5" /> },
  { key: "mappings", label: "Category Mappings", icon: <SlidersHorizontal className="size-3.5" /> },
  { key: "simulator", label: "Booking Preview", icon: <FlaskConical className="size-3.5" /> },
];

export function AccountingDemoShell({
  onOpenGovernance,
  onOpenAuditLog,
  onOpenGuide,
  children,
}: AccountingDemoShellProps) {
  const router = useRouter();
  const {
    activeEntitySelection,
    setActiveEntitySelection,
    activePersonaId,
    setActivePersonaId,
    activeTab,
    setActiveTab,
    hasUnsavedDraft,
    isEmptyMode,
    changeRequests,
    clearToEmpty,
    resetDemo,
  } = useAccountingPhase1DemoStore();

  const [pendingEntitySwitch, setPendingEntitySwitch] =
    useState<WorkspaceSelection | null>(null);

  const pendingApprovalsCount = changeRequests.filter(
    (c) =>
      c.status === "PENDING_APPROVAL" &&
      (activeEntitySelection === "all" ||
        c.legalEntityId === activeEntitySelection)
  ).length;

  const activePersona =
    DEMO_PERSONAS.find((p) => p.id === activePersonaId) || DEMO_PERSONAS[0];

  function requestEntitySwitch(next: WorkspaceSelection) {
    if (next === activeEntitySelection) return;
    if (hasUnsavedDraft) {
      setPendingEntitySwitch(next);
      return;
    }
    applyEntitySwitch(next);
  }

  function applyEntitySwitch(next: WorkspaceSelection) {
    setActiveEntitySelection(next);
    setPendingEntitySwitch(null);
    if (next === "all") {
      toast.info("Switched to All Entities (Read-Only)");
    } else {
      const ent = DEMO_LEGAL_ENTITIES.find((e) => e.id === next);
      if (ent) {
        toast.info(`Switched to ${ent.legalName} (${ent.functionalCurrency})`);
      }
    }
  }

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Clean Real-Product Header */}
      <div className="rounded-2xl border border-black/[0.07] bg-white px-5 py-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/accounting")}
              className="px-2 text-xs text-[#586660] hover:text-[#10231d]"
            >
              <ArrowLeft className="size-3.5" />
              Accounting
            </Button>
            <div className="h-4 w-px bg-black/10" />
            <h1 className="text-base font-semibold text-[#10231d]">
              Accounting Setup
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outlinePrimary"
              size="sm"
              onClick={onOpenGuide}
              className="text-xs"
            >
              <Compass className="size-3.5" />
              Setup Guide
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenGovernance}
              className="text-xs"
            >
              <CheckCircle2 className="size-3.5 text-primary" />
              Approvals
              {pendingApprovalsCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {pendingApprovalsCount}
                </span>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenAuditLog}
              className="text-xs"
            >
              <History className="size-3.5 text-primary" />
              Activity Log
            </Button>
          </div>
        </div>

        {/* Entity, User Role & Data Mode Controls */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] bg-[#fbfcfb] px-3 py-1">
              <Building2 className="size-3.5 shrink-0 text-primary" />
              <span className="text-[11px] text-[#68726d]">Entity:</span>
              <Select
                value={activeEntitySelection}
                onValueChange={(val) =>
                  requestEntitySwitch(val as WorkspaceSelection)
                }
              >
                <SelectTrigger className="h-7 border-none bg-transparent p-0 text-xs font-semibold text-[#10231d] shadow-none focus:ring-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  {DEMO_LEGAL_ENTITIES.map((ent) => (
                    <SelectItem
                      key={ent.id}
                      value={ent.id}
                      className="text-xs"
                    >
                      {ent.legalName} ({ent.functionalCurrency})
                    </SelectItem>
                  ))}
                  <SelectItem
                    value="all"
                    className="text-xs font-semibold text-amber-800"
                  >
                    All Entities (Read-Only)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] bg-[#fbfcfb] px-3 py-1">
              <ShieldCheck className="size-3.5 shrink-0 text-primary" />
              <span className="text-[11px] text-[#68726d]">Signed in as:</span>
              <Select
                value={activePersonaId}
                onValueChange={(val) => {
                  setActivePersonaId(val);
                  const p = DEMO_PERSONAS.find((item) => item.id === val);
                  if (p) {
                    toast.info(`Switched user to ${p.name} (${p.title})`);
                  }
                }}
              >
                <SelectTrigger className="h-7 border-none bg-transparent p-0 text-xs font-semibold text-[#10231d] shadow-none focus:ring-0">
                  <SelectValue>
                    {activePersona.name} ·{" "}
                    {activePersona.role === "CHECKER"
                      ? "Controller"
                      : activePersona.role === "MAKER"
                      ? "Finance Manager"
                      : "Analyst"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="max-w-sm rounded-xl text-xs">
                  {DEMO_PERSONAS.map((persona) => (
                    <SelectItem
                      key={persona.id}
                      value={persona.id}
                      className="py-2 text-xs"
                    >
                      <div className="flex flex-col gap-0.5 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#10231d]">
                            {persona.name}
                          </span>
                          <span className="rounded bg-[#edf7f4] px-1.5 py-0.5 text-[10px] font-medium text-primary">
                            {persona.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#68726d]">
                          {persona.description}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Empty State vs Sample Data Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={isEmptyMode ? "default" : "outline"}
              size="sm"
              onClick={() => {
                clearToEmpty();
                toast.info(
                  "Workspace cleared — follow the Setup Guide to configure from scratch"
                );
              }}
              className="text-xs"
            >
              <Eraser className="size-3.5" />
              Start Fresh (Empty)
            </Button>
            <Button
              variant={!isEmptyMode ? "outlinePrimary" : "outline"}
              size="sm"
              onClick={() => {
                resetDemo();
                toast.success("Sample accounting data loaded");
              }}
              className="text-xs"
            >
              <Database className="size-3.5" />
              Load Sample Data
            </Button>
          </div>
        </div>
      </div>

      {/* Read-Only Banner for All Entities */}
      {activeEntitySelection === "all" && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <ShieldAlert className="size-4 shrink-0 text-amber-600" />
          <span>
            <strong>All Entities (Read-Only):</strong> Editing is disabled while
            viewing multiple entities. Choose a single legal entity to make
            changes.
          </span>
        </div>
      )}

      {/* Clean Navigation Tabs */}
      <nav className="overflow-x-auto pb-1">
        <div className="inline-flex min-w-max items-center gap-1 rounded-xl border border-black/[0.06] bg-[#eaf0ed] p-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-all ${
                  isActive
                    ? "bg-white font-semibold text-[#10231d] shadow-xs"
                    : "text-[#586660] hover:text-[#10231d]"
                }`}
              >
                <span className={isActive ? "text-primary" : "opacity-70"}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Screen */}
      <div>{children}</div>

      {/* Unsaved Draft Entity-Switch Guard */}
      <Dialog
        open={Boolean(pendingEntitySwitch)}
        onOpenChange={(open) => !open && setPendingEntitySwitch(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <DialogDescription>
              Switching entities resets account selectors so accounts from one
              entity cannot be selected in another.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPendingEntitySwitch(null)}
            >
              Stay Here
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() =>
                pendingEntitySwitch && applyEntitySwitch(pendingEntitySwitch)
              }
            >
              Discard &amp; Switch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
