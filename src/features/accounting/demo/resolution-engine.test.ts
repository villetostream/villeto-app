import { describe, expect, it } from "vitest";
import {
  buildFiscalYearPeriods,
  DEMO_PERSONAS,
  INITIAL_ACCOUNTS,
  INITIAL_CHANGE_REQUESTS,
  INITIAL_ENTITY_RULES,
  INITIAL_EXCEPTIONS,
  INITIAL_INSTRUMENTS,
  INITIAL_MAPPINGS,
  INITIAL_PERIODS,
  INITIAL_ROLE_ASSIGNMENTS,
  INITIAL_SETTINGS,
  INITIAL_TAX_CODES,
} from "./seed-data";
import {
  analyzeAccountDependencyImpact,
  runAccountingSimulation,
  runPreActivationValidation,
  validateAccountForOperationalMapping,
  validateAccountForRole,
  validateChangeRequestApproval,
  validateCsvAccountImport,
  validateInstrumentBinding,
  validateNewMapping,
  validatePeriodContiguity,
  validatePeriodTransition,
  validateTaxCodeBinding,
} from "./resolution-engine";
import { useAccountingPhase1DemoStore } from "./useAccountingPhase1DemoStore";

function baseNgState() {
  return {
    settings: structuredClone(INITIAL_SETTINGS.le_ng),
    accounts: structuredClone(INITIAL_ACCOUNTS),
    roleAssignments: structuredClone(INITIAL_ROLE_ASSIGNMENTS),
    instruments: structuredClone(INITIAL_INSTRUMENTS),
    taxCodes: structuredClone(INITIAL_TAX_CODES),
    entityRules: structuredClone(INITIAL_ENTITY_RULES),
    mappings: structuredClone(INITIAL_MAPPINGS),
    periods: structuredClone(INITIAL_PERIODS),
    processedIdempotencyKeys: [] as string[],
  };
}

