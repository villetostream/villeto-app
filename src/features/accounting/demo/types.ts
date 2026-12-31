export type DemoLegalEntityId = "le_ng" | "le_gh";
export type WorkspaceSelection = DemoLegalEntityId | "all";

export type DemoPersonaRole = "MAKER" | "CHECKER" | "VIEWER";

export interface DemoPersona {
  id: string;
  role: DemoPersonaRole;
  name: string;
  title: string;
  description: string;
  permissions: {
    canEditConfig: boolean;
    canApproveConfig: boolean;
    canOpenPeriod: boolean;
    canResumePeriod: boolean;
    canHoldPeriod: boolean;
    canClosePeriod: boolean;
    canReopenPeriod: boolean;
    canPermanentlyClosePeriod: boolean;
    canApproveEntityConfig: boolean;
  };
}

export type LedgerAuthorityMode = "SUBLEDGER_EXPORT" | "STANDALONE_GL";
export type ClosedPeriodDatePolicy =
  | "HOLD_AS_EXCEPTION"
  | "ROLL_TO_FIRST_OPEN_PERIOD";
export type ApprovalMode = "MAKER_CHECKER" | "DIRECT_AUDITED";
export type EntityConfigMilestone =
  | "CONFIG_IN_PROGRESS"
  | "CONFIG_VALIDATED"
  | "CONFIG_APPROVED";

export interface DemoLegalEntity {
  id: DemoLegalEntityId;
  code: string;
  legalName: string;
  country: string;
  functionalCurrency: "NGN" | "GHS";
  currencySymbol: "₦" | "GH₵";
  simulatedErpLabel: string;
}

export interface AccountingSettings {
  legalEntityId: DemoLegalEntityId;
  functionalCurrency: "NGN" | "GHS";
  currencyLocked: boolean;
  fiscalCalendarType: "JAN_DEC" | "APR_MAR" | "CUSTOM";
  fiscalPeriodScope?: "LEGAL_ENTITY" | "SHARED_LEDGER";
  fiscalYearStartMonth?: number; // 1 = Jan .. 12 = Dec (e.g. 2 = Feb–Jan)
  allowFuturePeriodEarlyOpen: boolean;
  allowFutureDatePosting: boolean;
  goLiveCutoffDate: string; // YYYY-MM-DD
  ledgerAuthorityMode: LedgerAuthorityMode;
  externalConnectorId?: string;
  approvalMode: ApprovalMode;
  closedPeriodDatePolicy: ClosedPeriodDatePolicy; // Default HOLD_AS_EXCEPTION
  supportedDimensions: {
    department: boolean;
    costCenter: boolean;
  };
  configMilestone: EntityConfigMilestone;
  configApprovedBy?: string;
  configApprovedAt?: string;
}

export type AccountType =
  | "ASSET"
  | "LIABILITY"
  | "EQUITY"
  | "REVENUE"
  | "EXPENSE";

export type NormalBalance = "DEBIT" | "CREDIT";

export type PostingOriginClass =
  | "OPERATIONAL"
  | "INSTRUMENT"
  | "CONTROL_AP"
  | "CONTROL_EMP_AP"
  | "CONTROL_CLEARING"
  | "TAX"
  | "SUMMARY_HEADER";

export interface AccountingAccount {
  id: string;
  legalEntityId: DemoLegalEntityId;
  code: string;
  name: string;
  description: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  postingOriginClass: PostingOriginClass;
  parentAccountId?: string;
  externalAccountId?: string;
  isActive: boolean;
  isPostingAllowed: boolean;
  isControlAccount: boolean;
  hasPostings: boolean;
  requiredDimensions: {
    department: boolean;
    costCenter: boolean;
  };
}

export type ControlOrDefaultRoleCode =
  | "EMPLOYEE_PAYABLE"
  | "VENDOR_PAYABLE"
  | "PAYMENT_CLEARING"
  | "BANK_FEE_EXPENSE"
  | "REALIZED_FX_GAIN"
  | "REALIZED_FX_LOSS";

