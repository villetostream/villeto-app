import {
  DEMO_LEGAL_ENTITIES,
  PLATFORM_RULE_TEMPLATES,
  SHARED_BUSINESS_CATEGORIES,
  SIMULATED_TODAY,
} from "./seed-data";
import type {
  AccountingAccount,
  AccountingInstrument,
  AccountingMapping,
  AccountingPeriod,
  AccountingSettings,
  AccountingTaxCode,
  ClosedPeriodDatePolicy,
  ConfigChangeRequest,
  DemoAccountingException,
  DemoLegalEntityId,
  DemoPersona,
  DependencyImpactResult,
  EntityAccountingRule,
  EntityRoleAssignment,
  JournalPreviewLine,
  PeriodStatus,
  PreActivationCheckItem,
  ResolutionTraceStep,
  SimulationResult,
  SimulatorPayload,
} from "./types";

/** Local calendar date parsing — avoids UTC midnight off-by-one bugs */
export function parseLocalDate(isoDate?: string): Date | undefined {
  if (!isoDate) return undefined;
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function formatLocalDate(date?: Date): string {
  if (!date) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Exact integer minor-unit money conversion (2 decimal places max) */
export function toMinorUnits(
  amount: number,
  fieldName: string,
  options: { allowZero?: boolean } = {}
): { ok: true; minor: number } | { ok: false; error: string } {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return { ok: false, error: `${fieldName} must be a finite numeric amount.` };
  }
  if (options.allowZero ? amount < 0 : amount <= 0) {
    return {
      ok: false,
      error: `${fieldName} must be ${options.allowZero ? "zero or positive" : "strictly greater than zero"}.`,
    };
  }
  const scaled = amount * 100;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
    return {
      ok: false,
      error: `${fieldName} exceeds permitted 2-decimal currency precision.`,
    };
  }
  return { ok: true, minor: Math.round(scaled) };
}

export function fromMinorUnits(minor: number): number {
  return minor / 100;
}

/** Villeto Access Sequence Rank (1 = most specific, 4 = fallback) */
export function getMappingAccessRank(
  mapping: Pick<AccountingMapping, "departmentId" | "costCenterId">
): 1 | 2 | 3 | 4 {
  if (mapping.costCenterId && mapping.departmentId) return 1;
  if (mapping.costCenterId && !mapping.departmentId) return 2;
  if (!mapping.costCenterId && mapping.departmentId) return 3;
  return 4;
}

export function getMappingRankLabel(rank: 1 | 2 | 3 | 4): string {
  switch (rank) {
    case 1:
      return "Rank 1 · Cost Center + Department";
    case 2:
      return "Rank 2 · Cost Center";
    case 3:
      return "Rank 3 · Department";
    case 4:
      return "Rank 4 · Category Fallback";
  }
}

export function datesOverlap(
  aStart: string,
  aEnd: string | undefined,
  bStart: string,
  bEnd: string | undefined
): boolean {
  const endA = aEnd || "9999-12-31";
  const endB = bEnd || "9999-12-31";
  return aStart <= endB && bStart <= endA;
}

export function isEffectiveOn(
  date: string,
  effectiveFrom: string,
  effectiveTo?: string
): boolean {
  return date >= effectiveFrom && (!effectiveTo || date <= effectiveTo);
}

/** Validates whether an account may be targeted by an operational category mapping */
export function validateAccountForOperationalMapping(
  account: AccountingAccount | undefined,
  legalEntityId: DemoLegalEntityId
): { ok: boolean; error?: string } {
  if (!account) return { ok: false, error: "GL account not found." };
  if (account.legalEntityId !== legalEntityId) {
    return {
      ok: false,
      error: `Cross-entity violation: Account ${account.code} belongs to another legal entity.`,
    };
  }
  if (!account.isActive) {
    return {
      ok: false,
      error: `Account ${account.code} (${account.name}) is inactive.`,
    };
  }
  if (
    !account.isPostingAllowed ||
    account.postingOriginClass === "SUMMARY_HEADER"
  ) {
    return {
      ok: false,
      error: `Summary/header account ${account.code} does not permit direct posting.`,
    };
  }
  if (
    account.isControlAccount ||
    account.postingOriginClass === "CONTROL_AP" ||
    account.postingOriginClass === "CONTROL_EMP_AP" ||
    account.postingOriginClass === "CONTROL_CLEARING"
  ) {
    return {
      ok: false,
      error: `Control account ${account.code} (${account.name}) is protected and cannot be assigned to operational category mappings.`,
    };
  }
  if (account.postingOriginClass === "INSTRUMENT") {
    return {
      ok: false,
      error: `Bank/Wallet account ${account.code} must be assigned via Instrument GL Bindings, not operational mappings.`,
    };
  }
  if (account.postingOriginClass === "TAX") {
    return {
      ok: false,
      error: `Tax account ${account.code} (${account.name}) must be assigned via Tax Code Bindings, not operational category mappings.`,
    };
  }
  if (account.accountType !== "EXPENSE" && account.accountType !== "ASSET") {
    return {
      ok: false,
      error: `Operational category mappings require an EXPENSE or ASSET account; ${account.code} is ${account.accountType}.`,
    };
  }
  return { ok: true };
}

/** Validates an account assignment against a role's permitted account types AND posting-origin classes */
export function validateAccountForRole(
  account: AccountingAccount | undefined,
  role: EntityRoleAssignment
): { ok: boolean; error?: string } {
  if (!account) return { ok: false, error: "Account not found." };
  if (account.legalEntityId !== role.legalEntityId) {
    return {
      ok: false,
      error: `Cross-entity violation: Account ${account.code} does not belong to this entity.`,
    };
  }
  if (!account.isActive || !account.isPostingAllowed) {
    return {
      ok: false,
      error: `Account ${account.code} must be active and postable.`,
    };
  }
  if (!role.allowedAccountTypes.includes(account.accountType)) {
    return {
      ok: false,
      error: `Invalid account type: ${role.label} requires ${role.allowedAccountTypes.join(" or ")}, but ${account.code} is ${account.accountType}.`,
    };
  }
  if (!role.allowedPostingOriginClasses.includes(account.postingOriginClass)) {
    return {
      ok: false,
      error: `Invalid posting classification: ${role.label} requires ${role.allowedPostingOriginClasses.join(" or ")}, but ${account.code} is ${account.postingOriginClass}.`,
    };
  }
  return { ok: true };
}

/** Validates an instrument-to-GL binding */
export function validateInstrumentBinding(
  instrument: AccountingInstrument | undefined,
  account: AccountingAccount | undefined,
  entityId: DemoLegalEntityId,
  functionalCurrency: "NGN" | "GHS"
): { ok: boolean; error?: string } {
  if (!instrument) return { ok: false, error: "Funding instrument not found." };
  if (instrument.legalEntityId !== entityId) {
    return {
      ok: false,
      error: `Cross-entity violation: Instrument ${instrument.name} belongs to another entity.`,
    };
  }
  if (!instrument.isActive) {
    return {
      ok: false,
      error: `Instrument ${instrument.name} is inactive.`,
    };
  }
  if (instrument.currency !== functionalCurrency) {
    return {
      ok: false,
      error: `Currency mismatch: Instrument ${instrument.name} (${instrument.currency}) does not match entity currency ${functionalCurrency}.`,
    };
  }
  if (!account) {
    return {
      ok: false,
      error: `Instrument ${instrument.name} has no assigned GL account.`,
    };
  }
  if (account.legalEntityId !== entityId) {
    return {
      ok: false,
      error: `Cross-entity violation: Instrument GL ${account.code} belongs to another entity.`,
    };
  }
  if (!account.isActive || !account.isPostingAllowed) {
    return {
      ok: false,
      error: `Instrument GL ${account.code} must be active and postable.`,
    };
  }
  if (account.accountType !== "ASSET") {
    return {
      ok: false,
      error: `Invalid instrument GL type: ${instrument.name} requires an ASSET GL account, but ${account.code} is ${account.accountType}.`,
    };
  }
  if (account.postingOriginClass !== "INSTRUMENT") {
    return {
      ok: false,
      error: `Account ${account.code} is classified as ${account.postingOriginClass}, not INSTRUMENT.`,
    };
  }
  return { ok: true };
}

