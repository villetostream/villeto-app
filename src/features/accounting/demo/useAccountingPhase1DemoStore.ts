"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  buildFiscalYearPeriods,
  DEMO_LEGAL_ENTITIES,
  DEMO_PERSONAS,
  INITIAL_ACCOUNTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CHANGE_REQUESTS,
  INITIAL_ENTITY_RULES,
  INITIAL_EXCEPTIONS,
  INITIAL_INSTRUMENTS,
  INITIAL_MAPPINGS,
  INITIAL_PERIODS,
  INITIAL_ROLE_ASSIGNMENTS,
  INITIAL_SETTINGS,
  INITIAL_TAX_CODES,
  SIMULATED_TODAY,
} from "./seed-data";
import {
  analyzeAccountDependencyImpact,
  runAccountingSimulation,
  runPreActivationValidation,
  validateAccountForRole,
  validateChangeRequestApproval,
  validateInstrumentBinding,
  validateNewMapping,
  validatePeriodTransition,
  validateTaxCodeBinding,
} from "./resolution-engine";
import type {
  AccountingAccount,
  AccountingInstrument,
  AccountingMapping,
  AccountingPeriod,
  AccountingSettings,
  AccountingTaxCode,
  AuditLogEntry,
  ConfigChangeRequest,
  DemoAccountingException,
  DemoLegalEntityId,
  EntityAccountingRule,
  EntityRoleAssignment,
  PeriodStatus,
  PlatformEventType,
  SimulationResult,
  SimulatorPayload,
  WorkspaceSelection,
} from "./types";

export type DemoTabKey =
  | "overview"
  | "settings"
  | "coa"
  | "periods"
  | "rules"
  | "mappings"
  | "simulator";

interface AccountingPhase1DemoState {
  activeEntitySelection: WorkspaceSelection;
  activePersonaId: string;
  activeTab: DemoTabKey;
  hasUnsavedDraft: boolean;
  isEmptyMode: boolean;
  previewPresetFromMapping: {
    eventType: PlatformEventType;
    categoryId: string;
    departmentId?: string;
    costCenterId?: string;
  } | null;

  settingsByEntity: Record<DemoLegalEntityId, AccountingSettings>;
  accounts: AccountingAccount[];
  roleAssignments: EntityRoleAssignment[];
  instruments: AccountingInstrument[];
  taxCodes: AccountingTaxCode[];
  entityRules: EntityAccountingRule[];
  mappings: AccountingMapping[];
  periods: AccountingPeriod[];
  changeRequests: ConfigChangeRequest[];
  exceptions: DemoAccountingException[];
  processedIdempotencyKeys: string[];
  auditLogs: AuditLogEntry[];

  setActiveEntitySelection: (selection: WorkspaceSelection) => void;
  setActivePersonaId: (personaId: string) => void;
  setActiveTab: (tab: DemoTabKey) => void;
  setHasUnsavedDraft: (dirty: boolean) => void;
  openMappingInPreview: (preset: {
    eventType: PlatformEventType;
    categoryId: string;
    departmentId?: string;
    costCenterId?: string;
  }) => void;
  clearPreviewPresetFromMapping: () => void;

  updateEntitySettings: (
    entityId: DemoLegalEntityId,
    patch: Partial<AccountingSettings>
  ) => { ok: boolean; error?: string };

  approveEntityConfiguration: (
    entityId: DemoLegalEntityId
  ) => { ok: boolean; error?: string };

  createAccount: (
    account: Omit<AccountingAccount, "id" | "hasPostings">
  ) => { ok: boolean; error?: string };

  updateAccount: (
    accountId: string,
    patch: Partial<
      Pick<
        AccountingAccount,
        "name" | "description" | "externalAccountId" | "requiredDimensions"
      >
    >
  ) => { ok: boolean; error?: string };

  seedStarterAccounts: (
    entityId: DemoLegalEntityId
  ) => { ok: boolean; count?: number; error?: string };

  commitCsvAccounts: (
    entityId: DemoLegalEntityId,
    accountsToCommit: AccountingAccount[]
  ) => { ok: boolean; error?: string };

  deactivateAccountWithReplacement: (
    accountId: string,
    replacementAccountId?: string
  ) => { ok: boolean; error?: string };

  enableAccountForEntity: (
    accountId: string
  ) => { ok: boolean; error?: string };

  assignRoleAccount: (
    roleId: string,
    accountId: string
  ) => { ok: boolean; error?: string };

  bindInstrumentGl: (
    instrumentId: string,
    glAccountId: string
  ) => { ok: boolean; error?: string };

  bindTaxGl: (
    taxCodeId: string,
    glAccountId: string
  ) => { ok: boolean; error?: string };

