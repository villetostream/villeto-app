"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { OwnershipScopeBadge } from "@/components/accounting/OwnershipScopeBadge";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  DEMO_LEGAL_ENTITIES,
  DEMO_PERSONAS,
  SHARED_BUSINESS_CATEGORIES,
  SIMULATED_TODAY,
} from "./seed-data";
import {
  analyzeAccountDependencyImpact,
  validateCsvAccountImport,
  type CsvImportRowInput,
} from "./resolution-engine";
import { useAccountingPhase1DemoStore } from "./useAccountingPhase1DemoStore";
import type { AccountType, PostingOriginClass } from "./types";

const SAMPLE_CSV_GOOD = `code,name,account_type,external_account_id
6510,Legal & Statutory Fees,EXPENSE,EXT-NEW-6510
6520,Marketing & Brand Events,EXPENSE,EXT-NEW-6520
1510,Computer Equipment (CapEx),ASSET,EXT-NEW-1510`;

const SAMPLE_CSV_WITH_ERRORS = `code,name,account_type,external_account_id
6100,Duplicate Existing Entity Code,EXPENSE,EXT-DUP-6100
6600,Duplicate Within File A,EXPENSE,EXT-A
6600,Duplicate Within File B,EXPENSE,EXT-B
6610,Bad Account Type Row,UNKNOWN_TYPE,EXT-BAD`;