/** Validates a tax code binding */
export function validateTaxCodeBinding(
  taxCode: AccountingTaxCode | undefined,
  account: AccountingAccount | undefined,
  entityId: DemoLegalEntityId,
  asOfDate: string
): { ok: boolean; error?: string } {
  if (!taxCode) return { ok: false, error: "Tax code not found." };
  if (taxCode.legalEntityId !== entityId) {
    return {
      ok: false,
      error: `Cross-entity violation: Tax code ${taxCode.code} belongs to another entity.`,
    };
  }
  if (!taxCode.isActive) {
    return { ok: false, error: `Tax code ${taxCode.code} is inactive.` };
  }
  if (!isEffectiveOn(asOfDate, taxCode.effectiveFrom, taxCode.effectiveTo)) {
    return {
      ok: false,
      error: `Tax code ${taxCode.code} is not effective on ${asOfDate}.`,
    };
  }
  if (!account) {
    return {
      ok: false,
      error: `Tax code ${taxCode.code} has no assigned GL account.`,
    };
  }
  if (account.legalEntityId !== entityId) {
    return {
      ok: false,
      error: `Cross-entity violation: Tax GL ${account.code} belongs to another entity.`,
    };
  }
  if (!account.isActive || !account.isPostingAllowed) {
    return {
      ok: false,
      error: `Tax GL ${account.code} must be active and postable.`,
    };
  }
  if (!taxCode.allowedAccountTypes.includes(account.accountType)) {
    return {
      ok: false,
      error: `Invalid tax GL type: ${taxCode.code} requires ${taxCode.allowedAccountTypes.join("/")}, but ${account.code} is ${account.accountType}.`,
    };
  }
  if (account.postingOriginClass !== "TAX") {
    return {
      ok: false,
      error: `Tax GL ${account.code} must have posting classification TAX.`,
    };
  }
  return { ok: true };
}

/** Compile-time overlap & retroactive-dating check for mappings (includes PENDING change requests!) */
export function validateNewMapping(
  candidate: Omit<AccountingMapping, "id" | "version" | "versionStatus">,
  existingMappings: AccountingMapping[],
  accounts: AccountingAccount[],
  periods: AccountingPeriod[]
): { ok: boolean; error?: string } {
  const acc = accounts.find((a) => a.id === candidate.accountId);
  const accCheck = validateAccountForOperationalMapping(
    acc,
    candidate.legalEntityId
  );
  if (!accCheck.ok) return accCheck;

  if (candidate.effectiveTo && candidate.effectiveTo < candidate.effectiveFrom) {
    return {
      ok: false,
      error: "Effective-to date cannot be earlier than effective-from date.",
    };
  }

  const effectivePeriod = periods.find(
    (p) =>
      p.legalEntityId === candidate.legalEntityId &&
      p.periodType === "REGULAR" &&
      candidate.effectiveFrom >= p.startDate &&
      candidate.effectiveFrom <= p.endDate
  );
  if (
    effectivePeriod &&
    (effectivePeriod.status === "CLOSED" ||
      effectivePeriod.status === "PERMANENTLY_CLOSED")
  ) {
    return {
      ok: false,
      error: `Retroactive policy block: Cannot backdate mapping effective date into closed period ${effectivePeriod.name}.`,
    };
  }

  const conflict = existingMappings.find(
    (m) =>
      m.legalEntityId === candidate.legalEntityId &&
      m.sourceType === candidate.sourceType &&
      m.categoryId === candidate.categoryId &&
      (m.departmentId || "") === (candidate.departmentId || "") &&
      (m.costCenterId || "") === (candidate.costCenterId || "") &&
      (m.versionStatus === "ACTIVE" ||
        m.versionStatus === "APPROVED_SCHEDULED" ||
        m.versionStatus === "PENDING") &&
      datesOverlap(
        candidate.effectiveFrom,
        candidate.effectiveTo,
        m.effectiveFrom,
        m.effectiveTo
      )
  );
  if (conflict) {
    return {
      ok: false,
      error: `Conflicting ${conflict.versionStatus} mapping exists for same key (v${conflict.version}, effective ${conflict.effectiveFrom}).`,
    };
  }

  return { ok: true };
}

/** Genuine Blocking Dependency Impact Analyzer (Zero fabricated counts) */
export function analyzeAccountDependencyImpact(
  accountId: string,
  state: {
    accounts: AccountingAccount[];
    mappings: AccountingMapping[];
    roleAssignments: EntityRoleAssignment[];
    instruments: AccountingInstrument[];
    taxCodes: AccountingTaxCode[];
    changeRequests?: ConfigChangeRequest[];
    exceptions: DemoAccountingException[];
  }
): DependencyImpactResult | null {
  const account = state.accounts.find((a) => a.id === accountId);
  if (!account) return null;

  const activeMappings = state.mappings.filter(
    (m) => m.accountId === accountId && m.versionStatus === "ACTIVE"
  );
  const scheduledMappings = state.mappings.filter(
    (m) => m.accountId === accountId && m.versionStatus === "APPROVED_SCHEDULED"
  );
  const pendingChangeRequests = (state.changeRequests || []).filter(
    (cr) =>
      cr.status === "PENDING_APPROVAL" &&
      cr.legalEntityId === account.legalEntityId &&
      JSON.stringify(cr.payload || {}).includes(accountId)
  );
  const roleAssignments = state.roleAssignments.filter(
    (r) => r.accountId === accountId
  );
  const instrumentBindings = state.instruments.filter(
    (i) => i.glAccountId === accountId
  );
  const taxBindings = state.taxCodes.filter((t) => t.glAccountId === accountId);
  const referencedExceptions = state.exceptions.filter(
    (e) =>
      e.legalEntityId === account.legalEntityId &&
      e.status === "OPEN" &&
      e.referencedAccountId === accountId
  );

  const blocked =
    activeMappings.length > 0 ||
    scheduledMappings.length > 0 ||
    pendingChangeRequests.length > 0 ||
    roleAssignments.length > 0 ||
    instrumentBindings.length > 0 ||
    taxBindings.length > 0;

  return {
    accountId: account.id,
    accountCode: account.code,
    accountName: account.name,
    blocked,
    hasPostings: account.hasPostings,
    activeMappings,
    scheduledMappings,
    pendingChangeRequests,
    roleAssignments,
    instrumentBindings,
    taxBindings,
    referencedExceptions,
  };
}

/** Granular Period Transition Validator (Enforces early-open setting, 20-char reopen reason, pre-close gate) */
export function validatePeriodTransition(
  period: AccountingPeriod,
  targetStatus: PeriodStatus,
  persona: DemoPersona,
  settings: AccountingSettings,
  options?: { reason?: string; preCloseChecksPassed?: boolean }
): { ok: boolean; error?: string } {
  if (period.status === "PERMANENTLY_CLOSED") {
    return {
      ok: false,
      error:
        "Permanently closed periods are post-audit locked and cannot be reopened.",
    };
  }

  if (period.status === "CLOSED" && targetStatus === "OPEN") {
    if (!persona.permissions.canReopenPeriod) {
      return {
        ok: false,
        error: "Only the Finance Controller can reopen a closed accounting period.",
      };
    }
    if (!options?.reason || options.reason.trim().length < 20) {
      return {
        ok: false,
        error:
          "Reopening a closed period requires a mandatory audit justification (minimum 20 characters).",
      };
    }
    return { ok: true };
  }

  if (targetStatus === "PERMANENTLY_CLOSED") {
    if (period.status !== "CLOSED") {
      return {
        ok: false,
        error: "A period must be CLOSED before it can be permanently closed.",
      };
    }
    if (!persona.permissions.canPermanentlyClosePeriod) {
      return {
        ok: false,
        error: "Only the Finance Controller can permanently close a period.",
      };
    }
    return { ok: true };
  }

  if (targetStatus === "CLOSED" || targetStatus === "CLOSE_PENDING") {
    if (
      period.status !== "OPEN" &&
      period.status !== "ON_HOLD" &&
      period.status !== "CLOSE_PENDING"
    ) {
      return {
        ok: false,
        error: `Cannot transition period from ${period.status} to ${targetStatus}.`,
      };
    }
    if (!persona.permissions.canClosePeriod) {
      return {
        ok: false,
        error: "Only the Finance Controller can close an accounting period.",
      };
    }
    if (targetStatus === "CLOSED" && options?.preCloseChecksPassed === false) {
      return {
        ok: false,
        error:
          "Pre-close readiness checks failed. Resolve blocking close exceptions before closing this period.",
      };
    }
    return { ok: true };
  }

  if (targetStatus === "ON_HOLD") {
    if (period.status !== "OPEN") {
      return { ok: false, error: "Only an OPEN period can be placed On Hold." };
    }
    if (!persona.permissions.canHoldPeriod) {
      return {
        ok: false,
        error: "Insufficient permissions to place a period On Hold.",
      };
    }
    return { ok: true };
  }

  if (targetStatus === "OPEN") {
    if (period.status === "ON_HOLD") {
      if (!persona.permissions.canResumePeriod) {
        return {
          ok: false,
          error: "Insufficient permissions to resume an On Hold period.",
        };
      }
      return { ok: true };
    }
    if (period.status === "FUTURE") {
      if (!persona.permissions.canOpenPeriod) {
        return {
          ok: false,
          error: "Insufficient permissions to open a future period.",
        };
      }
      if (
        period.startDate > SIMULATED_TODAY &&
        !settings.allowFuturePeriodEarlyOpen
      ) {
        return {
          ok: false,
          error: `Early opening of future period ${period.name} is disabled in Entity Settings (allowFuturePeriodEarlyOpen = false).`,
        };
      }
      return { ok: true };
    }
    return {
      ok: false,
      error: `Invalid transition from ${period.status} to OPEN.`,
    };
  }

  return { ok: false, error: `Unsupported transition to ${targetStatus}.` };
}