  toggleEntityRule: (
    entityId: DemoLegalEntityId,
    eventType: PlatformEventType,
    enabled: boolean
  ) => { ok: boolean; error?: string };

  submitNewMapping: (
    mapping: Omit<AccountingMapping, "id" | "version" | "versionStatus">
  ) => { ok: boolean; error?: string };

  transitionPeriod: (
    periodId: string,
    targetStatus: PeriodStatus,
    reason?: string,
    preCloseChecksPassed?: boolean
  ) => { ok: boolean; error?: string };

  generateFiscalYear: (
    entityId: DemoLegalEntityId,
    year: number,
    includePeriod13: boolean,
    startMonthOverride?: number
  ) => { ok: boolean; error?: string };

  approveChangeRequest: (requestId: string) => { ok: boolean; error?: string };
  rejectChangeRequest: (
    requestId: string,
    reason: string
  ) => { ok: boolean; error?: string };
  withdrawChangeRequest: (requestId: string) => { ok: boolean; error?: string };

  executeSimulation: (
    payload: SimulatorPayload,
    recordIdempotencyKey: boolean
  ) => SimulationResult;

  reevaluateException: (exceptionId: string) => SimulationResult | null;
  clearSimulatedIdempotencyKeys: () => void;
  clearToEmpty: () => void;
  resetDemo: () => void;
}

function nowStamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${SIMULATED_TODAY} ${hh}:${mm}`;
}

function getInitialData() {
  return {
    activeEntitySelection: "le_ng" as WorkspaceSelection,
    activePersonaId: "usr_adaeze",
    activeTab: "overview" as DemoTabKey,
    hasUnsavedDraft: false,
    isEmptyMode: false,
    previewPresetFromMapping: null as AccountingPhase1DemoState["previewPresetFromMapping"],
    settingsByEntity: structuredClone(INITIAL_SETTINGS),
    accounts: structuredClone(INITIAL_ACCOUNTS),
    roleAssignments: structuredClone(INITIAL_ROLE_ASSIGNMENTS),
    instruments: structuredClone(INITIAL_INSTRUMENTS),
    taxCodes: structuredClone(INITIAL_TAX_CODES),
    entityRules: structuredClone(INITIAL_ENTITY_RULES),
    mappings: structuredClone(INITIAL_MAPPINGS),
    periods: structuredClone(INITIAL_PERIODS),
    changeRequests: structuredClone(INITIAL_CHANGE_REQUESTS),
    exceptions: structuredClone(INITIAL_EXCEPTIONS),
    processedIdempotencyKeys: [] as string[],
    auditLogs: structuredClone(INITIAL_AUDIT_LOGS),
  };
}

export const useAccountingPhase1DemoStore = create<AccountingPhase1DemoState>()(
  persist(
    (set, get) => {
      const getPersona = () =>
        DEMO_PERSONAS.find((p) => p.id === get().activePersonaId) ||
        DEMO_PERSONAS[0];

      const pushAudit = (
        legalEntityId: DemoLegalEntityId | "all",
        action: string,
        detail: string,
        policyApplied?: string
      ): AuditLogEntry => {
        const persona = getPersona();
        return {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowStamp(),
          legalEntityId,
          actorName: persona.name,
          actorRole: persona.role,
          action,
          detail,
          policyApplied,
        };
      };

      const checkWritable = (entityId: DemoLegalEntityId): string | null => {
        if (get().activeEntitySelection === "all") {
          return "Multi-Entity Governance Overview is Read-Only. Select a single legal entity to modify configuration.";
        }
        if (get().activeEntitySelection !== entityId) {
          return "Entity context mismatch blocked.";
        }
        const persona = getPersona();
        if (!persona.permissions.canEditConfig) {
          return `${persona.name} (${persona.role}) has read-only access and cannot modify accounting configuration.`;
        }
        return null;
      };

      return {
        ...getInitialData(),

        setActiveEntitySelection: (selection) =>
          set({ activeEntitySelection: selection, hasUnsavedDraft: false }),

        setActivePersonaId: (personaId) => set({ activePersonaId: personaId }),

        setActiveTab: (tab) => set({ activeTab: tab }),

        setHasUnsavedDraft: (dirty) => set({ hasUnsavedDraft: dirty }),

        openMappingInPreview: (preset) =>
          set({ previewPresetFromMapping: preset, activeTab: "simulator" }),

        clearPreviewPresetFromMapping: () =>
          set({ previewPresetFromMapping: null }),

        updateEntitySettings: (entityId, patch) => {
          const err = checkWritable(entityId);
          if (err) return { ok: false, error: err };

          const current = get().settingsByEntity[entityId];
          if (
            current.currencyLocked &&
            patch.functionalCurrency &&
            patch.functionalCurrency !== current.functionalCurrency
          ) {
            return {
              ok: false,
              error:
                "Functional currency is permanently locked because this entity has historical postings.",
            };
          }

          const updated: AccountingSettings = {
            ...current,
            ...patch,
            configMilestone: "CONFIG_IN_PROGRESS",
          };

          set((s) => ({
            settingsByEntity: { ...s.settingsByEntity, [entityId]: updated },
            auditLogs: [
              pushAudit(
                entityId,
                "UPDATE_SETTINGS",
                `Updated entity settings (${Object.keys(patch).join(", ")}).`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        approveEntityConfiguration: (entityId) => {
          if (get().activeEntitySelection === "all") {
            return { ok: false, error: "Read-only in Multi-Entity view." };
          }
          const persona = getPersona();
          if (!persona.permissions.canApproveEntityConfig) {
            return {
              ok: false,
              error:
                "Only the Finance Controller can approve an entity's accounting configuration.",
            };
          }
          const s = get();
          const checks = runPreActivationValidation(entityId, {
            settings: s.settingsByEntity[entityId],
            accounts: s.accounts,
            roleAssignments: s.roleAssignments,
            instruments: s.instruments,
            taxCodes: s.taxCodes,
            entityRules: s.entityRules,
            mappings: s.mappings,
            periods: s.periods,
          });
          const blockers = checks.filter((c) => c.severity === "BLOCKER");
          if (blockers.length > 0) {
            return {
              ok: false,
              error: `Configuration approval blocked by ${blockers.length} validation error(s). Resolve all blockers first.`,
            };
          }

          set((state) => ({
            settingsByEntity: {
              ...state.settingsByEntity,
              [entityId]: {
                ...state.settingsByEntity[entityId],
                configMilestone: "CONFIG_APPROVED",
                configApprovedBy: persona.name,
                configApprovedAt: nowStamp(),
              },
            },
            auditLogs: [
              pushAudit(
                entityId,
                "APPROVE_ENTITY_CONFIG",
                `Approved validated Phase 1 configuration for ${entityId} (Operational Go-Live remains gated on Phase 2/3 dependencies).`
              ),
              ...state.auditLogs,
            ],
          }));
          return { ok: true };
        },

        createAccount: (input) => {
          const err = checkWritable(input.legalEntityId);
          if (err) return { ok: false, error: err };

          const duplicate = get().accounts.find(
            (a) =>
              a.legalEntityId === input.legalEntityId &&
              a.code.trim() === input.code.trim()
          );
          if (duplicate) {
            return {
              ok: false,
              error: `Account code ${input.code} already exists in this legal entity.`,
            };
          }
          const nowTs = Date.now();
          const newAcc: AccountingAccount = {
            ...input,
            id: `acc_${input.legalEntityId}_${input.code}_${nowTs}`,
            hasPostings: false,
          };

          // Master Chart of Accounts (code, name, classification, hierarchy) is Organization-owned;
          // propagate the shared master definition to peer legal entities as unavailable until enabled.
          const peerAccounts: AccountingAccount[] = DEMO_LEGAL_ENTITIES.filter(
            (ent) =>
              ent.id !== input.legalEntityId &&
              !get().accounts.some(
                (a) =>
                  a.legalEntityId === ent.id &&
                  a.code.trim() === input.code.trim()
              )
          ).map((ent) => ({
            ...input,
            id: `acc_${ent.id}_${input.code}_${nowTs}`,
            legalEntityId: ent.id,
            externalAccountId: undefined,
            isActive: false,
            hasPostings: false,
          }));

          set((s) => ({
            accounts: [...s.accounts, newAcc, ...peerAccounts],
            auditLogs: [
              pushAudit(
                input.legalEntityId,
                "CREATE_GL_ACCOUNT",
                `Added ${newAcc.code} — ${newAcc.name} (${newAcc.accountType}) to Organization Master COA and enabled for ${input.legalEntityId}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        updateAccount: (accountId, patch) => {
          const target = get().accounts.find((a) => a.id === accountId);
          if (!target) return { ok: false, error: "Account not found." };
          const err = checkWritable(target.legalEntityId);
          if (err) return { ok: false, error: err };

          const nextName = (patch.name ?? target.name).trim();
          if (!nextName) {
            return { ok: false, error: "Account name is required." };
          }
          const nextExt =
            patch.externalAccountId !== undefined
              ? patch.externalAccountId.trim() || undefined
              : target.externalAccountId;

          // Account name & description are Organization Master COA attributes (synced by standard code);
          // externalAccountId and requiredDimensions remain Legal Entity-owned.
          set((s) => ({
            accounts: s.accounts.map((a) => {
              if (a.id === accountId) {
                return {
                  ...a,
                  name: nextName,
                  description: patch.description ?? a.description,
                  externalAccountId: nextExt,
                  requiredDimensions:
                    patch.requiredDimensions ?? a.requiredDimensions,
                };
              }
              if (a.code.trim() === target.code.trim()) {
                return {
                  ...a,
                  name: nextName,
                  description: patch.description ?? a.description,
                };
              }
              return a;
            }),
            auditLogs: [
              pushAudit(
                target.legalEntityId,
                "UPDATE_GL_ACCOUNT",
                `Updated Master COA name (${nextName}) and entity metadata for account ${target.code}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        enableAccountForEntity: (accountId) => {
          const target = get().accounts.find((a) => a.id === accountId);
          if (!target) return { ok: false, error: "Account not found." };
          const err = checkWritable(target.legalEntityId);
          if (err) return { ok: false, error: err };

          set((s) => ({
            accounts: s.accounts.map((a) =>
              a.id === accountId ? { ...a, isActive: true } : a
            ),
            auditLogs: [
              pushAudit(
                target.legalEntityId,
                "ENABLE_ENTITY_ACCOUNT",
                `Enabled Master COA account ${target.code} — ${target.name} for ${target.legalEntityId}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        seedStarterAccounts: (entityId) => {
          const err = checkWritable(entityId);
          if (err) return { ok: false, error: err };

          const existingCodes = new Set(
            get()
              .accounts.filter((a) => a.legalEntityId === entityId)
              .map((a) => a.code.trim().toUpperCase())
          );

          const templateAccounts = INITIAL_ACCOUNTS.filter(
            (a) => a.legalEntityId === "le_ng" && a.isActive
          );
          const prefix = entityId === "le_ng" ? "EXT-NG" : "EXT-GH";
          const toAdd: AccountingAccount[] = [];

          for (const tpl of templateAccounts) {
            if (existingCodes.has(tpl.code.toUpperCase())) continue;
            toAdd.push({
              ...structuredClone(tpl),
              id: `acc_${entityId}_${tpl.code.toLowerCase()}`,
              legalEntityId: entityId,
              externalAccountId: `${prefix}-${tpl.code}`,
              hasPostings: false,
            });
          }

          if (toAdd.length === 0) {
            return {
              ok: false,
              error: "All starter accounts already exist for this entity.",
            };
          }

          set((s) => ({
            accounts: [...s.accounts, ...toAdd],
            auditLogs: [
              pushAudit(
                entityId,
                "SEED_STARTER_COA",
                `Added ${toAdd.length} starter GL accounts (Banks, Payables, Tax, Clearing & Expenses).`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true, count: toAdd.length };
        },

        commitCsvAccounts: (entityId, accountsToCommit) => {
          const err = checkWritable(entityId);
          if (err) return { ok: false, error: err };

          set((s) => {
            const byId = new Map(s.accounts.map((a) => [a.id, a]));
            for (const acc of accountsToCommit) {
              byId.set(acc.id, acc);
            }
            return {
              accounts: [...byId.values()],
              auditLogs: [
                pushAudit(
                  entityId,
                  "CSV_IMPORT_COA",
                  `Atomically imported/updated ${accountsToCommit.length} GL account(s) via CSV.`
                ),
                ...s.auditLogs,
              ],
            };
          });
          return { ok: true };
        },

        deactivateAccountWithReplacement: (accountId, replacementAccountId) => {
          const target = get().accounts.find((a) => a.id === accountId);
          if (!target) return { ok: false, error: "Account not found." };
          const err = checkWritable(target.legalEntityId);
          if (err) return { ok: false, error: err };

          const impact = analyzeAccountDependencyImpact(accountId, get());
          if (impact?.blocked && !replacementAccountId) {
            return {
              ok: false,
              error:
                "Deactivation blocked: Active mappings or role bindings depend on this account. Select a replacement GL account first.",
            };
          }

          if (replacementAccountId) {
            const repl = get().accounts.find((a) => a.id === replacementAccountId);
            if (
              !repl ||
              repl.legalEntityId !== target.legalEntityId ||
              !repl.isActive ||
              !repl.isPostingAllowed
            ) {
              return {
                ok: false,
                error:
                  "Replacement account must be an active, postable GL account in the same legal entity.",
              };
            }
          }

          set((s) => ({
            accounts: s.accounts.map((a) =>
              a.id === accountId
                ? { ...a, isActive: false, isPostingAllowed: false }
                : a
            ),
            mappings: replacementAccountId
              ? s.mappings.map((m) =>
                  m.accountId === accountId
                    ? { ...m, accountId: replacementAccountId, version: m.version + 1 }
                    : m
                )
              : s.mappings,
            roleAssignments: replacementAccountId
              ? s.roleAssignments.map((r) =>
                  r.accountId === accountId
                    ? { ...r, accountId: replacementAccountId, version: r.version + 1 }
                    : r
                )
              : s.roleAssignments,
            auditLogs: [
              pushAudit(
                target.legalEntityId,
                "DEACTIVATE_GL_ACCOUNT",
                replacementAccountId
                  ? `Deactivated ${target.code} and re-pointed active dependencies to replacement account.`
                  : `Deactivated unused GL account ${target.code} — ${target.name}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        assignRoleAccount: (roleId, accountId) => {
          const role = get().roleAssignments.find((r) => r.id === roleId);
          if (!role) return { ok: false, error: "Role not found." };
          const err = checkWritable(role.legalEntityId);
          if (err) return { ok: false, error: err };

          const account = get().accounts.find((a) => a.id === accountId);
          const check = validateAccountForRole(account, role);
          if (!check.ok) return check;

          set((s) => ({
            roleAssignments: s.roleAssignments.map((r) =>
              r.id === roleId
                ? { ...r, accountId, version: r.version + 1 }
                : r
            ),
            auditLogs: [
              pushAudit(
                role.legalEntityId,
                "ASSIGN_ROLE_ACCOUNT",
                `Bound role ${role.roleCode} → ${account!.code} ${account!.name}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        bindInstrumentGl: (instrumentId, glAccountId) => {
          const inst = get().instruments.find((i) => i.id === instrumentId);
          if (!inst) return { ok: false, error: "Instrument not found." };
          const err = checkWritable(inst.legalEntityId);
          if (err) return { ok: false, error: err };

          const acc = get().accounts.find((a) => a.id === glAccountId);
          const settings = get().settingsByEntity[inst.legalEntityId];
          const check = validateInstrumentBinding(
            inst,
            acc,
            inst.legalEntityId,
            settings.functionalCurrency
          );
          if (!check.ok) return check;

          set((s) => ({
            instruments: s.instruments.map((i) =>
              i.id === instrumentId ? { ...i, glAccountId } : i
            ),
            auditLogs: [
              pushAudit(
                inst.legalEntityId,
                "BIND_INSTRUMENT_GL",
                `Bound ${inst.name} → ${acc!.code} ${acc!.name}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        bindTaxGl: (taxCodeId, glAccountId) => {
          const tax = get().taxCodes.find((t) => t.id === taxCodeId);
          if (!tax) return { ok: false, error: "Tax code not found." };
          const err = checkWritable(tax.legalEntityId);
          if (err) return { ok: false, error: err };

          const acc = get().accounts.find((a) => a.id === glAccountId);
          const check = validateTaxCodeBinding(
            tax,
            acc,
            tax.legalEntityId,
            SIMULATED_TODAY
          );
          if (!check.ok) return check;

          set((s) => ({
            taxCodes: s.taxCodes.map((t) =>
              t.id === taxCodeId ? { ...t, glAccountId } : t
            ),
            auditLogs: [
              pushAudit(
                tax.legalEntityId,
                "BIND_TAX_GL",
                `Bound tax code ${tax.code} → ${acc!.code} ${acc!.name}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        toggleEntityRule: (entityId, eventType, enabled) => {
          const err = checkWritable(entityId);
          if (err) return { ok: false, error: err };

          set((s) => {
            const exists = s.entityRules.find(
              (r) => r.legalEntityId === entityId && r.eventType === eventType
            );
            const nextRules = exists
              ? s.entityRules.map((r) =>
                  r.id === exists.id ? { ...r, enabled } : r
                )
              : [
                  ...s.entityRules,
                  {
                    id: `rule_${entityId}_${eventType}`,
                    legalEntityId: entityId,
                    eventType,
                    pinnedTemplateVersion: "v1.0",
                    enabled,
                    effectiveFrom: SIMULATED_TODAY,
                    versionStatus: "ACTIVE" as const,
                    approvedBy: getPersona().name,
                  },
                ];
            return {
              entityRules: nextRules,
              auditLogs: [
                pushAudit(
                  entityId,
                  enabled ? "ENABLE_EVENT_RULE" : "DISABLE_EVENT_RULE",
                  `${enabled ? "Enabled" : "Disabled"} platform rule template ${eventType} (v1.0).`
                ),
                ...s.auditLogs,
              ],
            };
          });
          return { ok: true };
        },

        submitNewMapping: (candidate) => {
          const err = checkWritable(candidate.legalEntityId);
          if (err) return { ok: false, error: err };

          const s = get();
          const check = validateNewMapping(
            candidate,
            s.mappings,
            s.accounts,
            s.periods
          );
          if (!check.ok) return check;

          const settings = s.settingsByEntity[candidate.legalEntityId];
          const persona = getPersona();
          const targetAcc = s.accounts.find((a) => a.id === candidate.accountId)!;

          if (settings.approvalMode === "MAKER_CHECKER") {
            const crId = `cr_${candidate.legalEntityId}_${Date.now().toString().slice(-4)}`;
            const pendingMappingId = `map_${candidate.legalEntityId}_pending_${Date.now()}`;
            const cr: ConfigChangeRequest = {
              id: crId,
              legalEntityId: candidate.legalEntityId,
              objectType: "ACCOUNT_MAPPING",
              title: `Map ${candidate.categoryId} (${candidate.sourceType}) → ${targetAcc.code} ${targetAcc.name}`,
              summary: `Effective from ${candidate.effectiveFrom}${candidate.effectiveTo ? ` to ${candidate.effectiveTo}` : ""}.`,
              beforeSnapshot: { TargetGL: "Unmapped / Prior Version" },
              afterSnapshot: {
                TargetGL: `${targetAcc.code} · ${targetAcc.name}`,
                EffectiveFrom: candidate.effectiveFrom,
              },
              effectiveFrom: candidate.effectiveFrom,
              status: "PENDING_APPROVAL",
              requestedByPersonaId: persona.id,
              requestedByName: persona.name,
              requestedAt: nowStamp(),
              payload: { ...candidate, mappingId: pendingMappingId },
            };

            const pendingMapping: AccountingMapping = {
              ...candidate,
              id: pendingMappingId,
              version: 1,
              versionStatus: "PENDING",
              changeRequestId: crId,
            };

            set((state) => ({
              mappings: [pendingMapping, ...state.mappings],
              changeRequests: [cr, ...state.changeRequests],
              auditLogs: [
                pushAudit(
                  candidate.legalEntityId,
                  "SUBMIT_MAPPING_CR",
                  `Submitted change request ${cr.id} for mapping → ${targetAcc.code}.`
                ),
                ...state.auditLogs,
              ],
            }));
            return { ok: true };
          }

          const isFuture = candidate.effectiveFrom > SIMULATED_TODAY;
          const newMapping: AccountingMapping = {
            ...candidate,
            id: `map_${candidate.legalEntityId}_${Date.now()}`,
            version: 1,
            versionStatus: isFuture ? "APPROVED_SCHEDULED" : "ACTIVE",
            approvedBy: persona.name,
            approvedAt: SIMULATED_TODAY,
          };

          set((state) => ({
            mappings: [newMapping, ...state.mappings],
            auditLogs: [
              pushAudit(
                candidate.legalEntityId,
                "CREATE_MAPPING_DIRECT",
                `Activated mapping → ${targetAcc.code} (status: ${newMapping.versionStatus}).`
              ),
              ...state.auditLogs,
            ],
          }));
          return { ok: true };
        },

        transitionPeriod: (
          periodId,
          targetStatus,
          reason,
          preCloseChecksPassed
        ) => {
          const period = get().periods.find((p) => p.id === periodId);
          if (!period) return { ok: false, error: "Period not found." };
          if (get().activeEntitySelection === "all") {
            return { ok: false, error: "Read-only in Multi-Entity view." };
          }

          const persona = getPersona();
          const settings = get().settingsByEntity[period.legalEntityId];
          const check = validatePeriodTransition(
            period,
            targetStatus,
            persona,
            settings,
            { reason, preCloseChecksPassed }
          );
          if (!check.ok) return check;

          set((s) => ({
            periods: s.periods.map((p) => {
              if (p.id !== periodId) return p;
              return {
                ...p,
                status: targetStatus,
                closedAt:
                  targetStatus === "CLOSED" ||
                  targetStatus === "PERMANENTLY_CLOSED"
                    ? nowStamp()
                    : p.closedAt,
                closedBy:
                  targetStatus === "CLOSED" ||
                  targetStatus === "PERMANENTLY_CLOSED"
                    ? persona.name
                    : p.closedBy,
                reopenedAt:
                  period.status === "CLOSED" && targetStatus === "OPEN"
                    ? nowStamp()
                    : p.reopenedAt,
                reopenedBy:
                  period.status === "CLOSED" && targetStatus === "OPEN"
                    ? persona.name
                    : p.reopenedBy,
                reopenReason:
                  period.status === "CLOSED" && targetStatus === "OPEN"
                    ? reason
                    : p.reopenReason,
              };
            }),
            auditLogs: [
              pushAudit(
                period.legalEntityId,
                `PERIOD_${targetStatus}`,
                `Transitioned ${period.name} from ${period.status} → ${targetStatus}.${reason ? ` Reason: ${reason}` : ""}`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        generateFiscalYear: (
          entityId,
          year,
          includePeriod13,
          startMonthOverride
        ) => {
          const err = checkWritable(entityId);
          if (err) return { ok: false, error: err };

          const existing = get().periods.filter(
            (p) => p.legalEntityId === entityId && p.fiscalYear === year
          );
          if (existing.length > 0) {
            return {
              ok: false,
              error: `Fiscal year ${year} already has configured periods for this entity.`,
            };
          }

          const settings = get().settingsByEntity[entityId];
          const startMonth =
            startMonthOverride ??
            settings.fiscalYearStartMonth ??
            (settings.fiscalCalendarType === "APR_MAR" ? 4 : 1);
          const calType =
            startMonth === 1
              ? "JAN_DEC"
              : startMonth === 4
              ? "APR_MAR"
              : "CUSTOM";

          const generated = buildFiscalYearPeriods(
            entityId,
            year,
            calType,
            includePeriod13,
            "FUTURE",
            startMonth
          );

          set((s) => ({
            settingsByEntity: {
              ...s.settingsByEntity,
              [entityId]: {
                ...s.settingsByEntity[entityId],
                fiscalCalendarType: calType,
                fiscalYearStartMonth: startMonth,
              },
            },
            periods: [...s.periods, ...generated],
            auditLogs: [
              pushAudit(
                entityId,
                "GENERATE_FISCAL_YEAR",
                `Generated contiguous FY ${year} (${generated[0].startDate} → ${generated[11].endDate}, ${generated.length} periods${includePeriod13 ? " incl. Period 13 Adjustment" : ""}).`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        approveChangeRequest: (requestId) => {
          const req = get().changeRequests.find((c) => c.id === requestId);
          if (!req) return { ok: false, error: "Change request not found." };
          const reviewer = getPersona();
          const check = validateChangeRequestApproval(req, reviewer);
          if (!check.ok) return check;

          set((s) => {
            let nextMappings = s.mappings;
            if (req.objectType === "ACCOUNT_MAPPING" && req.payload) {
              const p = req.payload as Omit<
                AccountingMapping,
                "id" | "version" | "versionStatus"
              > & { mappingId?: string };
              const isFuture = p.effectiveFrom > SIMULATED_TODAY;
              const targetStatus = isFuture ? "APPROVED_SCHEDULED" : "ACTIVE";
              const existingPending = s.mappings.find(
                (m) => m.id === p.mappingId || m.changeRequestId === req.id
              );
              if (existingPending) {
                nextMappings = s.mappings.map((m) =>
                  m.id === existingPending.id
                    ? {
                        ...m,
                        versionStatus: targetStatus,
                        approvedBy: reviewer.name,
                        approvedAt: SIMULATED_TODAY,
                      }
                    : m
                );
              } else {
                const created: AccountingMapping = {
                  ...p,
                  legalEntityId: req.legalEntityId,
                  id: `map_${req.legalEntityId}_${Date.now()}`,
                  version: 1,
                  versionStatus: targetStatus,
                  approvedBy: reviewer.name,
                  approvedAt: SIMULATED_TODAY,
                };
                nextMappings = [created, ...s.mappings];
              }
            }

            return {
              mappings: nextMappings,
              changeRequests: s.changeRequests.map((c) =>
                c.id === requestId
                  ? {
                      ...c,
                      status: "APPROVED",
                      reviewedByPersonaId: reviewer.id,
                      reviewedByName: reviewer.name,
                      reviewedAt: nowStamp(),
                    }
                  : c
              ),
              auditLogs: [
                pushAudit(
                  req.legalEntityId,
                  "APPROVE_CHANGE_REQUEST",
                  `Approved ${req.id} (${req.title}). Version status: ${req.effectiveFrom > SIMULATED_TODAY ? "APPROVED_SCHEDULED" : "ACTIVE"}.`
                ),
                ...s.auditLogs,
              ],
            };
          });
          return { ok: true };
        },

        rejectChangeRequest: (requestId, reason) => {
          const req = get().changeRequests.find((c) => c.id === requestId);
          if (!req) return { ok: false, error: "Change request not found." };
          if (!reason || reason.trim().length < 5) {
            return {
              ok: false,
              error: "Rejecting a change request requires a mandatory reason.",
            };
          }
          const reviewer = getPersona();
          const check = validateChangeRequestApproval(req, reviewer);
          if (!check.ok) return check;

          set((s) => ({
            mappings: s.mappings.filter(
              (m) =>
                !(m.changeRequestId === requestId && m.versionStatus === "PENDING")
            ),
            changeRequests: s.changeRequests.map((c) =>
              c.id === requestId
                ? {
                    ...c,
                    status: "REJECTED",
                    reviewedByPersonaId: reviewer.id,
                    reviewedByName: reviewer.name,
                    reviewedAt: nowStamp(),
                    rejectionReason: reason.trim(),
                  }
                : c
            ),
            auditLogs: [
              pushAudit(
                req.legalEntityId,
                "REJECT_CHANGE_REQUEST",
                `Rejected ${req.id}: ${reason.trim()}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        withdrawChangeRequest: (requestId) => {
          const req = get().changeRequests.find((c) => c.id === requestId);
          if (!req || req.status !== "PENDING_APPROVAL") {
            return {
              ok: false,
              error: "Only pending requests can be withdrawn.",
            };
          }
          if (req.requestedByPersonaId !== getPersona().id) {
            return {
              ok: false,
              error: "Only the original Maker can withdraw this request.",
            };
          }
          set((s) => ({
            mappings: s.mappings.filter(
              (m) =>
                !(m.changeRequestId === requestId && m.versionStatus === "PENDING")
            ),
            changeRequests: s.changeRequests.map((c) =>
              c.id === requestId ? { ...c, status: "WITHDRAWN" } : c
            ),
            auditLogs: [
              pushAudit(
                req.legalEntityId,
                "WITHDRAW_CHANGE_REQUEST",
                `Withdrew pending change request ${req.id}.`
              ),
              ...s.auditLogs,
            ],
          }));
          return { ok: true };
        },

        executeSimulation: (payload, recordIdempotencyKey) => {
          const s = get();
          const result = runAccountingSimulation(payload, {
            settings: s.settingsByEntity[payload.legalEntityId],
            accounts: s.accounts,
            roleAssignments: s.roleAssignments,
            instruments: s.instruments,
            taxCodes: s.taxCodes,
            entityRules: s.entityRules,
            mappings: s.mappings,
            periods: s.periods,
            processedIdempotencyKeys: s.processedIdempotencyKeys,
          });

          if (result.ok && recordIdempotencyKey) {
            set((state) => ({
              processedIdempotencyKeys: [
                ...state.processedIdempotencyKeys,
                result.idempotencyKey,
              ],
              auditLogs: [
                pushAudit(
                  payload.legalEntityId,
                  "SIMULATOR_RUN_OK",
                  `Simulated ${payload.eventType} (${result.idempotencyKey}) → accounting_date ${result.resolvedAccountingDate}. No journal persisted.`,
                  result.policyApplied
                ),
                ...state.auditLogs,
              ],
            }));
          }
          return result;
        },

        reevaluateException: (exceptionId) => {
          const exc = get().exceptions.find((e) => e.id === exceptionId);
          if (!exc) return null;
          const result = get().executeSimulation(exc.payload, false);
          if (result.ok) {
            set((s) => ({
              exceptions: s.exceptions.map((e) =>
                e.id === exceptionId
                  ? { ...e, status: "RESOLVED", resolvedAt: nowStamp() }
                  : e
              ),
              auditLogs: [
                pushAudit(
                  exc.legalEntityId,
                  "RESOLVE_DEMO_EXCEPTION",
                  `Re-evaluated demo exception ${exc.id} (${exc.categoryName}) — configuration now resolves cleanly.`
                ),
                ...s.auditLogs,
              ],
            }));
          }
          return result;
        },

        clearSimulatedIdempotencyKeys: () =>
          set({ processedIdempotencyKeys: [] }),

        clearToEmpty: () =>
          set({
            activeEntitySelection: "le_ng",
            activePersonaId: "usr_adaeze",
            activeTab: "overview",
            hasUnsavedDraft: false,
            isEmptyMode: true,
            settingsByEntity: {
              le_ng: {
                ...structuredClone(INITIAL_SETTINGS.le_ng),
                currencyLocked: false,
                configMilestone: "CONFIG_IN_PROGRESS",
                configApprovedBy: undefined,
                configApprovedAt: undefined,
              },
              le_gh: {
                ...structuredClone(INITIAL_SETTINGS.le_gh),
                currencyLocked: false,
                configMilestone: "CONFIG_IN_PROGRESS",
                configApprovedBy: undefined,
                configApprovedAt: undefined,
              },
            },
            accounts: [],
            roleAssignments: structuredClone(INITIAL_ROLE_ASSIGNMENTS).map(
              (r) => ({ ...r, accountId: undefined })
            ),
            instruments: structuredClone(INITIAL_INSTRUMENTS).map((i) => ({
              ...i,
              glAccountId: undefined,
            })),
            taxCodes: structuredClone(INITIAL_TAX_CODES).map((t) => ({
              ...t,
              glAccountId: undefined,
            })),
            entityRules: [],
            mappings: [],
            periods: [],
            changeRequests: [],
            exceptions: [],
            processedIdempotencyKeys: [],
            auditLogs: [],
          }),

        resetDemo: () => set(getInitialData()),
      };
    },
    {
      name: "villeto_accounting_phase1_demo_v3",
    }
  )
);