describe("Accounting Phase 1 — 47-Case ERP Acceptance Suite", () => {
  const maker = DEMO_PERSONAS.find((p) => p.role === "MAKER")!;
  const controller = DEMO_PERSONAS.find((p) => p.role === "CHECKER")!;
  const viewer = DEMO_PERSONAS.find((p) => p.role === "VIEWER")!;

  /* ── Original 23 Cases ───────────────────────────────────────────────── */

  it("1. Rejects a Nigeria GL account requested in Ghana context", () => {
    const ngAcc = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_6100")!;
    const res = validateAccountForOperationalMapping(ngAcc, "le_gh");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Cross-entity violation/i);
  });

  it("2. Accepts same account code (6100) in Nigeria and Ghana as separate entity records", () => {
    const ng6100 = INITIAL_ACCOUNTS.find(
      (a) => a.legalEntityId === "le_ng" && a.code === "6100"
    );
    const gh6100 = INITIAL_ACCOUNTS.find(
      (a) => a.legalEntityId === "le_gh" && a.code === "6100"
    );
    expect(ng6100).toBeDefined();
    expect(gh6100).toBeDefined();
    expect(ng6100!.id).not.toBe(gh6100!.id);
  });

  it("3. Rejects inactive GL account selected in operational mapping", () => {
    const inactive = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_6999")!;
    const res = validateAccountForOperationalMapping(inactive, "le_ng");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/inactive/i);
  });

  it("4. Rejects summary header account (is_posting_allowed = false) in category mapping", () => {
    const header = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_1000")!;
    const res = validateAccountForOperationalMapping(header, "le_ng");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Summary\/header/i);
  });

  it("5. Rejects control account (2010/2110) and TAX account (1410) in operational category mapping", () => {
    const apControl = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_2010")!;
    const taxAcc = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_1410")!;
    expect(validateAccountForOperationalMapping(apControl, "le_ng").ok).toBe(
      false
    );
    expect(validateAccountForOperationalMapping(taxAcc, "le_ng").ok).toBe(
      false
    );
  });

  it("6. Rejects Expense account assigned to EMPLOYEE_PAYABLE role", () => {
    const expenseAcc = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_6100")!;
    const empRole = INITIAL_ROLE_ASSIGNMENTS.find(
      (r) => r.id === "role_ng_emp_ap"
    )!;
    const res = validateAccountForRole(expenseAcc, empRole);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Invalid account type/i);
  });

  it("7. Rejects two equal-rank mappings with overlapping effective dates", () => {
    const res = validateNewMapping(
      {
        legalEntityId: "le_ng",
        categoryId: "cat_travel",
        sourceType: "EXPENSE",
        accountId: "acc_ng_6100",
        effectiveFrom: "2026-12-01",
      },
      INITIAL_MAPPINGS,
      INITIAL_ACCOUNTS,
      INITIAL_PERIODS
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Conflicting/i);
  });

  it("8. Resolves highest configured Access Sequence rank when multiple ranks match", () => {
    const res = runAccountingSimulation(
      {
        id: "t8",
        label: "Rank 1 wins",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_rank1",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        costCenterId: "cc_field",
        amount: 150000,
      },
      baseNgState()
    );
    expect(res.ok).toBe(true);
    expect(res.matchedMappingRank).toBe(1);
    expect(res.journalLines[0].accountCode).toBe("6110");
  });

  it("9. Resolves correct mapping version based on effective date (with future posting allowed)", () => {
    const state = baseNgState();
    state.settings.allowFutureDatePosting = true;
    const jan2027 = state.periods.find((p) => p.id === "per_le_ng_2027_01")!;
    jan2027.status = "OPEN";
    const res = runAccountingSimulation(
      {
        id: "t9",
        label: "v2 effective 2027",
        description: "",
        legalEntityId: "le_ng",
        eventType: "VENDOR_BILL_APPROVED",
        sourceOccurrenceId: "occ_bill_2027",
        transactionDate: "2027-01-10",
        sourceType: "PROCUREMENT_BILL",
        categoryId: "cat_cloud",
        departmentId: "dept_eng",
        amount: 100000,
      },
      state
    );
    expect(res.ok).toBe(true);
    expect(res.matchedMappingVersion).toBe(2);
  });

  it("10. Closed-period ROLL_TO_FIRST_OPEN_PERIOD adjusts accounting date BEFORE mapping resolution", () => {
    const state = baseNgState();
    state.mappings.push({
      id: "map_ng_lodging_dec",
      legalEntityId: "le_ng",
      categoryId: "cat_lodging",
      sourceType: "EXPENSE",
      accountId: "acc_ng_6100",
      effectiveFrom: "2026-12-01",
      version: 1,
      versionStatus: "ACTIVE",
    });

    const res = runAccountingSimulation(
      {
        id: "t10",
        label: "Auto-roll before mapping",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_late_roll",
        transactionDate: "2026-11-28",
        sourceType: "EXPENSE",
        categoryId: "cat_lodging",
        departmentId: "dept_ops",
        amount: 65000,
        closedPeriodOverridePolicy: "ROLL_TO_FIRST_OPEN_PERIOD",
      },
      state
    );
    expect(res.ok).toBe(true);
    expect(res.resolvedAccountingDate).toBe("2026-12-01");
    expect(res.journalLines[0].accountCode).toBe("6100");
  });

  it("11. Closed-period HOLD_AS_EXCEPTION generates recoverable exception preserving original date", () => {
    const res = runAccountingSimulation(
      {
        id: "t11",
        label: "Strict hold",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_late_hold",
        transactionDate: "2026-11-28",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 65000,
        closedPeriodOverridePolicy: "HOLD_AS_EXCEPTION",
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.resolvedAccountingDate).toBe("2026-11-28");
    expect(res.exceptionReason).toMatch(/HOLD_AS_EXCEPTION/i);
  });

  it("12. Prevents duplicate event when same payment occurrence is recorded in simulated event ledger", () => {
    const state = baseNgState();
    state.processedIdempotencyKeys.push("le_ng:EMPLOYEE_REIMBURSED:pay_901");
    const res = runAccountingSimulation(
      {
        id: "t12",
        label: "Retry duplicate",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_REIMBURSED",
        sourceOccurrenceId: "pay_901",
        transactionDate: "2026-12-14",
        sourceType: "EXPENSE",
        instrumentId: "inst_ng_gtb",
        amount: 100000,
      },
      state
    );
    expect(res.ok).toBe(false);
    expect(res.duplicateBlocked).toBe(true);
  });

  it("13. Accepts distinct partial payment occurrence (pay_902) as a separate event", () => {
    const state = baseNgState();
    state.processedIdempotencyKeys.push("le_ng:EMPLOYEE_REIMBURSED:pay_901");
    const res = runAccountingSimulation(
      {
        id: "t13",
        label: "Second partial payment",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_REIMBURSED",
        sourceOccurrenceId: "pay_902",
        transactionDate: "2026-12-15",
        sourceType: "EXPENSE",
        instrumentId: "inst_ng_gtb",
        amount: 50000,
      },
      state
    );
    expect(res.ok).toBe(true);
    expect(res.idempotencyKey).toBe("le_ng:EMPLOYEE_REIMBURSED:pay_902");
  });

  it("14. Rejects Maker attempting to approve own change request (SoD)", () => {
    const cr = INITIAL_CHANGE_REQUESTS[0];
    const res = validateChangeRequestApproval(cr, maker);
    expect(res.ok).toBe(false);
  });

  it("15. Approved future mapping remains APPROVED_SCHEDULED and does not replace active Dec 2026 version", () => {
    const res = runAccountingSimulation(
      {
        id: "t15",
        label: "Dec 2026 uses v1 not scheduled v2",
        description: "",
        legalEntityId: "le_ng",
        eventType: "VENDOR_BILL_APPROVED",
        sourceOccurrenceId: "occ_bill_dec",
        transactionDate: "2026-12-18",
        sourceType: "PROCUREMENT_BILL",
        categoryId: "cat_cloud",
        departmentId: "dept_eng",
        amount: 100000,
        inputVatAmount: 7500,
        inputVatTaxCodeId: "tax_ng_vat",
        whtAmount: 5000,
        whtTaxCodeId: "tax_ng_wht5",
      },
      baseNgState()
    );
    expect(res.ok).toBe(true);
    expect(res.matchedMappingVersion).toBe(1);
    expect(res.totalDebitMinor).toBe(10750000);
    expect(res.totalCreditMinor).toBe(10750000);
  });

  it("16. Blocks account deactivation with active dependencies and reports zero fabricated counts", () => {
    const impact = analyzeAccountDependencyImpact("acc_ng_6100", {
      accounts: INITIAL_ACCOUNTS,
      mappings: INITIAL_MAPPINGS,
      roleAssignments: INITIAL_ROLE_ASSIGNMENTS,
      instruments: INITIAL_INSTRUMENTS,
      taxCodes: INITIAL_TAX_CODES,
      changeRequests: INITIAL_CHANGE_REQUESTS,
      exceptions: INITIAL_EXCEPTIONS,
    });
    expect(impact?.blocked).toBe(true);
    expect(impact?.activeMappings.length).toBe(1);
    expect(impact?.referencedExceptions.length).toBe(0);
  });

  it("17. Commits zero rows on invalid CSV in atomic mode and distinguishes in-file vs entity duplicates", () => {
    const res = validateCsvAccountImport(
      [
        { rowNumber: 2, code: "6100", name: "Existing NG", accountType: "EXPENSE", externalAccountId: "E1" },
        { rowNumber: 3, code: "7001", name: "Dup A", accountType: "EXPENSE", externalAccountId: "E2" },
        { rowNumber: 4, code: "7001", name: "Dup B", accountType: "EXPENSE", externalAccountId: "E3" },
      ],
      "le_ng",
      INITIAL_ACCOUNTS,
      INITIAL_SETTINGS.le_ng,
      "REJECT"
    );
    expect(res.valid).toBe(false);
    expect(res.committableAccounts).toHaveLength(0);
    expect(res.rows[0].message).toMatch(/already exists in this legal entity/i);
    expect(res.rows[2].message).toMatch(/inside uploaded CSV file/i);
  });

  it("18. Missing external_account_id in STANDALONE_GL mode does not block configuration", () => {
    const checks = runPreActivationValidation("le_gh", {
      settings: INITIAL_SETTINGS.le_gh,
      accounts: INITIAL_ACCOUNTS,
      roleAssignments: INITIAL_ROLE_ASSIGNMENTS,
      instruments: INITIAL_INSTRUMENTS,
      taxCodes: INITIAL_TAX_CODES,
      entityRules: INITIAL_ENTITY_RULES,
      mappings: INITIAL_MAPPINGS,
      periods: INITIAL_PERIODS,
    });
    const extCheck = checks.find((c) => c.id === "chk_ext_ids");
    expect(extCheck?.severity).toBe("PASS");
  });

  it("19. Missing external_account_id in SUBLEDGER_EXPORT mode surfaces a soft WARNING without blocking setup", () => {
    const state = baseNgState();
    state.accounts.push({
      id: "acc_ng_missing_ext",
      legalEntityId: "le_ng",
      code: "6950",
      name: "Unlinked Export Account",
      description: "",
      accountType: "EXPENSE",
      normalBalance: "DEBIT",
      postingOriginClass: "OPERATIONAL",
      isActive: true,
      isPostingAllowed: true,
      isControlAccount: false,
      hasPostings: false,
      requiredDimensions: { department: false, costCenter: false },
    });
    const checks = runPreActivationValidation("le_ng", state);
    const extCheck = checks.find((c) => c.id === "chk_ext_ids");
    expect(extCheck?.severity).toBe("WARNING");
  });

  it("20. Rejects CLOSED -> OPEN reopen by Maker/Viewer and requires >=20 char reason for Controller", () => {
    const novClosed = INITIAL_PERIODS.find((p) => p.id === "per_le_ng_2026_11")!;
    expect(
      validatePeriodTransition(novClosed, "OPEN", maker, INITIAL_SETTINGS.le_ng, {
        reason: "Valid 20+ character audit justification",
      }).ok
    ).toBe(false);
    expect(
      validatePeriodTransition(novClosed, "OPEN", viewer, INITIAL_SETTINGS.le_ng, {
        reason: "Valid 20+ character audit justification",
      }).ok
    ).toBe(false);
    expect(
      validatePeriodTransition(novClosed, "OPEN", controller, INITIAL_SETTINGS.le_ng, {
        reason: "Too short",
      }).ok
    ).toBe(false);
    expect(
      validatePeriodTransition(novClosed, "OPEN", controller, INITIAL_SETTINGS.le_ng, {
        reason: "Approved year-end executive travel adjustment",
      }).ok
    ).toBe(true);
  });

  it("21. Rejects reopening a PERMANENTLY_CLOSED period even by Controller", () => {
    const octPerm = INITIAL_PERIODS.find((p) => p.id === "per_le_ng_2026_10")!;
    const res = validatePeriodTransition(
      octPerm,
      "OPEN",
      controller,
      INITIAL_SETTINGS.le_ng,
      { reason: "Attempted post-audit override justification" }
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Permanently closed/i);
  });

  it("22. Period 13 (ADJUSTMENT) on 2026-12-31 passes full FY contiguity validation", () => {
    const contiguity = validatePeriodContiguity(
      INITIAL_PERIODS,
      INITIAL_SETTINGS.le_ng
    );
    expect(contiguity.ok).toBe(true);
    const p13 = INITIAL_PERIODS.find((p) => p.id === "per_le_ng_2026_13");
    expect(p13?.periodType).toBe("ADJUSTMENT");
  });

  it("23. Switching legal entity flushes unsaved draft flag", () => {
    const store = useAccountingPhase1DemoStore.getState();
    store.resetDemo();
    store.setHasUnsavedDraft(true);
    store.setActiveEntitySelection("le_gh");
    expect(useAccountingPhase1DemoStore.getState().hasUnsavedDraft).toBe(false);
  });

  /* ── 24 Additional Required Review Cases (P0.1 – P0.6 & Section 6) ──── */

  it("24. Detects Ghana incomplete fiscal year (missing Jan–Oct 2026)", () => {
    const res = validatePeriodContiguity(
      INITIAL_PERIODS,
      INITIAL_SETTINGS.le_gh
    );
    expect(res.ok).toBe(false);
    expect(res.issues.join(" ")).toMatch(/incomplete|2026-01-01/i);
  });

  it("25. Generates and validates April–March (APR_MAR) fiscal calendar boundaries", () => {
    const aprPeriods = buildFiscalYearPeriods("le_gh", 2026, "APR_MAR", true);
    expect(aprPeriods[0].startDate).toBe("2026-04-01");
    expect(aprPeriods[11].endDate).toBe("2027-03-31");
    expect(aprPeriods[12].startDate).toBe("2027-03-31");
    const ghAprSettings = {
      ...INITIAL_SETTINGS.le_gh,
      fiscalCalendarType: "APR_MAR" as const,
    };
    const res = validatePeriodContiguity(aprPeriods, ghAprSettings);
    expect(res.ok).toBe(true);
  });

  it("26. Rejects Dec 28, 2026 transaction when allowFutureDatePosting is disabled (even though Dec is OPEN)", () => {
    const res = runAccountingSimulation(
      {
        id: "t26",
        label: "Future date in open Dec",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_future_dec28",
        transactionDate: "2026-12-28",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 25000,
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/Future-date posting rejected/i);
  });

  it("27. Never silently auto-rolls an ON_HOLD period even when auto-roll policy is active", () => {
    const state = baseNgState();
    const dec = state.periods.find((p) => p.id === "per_le_ng_2026_12")!;
    dec.status = "ON_HOLD";
    const res = runAccountingSimulation(
      {
        id: "t27",
        label: "On Hold no auto-roll",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_on_hold",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 20000,
        closedPeriodOverridePolicy: "ROLL_TO_FIRST_OPEN_PERIOD",
      },
      state
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/ON_HOLD/i);
  });

  it("28. Never silently auto-rolls a PERMANENTLY_CLOSED period", () => {
    const res = runAccountingSimulation(
      {
        id: "t28",
        label: "Perm closed hard stop",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_perm_closed",
        transactionDate: "2026-10-15",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 20000,
        closedPeriodOverridePolicy: "ROLL_TO_FIRST_OPEN_PERIOD",
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/PERMANENTLY_CLOSED/i);
  });

  it("29. Rejects opening a FUTURE period without permission (Viewer)", () => {
    const jan2027 = INITIAL_PERIODS.find((p) => p.id === "per_le_ng_2027_01")!;
    const res = validatePeriodTransition(
      jan2027,
      "OPEN",
      viewer,
      { ...INITIAL_SETTINGS.le_ng, allowFuturePeriodEarlyOpen: true }
    );
    expect(res.ok).toBe(false);
  });

  it("30. Rejects opening a FUTURE period while allowFuturePeriodEarlyOpen is disabled", () => {
    const jan2027 = INITIAL_PERIODS.find((p) => p.id === "per_le_ng_2027_01")!;
    const res = validatePeriodTransition(
      jan2027,
      "OPEN",
      controller,
      INITIAL_SETTINGS.le_ng
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/allowFuturePeriodEarlyOpen/i);
  });

  it("31. Rejects ambiguous mapping resolution when two active mappings tie at the winning rank", () => {
    const state = baseNgState();
    state.mappings.push({
      id: "map_ng_travel_dup_rank4",
      legalEntityId: "le_ng",
      categoryId: "cat_travel",
      sourceType: "EXPENSE",
      accountId: "acc_ng_6400",
      effectiveFrom: "2026-01-01",
      version: 2,
      versionStatus: "ACTIVE",
    });
    const res = runAccountingSimulation(
      {
        id: "t31",
        label: "Ambiguous tie",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_ambig",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_fin",
        amount: 30000,
      },
      state
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/Ambiguous mapping/i);
  });

  it("32. Blocks competing mapping submission when a PENDING mapping request already exists", () => {
    const res = validateNewMapping(
      {
        legalEntityId: "le_ng",
        categoryId: "cat_lodging",
        sourceType: "EXPENSE",
        accountId: "acc_ng_6100",
        effectiveFrom: "2026-12-05",
      },
      INITIAL_MAPPINGS,
      INITIAL_ACCOUNTS,
      INITIAL_PERIODS
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/PENDING/i);
  });

  it("33. Enforces exact pinned template version (v1.0 selected even when v2.0 exists in platform catalogue)", () => {
    const res = runAccountingSimulation(
      {
        id: "t33",
        label: "Pinned v1.0",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_pin_v1",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 50000,
      },
      baseNgState()
    );
    expect(res.ok).toBe(true);
    expect(res.pinnedRuleVersion).toBe("v1.0");
  });

  it("34. Rejects expired role assignment as of resolved accounting date", () => {
    const state = baseNgState();
    const empRole = state.roleAssignments.find(
      (r) => r.id === "role_ng_emp_ap"
    )!;
    empRole.effectiveTo = "2026-11-30";
    const res = runAccountingSimulation(
      {
        id: "t34",
        label: "Expired role",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_exp_role",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 50000,
      },
      state
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/missing or expired/i);
  });

  it("35. Rejects BANK instrument bound to a LIABILITY GL account", () => {
    const gtb = INITIAL_INSTRUMENTS.find((i) => i.id === "inst_ng_gtb")!;
    const apLiab = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_2010")!;
    const res = validateInstrumentBinding(gtb, apLiab, "le_ng", "NGN");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/ASSET/i);
  });

  it("36. Rejects WALLET_TOP_UP using a WALLET as source instrument", () => {
    const res = runAccountingSimulation(
      {
        id: "t36",
        label: "Wallet as topup source",
        description: "",
        legalEntityId: "le_ng",
        eventType: "WALLET_TOP_UP",
        sourceOccurrenceId: "occ_topup_bad_src",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        instrumentId: "inst_ng_wal",
        targetWalletInstrumentId: "inst_ng_gtb",
        amount: 50000,
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/must be a BANK/i);
  });

  it("37. Rejects WALLET_TOP_UP using the same source and destination instrument", () => {
    const res = runAccountingSimulation(
      {
        id: "t37",
        label: "Same source & target",
        description: "",
        legalEntityId: "le_ng",
        eventType: "WALLET_TOP_UP",
        sourceOccurrenceId: "occ_topup_same",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        instrumentId: "inst_ng_gtb",
        targetWalletInstrumentId: "inst_ng_gtb",
        amount: 50000,
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/cannot be the same instrument/i);
  });

  it("38. Rejects tax code referencing an invalid GL account type", () => {
    const vat = INITIAL_TAX_CODES.find((t) => t.id === "tax_ng_vat")!;
    const expenseAcc = INITIAL_ACCOUNTS.find((a) => a.id === "acc_ng_6100")!;
    const res = validateTaxCodeBinding(vat, expenseAcc, "le_ng", "2026-12-23");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Invalid tax GL type/i);
  });

  it("39. Requires explicit whtTaxCodeId when multiple WHT codes exist and WHT > 0", () => {
    const res = runAccountingSimulation(
      {
        id: "t39",
        label: "Missing explicit WHT code",
        description: "",
        legalEntityId: "le_ng",
        eventType: "VENDOR_BILL_APPROVED",
        sourceOccurrenceId: "occ_bill_nowhtid",
        transactionDate: "2026-12-18",
        sourceType: "PROCUREMENT_BILL",
        categoryId: "cat_cloud",
        departmentId: "dept_eng",
        amount: 100000,
        whtAmount: 5000,
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/Explicit whtTaxCodeId is required/i);
  });

  it("40. Rejects negative tax amount", () => {
    const res = runAccountingSimulation(
      {
        id: "t40",
        label: "Negative VAT",
        description: "",
        legalEntityId: "le_ng",
        eventType: "VENDOR_BILL_APPROVED",
        sourceOccurrenceId: "occ_neg_vat",
        transactionDate: "2026-12-18",
        sourceType: "PROCUREMENT_BILL",
        categoryId: "cat_cloud",
        departmentId: "dept_eng",
        amount: 100000,
        inputVatAmount: -500,
        inputVatTaxCodeId: "tax_ng_vat",
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/zero or positive/i);
  });

  it("41. Rejects WHT deduction that creates negative vendor payable", () => {
    const res = runAccountingSimulation(
      {
        id: "t41",
        label: "Negative vendor payable",
        description: "",
        legalEntityId: "le_ng",
        eventType: "VENDOR_BILL_APPROVED",
        sourceOccurrenceId: "occ_neg_ap",
        transactionDate: "2026-12-18",
        sourceType: "PROCUREMENT_BILL",
        categoryId: "cat_cloud",
        departmentId: "dept_eng",
        amount: 100000,
        inputVatAmount: 7500,
        inputVatTaxCodeId: "tax_ng_vat",
        whtAmount: 120000,
        whtTaxCodeId: "tax_ng_wht10",
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/non-positive net vendor payable/i);
  });

  it("42. Rejects NaN financial amount", () => {
    const res = runAccountingSimulation(
      {
        id: "t42",
        label: "NaN amount",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_nan",
        transactionDate: "2026-12-10",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: Number.NaN,
      },
      baseNgState()
    );
    expect(res.ok).toBe(false);
    expect(res.exceptionReason).toMatch(/finite numeric amount/i);
  });

  it("43. Eliminates maker-checker deadlock: Checker persona is checker-only (cannot author edits)", () => {
    expect(controller.permissions.canEditConfig).toBe(false);
    expect(controller.permissions.canApproveConfig).toBe(true);
    expect(maker.permissions.canEditConfig).toBe(true);
    expect(maker.permissions.canApproveConfig).toBe(false);
  });

  it("44. Rejects CSV UPDATE_METADATA when imported account_type differs from existing account", () => {
    const res = validateCsvAccountImport(
      [
        {
          rowNumber: 2,
          code: "6400",
          name: "Office Supplies Reclassified",
          accountType: "ASSET",
          externalAccountId: "EXT-NG-6400",
        },
      ],
      "le_ng",
      INITIAL_ACCOUNTS,
      INITIAL_SETTINGS.le_ng,
      "UPDATE_METADATA"
    );
    expect(res.valid).toBe(false);
    expect(res.rows[0].message).toMatch(/Account type mismatch/i);
  });

  it("45. Allows deactivating account with historical postings when zero active dependencies exist (preserving history)", () => {
    const state = baseNgState();
    // Create a historically posted account with no active mappings or bindings
    state.accounts.push({
      id: "acc_ng_old_unused",
      legalEntityId: "le_ng",
      code: "6990",
      name: "Old Travel (No Active Refs)",
      description: "",
      accountType: "EXPENSE",
      normalBalance: "DEBIT",
      postingOriginClass: "OPERATIONAL",
      externalAccountId: "EXT-NG-6990",
      isActive: true,
      isPostingAllowed: true,
      isControlAccount: false,
      hasPostings: true,
      requiredDimensions: { department: false, costCenter: false },
    });
    const impact = analyzeAccountDependencyImpact("acc_ng_old_unused", {
      ...state,
      exceptions: INITIAL_EXCEPTIONS,
    });
    expect(impact?.hasPostings).toBe(true);
    expect(impact?.blocked).toBe(false);
  });

  it("46. Retried dry-run simulation only reports duplicate when occurrence is explicitly recorded in simulated ledger", () => {
    const payload = {
      id: "t46",
      label: "Dry-run vs recorded",
      description: "",
      legalEntityId: "le_ng" as const,
      eventType: "EMPLOYEE_EXPENSE_APPROVED" as const,
      sourceOccurrenceId: "occ_dry_run_only",
      transactionDate: "2026-12-10",
      sourceType: "EXPENSE" as const,
      categoryId: "cat_travel",
      departmentId: "dept_ops",
      amount: 40000,
    };
    const state = baseNgState();
    const first = runAccountingSimulation(payload, state);
    const secondUnrecorded = runAccountingSimulation(payload, state);
    expect(first.ok).toBe(true);
    expect(secondUnrecorded.ok).toBe(true);

    state.processedIdempotencyKeys.push(first.idempotencyKey);
    const thirdRecorded = runAccountingSimulation(payload, state);
    expect(thirdRecorded.ok).toBe(false);
    expect(thirdRecorded.duplicateBlocked).toBe(true);
  });

  it("47. Explicit Period 13 targeting succeeds when Period 13 is OPEN", () => {
    const state = baseNgState();
    const p13 = state.periods.find((p) => p.id === "per_le_ng_2026_13")!;
    p13.status = "OPEN";
    const res = runAccountingSimulation(
      {
        id: "t47",
        label: "Explicit P13 Adjustment",
        description: "",
        legalEntityId: "le_ng",
        eventType: "EMPLOYEE_EXPENSE_APPROVED",
        sourceOccurrenceId: "occ_p13_adj",
        transactionDate: "2026-12-23",
        sourceType: "EXPENSE",
        categoryId: "cat_travel",
        departmentId: "dept_ops",
        amount: 75000,
        targetAdjustmentPeriodId: "per_le_ng_2026_13",
      },
      state
    );
    expect(res.ok).toBe(true);
    expect(res.resolvedAccountingDate).toBe("2026-12-31");
  });

  it("48. Generates and validates custom Feb–Jan fiscal year boundaries (fiscalYearStartMonth = 2)", () => {
    const febPeriods = buildFiscalYearPeriods(
      "le_gh",
      2026,
      "CUSTOM",
      true,
      undefined,
      2
    );
    expect(febPeriods[0].startDate).toBe("2026-02-01");
    expect(febPeriods[11].endDate).toBe("2027-01-31");
    expect(febPeriods[12].startDate).toBe("2027-01-31");
    const ghFebSettings = {
      ...INITIAL_SETTINGS.le_gh,
      fiscalCalendarType: "CUSTOM" as const,
      fiscalYearStartMonth: 2,
    };
    const res = validatePeriodContiguity(febPeriods, ghFebSettings);
    expect(res.ok).toBe(true);
  });
});