/** Complete Fiscal-Year Boundary & Contiguity Validator (P0.1 Fix — supports JAN_DEC & APR_MAR) */
export function validatePeriodContiguity(
  periods: AccountingPeriod[],
  settings: AccountingSettings
): { ok: boolean; issues: string[] } {
  const entityPeriods = periods.filter(
    (p) => p.legalEntityId === settings.legalEntityId
  );
  const regular = entityPeriods.filter((p) => p.periodType === "REGULAR");
  const adjustments = entityPeriods.filter((p) => p.periodType === "ADJUSTMENT");
  const issues: string[] = [];

  if (regular.length === 0) {
    return {
      ok: false,
      issues: ["No regular fiscal periods configured for this legal entity."],
    };
  }

  // Group regular periods by fiscalYear and verify full 12-month fiscal boundaries
  const years = [...new Set(regular.map((p) => p.fiscalYear))].sort(
    (a, b) => a - b
  );

  for (const fy of years) {
    const fyPeriods = regular
      .filter((p) => p.fiscalYear === fy)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const expectedStart =
      settings.fiscalCalendarType === "APR_MAR" ? `${fy}-04-01` : `${fy}-01-01`;
    const expectedEnd =
      settings.fiscalCalendarType === "APR_MAR"
        ? `${fy + 1}-03-31`
        : `${fy}-12-31`;

    if (fyPeriods.length !== 12) {
      issues.push(
        `FY ${fy} is incomplete: expected 12 regular periods (${expectedStart} → ${expectedEnd}), found ${fyPeriods.length}.`
      );
    }

    if (fyPeriods[0].startDate !== expectedStart) {
      issues.push(
        `FY ${fy} starts on ${fyPeriods[0].startDate}, expected fiscal boundary ${expectedStart}.`
      );
    }

    const last = fyPeriods[fyPeriods.length - 1];
    if (last.endDate !== expectedEnd) {
      issues.push(
        `FY ${fy} ends on ${last.endDate}, expected fiscal boundary ${expectedEnd}.`
      );
    }

    for (let i = 0; i < fyPeriods.length; i++) {
      if (fyPeriods[i].periodNumber !== i + 1) {
        issues.push(
          `FY ${fy} period numbering mismatch on ${fyPeriods[i].name} (number ${fyPeriods[i].periodNumber}, expected ${i + 1}).`
        );
      }
      if (i > 0) {
        const prev = fyPeriods[i - 1];
        const curr = fyPeriods[i];
        if (curr.startDate <= prev.endDate) {
          issues.push(`Overlap between ${prev.name} and ${curr.name}.`);
        } else {
          const prevEnd = parseLocalDate(prev.endDate)!;
          const expectedNext = formatLocalDate(
            new Date(
              prevEnd.getFullYear(),
              prevEnd.getMonth(),
              prevEnd.getDate() + 1
            )
          );
          if (curr.startDate !== expectedNext) {
            issues.push(
              `Calendar gap between ${prev.name} (${prev.endDate}) and ${curr.name} (${curr.startDate}).`
            );
          }
        }
      }
    }

    // Validate Period 13 adjustment periods for this FY
    const fyAdj = adjustments.filter((a) => a.fiscalYear === fy);
    for (const adj of fyAdj) {
      if (adj.startDate !== expectedEnd || adj.endDate !== expectedEnd) {
        issues.push(
          `Adjustment period ${adj.name} must anchor to FY ${fy} end date ${expectedEnd}.`
        );
      }
    }
  }

  const openForToday = regular.find(
    (p) =>
      p.status === "OPEN" &&
      SIMULATED_TODAY >= p.startDate &&
      SIMULATED_TODAY <= p.endDate
  );
  if (!openForToday) {
    issues.push(
      `No OPEN regular fiscal period covers simulated date ${SIMULATED_TODAY}.`
    );
  }

  return { ok: issues.length === 0, issues };
}