export function ChartOfAccountsScreen() {
  const store = useAccountingPhase1DemoStore();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  // Create Account Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<AccountType>("EXPENSE");
  const [newOrigin, setNewOrigin] =
    useState<PostingOriginClass>("OPERATIONAL");
  const [newParentAccountId, setNewParentAccountId] = useState<string>("NONE");
  const [newExternalId, setNewExternalId] = useState("");
  const [newPostingAllowed, setNewPostingAllowed] = useState(true);
  const [newReqDept, setNewReqDept] = useState(false);
  const [newReqCc, setNewReqCc] = useState(false);

  // CSV Import Modal (3 Steps: Upload -> Validate -> Mandatory Category Mapping)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvStep, setCsvStep] = useState<1 | 2 | 3>(1);
  const [csvFileName, setCsvFileName] = useState<string>("");
  const [csvRawText, setCsvRawText] = useState<string>("");
  const [showRawCsv, setShowRawCsv] = useState(false);
  const [csvDupPolicy, setCsvDupPolicy] = useState<
    "REJECT" | "SKIP" | "UPDATE_METADATA"
  >("REJECT");
  // Maps imported account code -> standard Villeto categoryId or "NON_SPEND"
  const [postImportMappings, setPostImportMappings] = useState<
    Record<string, string>
  >({});

  // Account Detail & Edit Modal (Row Click)
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [isEditingAccount, setIsEditingAccount] = useState(false);
  const [editName, setEditName] = useState("");
  const [editExternalId, setEditExternalId] = useState("");
  const [editReqDept, setEditReqDept] = useState(false);
  const [editReqCc, setEditReqCc] = useState(false);
  // Blocking Dependency Impact Modal
  const [impactAccountId, setImpactAccountId] = useState<string | null>(null);
  const [replacementAccountId, setReplacementAccountId] = useState<string>("");

  const activeEntityId =
    store.activeEntitySelection === "all" ? null : store.activeEntitySelection;
  const isAllMode = activeEntityId === null;
  const requiresExternalErpIds = activeEntityId
    ? store.settingsByEntity[activeEntityId].ledgerAuthorityMode ===
      "SUBLEDGER_EXPORT"
    : true;
  const persona =
    DEMO_PERSONAS.find((p) => p.id === store.activePersonaId) ||
    DEMO_PERSONAS[0];
  const canEdit = !isAllMode && persona.permissions.canEditConfig;

  const entityAccounts = useMemo(() => {
    return store.accounts
      .filter((a) =>
        isAllMode ? true : a.legalEntityId === store.activeEntitySelection
      )
      .filter((a) => (typeFilter === "ALL" ? true : a.accountType === typeFilter))
      .filter((a) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          a.code.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          (a.externalAccountId || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [store.accounts, isAllMode, store.activeEntitySelection, typeFilter, search]);

  const parsedCsvRows = useMemo<CsvImportRowInput[]>(() => {
    const lines = csvRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.slice(1).map((line, idx) => {
      const [code = "", name = "", accountType = "", externalAccountId = ""] =
        line.split(",").map((c) => c.trim());
      return {
        rowNumber: idx + 2,
        code,
        name,
        accountType,
        externalAccountId,
      };
    });
  }, [csvRawText]);

  const csvValidation = useMemo(() => {
    if (!activeEntityId) return null;
    return validateCsvAccountImport(
      parsedCsvRows,
      activeEntityId,
      store.accounts,
      store.settingsByEntity[activeEntityId],
      csvDupPolicy
    );
  }, [
    activeEntityId,
    parsedCsvRows,
    store.accounts,
    store.settingsByEntity,
    csvDupPolicy,
  ]);

  const impactAnalysis = useMemo(() => {
    if (!impactAccountId) return null;
    return analyzeAccountDependencyImpact(impactAccountId, store);
  }, [impactAccountId, store]);

  const eligibleReplacements = useMemo(() => {
    if (!impactAccountId || isAllMode) return [];
    const target = store.accounts.find((a) => a.id === impactAccountId);
    if (!target) return [];
    return store.accounts.filter(
      (a) =>
        a.legalEntityId === target.legalEntityId &&
        a.id !== target.id &&
        a.isActive &&
        a.isPostingAllowed &&
        a.accountType === target.accountType
    );
  }, [impactAccountId, isAllMode, store.accounts]);

  function handleCreateAccount() {
    if (!activeEntityId) return;
    if (!newCode.trim() || !newName.trim()) {
      toast.error("Account code and name are required.");
      return;
    }
    const res = store.createAccount({
      legalEntityId: activeEntityId,
      code: newCode.trim(),
      name: newName.trim(),
      description: "Created in Chart of Accounts",
      accountType: newType,
      normalBalance:
        newType === "ASSET" || newType === "EXPENSE" ? "DEBIT" : "CREDIT",
      postingOriginClass: newPostingAllowed ? newOrigin : "SUMMARY_HEADER",
      parentAccountId:
        newParentAccountId !== "NONE" ? newParentAccountId : undefined,
      externalAccountId: newExternalId.trim() || undefined,
      isActive: true,
      isPostingAllowed: newPostingAllowed,
      isControlAccount:
        newOrigin === "CONTROL_AP" ||
        newOrigin === "CONTROL_EMP_AP" ||
        newOrigin === "CONTROL_CLEARING",
      requiredDimensions: { department: newReqDept, costCenter: newReqCc },
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`GL Account ${newCode} created`);
    setShowCreateModal(false);
    setNewCode("");
    setNewName("");
    setNewParentAccountId("NONE");
    setNewExternalId("");
    store.setHasUnsavedDraft(false);
  }

  function handleDownloadCsvTemplate() {
    const templateContent = requiresExternalErpIds
      ? `code,name,account_type,external_account_id\n6510,Legal & Statutory Fees,EXPENSE,EXT-NG-6510\n6520,Marketing & Brand Events,EXPENSE,EXT-NG-6520\n1510,Computer Equipment (CapEx),ASSET,EXT-NG-1510\n`
      : `code,name,account_type,external_account_id\n6510,Legal & Statutory Fees,EXPENSE,\n6520,Marketing & Brand Events,EXPENSE,\n1510,Computer Equipment (CapEx),ASSET,\n`;
    const blob = new Blob([templateContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "villeto-chart-of-accounts-template.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Downloaded villeto-chart-of-accounts-template.csv");
  }

  function handleCsvFileSelected(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please upload a .csv file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setCsvRawText(text);
      setCsvFileName(file.name);
      toast.success(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  }

  function autoSuggestMappingsForCsv() {
    if (!csvValidation) return;
    const suggested: Record<string, string> = {};
    for (const acc of csvValidation.committableAccounts) {
      const lower = acc.name.toLowerCase();
      if (acc.accountType === "LIABILITY" || acc.accountType === "EQUITY" || acc.accountType === "REVENUE") {
        suggested[acc.code] = "NON_SPEND";
      } else if (lower.includes("travel") || lower.includes("flight") || lower.includes("transport")) {
        suggested[acc.code] = "cat_travel";
      } else if (lower.includes("hotel") || lower.includes("lodging") || lower.includes("accommodat")) {
        suggested[acc.code] = "cat_lodging";
      } else if (lower.includes("cloud") || lower.includes("saas") || lower.includes("software") || lower.includes("hosting")) {
        suggested[acc.code] = "cat_cloud";
      } else {
        suggested[acc.code] = "cat_office";
      }
    }
    setPostImportMappings(suggested);
    toast.success("Auto-suggested Villeto categories — review and adjust if needed");
  }

  const allImportedAccountsMapped = useMemo(() => {
    if (!csvValidation || csvValidation.committableAccounts.length === 0) {
      return false;
    }
    return csvValidation.committableAccounts.every(
      (acc) => Boolean(postImportMappings[acc.code])
    );
  }, [csvValidation, postImportMappings]);

  function handleCommitCsv() {
    if (!activeEntityId || !csvValidation || !csvValidation.valid) return;
    if (!allImportedAccountsMapped) {
      toast.error(
        "Please map every imported account to a standard Villeto category (or Non-Spend) before finishing."
      );
      return;
    }
    const res = store.commitCsvAccounts(
      activeEntityId,
      csvValidation.committableAccounts
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    let mappedCount = 0;
    for (const acc of csvValidation.committableAccounts) {
      const choice = postImportMappings[acc.code];
      if (!choice || choice === "NON_SPEND") continue;
      const cat = SHARED_BUSINESS_CATEGORIES.find((c) => c.id === choice);
      if (!cat) continue;
      const mapRes = store.submitNewMapping({
        legalEntityId: activeEntityId,
        categoryId: cat.id,
        sourceType: cat.requiredSourceType,
        accountId: acc.id,
        effectiveFrom: SIMULATED_TODAY,
      });
      if (mapRes.ok) mappedCount++;
    }

    toast.success(
      `Imported ${csvValidation.committableAccounts.length} GL account(s)${mappedCount > 0 ? ` and submitted ${mappedCount} category mapping(s)` : ""}`
    );
    setShowCsvModal(false);
    setCsvStep(1);
    setCsvFileName("");
    setCsvRawText("");
    setPostImportMappings({});
  }

  function handleConfirmDeactivate() {
    if (!impactAccountId) return;
    const res = store.deactivateAccountWithReplacement(
      impactAccountId,
      replacementAccountId || undefined
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Account deactivated safely with dependency resolution");
    setImpactAccountId(null);
    setReplacementAccountId("");
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-black/[0.07] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#10231d]">
                Master Chart of Accounts
              </h2>
              <OwnershipScopeBadge
                scope="organization"
                label="Organization · Codes, names & hierarchy"
              />
              <OwnershipScopeBadge
                scope="legal_entity"
                label="Legal entity · Availability"
              />
            </div>
            <p className="mt-1 text-xs text-[#68726d]">
              Standard codes, names, classifications, and hierarchy are shared
              across the Organization. Account availability, external ERP IDs,
              and posting controls are managed independently per Legal Entity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!canEdit}
              onClick={() => {
                setCsvStep(1);
                setShowCsvModal(true);
              }}
              className="text-xs"
            >
              <Upload className="size-3.5 text-primary" />
              Import CSV
            </Button>
            <Button
              size="sm"
              disabled={!canEdit}
              onClick={() => {
                store.setHasUnsavedDraft(true);
                setShowCreateModal(true);
              }}
              className="text-xs"
            >
              <Plus className="size-3.5" />
              Add Account
            </Button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#82908a]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by code, account name, or external ERP ID..."
              className="h-9 rounded-xl border-black/[0.08] pl-8 text-xs"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-9 w-44 rounded-xl border-black/[0.08] text-xs">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Account Types</SelectItem>
              <SelectItem value="ASSET">Asset</SelectItem>
              <SelectItem value="LIABILITY">Liability</SelectItem>
              <SelectItem value="EQUITY">Equity</SelectItem>
              <SelectItem value="REVENUE">Revenue</SelectItem>
              <SelectItem value="EXPENSE">Expense</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Accounts Table or Clean Empty State */}
        {entityAccounts.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-black/15 bg-[#fbfcfb] px-6 py-12 text-center">
            <FileSpreadsheet className="size-8 text-primary/70" />
            <h3 className="mt-3 text-sm font-semibold text-[#10231d]">
              No GL accounts yet
            </h3>
            <p className="mt-1 max-w-md text-xs text-[#68726d]">
              Start by importing a CSV chart of accounts or adding your first
              account (Bank, Payables, Tax, and Expense accounts).
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                disabled={!canEdit}
                onClick={() => {
                  if (!activeEntityId) return;
                  const res = store.seedStarterAccounts(activeEntityId);
                  if (!res.ok) toast.error(res.error);
                  else
                    toast.success(
                      `Loaded ${res.count} starter accounts (Bank, Payables, Tax, Clearing & Expenses)`
                    );
                }}
              >
                <FileSpreadsheet className="size-3.5" />
                Load Starter Chart of Accounts
              </Button>
              <Button
                variant="outlinePrimary"
                size="sm"
                disabled={!canEdit}
                onClick={() => {
                  setCsvStep(1);
                  setShowCsvModal(true);
                }}
              >
                <Upload className="size-3.5" />
                Import CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!canEdit}
                onClick={() => {
                  store.setHasUnsavedDraft(true);
                  setShowCreateModal(true);
                }}
              >
                <Plus className="size-3.5" />
                Add Manually
              </Button>
            </div>
          </div>
        ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-black/[0.06]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
              <tr>
                <th className="px-4 py-3">Master Account</th>
                <th className="px-4 py-3">Classification</th>
                {requiresExternalErpIds && (
                  <th className="px-4 py-3">External ERP Ref</th>
                )}
                <th className="px-4 py-3">Entity Availability</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {entityAccounts.map((acc) => {
                const entityMeta = DEMO_LEGAL_ENTITIES.find(
                  (e) => e.id === acc.legalEntityId
                );
                const parentAcc = acc.parentAccountId
                  ? store.accounts.find((p) => p.id === acc.parentAccountId)
                  : undefined;
                return (
                  <tr
                    key={acc.id}
                    onClick={() => {
                      setSelectedAccountId(acc.id);
                      setIsEditingAccount(false);
                      setEditName(acc.name);
                      setEditExternalId(acc.externalAccountId || "");
                      setEditReqDept(acc.requiredDimensions.department);
                      setEditReqCc(acc.requiredDimensions.costCenter);
                    }}
                    className="cursor-pointer transition-colors hover:bg-[#f2f8f6]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-semibold text-[#10231d]">
                        <span className="font-mono text-[#087f70]">
                          {acc.code}
                        </span>
                        <span>{acc.name}</span>
                        {acc.hasPostings && (
                          <span title="Has historical postings: code & type locked">
                            <Lock className="size-3 text-slate-400" />
                          </span>
                        )}
                      </div>
                      {parentAcc && (
                        <p className="text-[10px] text-[#68726d]">
                          Parent: {parentAcc.code} · {parentAcc.name}
                        </p>
                      )}
                      {isAllMode && (
                        <p className="text-[10px] text-[#68726d]">
                          {entityMeta?.legalName} ({entityMeta?.functionalCurrency})
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#586660]">
                      {acc.accountType} ·{" "}
                      <span className="font-semibold">
                        {acc.normalBalance === "DEBIT" ? "Dr" : "Cr"}
                      </span>
                    </td>
                    {requiresExternalErpIds && (
                      <td className="px-4 py-3 font-mono text-[11px] text-[#586660]">
                        {acc.externalAccountId || (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          acc.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {acc.isActive ? "Available" : "Unavailable"}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {acc.isActive ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!canEdit}
                          onClick={() => {
                            setImpactAccountId(acc.id);
                            setReplacementAccountId("");
                          }}
                          className="h-7 px-2.5 text-[11px] text-red-700 hover:bg-red-50 disabled:bg-transparent disabled:opacity-40"
                        >
                          <Ban className="size-3" />
                          Disable
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!canEdit}
                          onClick={() => {
                            const res = store.enableAccountForEntity(acc.id);
                            if (!res.ok) toast.error(res.error);
                            else
                              toast.success(
                                `Enabled ${acc.code} — ${acc.name} for this legal entity`
                              );
                          }}
                          className="h-7 border-[#c8ece4] bg-[#f0faf8] px-2.5 text-[11px] font-semibold text-[#087f70] hover:bg-[#e3f5f1] disabled:bg-transparent disabled:opacity-40"
                        >
                          <CheckCircle2 className="size-3" />
                          Enable for entity
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Create GL Account Modal */}
      <Dialog
        open={showCreateModal}
        onOpenChange={(open) => {
          setShowCreateModal(open);
          if (!open) store.setHasUnsavedDraft(false);
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Master COA Account</DialogTitle>
            <DialogDescription>
              Adds a standard account code, name, and classification to the
              Organization Master Chart of Accounts and enables availability for
              this legal entity.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5 py-2 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Account Code</Label>
              <Input
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="e.g. 6450"
                className="h-9 w-full text-xs"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Account Type</Label>
              <Select
                value={newType}
                onValueChange={(v) => setNewType(v as AccountType)}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ASSET">Asset</SelectItem>
                  <SelectItem value="LIABILITY">Liability</SelectItem>
                  <SelectItem value="EQUITY">Equity</SelectItem>
                  <SelectItem value="REVENUE">Revenue</SelectItem>
                  <SelectItem value="EXPENSE">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Account Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Marketing & Brand Events"
                className="h-9 w-full text-xs"
              />
            </div>
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Parent Account (Hierarchy · Optional)</Label>
              <Select
                value={newParentAccountId}
                onValueChange={setNewParentAccountId}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Top-level account" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Top-level account (No parent)</SelectItem>
                  {entityAccounts
                    .filter((a) => a.accountType === newType)
                    .map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Account Usage</Label>
              <Select
                value={newOrigin}
                onValueChange={(v) => setNewOrigin(v as PostingOriginClass)}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPERATIONAL">
                    Operational (Expenses / Assets)
                  </SelectItem>
                  <SelectItem value="INSTRUMENT">
                    Bank or Wallet Account
                  </SelectItem>
                  <SelectItem value="CONTROL_AP">
                    Control — Vendor Payable
                  </SelectItem>
                  <SelectItem value="CONTROL_EMP_AP">
                    Control — Employee Payable
                  </SelectItem>
                  <SelectItem value="CONTROL_CLEARING">
                    Control — Payment Clearing
                  </SelectItem>
                  <SelectItem value="TAX">Tax GL Account</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">External ERP Ref (Optional)</Label>
              <Input
                value={newExternalId}
                onChange={(e) => setNewExternalId(e.target.value)}
                placeholder="Optional (e.g. EXT-NG-6450)"
                className="h-9 w-full text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-4 pt-1 sm:col-span-2">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="new_postable"
                  checked={newPostingAllowed}
                  onCheckedChange={(c) => setNewPostingAllowed(Boolean(c))}
                />
                <Label htmlFor="new_postable" className="text-xs">
                  Direct Posting Allowed
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="new_req_dept"
                  checked={newReqDept}
                  onCheckedChange={(c) => setNewReqDept(Boolean(c))}
                />
                <Label htmlFor="new_req_dept" className="text-xs">
                  Require Dept
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="new_req_cc"
                  checked={newReqCc}
                  onCheckedChange={(c) => setNewReqCc(Boolean(c))}
                />
                <Label htmlFor="new_req_cc" className="text-xs">
                  Require Cost Center
                </Label>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setShowCreateModal(false);
                store.setHasUnsavedDraft(false);
              }}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={handleCreateAccount}>
              Save Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Import Modal with Template Download & File Upload */}
      <Dialog open={showCsvModal} onOpenChange={setShowCsvModal}>
        <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="size-4 text-primary" />
              Import Chart of Accounts (Step {csvStep} of 3)
            </DialogTitle>
            <DialogDescription className="text-xs">
              {csvStep === 1 &&
                "Download the CSV template, fill in your GL accounts, and upload it."}
              {csvStep === 2 &&
                "Review row validation before proceeding to mandatory category mapping."}
              {csvStep === 3 &&
                "Mandatory step: Map each imported account to a standard Villeto category so spend data stays consistent."}
            </DialogDescription>
          </DialogHeader>

          {csvStep === 1 && (
            <div className="space-y-4 py-2">
              {/* Step A: Download Template & Format Preview */}
              <div className="space-y-3 rounded-xl border border-black/[0.07] bg-[#fbfcfb] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#10231d]">
                      1. Download CSV Template
                    </p>
                    <p className="text-[11px] text-[#68726d]">
                      Valid account types: ASSET, LIABILITY, EQUITY, REVENUE, or
                      EXPENSE.
                    </p>
                  </div>
                  <Button
                    variant="outlinePrimary"
                    size="sm"
                    onClick={handleDownloadCsvTemplate}
                    className="bg-white text-xs"
                  >
                    <Download className="size-3.5" />
                    Download Template (.csv)
                  </Button>
                </div>

                <div className="overflow-x-auto rounded-lg border border-black/[0.06] bg-white">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#f7faf9] font-semibold text-[#586660]">
                      <tr>
                        <th className="px-3 py-1.5 font-mono">code</th>
                        <th className="px-3 py-1.5 font-mono">name</th>
                        <th className="px-3 py-1.5 font-mono">account_type</th>
                        <th className="px-3 py-1.5 font-mono">
                          external_account_id (optional)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.04] text-[#586660]">
                      <tr>
                        <td className="px-3 py-1.5 font-mono">6510</td>
                        <td className="px-3 py-1.5">Legal &amp; Statutory Fees</td>
                        <td className="px-3 py-1.5 font-mono">EXPENSE</td>
                        <td className="px-3 py-1.5 font-mono">
                          {requiresExternalErpIds ? "EXT-NG-6510" : "—"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Step B: Upload CSV File Dropzone */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#10231d]">
                  2. Upload Completed CSV File
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => handleCsvFileSelected(e.target.files?.[0])}
                />
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleCsvFileSelected(e.dataTransfer.files?.[0]);
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-black/15 bg-[#fbfcfb] px-4 py-6 text-center transition-colors hover:border-primary/50 hover:bg-[#f3faf7]"
                >
                  <Upload className="size-6 text-primary" />
                  {csvFileName ? (
                    <>
                      <p className="mt-2 text-xs font-semibold text-[#10231d]">
                        {csvFileName} ({parsedCsvRows.length} row
                        {parsedCsvRows.length === 1 ? "" : "s"} detected)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#68726d]">
                        Click or drop another .csv file to replace
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-xs font-semibold text-[#10231d]">
                        Click to upload a CSV file or drag and drop here
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#68726d]">
                        Accepts .csv files matching the template above
                      </p>
                    </>
                  )}
                </div>

                {/* Quick Sample File Helpers */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        setCsvRawText(SAMPLE_CSV_GOOD);
                        setCsvFileName("sample-valid-accounts.csv");
                      }}
                    >
                      Use Valid Sample File
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px] text-amber-700"
                      onClick={() => {
                        setCsvRawText(SAMPLE_CSV_WITH_ERRORS);
                        setCsvFileName("sample-with-errors.csv");
                      }}
                    >
                      Use Sample With Errors
                    </Button>
                  </div>
                  {csvRawText && (
                    <button
                      type="button"
                      onClick={() => setShowRawCsv((v) => !v)}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      {showRawCsv ? "Hide raw CSV" : "Edit raw CSV"}
                    </button>
                  )}
                </div>

                {showRawCsv && (
                  <textarea
                    value={csvRawText}
                    onChange={(e) => setCsvRawText(e.target.value)}
                    rows={5}
                    className="w-full rounded-xl border border-black/[0.08] p-3 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                )}
              </div>

              {/* Step C: Duplicate Policy */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  3. If an Account Code Already Exists
                </Label>
                <Select
                  value={csvDupPolicy}
                  onValueChange={(v) =>
                    setCsvDupPolicy(v as "REJECT" | "SKIP" | "UPDATE_METADATA")
                  }
                >
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="REJECT">
                      Reject file if any code already exists (Recommended)
                    </SelectItem>
                    <SelectItem value="SKIP">
                      Skip existing codes and import new ones only
                    </SelectItem>
                    <SelectItem value="UPDATE_METADATA">
                      Update account name &amp; external ID (keeps account type
                      locked)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {csvStep === 2 && csvValidation && (
            <div className="space-y-3 py-2">
              <div
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  csvValidation.valid
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {csvValidation.valid ? (
                  <CheckCircle2 className="size-4" />
                ) : (
                  <AlertTriangle className="size-4" />
                )}
                {csvValidation.valid
                  ? `All checks passed: ${csvValidation.committableAccounts.length} account(s) ready to import.`
                  : "Import blocked: Fix the highlighted rows before importing (no accounts will be added until all rows pass)."}
              </div>
              <div className="max-h-60 overflow-y-auto rounded-xl border border-black/[0.06]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7faf9] text-[11px]">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Validation Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {csvValidation.rows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {r.code}
                        </td>
                        <td className="px-3 py-2">{r.name}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`font-semibold ${
                              r.status === "ERROR"
                                ? "text-red-600"
                                : r.status === "SKIPPED"
                                ? "text-amber-700"
                                : "text-emerald-700"
                            }`}
                          >
                            {r.status}: {r.message}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {csvStep === 3 && csvValidation && (
            <div className="space-y-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-[#f3faf7] px-3.5 py-2.5 text-xs">
                <p className="text-[#10231d]">
                  <strong>Mandatory Mapping:</strong> Align each imported
                  account to a standard Villeto category before saving.
                </p>
                <Button
                  variant="outlinePrimary"
                  size="sm"
                  onClick={autoSuggestMappingsForCsv}
                  className="bg-white text-xs"
                >
                  <Sparkles className="size-3.5" />
                  Auto-Suggest Mappings
                </Button>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-xl border border-black/[0.06]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7faf9] text-[11px] font-semibold text-[#586660]">
                    <tr>
                      <th className="px-3 py-2">Imported GL Account</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Standard Villeto Category *</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {csvValidation.committableAccounts.map((acc) => (
                      <tr key={acc.code}>
                        <td className="px-3 py-2.5 font-semibold text-[#10231d]">
                          <span className="font-mono text-primary">
                            {acc.code}
                          </span>{" "}
                          {acc.name}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[#586660]">
                          {acc.accountType}
                        </td>
                        <td className="px-3 py-2.5">
                          <Select
                            value={postImportMappings[acc.code] || ""}
                            onValueChange={(val) =>
                              setPostImportMappings((prev) => ({
                                ...prev,
                                [acc.code]: val,
                              }))
                            }
                          >
                            <SelectTrigger className="h-8.5 w-full bg-white text-xs">
                              <SelectValue placeholder="Select Villeto category..." />
                            </SelectTrigger>
                            <SelectContent>
                              {SHARED_BUSINESS_CATEGORIES.map((cat) => (
                                <SelectItem
                                  key={cat.id}
                                  value={cat.id}
                                  className="text-xs"
                                >
                                  {cat.name} ({cat.domain})
                                </SelectItem>
                              ))}
                              <SelectItem
                                value="NON_SPEND"
                                className="text-xs text-slate-600"
                              >
                                Non-Spend / Balance Sheet Account
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            {csvStep > 1 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCsvStep((s) => (s === 3 ? 2 : 1))}
              >
                Back
              </Button>
            )}
            {csvStep === 1 && (
              <Button
                size="sm"
                disabled={parsedCsvRows.length === 0}
                onClick={() => setCsvStep(2)}
              >
                Validate Rows
              </Button>
            )}
            {csvStep === 2 && (
              <Button
                size="sm"
                disabled={!csvValidation?.valid}
                onClick={() => setCsvStep(3)}
              >
                Next: Map Categories
              </Button>
            )}
            {csvStep === 3 && (
              <Button
                size="sm"
                disabled={!allImportedAccountsMapped}
                onClick={handleCommitCsv}
              >
                Complete Import &amp; Save Mappings
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Account Row Detail & Edit Modal */}
      <Dialog
        open={Boolean(selectedAccountId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedAccountId(null);
            setIsEditingAccount(false);
          }
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-md">
          {(() => {
            const acc = store.accounts.find((a) => a.id === selectedAccountId);
            if (!acc) return null;
            const imp = analyzeAccountDependencyImpact(acc.id, store);
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-base">
                    {acc.code} · {acc.name}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {acc.accountType} ({acc.normalBalance}) ·{" "}
                    {acc.isActive ? "Active" : "Inactive"}
                    {acc.hasPostings ? " · Code & Type Locked" : ""}
                  </DialogDescription>
                </DialogHeader>
                {isEditingAccount ? (
                  <div className="space-y-3 py-2 text-xs">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Account Name</Label>
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        External ERP Ref (Optional — clear to remove)
                      </Label>
                      <Input
                        value={editExternalId}
                        onChange={(e) => setEditExternalId(e.target.value)}
                        placeholder="Leave blank if not using an external ERP"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-4 pt-1">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="edit_req_dept"
                          checked={editReqDept}
                          onCheckedChange={(c) => setEditReqDept(Boolean(c))}
                        />
                        <Label htmlFor="edit_req_dept" className="text-xs">
                          Require Department
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="edit_req_cc"
                          checked={editReqCc}
                          onCheckedChange={(c) => setEditReqCc(Boolean(c))}
                        />
                        <Label htmlFor="edit_req_cc" className="text-xs">
                          Require Cost Center
                        </Label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 py-2 text-xs">
                    <p className="text-[#586660]">{acc.description}</p>
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3">
                      <div>
                        <span className="text-[#68726d]">Classification</span>
                        <p className="font-semibold text-[#10231d]">
                          {acc.postingOriginClass.replaceAll("_", " ")}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#68726d]">External Code</span>
                        <p className="font-mono font-semibold text-[#10231d]">
                          {acc.externalAccountId || "—"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#68726d]">Active Mappings</span>
                        <p className="font-semibold text-[#10231d]">
                          {imp?.activeMappings.length || 0}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#68726d]">
                          Role / Bank Links
                        </span>
                        <p className="font-semibold text-[#10231d]">
                          {(imp?.roleAssignments.length || 0) +
                            (imp?.instrumentBindings.length || 0) +
                            (imp?.taxBindings.length || 0)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                <DialogFooter className="gap-2">
                  {isEditingAccount ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditingAccount(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          const res = store.updateAccount(acc.id, {
                            name: editName,
                            externalAccountId: editExternalId,
                            requiredDimensions: {
                              department: editReqDept,
                              costCenter: editReqCc,
                            },
                          });
                          if (!res.ok) toast.error(res.error);
                          else {
                            toast.success(`Updated ${acc.code}`);
                            setIsEditingAccount(false);
                          }
                        }}
                      >
                        Save Changes
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedAccountId(null)}
                      >
                        Close
                      </Button>
                      {canEdit && (
                        <Button
                          variant="outlinePrimary"
                          size="sm"
                          onClick={() => setIsEditingAccount(true)}
                        >
                          Edit Account
                        </Button>
                      )}
                      {acc.isActive && canEdit && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setSelectedAccountId(null);
                            setImpactAccountId(acc.id);
                            setReplacementAccountId("");
                          }}
                        >
                          Deactivate
                        </Button>
                      )}
                    </>
                  )}
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Mandatory Addition A: Blocking Dependency Impact Modal */}
      <Dialog
        open={Boolean(impactAccountId)}
        onOpenChange={(open) => !open && setImpactAccountId(null)}
      >
        <DialogContent className="rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <ShieldAlert className="size-5" />
              Account Deactivation Impact Analysis
            </DialogTitle>
            <DialogDescription>
              You are attempting to deactivate{" "}
              <strong>
                {impactAnalysis?.accountCode} — {impactAnalysis?.accountName}
              </strong>
              .
            </DialogDescription>
          </DialogHeader>

          {impactAnalysis && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-black/[0.07] bg-[#fbfcfb] p-3">
                  <p className="text-[11px] text-[#68726d]">
                    Mappings (Act/Sched/CR)
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#10231d]">
                    {impactAnalysis.activeMappings.length +
                      impactAnalysis.scheduledMappings.length +
                      impactAnalysis.pendingChangeRequests.length}
                  </p>
                </div>
                <div className="rounded-xl border border-black/[0.07] bg-[#fbfcfb] p-3">
                  <p className="text-[11px] text-[#68726d]">
                    Roles, Banks &amp; Tax
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#10231d]">
                    {impactAnalysis.roleAssignments.length +
                      impactAnalysis.instrumentBindings.length +
                      impactAnalysis.taxBindings.length}
                  </p>
                </div>
                <div className="rounded-xl border border-black/[0.07] bg-[#fbfcfb] p-3">
                  <p className="text-[11px] text-[#68726d]">
                    Ref. Open Exceptions
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#10231d]">
                    {impactAnalysis.referencedExceptions.length}
                  </p>
                </div>
              </div>

              {impactAnalysis.blocked ? (
                <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-900">
                  <p className="font-semibold">
                    Deactivation is hard-blocked until affected configurations
                    are reassigned to an active replacement GL account.
                  </p>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-red-900">
                      Assign Replacement GL Account (Atomic Re-Point)
                    </Label>
                    <Select
                      value={replacementAccountId}
                      onValueChange={setReplacementAccountId}
                    >
                      <SelectTrigger className="h-9 bg-white text-xs">
                        <SelectValue placeholder="Select active replacement GL account..." />
                      </SelectTrigger>
                      <SelectContent>
                        {eligibleReplacements.map((r) => (
                          <SelectItem key={r.id} value={r.id} className="text-xs">
                            {r.code} · {r.name} ({r.accountType})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  No active mappings or role bindings depend on this account.
                  Safe to deactivate (historical postings remain immutable).
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setImpactAccountId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                Boolean(impactAnalysis?.blocked) && !replacementAccountId
              }
              onClick={handleConfirmDeactivate}
            >
              {impactAnalysis?.blocked
                ? "Re-Point & Deactivate"
                : "Confirm Deactivation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