export interface EntityRoleAssignment {
  id: string;
  legalEntityId: DemoLegalEntityId;
  roleCode: ControlOrDefaultRoleCode;
  group: "CONTROL_SETTLEMENT" | "EXPENSE_FX_DEFAULTS";
  label: string;
  allowedAccountTypes: AccountType[];
  allowedPostingOriginClasses: PostingOriginClass[];
  accountId?: string;
  version: number;
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface AccountingInstrument {
  id: string;
  legalEntityId: DemoLegalEntityId;
  name: string;
  instrumentType: "BANK" | "WALLET";
  maskedNumber: string;
  currency: "NGN" | "GHS";
  isActive: boolean;
  glAccountId?: string;
}

export interface AccountingTaxCode {
  id: string;
  legalEntityId: DemoLegalEntityId;
  code: string;
  name: string;
  taxRole: "INPUT_VAT" | "OUTPUT_VAT" | "WHT_PAYABLE";
  ratePercent: number;
  allowedAccountTypes: AccountType[];
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo?: string;
  glAccountId?: string;
}

export interface SharedBusinessCategory {
  id: string;
  name: string;
  domain: "EXPENSE" | "PROCUREMENT";
  requiredSourceType: MappingSourceType;
  description: string;
}

export interface DimensionValue {
  id: string;
  dimension: "DEPARTMENT" | "COST_CENTER";
  code: string;
  name: string;
}

export type MappingSourceType = "EXPENSE" | "PROCUREMENT_BILL";

export type ConfigVersionStatus =
  | "PENDING"
  | "APPROVED_SCHEDULED"
  | "ACTIVE"
  | "SUPERSEDED"
  | "EXPIRED";

export interface AccountingMapping {
  id: string;
  legalEntityId: DemoLegalEntityId;
  categoryId: string;
  sourceType: MappingSourceType;
  departmentId?: string; // undefined = All Departments
  costCenterId?: string; // undefined = All Cost Centers
  accountId: string;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo?: string; // YYYY-MM-DD
  version: number;
  versionStatus: ConfigVersionStatus;
  changeRequestId?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export type PeriodStatus =
  | "FUTURE"
  | "OPEN"
  | "ON_HOLD"
  | "CLOSE_PENDING"
  | "CLOSED"
  | "PERMANENTLY_CLOSED";

export type PeriodType = "REGULAR" | "ADJUSTMENT";

export interface AccountingPeriod {
  id: string;
  legalEntityId: DemoLegalEntityId;
  fiscalYear: number;
  periodNumber: number; // 1..12 regular, 13 adjustment
  periodType: PeriodType;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: PeriodStatus;
  closedAt?: string;
  closedBy?: string;
  closeNote?: string;
  reopenedAt?: string;
  reopenedBy?: string;
  reopenReason?: string;
}

export type PlatformEventType =
  | "EMPLOYEE_EXPENSE_APPROVED"
  | "EMPLOYEE_REIMBURSED"
  | "VENDOR_BILL_APPROVED"
  | "VENDOR_PAYMENT_SETTLED"
  | "WALLET_TOP_UP"
  | "BANK_FEE_CHARGED"
  | "EMPLOYEE_ADVANCE_ISSUED"
  | "EMPLOYEE_ADVANCE_CLEARED"
  | "CORPORATE_CARD_EXPENSE"
  | "VENDOR_PREPAYMENT_ISSUED"
  | "VENDOR_PREPAYMENT_APPLIED";

export interface PlatformRuleTemplate {
  eventType: PlatformEventType;
  name: string;
  version: string;
  supportedInPhase1: boolean;
  deferredPhase?: string;
  description: string;
  requiredRoles: ControlOrDefaultRoleCode[];
  requiresCategoryMapping: boolean;
  requiresInstrumentBinding: boolean;
  optionalTaxRoles?: Array<"INPUT_VAT" | "WHT_PAYABLE">;
  debitBlueprint: string[];
  creditBlueprint: string[];
}

export interface EntityAccountingRule {
  id: string;
  legalEntityId: DemoLegalEntityId;
  eventType: PlatformEventType;
  pinnedTemplateVersion: string;
  enabled: boolean;
  effectiveFrom: string;
  effectiveTo?: string;
  versionStatus: ConfigVersionStatus;
  approvedBy?: string;
}

export type ChangeRequestStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN";

export interface ConfigChangeRequest {
  id: string;
  legalEntityId: DemoLegalEntityId;
  objectType:
    | "ACCOUNT_MAPPING"
    | "ACCOUNT_DEACTIVATION"
    | "ROLE_BINDING"
    | "CSV_IMPORT"
    | "RULE_ACTIVATION"
    | "ENTITY_SETTINGS";
  title: string;
  summary: string;
  beforeSnapshot: Record<string, string>;
  afterSnapshot: Record<string, string>;
  effectiveFrom: string;
  status: ChangeRequestStatus;
  requestedByPersonaId: string;
  requestedByName: string;
  requestedAt: string;
  reviewedByPersonaId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  payload?: unknown;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  legalEntityId: DemoLegalEntityId | "all";
  actorName: string;
  actorRole: DemoPersonaRole;
  action: string;
  detail: string;
  policyApplied?: string;
}

export interface DependencyImpactResult {
  accountId: string;
  accountCode: string;
  accountName: string;
  blocked: boolean;
  hasPostings: boolean;
  activeMappings: AccountingMapping[];
  scheduledMappings: AccountingMapping[];
  pendingChangeRequests: ConfigChangeRequest[];
  roleAssignments: EntityRoleAssignment[];
  instrumentBindings: AccountingInstrument[];
  taxBindings: AccountingTaxCode[];
  referencedExceptions: DemoAccountingException[];
}

export interface PreActivationCheckItem {
  id: string;
  title: string;
  severity: "BLOCKER" | "WARNING" | "PASS";
  detail: string;
  targetTab: "settings" | "coa" | "periods" | "rules" | "mappings";
}

export interface SimulatorPayload {
  id: string;
  label: string;
  description: string;
  legalEntityId: DemoLegalEntityId;
  eventType: PlatformEventType;
  sourceOccurrenceId: string;
  transactionDate: string; // YYYY-MM-DD
  sourceType: MappingSourceType;
  currency?: "NGN" | "GHS";
  categoryId?: string;
  departmentId?: string;
  costCenterId?: string;
  instrumentId?: string;
  targetWalletInstrumentId?: string;
  amount: number;
  inputVatAmount?: number;
  inputVatTaxCodeId?: string;
  whtAmount?: number;
  whtTaxCodeId?: string;
  forcedAccountId?: string; // Used to test cross-entity leakage attack
  targetAdjustmentPeriodId?: string; // Explicit Period 13 targeting
  closedPeriodOverridePolicy?: ClosedPeriodDatePolicy;
  closedPeriodAuditReason?: string;
}

export interface ResolutionTraceStep {
  step: number;
  name: string;
  status: "PASS" | "FAIL" | "WARN";
  detail: string;
}

export interface JournalPreviewLine {
  lineNo: number;
  accountId: string;
  accountCode: string;
  accountName: string;
  externalAccountId?: string;
  debit: number;
  credit: number;
  debitMinor: number;
  creditMinor: number;
  currency: "NGN" | "GHS";
  derivationSource: string;
}

export interface SimulationResult {
  ok: boolean;
  idempotencyKey: string;
  duplicateBlocked: boolean;
  resolvedAccountingDate: string;
  policyApplied?: ClosedPeriodDatePolicy;
  matchedMappingRank?: number;
  matchedMappingVersion?: number;
  pinnedRuleVersion?: string;
  steps: ResolutionTraceStep[];
  journalLines: JournalPreviewLine[];
  totalDebit: number;
  totalCredit: number;
  totalDebitMinor: number;
  totalCreditMinor: number;
  exceptionReason?: string;
}

export interface DemoAccountingException {
  id: string;
  legalEntityId: DemoLegalEntityId;
  sourceOccurrenceId: string;
  eventType: PlatformEventType;
  transactionDate: string;
  categoryName: string;
  referencedAccountId?: string;
  amount: number;
  currency: "NGN" | "GHS";
  reason: string;
  status: "OPEN" | "RESOLVED";
  payload: SimulatorPayload;
  createdAt: string;
  resolvedAt?: string;
}