/** Strengthened Pre-Activation Configuration Validation Summary */
export function runPreActivationValidation(
  legalEntityId: DemoLegalEntityId,
  state: {
    settings: AccountingSettings;
    accounts: AccountingAccount[];
    roleAssignments: EntityRoleAssignment[];
    instruments: AccountingInstrument[];
    taxCodes: AccountingTaxCode[];
    entityRules: EntityAccountingRule[];
    mappings: AccountingMapping[];
    periods: AccountingPeriod[];
  }
): PreActivationCheckItem[] {
  const entityAccounts = state.accounts.filter(
    (a) => a.legalEntityId === legalEntityId
  );
  const entityRoles = state.roleAssignments.filter(
    (r) => r.legalEntityId === legalEntityId
  );
  const entityRules = state.entityRules.filter(
    (r) =>
      r.legalEntityId === legalEntityId &&
      r.enabled &&
      (r.versionStatus === "ACTIVE" || r.versionStatus === "APPROVED_SCHEDULED") &&
      isEffectiveOn(SIMULATED_TODAY, r.effectiveFrom, r.effectiveTo)
  );
  const entityMappings = state.mappings.filter(
    (m) =>
      m.legalEntityId === legalEntityId &&
      (m.versionStatus === "ACTIVE" || m.versionStatus === "APPROVED_SCHEDULED")
  );
  const entityInstruments = state.instruments.filter(
    (i) => i.legalEntityId === legalEntityId && i.isActive
  );
  const entityTaxCodes = state.taxCodes.filter(
    (t) =>
      t.legalEntityId === legalEntityId &&
      t.isActive &&
      isEffectiveOn(SIMULATED_TODAY, t.effectiveFrom, t.effectiveTo)
  );
  const checks: PreActivationCheckItem[] = [];

  // 1. Required Account Roles (with effective dating & posting-origin check)
  const requiredRoleCodes = new Set(
    entityRules.flatMap((er) => {
      const tpl = PLATFORM_RULE_TEMPLATES.find(
        (t) =>
          t.eventType === er.eventType && t.version === er.pinnedTemplateVersion
      );
      return tpl?.requiredRoles || [];
    })
  );
  const invalidOrMissingRoles = [...requiredRoleCodes].filter((code) => {
    const role = entityRoles.find(
      (r) =>
        r.roleCode === code &&
        isEffectiveOn(SIMULATED_TODAY, r.effectiveFrom, r.effectiveTo)
    );
    if (!role || !role.accountId) return true;
    const acc = entityAccounts.find((a) => a.id === role.accountId);
    return !validateAccountForRole(acc, role).ok;
  });
  checks.push({
    id: "chk_roles",
    title: "Required Account Roles & Effective Bindings",
    severity: invalidOrMissingRoles.length > 0 ? "BLOCKER" : "PASS",
    detail:
      invalidOrMissingRoles.length > 0
        ? `Missing, expired, or invalid GL bindings for: ${invalidOrMissingRoles.join(", ")}.`
        : `All ${requiredRoleCodes.size} required template roles have valid effective GL bindings.`,
    targetTab: "rules",
  });

  // 2. Instrument & Tax Binding Completeness
  const needsInstruments = entityRules.some((er) => {
    const tpl = PLATFORM_RULE_TEMPLATES.find(
      (t) =>
        t.eventType === er.eventType && t.version === er.pinnedTemplateVersion
    );
    return Boolean(tpl?.requiresInstrumentBinding);
  });
  const badInstruments = entityInstruments.filter((inst) => {
    const acc = entityAccounts.find((a) => a.id === inst.glAccountId);
    return !validateInstrumentBinding(
      inst,
      acc,
      legalEntityId,
      state.settings.functionalCurrency
    ).ok;
  });
  const badTaxes = entityTaxCodes.filter((tax) => {
    const acc = entityAccounts.find((a) => a.id === tax.glAccountId);
    return !validateTaxCodeBinding(tax, acc, legalEntityId, SIMULATED_TODAY).ok;
  });
  const missingInstBlocker =
    (needsInstruments && entityInstruments.length === 0) ||
    badInstruments.length > 0 ||
    badTaxes.length > 0;
  checks.push({
    id: "chk_inst_tax",
    title: "Bank, Wallet & Tax GL Bindings",
    severity: missingInstBlocker ? "BLOCKER" : "PASS",
    detail: missingInstBlocker
      ? `${badInstruments.length} invalid instrument binding(s), ${badTaxes.length} invalid tax binding(s)${needsInstruments && entityInstruments.length === 0 ? ", no active funding instruments" : ""}.`
      : `Verified ${entityInstruments.length} active funding instrument(s) and ${entityTaxCodes.length} active tax code binding(s).`,
    targetTab: "rules",
  });

  // 3. Template Version Compatibility
  const badTemplates = entityRules.filter((er) => {
    const tpl = PLATFORM_RULE_TEMPLATES.find(
      (t) =>
        t.eventType === er.eventType &&
        t.version === er.pinnedTemplateVersion &&
        t.supportedInPhase1
    );
    return !tpl;
  });
  checks.push({
    id: "chk_rule_versions",
    title: "Pinned Rule Template Version Compatibility",
    severity: badTemplates.length > 0 ? "BLOCKER" : "PASS",
    detail:
      badTemplates.length > 0
        ? `${badTemplates.length} entity rule(s) pin an unsupported or missing platform template version.`
        : `All ${entityRules.length} active entity rules pin supported Phase 1 template versions.`,
    targetTab: "rules",
  });

  // 4. Mapping Target Account Eligibility
  const invalidMappings = entityMappings.filter((m) => {
    const acc = entityAccounts.find((a) => a.id === m.accountId);
    return !validateAccountForOperationalMapping(acc, legalEntityId).ok;
  });
  checks.push({
    id: "chk_inactive_map",
    title: "Mapping Target Account Eligibility",
    severity: invalidMappings.length > 0 ? "BLOCKER" : "PASS",
    detail:
      invalidMappings.length > 0
        ? `${invalidMappings.length} mapping(s) target inactive, summary, tax, or control accounts.`
        : "All active mappings target eligible postable operational GL accounts.",
    targetTab: "mappings",
  });

  // 5. Operational Category Coverage (Exact sourceType + active on SIMULATED_TODAY)
  const unmappedCategories = SHARED_BUSINESS_CATEGORIES.filter(
    (cat) =>
      !entityMappings.some(
        (m) =>
          m.categoryId === cat.id &&
          m.sourceType === cat.requiredSourceType &&
          m.versionStatus === "ACTIVE" &&
          isEffectiveOn(SIMULATED_TODAY, m.effectiveFrom, m.effectiveTo)
      )
  );
  checks.push({
    id: "chk_unmapped_cats",
    title: "Operational Category Coverage (Matched Source Type)",
    severity: unmappedCategories.length > 0 ? "BLOCKER" : "PASS",
    detail:
      unmappedCategories.length > 0
        ? `${unmappedCategories.length} shared category missing active mapping for its source type: ${unmappedCategories.map((c) => c.name).join(", ")}.`
        : "All shared Expense & Procurement categories have active source-matched GL mappings.",
    targetTab: "mappings",
  });

  // 6. Effective-Date Overlap Guard
  let overlapCount = 0;
  for (let i = 0; i < entityMappings.length; i++) {
    for (let j = i + 1; j < entityMappings.length; j++) {
      const a = entityMappings[i];
      const b = entityMappings[j];
      if (
        a.sourceType === b.sourceType &&
        a.categoryId === b.categoryId &&
        (a.departmentId || "") === (b.departmentId || "") &&
        (a.costCenterId || "") === (b.costCenterId || "") &&
        datesOverlap(a.effectiveFrom, a.effectiveTo, b.effectiveFrom, b.effectiveTo)
      ) {
        overlapCount++;
      }
    }
  }
  checks.push({
    id: "chk_overlaps",
    title: "Effective-Date Overlap Guard",
    severity: overlapCount > 0 ? "BLOCKER" : "PASS",
    detail:
      overlapCount > 0
        ? `${overlapCount} overlapping mapping range(s) detected.`
        : "Zero overlapping effective-date ranges across active/scheduled mappings.",
    targetTab: "mappings",
  });

  // 7. Complete Contiguous Fiscal Calendar & Open Period
  const periodCheck = validatePeriodContiguity(state.periods, state.settings);
  checks.push({
    id: "chk_periods",
    title: "Complete Fiscal Calendar & Open Period",
    severity: periodCheck.ok ? "PASS" : "BLOCKER",
    detail: periodCheck.ok
      ? `Complete contiguous ${state.settings.fiscalCalendarType} fiscal calendar verified; open period covers ${SIMULATED_TODAY}.`
      : periodCheck.issues.join(" "),
    targetTab: "periods",
  });

  // 8. Dimension Structure Compatibility
  const badDimAccounts = entityMappings.filter((m) => {
    const acc = entityAccounts.find((a) => a.id === m.accountId);
    if (!acc) return false;
    if (
      acc.requiredDimensions.costCenter &&
      !state.settings.supportedDimensions.costCenter
    ) {
      return true;
    }
    if (
      acc.requiredDimensions.department &&
      !state.settings.supportedDimensions.department
    ) {
      return true;
    }
    return false;
  });
  checks.push({
    id: "chk_dims",
    title: "Dimension Structure Compatibility",
    severity: badDimAccounts.length > 0 ? "BLOCKER" : "PASS",
    detail:
      badDimAccounts.length > 0
        ? `${badDimAccounts.length} mapped account(s) require a dimension disabled in Entity Settings.`
        : "All mapped account dimension rules align with entity dimension settings.",
    targetTab: "settings",
  });

  // 9. Conditional External ERP Reference & Connector Profile Check
  const missingExternalIds = entityAccounts.filter(
    (a) => a.isActive && a.isPostingAllowed && !a.externalAccountId?.trim()
  );
  if (state.settings.ledgerAuthorityMode === "SUBLEDGER_EXPORT") {
    const missingConnector = !state.settings.externalConnectorId?.trim();
    checks.push({
      id: "chk_ext_ids",
      title: "External ERP References & Connector Profile (Subledger Mode)",
      severity:
        missingExternalIds.length > 0 || missingConnector ? "BLOCKER" : "PASS",
      detail:
        missingConnector
          ? "Subledger Export mode requires an external connector/target profile identifier."
          : missingExternalIds.length > 0
          ? `${missingExternalIds.length} active postable account(s) missing external_account_id.`
          : `Connector profile '${state.settings.externalConnectorId}' and all external ERP account IDs verified.`,
      targetTab: missingConnector ? "settings" : "coa",
    });
  } else {
    checks.push({
      id: "chk_ext_ids",
      title: "External ERP References (Standalone GL Mode)",
      severity: "PASS",
      detail:
        "Standalone GL mode active — external_account_id is optional and does not block validation.",
      targetTab: "coa",
    });
  }

  return checks;
}

/** Hardened Atomic CSV Import Validator (Deterministic IDs, Normalized Codes, Type-Mismatch Block) */
export interface CsvImportRowInput {
  rowNumber: number;
  code: string;
  name: string;
  accountType: string;
  externalAccountId?: string;
}

export interface CsvImportValidationResult {
  valid: boolean;
  rows: Array<
    CsvImportRowInput & {
      status: "VALID" | "SKIPPED" | "UPDATED" | "ERROR";
      message: string;
    }
  >;
  committableAccounts: AccountingAccount[];
}

