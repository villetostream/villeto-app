"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { OwnershipScopeBadge } from "@/components/accounting/OwnershipScopeBadge";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEMO_PERSONAS,
  DIMENSION_VALUES,
  PLATFORM_RULE_TEMPLATES,
  SHARED_BUSINESS_CATEGORIES,
  SIMULATED_TODAY,
} from "./seed-data";
import {
  formatLocalDate,
  getMappingAccessRank,
  getMappingRankLabel,
  parseLocalDate,
  validateAccountForOperationalMapping,
} from "./resolution-engine";
import { useAccountingPhase1DemoStore } from "./useAccountingPhase1DemoStore";
import type { AccountingPeriod, MappingSourceType } from "./types";

/* ──────────────────────────────────────────────────────────────────────────
 * Screen 4 — Fiscal Calendar & Revised Period Lifecycle (Wireframe)
 * ────────────────────────────────────────────────────────────────────────── */
export function FiscalPeriodsScreen() {
  const store = useAccountingPhase1DemoStore();
  const [showGenModal, setShowGenModal] = useState(false);
  const [genYear, setGenYear] = useState("2028");
  const [genStartMonth, setGenStartMonth] = useState("1");
  const [genIncludeP13, setGenIncludeP13] = useState(true);

  const [reopenTarget, setReopenTarget] = useState<AccountingPeriod | null>(
    null
  );
  const [reopenReason, setReopenReason] = useState("");

  const [closeTarget, setCloseTarget] = useState<AccountingPeriod | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<AccountingPeriod | null>(
    null
  );

  if (store.activeEntitySelection === "all") {
    return (
      <div className="rounded-2xl border border-black/[0.07] bg-white p-8 text-center text-xs text-[#68726d]">
        Select a single legal entity to view or manage fiscal periods.
      </div>
    );
  }

  const entityId = store.activeEntitySelection;
  const persona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];
  const periods = store.periods
    .filter((p) => p.legalEntityId === entityId)
    .sort((a, b) =>
      a.fiscalYear !== b.fiscalYear
        ? a.fiscalYear - b.fiscalYear
        : a.periodNumber - b.periodNumber
    );

  const openExceptionsCount = store.exceptions.filter(
    (e) => e.legalEntityId === entityId && e.status === "OPEN"
  ).length;

  function doTransition(
    period: AccountingPeriod,
    target: AccountingPeriod["status"],
    reason?: string,
    preCloseChecksPassed?: boolean
  ) {
    const res = store.transitionPeriod(
      period.id,
      target,
      reason,
      preCloseChecksPassed
    );
    if (!res.ok) toast.error(res.error);
    else toast.success(`${period.name} → ${target}`);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#10231d]">
                Fiscal Periods
              </h2>
              <OwnershipScopeBadge scope="entity_or_shared" />
            </div>
            <p className="mt-0.5 text-xs text-[#68726d]">
              Control which accounting periods accept postings. Closed periods
              require Controller approval and a written reason to reopen.
            </p>
          </div>
          <Button
            size="sm"
            disabled={!persona.permissions.canEditConfig}
            onClick={() => {
              const s = store.settingsByEntity[entityId];
              setGenStartMonth(
                String(
                  s.fiscalYearStartMonth ??
                    (s.fiscalCalendarType === "APR_MAR" ? 4 : 1)
                )
              );
              setShowGenModal(true);
            }}
            className="text-xs"
          >
            <CalendarPlus className="size-3.5" />
            Generate Fiscal Year
          </Button>
        </div>

        {periods.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-black/15 bg-[#fbfcfb] px-6 py-12 text-center">
            <CalendarPlus className="size-8 text-primary/70" />
            <h3 className="mt-3 text-sm font-semibold text-[#10231d]">
              No fiscal periods configured
            </h3>
            <p className="mt-1 max-w-md text-xs text-[#68726d]">
              Generate a full 12-month fiscal year (with an optional Period 13
              year-end adjustment period), then open the current month.
            </p>
            <Button
              size="sm"
              disabled={!persona.permissions.canEditConfig}
              onClick={() => {
                setGenYear("2026");
                setShowGenModal(true);
              }}
              className="mt-4 text-xs"
            >
              <CalendarPlus className="size-3.5" />
              Generate FY 2026 Periods
            </Button>
          </div>
        ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-black/[0.06]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
              <tr>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Date Range</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Audit Info</th>
                <th className="px-4 py-3 text-right">Controlled Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {periods.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => setSelectedPeriod(p)}
                  className="cursor-pointer transition-colors hover:bg-[#f2f8f6]"
                >
                  <td className="px-4 py-3 font-semibold text-[#10231d]">
                    {p.name}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        p.periodType === "ADJUSTMENT"
                          ? "bg-violet-100 text-violet-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {p.periodType}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#586660]">
                    {p.startDate} → {p.endDate}
                  </td>
                  <td className="px-4 py-3">
                    <PeriodStatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-[11px] text-[#68726d]">
                    {p.reopenedBy
                      ? `Reopened by ${p.reopenedBy}`
                      : p.closedBy
                      ? `Closed by ${p.closedBy}`
                      : "—"}
                  </td>
                  <td
                    className="px-4 py-3 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {p.status === "FUTURE" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px]"
                          onClick={() => doTransition(p, "OPEN")}
                        >
                          Open
                        </Button>
                      )}
                      {p.status === "OPEN" && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px]"
                            onClick={() => doTransition(p, "ON_HOLD")}
                          >
                            Put On Hold
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px] text-amber-800"
                            onClick={() => setCloseTarget(p)}
                          >
                            Close Period
                          </Button>
                        </>
                      )}
                      {p.status === "ON_HOLD" && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px]"
                            onClick={() => doTransition(p, "OPEN")}
                          >
                            Resume Open
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px] text-amber-800"
                            onClick={() => setCloseTarget(p)}
                          >
                            Close Period
                          </Button>
                        </>
                      )}
                      {p.status === "CLOSED" && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px]"
                            onClick={() => {
                              setReopenTarget(p);
                              setReopenReason("");
                            }}
                          >
                            <RotateCcw className="mr-1 size-3" />
                            Reopen
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px] text-red-700"
                            onClick={() =>
                              doTransition(p, "PERMANENTLY_CLOSED")
                            }
                          >
                            <Lock className="mr-1 size-3" />
                            Perm. Close
                          </Button>
                        </>
                      )}
                      {p.status === "PERMANENTLY_CLOSED" && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Lock className="size-3" />
                          Audit Locked
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Period Row Detail Modal */}
      <Dialog
        open={Boolean(selectedPeriod)}
        onOpenChange={(open) => !open && setSelectedPeriod(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{selectedPeriod?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              {selectedPeriod?.startDate} to {selectedPeriod?.endDate} ·{" "}
              {selectedPeriod?.periodType}
            </DialogDescription>
          </DialogHeader>
          {selectedPeriod && (
            <div className="space-y-4 py-2 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3">
                <span className="text-[#68726d]">Current Status</span>
                <PeriodStatusBadge status={selectedPeriod.status} />
              </div>
              {selectedPeriod.reopenReason && (
                <p className="text-[#586660]">
                  <strong>Last reopen reason:</strong>{" "}
                  {selectedPeriod.reopenReason}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {selectedPeriod.status === "FUTURE" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      doTransition(selectedPeriod, "OPEN");
                      setSelectedPeriod(null);
                    }}
                  >
                    Open Period
                  </Button>
                )}
                {selectedPeriod.status === "OPEN" && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        doTransition(selectedPeriod, "ON_HOLD");
                        setSelectedPeriod(null);
                      }}
                    >
                      Put On Hold
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        const target = selectedPeriod;
                        setSelectedPeriod(null);
                        setCloseTarget(target);
                      }}
                    >
                      Close Period
                    </Button>
                  </>
                )}
                {selectedPeriod.status === "ON_HOLD" && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => {
                        doTransition(selectedPeriod, "OPEN");
                        setSelectedPeriod(null);
                      }}
                    >
                      Resume Open
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const target = selectedPeriod;
                        setSelectedPeriod(null);
                        setCloseTarget(target);
                      }}
                    >
                      Close Period
                    </Button>
                  </>
                )}
                {selectedPeriod.status === "CLOSED" && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const target = selectedPeriod;
                        setSelectedPeriod(null);
                        setReopenTarget(target);
                        setReopenReason("");
                      }}
                    >
                      Reopen Period
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        doTransition(selectedPeriod, "PERMANENTLY_CLOSED");
                        setSelectedPeriod(null);
                      }}
                    >
                      Permanently Close
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Generate Fiscal Year Modal */}
      <Dialog open={showGenModal} onOpenChange={setShowGenModal}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Contiguous Fiscal Year</DialogTitle>
            <DialogDescription>
              Creates 12 gap-free regular months plus an optional Period 13
              Year-End Adjustment period.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Fiscal Year</Label>
              <Select value={genYear} onValueChange={setGenYear}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2026">FY 2026</SelectItem>
                  <SelectItem value="2027">FY 2027</SelectItem>
                  <SelectItem value="2028">FY 2028</SelectItem>
                  <SelectItem value="2029">FY 2029</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Fiscal Year Cycle (Start – End)</Label>
              <Select value={genStartMonth} onValueChange={setGenStartMonth}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">January – December</SelectItem>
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
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="gen_p13"
                checked={genIncludeP13}
                onCheckedChange={(c) => setGenIncludeP13(Boolean(c))}
              />
              <Label htmlFor="gen_p13" className="text-xs">
                Include Period 13 (ADJUSTMENT · Dec 31 year-end)
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowGenModal(false)}>
              Cancel
            </Button>
            <Button
              className="bg-[#087f70] text-white hover:bg-[#06695d]"
              onClick={() => {
                const res = store.generateFiscalYear(
                  entityId,
                  Number(genYear),
                  genIncludeP13,
                  Number(genStartMonth)
                );
                if (!res.ok) toast.error(res.error);
                else {
                  toast.success(`Generated FY ${genYear}`);
                  setShowGenModal(false);
                }
              }}
            >
              Generate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pre-Close Readiness Checklist Modal */}
      <Dialog
        open={Boolean(closeTarget)}
        onOpenChange={(open) => !open && setCloseTarget(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Pre-Close Readiness Checklist — {closeTarget?.name}</DialogTitle>
            <DialogDescription>
              Confirm all close checks are clear before locking this accounting
              period.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 py-2 text-xs">
            <ChecklistRow
              ok={openExceptionsCount === 0}
              label={`Unresolved Accounting Exceptions (${openExceptionsCount} open)`}
              tag={openExceptionsCount === 0 ? "Clear" : "Action Needed"}
            />
            <ChecklistRow
              ok
              label="Unprocessed Accounting Events (0 pending)"
              tag="Clear"
            />
            <ChecklistRow
              ok
              label="Unposted Journal Entries (0 pending)"
              tag="Clear"
            />
            <ChecklistRow
              ok
              label="Pending ERP Export Batches (0 pending)"
              tag="Clear"
            />
            <ChecklistRow
              ok
              label="Clearing Account Balances Reconciled"
              tag="Clear"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-[#087f70] text-white hover:bg-[#06695d]"
              onClick={() => {
                if (closeTarget) {
                  doTransition(
                    closeTarget,
                    "CLOSED",
                    undefined,
                    openExceptionsCount === 0
                  );
                  setCloseTarget(null);
                }
              }}
            >
              Confirm Period Close (Controller)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Controlled Reopen Modal */}
      <Dialog
        open={Boolean(reopenTarget)}
        onOpenChange={(open) => !open && setReopenTarget(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Controlled Period Reopen — {reopenTarget?.name}</DialogTitle>
            <DialogDescription>
              Restricted to Finance Controller. Mandatory audit justification is
              recorded in the immutable audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Audit Justification (min 20 chars)</Label>
            <Input
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Late executive travel adjustment approved by CFO"
              className="h-9 text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReopenTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-[#087f70] text-white hover:bg-[#06695d]"
              onClick={() => {
                if (reopenTarget) {
                  const res = store.transitionPeriod(
                    reopenTarget.id,
                    "OPEN",
                    reopenReason
                  );
                  if (!res.ok) toast.error(res.error);
                  else {
                    toast.success(`${reopenTarget.name} reopened`);
                    setReopenTarget(null);
                  }
                }
              }}
            >
              Authorize Reopen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ChecklistRow({
  ok,
  label,
  tag,
}: {
  ok: boolean;
  label: string;
  tag: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-[#fbfcfb] px-3 py-2">
      <div className="flex items-center gap-2">
        {ok ? (
          <CheckCircle2 className="size-4 text-emerald-600" />
        ) : (
          <AlertCircle className="size-4 text-amber-600" />
        )}
        <span className="font-medium text-[#10231d]">{label}</span>
      </div>
      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
        {tag}
      </span>
    </div>
  );
}

function PeriodStatusBadge({ status }: { status: AccountingPeriod["status"] }) {
  const styles: Record<AccountingPeriod["status"], string> = {
    FUTURE: "bg-slate-100 text-slate-600",
    OPEN: "bg-emerald-100 text-emerald-800",
    ON_HOLD: "bg-amber-100 text-amber-800",
    CLOSE_PENDING: "bg-sky-100 text-sky-800",
    CLOSED: "bg-orange-100 text-orange-800",
    PERMANENTLY_CLOSED: "bg-slate-800 text-white",
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${styles[status]}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Screen 5 — Event Rules & 4-Group Role Bindings (Wireframe)
 * ────────────────────────────────────────────────────────────────────────── */
export function EventRulesAndRolesScreen() {
  const store = useAccountingPhase1DemoStore();

  if (store.activeEntitySelection === "all") {
    return (
      <div className="rounded-2xl border border-black/[0.07] bg-white p-8 text-center text-xs text-[#68726d]">
        Select a single legal entity to inspect accounting rules and 4-group
        role bindings.
      </div>
    );
  }

  const entityId = store.activeEntitySelection;
  const persona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];
  const canEdit = persona.permissions.canEditConfig;

  const entityAccounts = store.accounts.filter(
    (a) => a.legalEntityId === entityId && a.isActive && a.isPostingAllowed
  );
  const roles = store.roleAssignments.filter(
    (r) => r.legalEntityId === entityId
  );
  const instruments = store.instruments.filter(
    (i) => i.legalEntityId === entityId
  );
  const taxCodes = store.taxCodes.filter((t) => t.legalEntityId === entityId);

  return (
    <div className="space-y-5">
      {/* Platform Event Templates Catalogue */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#10231d]">
                Accounting Rules &amp; Event Templates
              </h2>
              <OwnershipScopeBadge
                scope="legal_entity"
                label="Legal entity · Posting rules, banks & tax"
              />
            </div>
            <p className="mt-0.5 text-xs text-[#68726d]">
              Choose which automated accounting events are active for this
              entity and assign their corresponding GL accounts below.
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
          <strong>How this connects to Chart of Accounts &amp; Bill Pay:</strong>{" "}
          Every account in the dropdowns below comes directly from your entity&apos;s{" "}
          <strong>Chart of Accounts</strong> (for example,{" "}
          <span className="font-mono font-semibold">2010 Trade Accounts Payable</span>{" "}
          and <span className="font-mono font-semibold">1010 GTBank</span>). When
          a vendor bill is approved or paid in <strong>Bill Pay</strong>, Villeto
          uses these bindings to automatically book the payable, tax, and bank
          legs.
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {PLATFORM_RULE_TEMPLATES.map((tpl) => {
            const entityRule = store.entityRules.find(
              (r) =>
                r.legalEntityId === entityId &&
                r.eventType === tpl.eventType &&
                r.pinnedTemplateVersion === tpl.version
            );
            const isEnabled = Boolean(entityRule?.enabled);
            return (
              <div
                key={`${tpl.eventType}_${tpl.version}`}
                className={`rounded-xl border p-4 ${
                  tpl.supportedInPhase1
                    ? "border-black/[0.07] bg-[#fbfcfb]"
                    : "border-dashed border-slate-200 bg-slate-50/70 opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-[#10231d]">
                        {tpl.name}
                      </p>
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#586660] border border-black/[0.06]">
                        {tpl.version}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#68726d]">
                      {tpl.description}
                    </p>
                  </div>
                  {tpl.supportedInPhase1 ? (
                    <Switch
                      checked={isEnabled}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => {
                        const res = store.toggleEntityRule(
                          entityId,
                          tpl.eventType,
                          checked
                        );
                        if (!res.ok) toast.error(res.error);
                      }}
                    />
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      Deferred · {tpl.deferredPhase}
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-white p-2 border border-black/[0.05]">
                    <p className="font-semibold text-emerald-700">Debit Leg(s)</p>
                    {tpl.debitBlueprint.map((d) => (
                      <p key={d} className="mt-0.5 text-[#586660]">
                        • {d}
                      </p>
                    ))}
                  </div>
                  <div className="rounded-lg bg-white p-2 border border-black/[0.05]">
                    <p className="font-semibold text-sky-700">Credit Leg(s)</p>
                    {tpl.creditBlueprint.map((c) => (
                      <p key={c} className="mt-0.5 text-[#586660]">
                        • {c}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4-Group Account Role Taxonomy */}
      <section className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-[#10231d]">
            4-Group Entity Role &amp; Instrument GL Bindings
          </h3>
          <p className="mt-0.5 text-xs text-[#68726d]">
            Strict template account-type validation blocks mismatched assignments
            (e.g., assigning an Expense account to Employee Payable).
          </p>
        </div>

        <Tabs defaultValue="control" className="space-y-4">
          <TabsList className="h-9 rounded-xl bg-[#eaf0ed] p-1 text-xs">
            <TabsTrigger value="control" className="rounded-lg text-xs">
              1. Control &amp; Settlement
            </TabsTrigger>
            <TabsTrigger value="defaults" className="rounded-lg text-xs">
              2. Default Expense &amp; FX
            </TabsTrigger>
            <TabsTrigger value="instruments" className="rounded-lg text-xs">
              3. Bank &amp; Wallet Bindings
            </TabsTrigger>
            <TabsTrigger value="tax" className="rounded-lg text-xs">
              4. Tax Code Bindings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="control" className="space-y-3">
            {roles
              .filter((r) => r.group === "CONTROL_SETTLEMENT")
              .map((role) => (
                <RoleBindingRow
                  key={role.id}
                  label={role.label}
                  badge={`${role.roleCode} · Allowed: ${role.allowedAccountTypes.join(" / ")}`}
                  selectedAccountId={role.accountId}
                  accounts={entityAccounts}
                  disabled={!canEdit}
                  onSelect={(accId) => {
                    const res = store.assignRoleAccount(role.id, accId);
                    if (!res.ok) toast.error(res.error);
                    else toast.success(`Updated ${role.label}`);
                  }}
                />
              ))}
          </TabsContent>

          <TabsContent value="defaults" className="space-y-3">
            {roles
              .filter((r) => r.group === "EXPENSE_FX_DEFAULTS")
              .map((role) => (
                <RoleBindingRow
                  key={role.id}
                  label={role.label}
                  badge={`${role.roleCode} · Allowed: ${role.allowedAccountTypes.join(" / ")}`}
                  selectedAccountId={role.accountId}
                  accounts={entityAccounts}
                  disabled={!canEdit}
                  onSelect={(accId) => {
                    const res = store.assignRoleAccount(role.id, accId);
                    if (!res.ok) toast.error(res.error);
                    else toast.success(`Updated ${role.label}`);
                  }}
                />
              ))}
          </TabsContent>

          <TabsContent value="instruments" className="space-y-3">
            {instruments.map((inst) => (
              <RoleBindingRow
                key={inst.id}
                label={`${inst.name} (${inst.maskedNumber})`}
                badge={`${inst.instrumentType} · ${inst.currency} · Requires ASSET`}
                selectedAccountId={inst.glAccountId}
                accounts={entityAccounts}
                disabled={!canEdit}
                onSelect={(accId) => {
                  const res = store.bindInstrumentGl(inst.id, accId);
                  if (!res.ok) toast.error(res.error);
                  else toast.success(`Bound ${inst.name}`);
                }}
              />
            ))}
          </TabsContent>

          <TabsContent value="tax" className="space-y-3">
            {taxCodes.length === 0 ? (
              <p className="text-xs text-[#68726d]">
                No entity tax codes configured for this entity yet.
              </p>
            ) : (
              taxCodes.map((tax) => (
                <RoleBindingRow
                  key={tax.id}
                  label={`${tax.name} (${tax.ratePercent}%)`}
                  badge={`${tax.taxRole} · Allowed: ${tax.allowedAccountTypes.join(" / ")} · Amounts supplied by bill intake`}
                  selectedAccountId={tax.glAccountId}
                  accounts={entityAccounts}
                  disabled={!canEdit}
                  onSelect={(accId) => {
                    const res = store.bindTaxGl(tax.id, accId);
                    if (!res.ok) toast.error(res.error);
                    else toast.success(`Bound ${tax.name}`);
                  }}
                />
              ))
            )}
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}

function RoleBindingRow({
  label,
  badge,
  selectedAccountId,
  accounts,
  disabled,
  onSelect,
}: {
  label: string;
  badge: string;
  selectedAccountId?: string;
  accounts: Array<{ id: string; code: string; name: string; accountType: string }>;
  disabled: boolean;
  onSelect: (accountId: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3.5">
      <div>
        <p className="text-xs font-bold text-[#10231d]">{label}</p>
        <p className="mt-0.5 text-[11px] text-[#68726d]">{badge}</p>
      </div>
      <div className="w-72">
        <Select
          value={selectedAccountId || ""}
          disabled={disabled}
          onValueChange={onSelect}
        >
          <SelectTrigger className="h-9 bg-white text-xs">
            <SelectValue placeholder="Assign entity GL account..." />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id} className="text-xs">
                {a.code} · {a.name} ({a.accountType})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Screen 6 — Category & Dimension Mappings (Wireframe)
 * ────────────────────────────────────────────────────────────────────────── */
export function CategoryMappingsScreen({
  onOpenApprovals,
}: {
  onOpenApprovals?: () => void;
}) {
  const store = useAccountingPhase1DemoStore();
  const [showAddModal, setShowAddModal] = useState(false);
  const [sourceType, setSourceType] = useState<MappingSourceType>("EXPENSE");
  const [categoryId, setCategoryId] = useState("cat_lodging");
  const [departmentId, setDepartmentId] = useState("ALL");
  const [costCenterId, setCostCenterId] = useState("ALL");
  const [accountId, setAccountId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(SIMULATED_TODAY);
  const [effectiveTo, setEffectiveTo] = useState("");
  const [selectedMappingId, setSelectedMappingId] = useState<string | null>(
    null
  );

  if (store.activeEntitySelection === "all") {
    return (
      <div className="rounded-2xl border border-black/[0.07] bg-white p-8 text-center text-xs text-[#68726d]">
        Select a single legal entity to inspect or draft operational category
        mappings.
      </div>
    );
  }

  const entityId = store.activeEntitySelection;
  const persona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];
  const canEdit = persona.permissions.canEditConfig;

  const mappings = store.mappings
    .filter((m) => m.legalEntityId === entityId)
    .sort((a, b) => getMappingAccessRank(a) - getMappingAccessRank(b));

  const entityAccounts = store.accounts.filter(
    (a) => a.legalEntityId === entityId
  );

  const unmappedCategories = SHARED_BUSINESS_CATEGORIES.filter(
    (cat) =>
      !mappings.some(
        (m) => m.categoryId === cat.id && m.versionStatus === "ACTIVE"
      )
  );

  function handleSubmitMapping() {
    if (!accountId) {
      toast.error("Select a target GL account.");
      return;
    }
    const res = store.submitNewMapping({
      legalEntityId: entityId,
      categoryId,
      sourceType,
      departmentId: departmentId === "ALL" ? undefined : departmentId,
      costCenterId: costCenterId === "ALL" ? undefined : costCenterId,
      accountId,
      effectiveFrom,
      effectiveTo: effectiveTo || undefined,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const mode = store.settingsByEntity[entityId].approvalMode;
    toast.success(
      mode === "MAKER_CHECKER"
        ? "Mapping submitted to Governance Queue for Controller approval"
        : "Mapping version saved"
    );
    setShowAddModal(false);
    store.setHasUnsavedDraft(false);
  }

  const pendingMappingsCount = mappings.filter(
    (m) => m.versionStatus === "PENDING"
  ).length;

  return (
    <div className="space-y-4">
      {pendingMappingsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 shrink-0 text-sky-700" />
            <span>
              <strong>
                {pendingMappingsCount} mapping{pendingMappingsCount > 1 ? "s" : ""}{" "}
                waiting for Controller approval.
              </strong>{" "}
              Switch user to <strong>Chidi Okafor (Controller)</strong> and
              approve to activate.
            </span>
          </div>
          {onOpenApprovals && (
            <Button
              size="sm"
              variant="outlinePrimary"
              className="bg-white text-xs"
              onClick={onOpenApprovals}
            >
              Open Approvals
            </Button>
          )}
        </div>
      )}

      {unmappedCategories.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-amber-600" />
            <span>
              <strong>Unmapped Shared Categories:</strong>{" "}
              {unmappedCategories.map((c) => c.name).join(", ")}. Transactions
              using these categories will route to recoverable exceptions.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={!canEdit}
            className="h-7.5 border-amber-300 bg-white text-[11px] font-semibold text-amber-900"
            onClick={() => {
              setCategoryId(unmappedCategories[0].id);
              setSourceType(
                unmappedCategories[0].domain === "PROCUREMENT"
                  ? "PROCUREMENT_BILL"
                  : "EXPENSE"
              );
              setShowAddModal(true);
            }}
          >
            Map {unmappedCategories[0].name}
          </Button>
        </div>
      )}

      <div className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#10231d]">
                Category Mappings
              </h2>
              <OwnershipScopeBadge
                scope="legal_entity"
                label="Legal entity · Expense & procurement mappings"
              />
            </div>
            <p className="mt-0.5 text-xs text-[#68726d]">
              Connect expense and bill categories to GL accounts. More specific
              Cost Center and Department rules take priority over general
              fallbacks.
            </p>
          </div>
          <Button
            size="sm"
            disabled={!canEdit}
            onClick={() => {
              store.setHasUnsavedDraft(true);
              setShowAddModal(true);
            }}
            className="text-xs"
          >
            <Plus className="size-3.5" />
            Add Mapping
          </Button>
        </div>

        {mappings.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-black/15 bg-[#fbfcfb] px-6 py-12 text-center">
            <ShieldCheck className="size-8 text-primary/70" />
            <h3 className="mt-3 text-sm font-semibold text-[#10231d]">
              No category mappings yet
            </h3>
            <p className="mt-1 max-w-md text-xs text-[#68726d]">
              Map each expense and procurement category (Travel, Lodging, Cloud
              Hosting, Office Supplies) to an active expense GL account.
            </p>
            <Button
              size="sm"
              disabled={!canEdit}
              onClick={() => {
                store.setHasUnsavedDraft(true);
                setShowAddModal(true);
              }}
              className="mt-4 text-xs"
            >
              <Plus className="size-3.5" />
              Add First Mapping
            </Button>
          </div>
        ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-black/[0.06]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
              <tr>
                <th className="px-4 py-3">Access Rank</th>
                <th className="px-4 py-3">Category &amp; Source</th>
                <th className="px-4 py-3">Dimensions</th>
                <th className="px-4 py-3">Resolved GL Account</th>
                <th className="px-4 py-3">Effective Window</th>
                <th className="px-4 py-3">Version Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {mappings.map((m) => {
                const cat = SHARED_BUSINESS_CATEGORIES.find(
                  (c) => c.id === m.categoryId
                );
                const acc = store.accounts.find((a) => a.id === m.accountId);
                const dept = DIMENSION_VALUES.find(
                  (d) => d.id === m.departmentId
                );
                const cc = DIMENSION_VALUES.find(
                  (d) => d.id === m.costCenterId
                );
                const rank = getMappingAccessRank(m);
                return (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMappingId(m.id)}
                    className="cursor-pointer transition-colors hover:bg-[#f2f8f6]"
                  >
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-[#edf7f4] px-2 py-0.5 text-[10px] font-bold text-[#087f70]">
                        {getMappingRankLabel(rank)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#10231d]">
                        {cat?.name || m.categoryId}
                      </p>
                      <p className="text-[10px] text-[#68726d]">
                        {m.sourceType}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-[#586660]">
                      {[
                        dept ? `Dept: ${dept.name}` : "All Depts",
                        cc ? `CC: ${cc.code}` : "All CCs",
                      ].join(" · ")}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-[#10231d]">
                      {acc ? `${acc.code} · ${acc.name}` : m.accountId}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#586660]">
                      {m.effectiveFrom} → {m.effectiveTo || "Open-ended"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          m.versionStatus === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-800"
                            : m.versionStatus === "APPROVED_SCHEDULED"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        v{m.version} · {m.versionStatus.replaceAll("_", " ")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Mapping Row Detail Modal */}
      <Dialog
        open={Boolean(selectedMappingId)}
        onOpenChange={(open) => !open && setSelectedMappingId(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-md">
          {(() => {
            const m = store.mappings.find((item) => item.id === selectedMappingId);
            if (!m) return null;
            const cat = SHARED_BUSINESS_CATEGORIES.find(
              (c) => c.id === m.categoryId
            );
            const acc = store.accounts.find((a) => a.id === m.accountId);
            const dept = DIMENSION_VALUES.find((d) => d.id === m.departmentId);
            const cc = DIMENSION_VALUES.find((d) => d.id === m.costCenterId);
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-base">
                    {cat?.name || m.categoryId} Mapping
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {getMappingRankLabel(getMappingAccessRank(m))} · v{m.version}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-2 text-xs">
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3">
                    <div>
                      <span className="text-[#68726d]">GL Account</span>
                      <p className="font-mono font-semibold text-[#10231d]">
                        {acc ? `${acc.code} · ${acc.name}` : m.accountId}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68726d]">Status</span>
                      <p className="font-semibold text-[#10231d]">
                        {m.versionStatus.replaceAll("_", " ")}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68726d]">Dimensions</span>
                      <p className="font-medium text-[#10231d]">
                        {dept?.name || "All Depts"} · {cc?.name || "All CCs"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68726d]">Effective Window</span>
                      <p className="font-mono text-[#10231d]">
                        {m.effectiveFrom} → {m.effectiveTo || "Ongoing"}
                      </p>
                    </div>
                  </div>
                </div>
                <DialogFooter className="gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedMappingId(null)}
                  >
                    Close
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelectedMappingId(null);
                      store.openMappingInPreview({
                        eventType:
                          m.sourceType === "PROCUREMENT_BILL"
                            ? "VENDOR_BILL_APPROVED"
                            : "EMPLOYEE_EXPENSE_APPROVED",
                        categoryId: m.categoryId,
                        departmentId: m.departmentId,
                        costCenterId: m.costCenterId,
                      });
                    }}
                  >
                    Test in Booking Preview
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Create Mapping Modal (Custom Select & Custom DatePicker only) */}
      <Dialog
        open={showAddModal}
        onOpenChange={(open) => {
          setShowAddModal(open);
          if (!open) store.setHasUnsavedDraft(false);
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Category Mapping Version</DialogTitle>
            <DialogDescription>
              Compile-time guards block overlapping effective dates, closed-period
              backdating, inactive accounts, and control/summary accounts.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5 py-2 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Shared Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SHARED_BUSINESS_CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.name} ({c.domain})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Source Module</Label>
              <Select
                value={sourceType}
                onValueChange={(v) => setSourceType(v as MappingSourceType)}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXPENSE">Employee Expenses</SelectItem>
                  <SelectItem value="PROCUREMENT_BILL">
                    Procurement &amp; Bill Pay
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Department</Label>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Departments</SelectItem>
                  {DIMENSION_VALUES.filter(
                    (d) => d.dimension === "DEPARTMENT"
                  ).map((d) => (
                    <SelectItem key={d.id} value={d.id} className="text-xs">
                      {d.code} · {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Cost Center</Label>
              <Select value={costCenterId} onValueChange={setCostCenterId}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Cost Centers</SelectItem>
                  {DIMENSION_VALUES.filter(
                    (d) => d.dimension === "COST_CENTER"
                  ).map((d) => (
                    <SelectItem key={d.id} value={d.id} className="text-xs">
                      {d.code} · {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Target Entity GL Account</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Choose entity GL account..." />
                </SelectTrigger>
                <SelectContent>
                  {entityAccounts.map((a) => {
                    const eligible = validateAccountForOperationalMapping(
                      a,
                      entityId
                    ).ok;
                    return (
                      <SelectItem key={a.id} value={a.id} className="text-xs">
                        {a.code} · {a.name}{" "}
                        {!eligible ? " [Blocked: Control/Inactive/Header]" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Effective From (Custom DatePicker)</Label>
              <DatePicker
                date={parseLocalDate(effectiveFrom)}
                setDate={(d) => d && setEffectiveFrom(formatLocalDate(d))}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Effective To (Optional)</Label>
              <DatePicker
                date={parseLocalDate(effectiveTo)}
                setDate={(d) => setEffectiveTo(d ? formatLocalDate(d) : "")}
                placeholder="Open-ended"
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowAddModal(false);
                store.setHasUnsavedDraft(false);
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-[#087f70] text-white hover:bg-[#06695d]"
              onClick={handleSubmitMapping}
            >
              <ShieldCheck className="mr-1.5 size-3.5" />
              Submit Mapping
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