export function validateCsvAccountImport(
  rows: CsvImportRowInput[],
  legalEntityId: DemoLegalEntityId,
  existingAccounts: AccountingAccount[],
  settings: AccountingSettings,
  duplicatePolicy: "REJECT" | "SKIP" | "UPDATE_METADATA"
): CsvImportValidationResult {
  const validTypes = new Set([
    "ASSET",
    "LIABILITY",
    "EQUITY",
    "REVENUE",
    "EXPENSE",
  ]);
  const seenCodesInFile = new Set<string>();
  const seenExtIdsInFile = new Set<string>();
  const entityAccounts = existingAccounts.filter(
    (a) => a.legalEntityId === legalEntityId
  );

  const evaluated: CsvImportValidationResult["rows"] = [];
  const committable: AccountingAccount[] = [];
  let hasErrors = false;

  for (const row of rows) {
    const normalizedCode = row.code.trim().toUpperCase();
    const name = row.name.trim();
    const accType = row.accountType.trim().toUpperCase();
    const extId = row.externalAccountId?.trim() || "";

    if (!normalizedCode || !name) {
      hasErrors = true;
      evaluated.push({
        ...row,
        status: "ERROR",
        message: "Account code and name are required.",
      });
      continue;
    }

    if (seenCodesInFile.has(normalizedCode)) {
      hasErrors = true;
      evaluated.push({
        ...row,
        status: "ERROR",
        message: `Duplicate account code '${normalizedCode}' inside uploaded CSV file.`,
      });
      continue;
    }
    seenCodesInFile.add(normalizedCode);

    if (!validTypes.has(accType)) {
      hasErrors = true;
      evaluated.push({
        ...row,
        status: "ERROR",
        message: `Invalid account_type '${row.accountType}'. Must be ASSET, LIABILITY, EQUITY, REVENUE, or EXPENSE.`,
      });
      continue;
    }

    if (settings.ledgerAuthorityMode === "SUBLEDGER_EXPORT" && !extId) {
      hasErrors = true;
      evaluated.push({
        ...row,
        status: "ERROR",
        message: "external_account_id is required in Subledger Export mode.",
      });
      continue;
    }

    if (extId) {
      if (seenExtIdsInFile.has(extId)) {
        hasErrors = true;
        evaluated.push({
          ...row,
          status: "ERROR",
          message: `Duplicate external_account_id '${extId}' inside uploaded CSV file.`,
        });
        continue;
      }
      seenExtIdsInFile.add(extId);
    }

    const existingInEntity = entityAccounts.find(
      (a) => a.code.trim().toUpperCase() === normalizedCode
    );

    if (
      extId &&
      entityAccounts.some(
        (a) =>
          a.externalAccountId === extId && a.id !== existingInEntity?.id
      )
    ) {
      hasErrors = true;
      evaluated.push({
        ...row,
        status: "ERROR",
        message: `external_account_id '${extId}' is already assigned to another account in this entity.`,
      });
      continue;
    }

    if (existingInEntity) {
      if (duplicatePolicy === "REJECT") {
        hasErrors = true;
        evaluated.push({
          ...row,
          status: "ERROR",
          message: `Account code '${normalizedCode}' already exists in this legal entity.`,
        });
        continue;
      }
      if (duplicatePolicy === "SKIP") {
        evaluated.push({
          ...row,
          status: "SKIPPED",
          message: `Skipped existing account '${normalizedCode}' per duplicate policy.`,
        });
        continue;
      }
      // UPDATE_METADATA: Always reject account_type mismatches (never silently ignore!)
      if (existingInEntity.accountType !== accType) {
        hasErrors = true;
        evaluated.push({
          ...row,
          status: "ERROR",
          message: `Account type mismatch on '${normalizedCode}' (existing ${existingInEntity.accountType} vs CSV ${accType}). Metadata updates cannot reclassify account types.`,
        });
        continue;
      }
      evaluated.push({
        ...row,
        status: "UPDATED",
        message: `Updates name/external_account_id metadata for '${normalizedCode}'.`,
      });
      committable.push({
        ...existingInEntity,
        name,
        externalAccountId: extId || existingInEntity.externalAccountId,
      });
      continue;
    }

    // Code existing in ANOTHER legal entity is explicitly ALLOWED (entity-scoped COA)
    const typed = accType as AccountingAccount["accountType"];
    evaluated.push({
      ...row,
      status: "VALID",
      message: "Ready to import (ordinary postable operational account).",
    });
    committable.push({
      id: `acc_${legalEntityId}_${normalizedCode.toLowerCase()}`,
      legalEntityId,
      code: normalizedCode,
      name,
      description: `Imported via CSV (${SIMULATED_TODAY})`,
      accountType: typed,
      normalBalance:
        typed === "ASSET" || typed === "EXPENSE" ? "DEBIT" : "CREDIT",
      postingOriginClass: "OPERATIONAL",
      externalAccountId: extId || undefined,
      isActive: true,
      isPostingAllowed: true,
      isControlAccount: false,
      hasPostings: false,
      requiredDimensions: { department: false, costCenter: false },
    });
  }

  return {
    valid: !hasErrors,
    rows: evaluated,
    committableAccounts: hasErrors ? [] : committable,
  };
}

/**
 * Hardened 9-Step Accounting-Date-First Dry-Run Resolution Engine
 * (Simulation Only — Never persists live journals)
 */
export function runAccountingSimulation(
  payload: SimulatorPayload,
  state: {
    settings: AccountingSettings;
    accounts: AccountingAccount[];
    roleAssignments: EntityRoleAssignment[];
    instruments: AccountingInstrument[];
    taxCodes: AccountingTaxCode[];
    entityRules: EntityAccountingRule[];
    mappings: AccountingMapping[];
    periods: AccountingPeriod[];
    processedIdempotencyKeys: string[];
  }
): SimulationResult {
  const steps: ResolutionTraceStep[] = [];
  const idempotencyKey = `${payload.legalEntityId}:${payload.eventType}:${payload.sourceOccurrenceId}`;
  const activeClosedPolicy: ClosedPeriodDatePolicy =
    payload.closedPeriodOverridePolicy || state.settings.closedPeriodDatePolicy;
  const currency = payload.currency || state.settings.functionalCurrency;
  const entityMeta = DEMO_LEGAL_ENTITIES.find(
    (e) => e.id === payload.legalEntityId
  );
  const entityLabel = entityMeta?.legalName || payload.legalEntityId;
  const sym = entityMeta?.currencySymbol || currency;
  const friendlyEvent = payload.eventType
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const fail = (
    reason: string,
    resolvedAccountingDate = payload.transactionDate,
    duplicateBlocked = false
  ): SimulationResult => ({
    ok: false,
    idempotencyKey,
    duplicateBlocked,
    resolvedAccountingDate,
    policyApplied: activeClosedPolicy,
    steps,
    journalLines: [],
    totalDebit: 0,
    totalCredit: 0,
    totalDebitMinor: 0,
    totalCreditMinor: 0,
    exceptionReason: reason,
  });

  // Step 1 — Identify Legal Entity, Source Event & Exact Monetary Inputs (P0.3)
  if (currency !== state.settings.functionalCurrency) {
    const msg = `Currency mismatch: Payload currency ${currency} does not match entity functional currency ${state.settings.functionalCurrency} (FX conversion is Phase 3).`;
    steps.push({
      step: 1,
      name: "Identify Entity, Event & Monetary Inputs",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg);
  }
  const baseAmt = toMinorUnits(payload.amount, "Base amount");
  if (!baseAmt.ok) {
    steps.push({
      step: 1,
      name: "Identify Entity, Event & Monetary Inputs",
      status: "FAIL",
      detail: baseAmt.error,
    });
    return fail(baseAmt.error);
  }
  const vatAmt = toMinorUnits(payload.inputVatAmount ?? 0, "Input VAT amount", {
    allowZero: true,
  });
  if (!vatAmt.ok) {
    steps.push({
      step: 1,
      name: "Identify Entity, Event & Monetary Inputs",
      status: "FAIL",
      detail: vatAmt.error,
    });
    return fail(vatAmt.error);
  }
  const whtAmt = toMinorUnits(payload.whtAmount ?? 0, "WHT amount", {
    allowZero: true,
  });
  if (!whtAmt.ok) {
    steps.push({
      step: 1,
      name: "Identify Entity, Event & Monetary Inputs",
      status: "FAIL",
      detail: whtAmt.error,
    });
    return fail(whtAmt.error);
  }
  const netVendorPayableMinor = baseAmt.minor + vatAmt.minor - whtAmt.minor;
  if (
    payload.eventType === "VENDOR_BILL_APPROVED" &&
    netVendorPayableMinor <= 0
  ) {
    const msg = `Invalid tax deduction: WHT (${fromMinorUnits(whtAmt.minor)}) produces non-positive net vendor payable (${fromMinorUnits(netVendorPayableMinor)}).`;
    steps.push({
      step: 1,
      name: "Identify Entity, Event & Monetary Inputs",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg);
  }

  steps.push({
    step: 1,
    name: "Company & Amount",
    status: "PASS",
    detail: `${entityLabel} (${currency}) · ${friendlyEvent} · ${sym}${fromMinorUnits(baseAmt.minor).toLocaleString()}.`,
  });

  // Step 2 — Determine Accounting Date (Cutover + Future-Date Policy P0.2)
  if (payload.transactionDate < state.settings.goLiveCutoffDate) {
    const msg = `Transaction date ${payload.transactionDate} is before go-live cutover (${state.settings.goLiveCutoffDate}); excluded from subledger posting.`;
    steps.push({
      step: 2,
      name: "Determine Accounting Date",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg);
  }
  if (
    payload.transactionDate > SIMULATED_TODAY &&
    !state.settings.allowFutureDatePosting
  ) {
    const msg = `Future-date posting rejected: transaction_date ${payload.transactionDate} is after simulated today (${SIMULATED_TODAY}) and allowFutureDatePosting is disabled.`;
    steps.push({
      step: 2,
      name: "Determine Accounting Date",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg);
  }

  let resolvedAccountingDate = payload.transactionDate;
  steps.push({
    step: 2,
    name: "Transaction Date",
    status: "PASS",
    detail: `Date ${payload.transactionDate} is valid and on or after your cutover date (${state.settings.goLiveCutoffDate}).`,
  });

  // Step 3 — Validate Fiscal Period (Distinct handling per status + optional Period 13!)
  if (payload.targetAdjustmentPeriodId) {
    const adj = state.periods.find(
      (p) =>
        p.id === payload.targetAdjustmentPeriodId &&
        p.legalEntityId === payload.legalEntityId &&
        p.periodType === "ADJUSTMENT"
    );
    if (!adj || adj.status !== "OPEN") {
      const msg = `Target adjustment period is missing or not OPEN (${adj?.status || "not found"}).`;
      steps.push({
        step: 3,
        name: "Validate Accounting Period",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    resolvedAccountingDate = adj.endDate;
    steps.push({
      step: 3,
      name: "Validate Accounting Period",
      status: "PASS",
      detail: `Explicitly targeted OPEN adjustment period ${adj.name} (${resolvedAccountingDate}).`,
    });
  } else {
    const regularPeriods = state.periods
      .filter(
        (p) =>
          p.legalEntityId === payload.legalEntityId &&
          p.periodType === "REGULAR"
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const txPeriod = regularPeriods.find(
      (p) =>
        payload.transactionDate >= p.startDate &&
        payload.transactionDate <= p.endDate
    );

    if (!txPeriod) {
      const msg = `No fiscal period covers ${payload.transactionDate}. Create and open this month in Fiscal Periods.`;
      steps.push({
        step: 3,
        name: "Accounting Period",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg);
    }

    if (txPeriod.status === "OPEN") {
      steps.push({
        step: 3,
        name: "Accounting Period",
        status: "PASS",
        detail: `${txPeriod.name} is open for posting (accounting date ${resolvedAccountingDate}).`,
      });
    } else if (
      txPeriod.status === "ON_HOLD" ||
      txPeriod.status === "CLOSE_PENDING"
    ) {
      const msg = `Period ${txPeriod.name} is ${txPeriod.status}. Held periods never silently auto-roll; Finance review is required.`;
      steps.push({
        step: 3,
        name: "Validate Accounting Period",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, payload.transactionDate);
    } else if (txPeriod.status === "PERMANENTLY_CLOSED") {
      const msg = `Hard stop: Period ${txPeriod.name} is PERMANENTLY_CLOSED and cannot be posted to or silently auto-rolled.`;
      steps.push({
        step: 3,
        name: "Validate Accounting Period",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, payload.transactionDate);
    } else if (txPeriod.status === "FUTURE") {
      const msg = `Period ${txPeriod.name} is FUTURE (not opened). Future periods are not treated as closed periods for auto-roll.`;
      steps.push({
        step: 3,
        name: "Validate Accounting Period",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, payload.transactionDate);
    } else if (txPeriod.status === "CLOSED") {
      if (activeClosedPolicy === "HOLD_AS_EXCEPTION") {
        const msg = `Period ${txPeriod.name} is CLOSED. Policy HOLD_AS_EXCEPTION preserved transaction_date ${payload.transactionDate} and created a recoverable exception.`;
        steps.push({
          step: 3,
          name: "Validate Accounting Period",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, payload.transactionDate);
      }
      const nextOpen = regularPeriods.find(
        (p) => p.startDate > txPeriod.endDate && p.status === "OPEN"
      );
      if (!nextOpen) {
        const msg = `Period ${txPeriod.name} is CLOSED and no subsequent OPEN period exists for auto-roll.`;
        steps.push({
          step: 3,
          name: "Validate Accounting Period",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, payload.transactionDate);
      }
      resolvedAccountingDate = nextOpen.startDate;
      steps.push({
        step: 3,
        name: "Validate Accounting Period",
        status: "WARN",
        detail: `${txPeriod.name} is CLOSED. Policy ROLL_TO_FIRST_OPEN_PERIOD preserved tx_date ${payload.transactionDate} and rolled accounting_date → ${resolvedAccountingDate} (${nextOpen.name}). Reason: ${payload.closedPeriodAuditReason || "Demo auto-roll policy test"}.`,
      });
    }
  }

  // Step 4 — Resolve Approved Effective Entity Rule & Exact Pinned Platform Template Version (P0.6)
  const matchingRules = state.entityRules.filter(
    (r) =>
      r.legalEntityId === payload.legalEntityId &&
      r.eventType === payload.eventType &&
      r.enabled &&
      (r.versionStatus === "ACTIVE" ||
        r.versionStatus === "APPROVED_SCHEDULED") &&
      isEffectiveOn(resolvedAccountingDate, r.effectiveFrom, r.effectiveTo)
  );
  if (matchingRules.length === 0) {
    const msg = `No approved, effective entity accounting rule enabled for ${payload.eventType} on ${resolvedAccountingDate}.`;
    steps.push({
      step: 4,
      name: "Resolve Rule Template",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg, resolvedAccountingDate);
  }
  if (matchingRules.length > 1) {
    const msg = `Ambiguous rule configuration: ${matchingRules.length} overlapping entity rules active for ${payload.eventType} on ${resolvedAccountingDate}.`;
    steps.push({
      step: 4,
      name: "Resolve Rule Template",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg, resolvedAccountingDate);
  }
  const entityRule = matchingRules[0];
  const template = PLATFORM_RULE_TEMPLATES.find(
    (t) =>
      t.eventType === entityRule.eventType &&
      t.version === entityRule.pinnedTemplateVersion
  );
  if (!template || !template.supportedInPhase1) {
    const msg = `Pinned platform template ${entityRule.eventType}@${entityRule.pinnedTemplateVersion} is unsupported in Phase 1.`;
    steps.push({
      step: 4,
      name: "Resolve Rule Template",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg, resolvedAccountingDate);
  }
  steps.push({
    step: 4,
    name: "Accounting Rule",
    status: "PASS",
    detail: `Using "${template.name}" (${template.version}).`,
  });

  // Step 5 — Resolve Category Mapping (using RESOLVED accounting_date + Duplicate-Rank Ambiguity Block P0.6)
  let categoryAccount: AccountingAccount | undefined;
  let matchedMappingRank: number | undefined;
  let matchedMappingVersion: number | undefined;

  if (template.requiresCategoryMapping) {
    if (payload.forcedAccountId) {
      categoryAccount = state.accounts.find(
        (a) => a.id === payload.forcedAccountId
      );
      steps.push({
        step: 5,
        name: "Resolve Category Mapping",
        status: "WARN",
        detail: `Test override injected account ${categoryAccount?.code || payload.forcedAccountId} for entity-isolation check.`,
      });
    } else {
      const candidates = state.mappings
        .filter(
          (m) =>
            m.legalEntityId === payload.legalEntityId &&
            m.categoryId === payload.categoryId &&
            m.sourceType === payload.sourceType &&
            (m.versionStatus === "ACTIVE" ||
              m.versionStatus === "APPROVED_SCHEDULED") &&
            isEffectiveOn(resolvedAccountingDate, m.effectiveFrom, m.effectiveTo) &&
            (!m.departmentId || m.departmentId === payload.departmentId) &&
            (!m.costCenterId || m.costCenterId === payload.costCenterId)
        )
        .sort((a, b) => getMappingAccessRank(a) - getMappingAccessRank(b));

      if (candidates.length === 0) {
        const catName =
          SHARED_BUSINESS_CATEGORIES.find((c) => c.id === payload.categoryId)
            ?.name || payload.categoryId;
        const msg = `No active category mapping for '${catName}' (${payload.sourceType}) on accounting_date ${resolvedAccountingDate}.`;
        steps.push({
          step: 5,
          name: "Resolve Category Mapping",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, resolvedAccountingDate);
      }

      const bestRank = getMappingAccessRank(candidates[0]);
      const tiedWinners = candidates.filter(
        (c) => getMappingAccessRank(c) === bestRank
      );
      if (tiedWinners.length > 1) {
        const msg = `Ambiguous mapping resolution: ${tiedWinners.length} active mappings tied at ${getMappingRankLabel(bestRank)}. Arbitrary selection is prohibited.`;
        steps.push({
          step: 5,
          name: "Resolve Category Mapping",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, resolvedAccountingDate);
      }

      const winner = tiedWinners[0];
      matchedMappingRank = bestRank;
      matchedMappingVersion = winner.version;
      categoryAccount = state.accounts.find((a) => a.id === winner.accountId);
      steps.push({
        step: 5,
        name: "Category Mapping",
        status: "PASS",
        detail: `Mapped to ${categoryAccount?.code} ${categoryAccount?.name} (${getMappingRankLabel(bestRank)}).`,
      });
    }
  } else {
    steps.push({
      step: 5,
      name: "Category Mapping",
      status: "PASS",
      detail: `Not needed for ${friendlyEvent}; uses payable and bank accounts directly.`,
    });
  }

  // Step 6 — Resolve Effective Account Roles, Event-Specific Instruments & Explicit Tax Codes (P0.4, P0.5, P0.6)
  const resolvedRoleAccounts = new Map<string, AccountingAccount>();
  for (const roleCode of template.requiredRoles) {
    const role = state.roleAssignments.find(
      (r) =>
        r.legalEntityId === payload.legalEntityId &&
        r.roleCode === roleCode &&
        isEffectiveOn(resolvedAccountingDate, r.effectiveFrom, r.effectiveTo)
    );
    const acc = role?.accountId
      ? state.accounts.find((a) => a.id === role.accountId)
      : undefined;
    if (!role || !acc) {
      const msg = `Required role ${roleCode} is missing or expired as of ${resolvedAccountingDate}.`;
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    const roleCheck = validateAccountForRole(acc, role);
    if (!roleCheck.ok) {
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: roleCheck.error!,
      });
      return fail(roleCheck.error!, resolvedAccountingDate);
    }
    resolvedRoleAccounts.set(roleCode, acc);
  }

  let instrumentAccount: AccountingAccount | undefined;
  let targetWalletAccount: AccountingAccount | undefined;
  if (template.requiresInstrumentBinding) {
    const inst = state.instruments.find((i) => i.id === payload.instrumentId);
    const instGl = inst?.glAccountId
      ? state.accounts.find((a) => a.id === inst.glAccountId)
      : undefined;
    const instCheck = validateInstrumentBinding(
      inst,
      instGl,
      payload.legalEntityId,
      state.settings.functionalCurrency
    );
    if (!instCheck.ok) {
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: instCheck.error!,
      });
      return fail(instCheck.error!, resolvedAccountingDate);
    }
    instrumentAccount = instGl;

    if (payload.eventType === "WALLET_TOP_UP") {
      if (inst!.instrumentType !== "BANK") {
        const msg = `Invalid WALLET_TOP_UP source: Source instrument '${inst!.name}' must be a BANK, not ${inst!.instrumentType}.`;
        steps.push({
          step: 6,
          name: "Resolve Roles, Instruments & Tax",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, resolvedAccountingDate);
      }
      if (payload.targetWalletInstrumentId === payload.instrumentId) {
        const msg =
          "Invalid WALLET_TOP_UP: Source bank and destination wallet cannot be the same instrument.";
        steps.push({
          step: 6,
          name: "Resolve Roles, Instruments & Tax",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, resolvedAccountingDate);
      }
      const wallet = state.instruments.find(
        (i) => i.id === payload.targetWalletInstrumentId
      );
      const walletGl = wallet?.glAccountId
        ? state.accounts.find((a) => a.id === wallet.glAccountId)
        : undefined;
      const walletCheck = validateInstrumentBinding(
        wallet,
        walletGl,
        payload.legalEntityId,
        state.settings.functionalCurrency
      );
      if (!walletCheck.ok) {
        steps.push({
          step: 6,
          name: "Resolve Roles, Instruments & Tax",
          status: "FAIL",
          detail: walletCheck.error!,
        });
        return fail(walletCheck.error!, resolvedAccountingDate);
      }
      if (wallet!.instrumentType !== "WALLET") {
        const msg = `Invalid WALLET_TOP_UP target: Destination '${wallet!.name}' must be a WALLET.`;
        steps.push({
          step: 6,
          name: "Resolve Roles, Instruments & Tax",
          status: "FAIL",
          detail: msg,
        });
        return fail(msg, resolvedAccountingDate);
      }
      targetWalletAccount = walletGl;
    }
  }

  let inputVatAccount: AccountingAccount | undefined;
  let whtAccount: AccountingAccount | undefined;
  if (vatAmt.minor > 0) {
    if (!payload.inputVatTaxCodeId) {
      const msg =
        "Explicit inputVatTaxCodeId is required when Input VAT amount > 0.";
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    const vatCode = state.taxCodes.find(
      (t) => t.id === payload.inputVatTaxCodeId
    );
    const vatGl = vatCode?.glAccountId
      ? state.accounts.find((a) => a.id === vatCode.glAccountId)
      : undefined;
    const vatCheck = validateTaxCodeBinding(
      vatCode,
      vatGl,
      payload.legalEntityId,
      resolvedAccountingDate
    );
    if (!vatCheck.ok || vatCode?.taxRole !== "INPUT_VAT") {
      const msg = !vatCheck.ok
        ? vatCheck.error!
        : `Tax code ${vatCode?.code} is not an INPUT_VAT code.`;
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    inputVatAccount = vatGl;
  }

  if (whtAmt.minor > 0) {
    if (!payload.whtTaxCodeId) {
      const msg = "Explicit whtTaxCodeId is required when WHT amount > 0.";
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    const whtCode = state.taxCodes.find((t) => t.id === payload.whtTaxCodeId);
    const whtGl = whtCode?.glAccountId
      ? state.accounts.find((a) => a.id === whtCode.glAccountId)
      : undefined;
    const whtCheck = validateTaxCodeBinding(
      whtCode,
      whtGl,
      payload.legalEntityId,
      resolvedAccountingDate
    );
    if (!whtCheck.ok || whtCode?.taxRole !== "WHT_PAYABLE") {
      const msg = !whtCheck.ok
        ? whtCheck.error!
        : `Tax code ${whtCode?.code} is not a WHT_PAYABLE code.`;
      steps.push({
        step: 6,
        name: "Resolve Roles, Instruments & Tax",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    whtAccount = whtGl;
  }

  steps.push({
    step: 6,
    name: "Payables, Bank & Tax Accounts",
    status: "PASS",
    detail:
      "All required payable, bank/wallet, and tax GL accounts are linked and active.",
  });

  // Step 7 — Validate Account Eligibility (Ownership, Active, Posting-Origin, Dimensions)
  const participatingAccounts: AccountingAccount[] = [
    ...(categoryAccount ? [categoryAccount] : []),
    ...resolvedRoleAccounts.values(),
    ...(instrumentAccount ? [instrumentAccount] : []),
    ...(targetWalletAccount ? [targetWalletAccount] : []),
    ...(inputVatAccount ? [inputVatAccount] : []),
    ...(whtAccount ? [whtAccount] : []),
  ];

  for (const acc of participatingAccounts) {
    if (acc.legalEntityId !== payload.legalEntityId) {
      const msg = `Cross-entity leakage blocked: Account ${acc.code} (${acc.name}) belongs to ${acc.legalEntityId}, not ${payload.legalEntityId}.`;
      steps.push({
        step: 7,
        name: "Validate Account Eligibility",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    if (!acc.isActive || !acc.isPostingAllowed) {
      const msg = `Account ${acc.code} (${acc.name}) is inactive or non-postable.`;
      steps.push({
        step: 7,
        name: "Validate Account Eligibility",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
  }

  if (categoryAccount) {
    const mapGuard = validateAccountForOperationalMapping(
      categoryAccount,
      payload.legalEntityId
    );
    if (!mapGuard.ok) {
      steps.push({
        step: 7,
        name: "Validate Account Eligibility",
        status: "FAIL",
        detail: mapGuard.error!,
      });
      return fail(mapGuard.error!, resolvedAccountingDate);
    }
    if (
      categoryAccount.requiredDimensions.department &&
      !payload.departmentId
    ) {
      const msg = `Account ${categoryAccount.code} requires Department dimension.`;
      steps.push({
        step: 7,
        name: "Validate Account Eligibility",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
    if (
      categoryAccount.requiredDimensions.costCenter &&
      !payload.costCenterId
    ) {
      const msg = `Account ${categoryAccount.code} requires Cost Center dimension.`;
      steps.push({
        step: 7,
        name: "Validate Account Eligibility",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
  }

  steps.push({
    step: 7,
    name: "Account & Dimension Checks",
    status: "PASS",
    detail: `Verified all ${participatingAccounts.length} GL account(s) belong to ${entityLabel}, are active, and meet dimension rules.`,
  });

  // Step 8 — Build Exact Minor-Unit Balanced Journal Preview & Conditional External ERP IDs
  const lines: JournalPreviewLine[] = [];
  const pushLine = (
    acc: AccountingAccount,
    debitMinor: number,
    creditMinor: number,
    derivationSource: string
  ) => {
    lines.push({
      lineNo: lines.length + 1,
      accountId: acc.id,
      accountCode: acc.code,
      accountName: acc.name,
      externalAccountId: acc.externalAccountId,
      debit: fromMinorUnits(debitMinor),
      credit: fromMinorUnits(creditMinor),
      debitMinor,
      creditMinor,
      currency,
      derivationSource,
    });
  };

  if (payload.eventType === "EMPLOYEE_EXPENSE_APPROVED" && categoryAccount) {
    pushLine(categoryAccount, baseAmt.minor, 0, "Category Mapping");
    pushLine(
      resolvedRoleAccounts.get("EMPLOYEE_PAYABLE")!,
      0,
      baseAmt.minor,
      "Role: EMPLOYEE_PAYABLE"
    );
  } else if (payload.eventType === "EMPLOYEE_REIMBURSED" && instrumentAccount) {
    pushLine(
      resolvedRoleAccounts.get("EMPLOYEE_PAYABLE")!,
      baseAmt.minor,
      0,
      "Role: EMPLOYEE_PAYABLE"
    );
    pushLine(instrumentAccount, 0, baseAmt.minor, "Instrument GL Binding");
  } else if (payload.eventType === "VENDOR_BILL_APPROVED" && categoryAccount) {
    pushLine(categoryAccount, baseAmt.minor, 0, "Category Mapping");
    if (vatAmt.minor > 0 && inputVatAccount) {
      pushLine(inputVatAccount, vatAmt.minor, 0, `Tax: ${payload.inputVatTaxCodeId}`);
    }
    pushLine(
      resolvedRoleAccounts.get("VENDOR_PAYABLE")!,
      0,
      netVendorPayableMinor,
      "Role: VENDOR_PAYABLE (Net)"
    );
    if (whtAmt.minor > 0 && whtAccount) {
      pushLine(whtAccount, 0, whtAmt.minor, `Tax: ${payload.whtTaxCodeId}`);
    }
  } else if (
    payload.eventType === "VENDOR_PAYMENT_SETTLED" &&
    instrumentAccount
  ) {
    pushLine(
      resolvedRoleAccounts.get("VENDOR_PAYABLE")!,
      baseAmt.minor,
      0,
      "Role: VENDOR_PAYABLE"
    );
    pushLine(instrumentAccount, 0, baseAmt.minor, "Instrument GL Binding");
  } else if (
    payload.eventType === "WALLET_TOP_UP" &&
    targetWalletAccount &&
    instrumentAccount
  ) {
    pushLine(targetWalletAccount, baseAmt.minor, 0, "Target Wallet Binding");
    pushLine(instrumentAccount, 0, baseAmt.minor, "Source Bank Binding");
  } else if (payload.eventType === "BANK_FEE_CHARGED" && instrumentAccount) {
    pushLine(
      resolvedRoleAccounts.get("BANK_FEE_EXPENSE")!,
      baseAmt.minor,
      0,
      "Role: BANK_FEE_EXPENSE"
    );
    pushLine(instrumentAccount, 0, baseAmt.minor, "Funding Bank Binding");
  }

  const hasInvalidLine = lines.some(
    (l) => l.debitMinor < 0 || l.creditMinor < 0
  );
  const totalDebitMinor = lines.reduce((sum, l) => sum + l.debitMinor, 0);
  const totalCreditMinor = lines.reduce((sum, l) => sum + l.creditMinor, 0);

  if (
    hasInvalidLine ||
    totalDebitMinor !== totalCreditMinor ||
    totalDebitMinor <= 0 ||
    lines.length < 2
  ) {
    const msg = `Invalid/unbalanced preview journal: Debits (${fromMinorUnits(totalDebitMinor)}) !== Credits (${fromMinorUnits(totalCreditMinor)}).`;
    steps.push({
      step: 8,
      name: "Validate Journal Preview & ERP Refs",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg, resolvedAccountingDate);
  }

  if (state.settings.ledgerAuthorityMode === "SUBLEDGER_EXPORT") {
    const missingRef = lines.find((l) => !l.externalAccountId);
    if (missingRef) {
      const msg = `SUBLEDGER_EXPORT validation failed: Account ${missingRef.accountCode} lacks external_account_id.`;
      steps.push({
        step: 8,
        name: "Validate Journal Preview & ERP Refs",
        status: "FAIL",
        detail: msg,
      });
      return fail(msg, resolvedAccountingDate);
    }
  }

  steps.push({
    step: 8,
    name: "Balance Check",
    status: "PASS",
    detail: `Balanced entry: Debits (${sym}${fromMinorUnits(totalDebitMinor).toLocaleString()}) equal Credits (${sym}${fromMinorUnits(totalCreditMinor).toLocaleString()}).`,
  });

  // Step 9 — Idempotency Check (Simulated Processed-Event Ledger Only)
  if (state.processedIdempotencyKeys.includes(idempotencyKey)) {
    const msg = `Duplicate prevented: Reference '${payload.sourceOccurrenceId}' has already been booked for this event.`;
    steps.push({
      step: 9,
      name: "Duplicate Protection",
      status: "FAIL",
      detail: msg,
    });
    return fail(msg, resolvedAccountingDate, true);
  }

  steps.push({
    step: 9,
    name: "Duplicate Protection",
    status: "PASS",
    detail: `Reference '${payload.sourceOccurrenceId}' is unique and has not been booked before.`,
  });

  return {
    ok: true,
    idempotencyKey,
    duplicateBlocked: false,
    resolvedAccountingDate,
    policyApplied: activeClosedPolicy,
    matchedMappingRank,
    matchedMappingVersion,
    pinnedRuleVersion: entityRule.pinnedTemplateVersion,
    steps,
    journalLines: lines,
    totalDebit: fromMinorUnits(totalDebitMinor),
    totalCredit: fromMinorUnits(totalCreditMinor),
    totalDebitMinor,
    totalCreditMinor,
  };
}

/** Maker-Checker SoD check for approving or rejecting a change request */
export function validateChangeRequestApproval(
  request: ConfigChangeRequest,
  reviewer: DemoPersona
): { ok: boolean; error?: string } {
  if (request.status !== "PENDING_APPROVAL") {
    return {
      ok: false,
      error: `Request is ${request.status} and cannot be reviewed.`,
    };
  }
  if (!reviewer.permissions.canApproveConfig) {
    return {
      ok: false,
      error: `${reviewer.name} (${reviewer.role}) lacks configuration approval permission.`,
    };
  }
  if (request.requestedByPersonaId === reviewer.id) {
    return {
      ok: false,
      error:
        "Maker-Checker Segregation of Duties violation: You cannot approve your own configuration change.",
    };
  }
  return { ok: true };
}
