"use client";

import { create } from "zustand";
import {
  createInitialDemoState,
  DEMO_LEGAL_ENTITIES,
  DEMO_ROLES,
  generateApprovalStepsForBill,
  maskAccountNumber,
  type BillPayDemoState,
  type DemoApprovalStep,
  type DemoApprovalWorkflowRule,
  type DemoAuditEntry,
  type DemoBill,
  type DemoBillLineItem,
  type DemoChannelIntake,
  type DemoCompanyExpenseCardTx,
  type DemoFundingAccount,
  type DemoCompanyApCard,
  type DemoIpa,
  type DemoJournalEntry,
  type DemoOrgNotification,
  type DemoPayment,
  type DemoPaymentAttempt,
  type DemoPaymentAuthRule,
  type DemoPaymentInstruction,
  type DemoPolicyCheck,
  type DemoRecurringOccurrence,
  type DemoRecurringSchedule,
  type DemoSubmittedBankDetails,
  type DemoSubscriptionCard,
  type DemoVendor,
  type DemoVendorCredit,
} from "./demo-data";

export const EXTERNAL_SUPPLIERS_STORAGE_KEY = "villeto_billpay_demo_ext_suppliers_v3";

interface ExternalSupplierStoragePayload {
  vendors: DemoVendor[];
  orgNotifications: DemoOrgNotification[];
  updatedAt: number;
}

function persistExternalSupplierState(
  vendors: DemoVendor[],
  orgNotifications: DemoOrgNotification[],
) {
  if (typeof window === "undefined") return;
  try {
    const payload: ExternalSupplierStoragePayload = {
      vendors,
      orgNotifications,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(EXTERNAL_SUPPLIERS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or SSR errors
  }
}

function readExternalSupplierState(): ExternalSupplierStoragePayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(EXTERNAL_SUPPLIERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExternalSupplierStoragePayload;
    if (!Array.isArray(parsed?.vendors)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function evaluateRecurringVariance(
  absVariancePct: number,
  tolerancePercent: number,
): {
  outcome: "within_tolerance" | "finance_review" | "renewed_approval";
  tolerance: number;
  renewedThreshold: number;
} {
  const tolerance = Math.max(0, tolerancePercent);
  const renewedThreshold = Math.max(tolerance * 2, tolerance + 10);
  if (absVariancePct <= tolerance) {
    return { outcome: "within_tolerance", tolerance, renewedThreshold };
  }
  if (absVariancePct > renewedThreshold) {
    return { outcome: "renewed_approval", tolerance, renewedThreshold };
  }
  return { outcome: "finance_review", tolerance, renewedThreshold };
}

function resolveDemoEntityName(legalEntityId?: string): string {
  const matched = DEMO_LEGAL_ENTITIES.find((e) => e.id === legalEntityId);
  return matched?.legalName || DEMO_LEGAL_ENTITIES[0].legalName;
}

export function getSourceChannelLabel(source: DemoBill["source"]): string {
  switch (source) {
    case "vendor_portal":
      return "Vendor Portal";
    case "email_ocr":
      return "Email Inbox (ap@villeto.ng)";
    case "whatsapp":
      return "WhatsApp Bot";
    case "pdf_upload":
      return "PDF Upload";
    case "manual":
      return "Manual Entry";
    case "recurring_schedule":
      return "Recurring Contract";
  }
}

interface DemoActions {
  isEmptyMode: boolean;
  resetDemo: () => void;
  clearToZero: () => void;

  // Standard Bills & 3-Way Match
  intakeBillFromOcr: (input: {
    vendorId: string;
    invoiceNumber: string;
    amount: number;
    department: string;
    category: string;
    glAccount: string;
    dueDate: string;
    source?: DemoBill["source"];
    sourceChannelLabel?: string;
    supportType?: "non_po" | "po_backed" | "no_invoice_voucher";
    invoiceAttached?: boolean;
    voucherType?: "contract_lease" | "advance_deposit" | "statutory_fee" | "payment_voucher";
    voucherReference?: string;
    poNumber?: string;
    recurringScheduleId?: string;
  }) => { ok: boolean; duplicate?: boolean; message: string; billId?: string };

  // Multi-channel Intake & Vendor Portal
  submitVendorPortalInvoice: (input: {
    vendorId: string;
    invoiceNumber: string;
    amount: number;
    supportType: "po_backed" | "non_po";
    poNumber?: string;
    orderedQty?: number;
    receivedQty?: number;
    invoicedQty?: number;
    department: string;
    category: string;
    glAccount: string;
    dueDate: string;
    notes?: string;
  }) => {
    ok: boolean;
    duplicate?: boolean;
    exceptionHold?: boolean;
    message: string;
    billId?: string;
    billNumber?: string;
  };
  createChannelIntake: (input: {
    channel: "whatsapp" | "email_ocr" | "vendor_portal";
    senderLabel?: string;
    vendorId: string;
    invoiceNumber: string;
    amount: number;
    description: string;
    poNumber?: string;
  }) => { ok: boolean; intakeId?: string; message: string };
  convertIntakeToBill: (
    intakeId: string,
    mode: "standard_non_po" | "standard_po" | "recurring_match",
    options?: {
      scheduleId?: string;
      department?: string;
      category?: string;
      glAccount?: string;
      poNumber?: string;
    },
  ) => {
    ok: boolean;
    billId?: string;
    billNumber?: string;
    duplicate?: boolean;
    exceptionHold?: boolean;
    message: string;
  };
  submitBillForApproval: (billId: string) => { ok: boolean; message: string };
  approveBill: (billId: string, actor?: string) => { ok: boolean; message: string };
  approveBillStep: (
    billId: string,
    stepId: string,
    actorName?: string,
    comments?: string,
  ) => { ok: boolean; message: string; allApproved?: boolean };
  requestBillCorrection: (
    billId: string,
    reason: string,
    actorName?: string,
  ) => { ok: boolean; message: string };
  rejectBill: (billId: string, reason: string, actorName?: string) => void;
  resolveThreeWayAcceptReceived: (billId: string) => void;
  simulateRemainingDelivery: (billId: string) => void;
  applyVendorCreditNote: (billId: string, amount: number, reason: string) => void;
  createVendorCredit: (input: {
    vendorId: string;
    creditNoteNumber: string;
    amount: number;
    reason: string;
  }) => { ok: boolean; message: string };
  applyVendorCredit: (
    creditId: string,
    billId: string,
    amount: number,
  ) => { ok: boolean; message: string };

  // Recurring Bills
  createRecurringSchedule: (input: {
    name: string;
    vendorId: string;
    vendorName?: string;
    legalEntityId?: string;
    agreementId?: string;
    agreementCode?: string;
    poReference?: string;
    commitmentSource?: "standalone" | "contract" | "purchase_order";
    authorizedCommitmentLimit?: number;
    department: string;
    category: string;
    glAccount: string;
    frequency: "monthly" | "quarterly" | "yearly";
    amountType: "fixed" | "variable";
    expectedAmount: number;
    invoiceRequired: boolean;
    approvalMode: "each_occurrence" | "auto_within_tolerance";
    tolerancePercent: number;
    paymentMethod?: "bank_transfer" | "card";
    settlementInitiator?: "company" | "supplier" | "bank" | "external";
    settlementMethod?:
      | "bank_transfer"
      | "corporate_card"
      | "direct_debit"
      | "standing_instruction"
      | "external_payment";
    authorizationReference?: string;
    startDate?: string;
    endDate?: string | null;
    initialStatus?: "PENDING_APPROVAL" | "ACTIVE";
  }) => string;
  approveRecurringSchedule: (
    scheduleId: string,
    actorName?: string,
  ) => { ok: boolean; message: string };
  attachSupportingDocToOccurrence: (
    occurrenceId: string,
    docLabel: string,
  ) => { ok: boolean; message: string };
  toggleScheduleStatus: (scheduleId: string) => void;
  generateAndSimulateCycle: (scheduleId: string, actualAmount?: number) => string;

  // Corporate Subscription Cards & Corporate Card Logic -> Company Expenses
  issueSubscriptionCard: (input: {
    subscriptionName: string;
    vendorName: string;
    department: string;
    glAccount: string;
    accountableOwner: string;
    expectedAmount: number;
    monthlyLimit: number;
    perTransactionLimit: number;
  }) => void;
  toggleCardFreeze: (subscriptionId: string) => void;
  simulateSubscriptionCharge: (
    subscriptionId: string,
    amount: number,
  ) => { status: "cleared" | "declined"; message: string };
  resolveCardDecline: (
    subscriptionId: string,
    action: "increase_limit_approved" | "keep_restricted",
    newLimit?: number,
  ) => void;
  simulateEmployeeCardSwipe: (input: {
    merchant: string;
    description: string;
    cardOwner: string;
    cardLast4: string;
    department: string;
    category: string;
    amount: number;
    receiptAttached: boolean;
  }) => string;
  attachCardExpenseReceipt: (expenseId: string, fileName: string) => void;
  approveCompanyCardExpense: (expenseId: string) => void;

  // Phase 2: Recurring Schedules, Card Replacement & Expense Automation
  skipOccurrence: (
    occurrenceId: string,
    reason: string,
    actorName?: string,
  ) => { ok: boolean; message: string };
  updateRecurringScheduleSeries: (
    scheduleId: string,
    updates: Partial<DemoRecurringSchedule>,
    scope: "series" | "this_occurrence",
    occurrenceId?: string,
    meta?: { effectiveDate?: string; reason?: string; changedBy?: string },
  ) => { ok: boolean; message: string };
  replaceVirtualCard: (
    subscriptionId: string,
    reason: string,
    actorName?: string,
  ) => { ok: boolean; newCardLast4: string; message: string };
  settlePendingCardExpense: (
    expenseId: string,
    options?: { fxVariance?: number; bankFee?: number },
  ) => { ok: boolean; message: string };
  disputeCardExpense: (
    expenseId: string,
    reason: string,
  ) => { ok: boolean; message: string };

  // Payments, Dual Control & Reconciliation
  createPaymentRun: (input: {
    billIds: string[];
    fundingAccount: string;
    scheduledDate: string;
    batchName?: string;
  }) => { ok: boolean; paymentId?: string; message: string };
  releasePayment: (
    paymentId: string,
    releaserName?: string,
    mode?: "complete" | "awaiting_webhook" | "simulate_failure",
  ) => { ok: boolean; message: string };
  recordExternalPayment: (input: {
    billId: string;
    amount: number;
    paymentDate: string;
    reference: string;
    proofFileName?: string;
    memo?: string;
  }) => { ok: boolean; message: string };
  initiateBillPayment: (input: {
    billId: string;
    amount: number;
    fundingAccount: string;
    mode: "complete" | "awaiting_webhook" | "simulate_failure";
  }) => { ok: boolean; message: string };
  queryProviderStatus: (paymentId: string, outcome: "COMPLETED" | "FAILED") => void;
  retryFailedPayment: (paymentId: string) => void;
  approveVendorBankChange: (vendorId: string) => void;
  reconcileBankLine: (
    bankLineId: string,
    targetType: "ap_payment" | "card_expense",
    targetId: string,
  ) => void;

  // Phase 3: Governance, Role Switcher & Audit
  setCurrentDemoRole: (roleKey: string) => void;
  setActiveLegalEntityId: (entityId: string) => void;
  setCompanyCardCapabilityEnabled: (enabled: boolean) => void;
  addAuditLogEntry: (entry: Omit<DemoAuditEntry, "id" | "timestamp">) => void;
  updateVendorStatus: (vendorId: string, status: DemoVendor["status"]) => void;
  onboardVendor: (input: {
    name: string;
    category: string;
    verifiedBankName: string;
    verifiedAccountNumber: string;
    taxId?: string;
    contactEmail?: string;
  }) => { ok: boolean; vendorId: string };

  // Phase 4: Villeto-Aligned ERP Flows (3-Step Wizard, SRPO/IPA, V1 Payment Runs, Configuration)
  createStandardBillWizard: (input: {
    vendorMode: "existing" | "new_external";
    vendorId?: string;
    newVendorName?: string;
    newVendorCategory?: string;
    newVendorEmail?: string;
    billType: "invoice" | "non_invoice_voucher";
    supportType: "non_po" | "po_backed" | "no_invoice_voucher" | "internal_purchase_approval";
    invoiceNumber?: string;
    voucherType?: "contract_lease" | "advance_deposit" | "statutory_fee" | "payment_voucher";
    voucherReference?: string;
    poNumber?: string;
    ipaId?: string;
    department: string;
    paymentTermCode: string;
    dueDate: string;
    invoiceAttached: boolean;
    lines: DemoBillLineItem[];
    paymentMethod: "bank_transfer" | "company_card";
    beneficiaryName?: string;
    beneficiaryBank?: string;
    accountNumber?: string;
    sortCode?: string;
    submitImmediately: boolean;
  }) => { ok: boolean; billId?: string; billNumber?: string; message: string };
  createIpa: (input: {
    vendorName: string;
    department: string;
    category: string;
    glAccount: string;
    description: string;
    approvedAmount: number;
    validTo: string;
  }) => { ok: boolean; ipaId: string; srpoNumber: string };
  resolveMatchingException: (
    billId: string,
    action: "revise_to_accepted_qty" | "request_supplier_correction" | "override_variance",
    reason: string,
  ) => { ok: boolean; message: string };
  voidOrReverseBill: (billId: string, reason: string) => { ok: boolean; message: string };
  authorizePaymentRun: (paymentId: string) => { ok: boolean; message: string };
  exportPaymentRunBankFile: (paymentId: string) => { ok: boolean; message: string };
  recordInstructionManualPayment: (
    paymentId: string,
    instructionId: string,
    input: { bankReference: string; paymentDate: string; proofFileName?: string },
  ) => { ok: boolean; message: string };
  recordPaymentReturn: (paymentId: string, reason: string) => { ok: boolean; message: string };
  addApprovalWorkflowRule: (rule: Omit<DemoApprovalWorkflowRule, "id">) => void;
  toggleApprovalWorkflowRule: (ruleId: string) => void;
  addPaymentAuthRule: (rule: Omit<DemoPaymentAuthRule, "id">) => void;
  addFundingAccount: (account: Omit<DemoFundingAccount, "id">) => void;
  addCompanyApCard: (card: Omit<DemoCompanyApCard, "id">) => void;
  importBankStatementLine: (input: {
    date: string;
    description: string;
    reference: string;
    amount: number;
    channel: "NIP Bank Transfer" | "Card Settlement Feed";
  }) => { ok: boolean; message: string };
  reverseBankReconciliation: (bankLineId: string, reason: string) => { ok: boolean; message: string };

  // Phase 5: External Supplier Onboarding & Account Validation (Manual + Secure Link)
  createExternalSupplierManual: (input: {
    name: string;
    contactEmail: string;
    category: string;
    taxId?: string;
    bankName: string;
    bankCode: string;
    accountNumber: string;
    resolvedAccountName: string;
    nibssReference: string;
    nameMatchScore: number;
    verifiedAt: string;
    requireOrgApproval?: boolean;
  }) => {
    ok: boolean;
    vendorId: string;
    activated: boolean;
    ruleName: string;
    message: string;
  };
  createExternalSupplierWithSecureLink: (input: {
    name: string;
    contactEmail: string;
    category: string;
    taxId?: string;
  }) => {
    ok: boolean;
    vendorId: string;
    token: string;
    linkPath: string;
    message: string;
  };
  submitExternalSupplierLinkDetails: (
    token: string,
    details: {
      bankName: string;
      bankCode: string;
      accountNumber: string;
      resolvedAccountName: string;
      nibssReference: string;
      nameMatchScore: number;
      verifiedAt: string;
      submittedByName: string;
      submittedByEmail: string;
      businessRegNumber?: string;
      businessTaxId?: string;
      businessAddress?: string;
    },
  ) => { ok: boolean; vendorId?: string; message: string };
  requestNewExpiredLink: (token: string) => { ok: boolean; message: string };
  approveExternalSupplierDetails: (vendorId: string) => { ok: boolean; message: string };
  rejectExternalSupplierDetails: (
    vendorId: string,
    reason: string,
  ) => { ok: boolean; token?: string; message: string };
  resendExternalSupplierLink: (vendorId: string) => { ok: boolean; linkPath?: string; message: string };
  initiateExternalBankChangeWithLink: (
    vendorId: string,
    reason: string,
  ) => { ok: boolean; token?: string; linkPath?: string; message: string };
  initiateExternalBankChangeManual: (
    vendorId: string,
    details: {
      bankName: string;
      bankCode: string;
      accountNumber: string;
      resolvedAccountName: string;
      nibssReference: string;
      nameMatchScore: number;
      verifiedAt: string;
      reason: string;
    },
  ) => { ok: boolean; message: string };
  cancelExternalBankChange: (vendorId: string) => { ok: boolean; message: string };
  cancelExternalSupplierOnboarding: (vendorId: string) => { ok: boolean; message: string };
  markOrgNotificationRead: (notificationId: string) => void;
  markAllOrgNotificationsRead: () => void;
  syncExternalSuppliersFromStorage: () => void;
}

function evaluateCardPolicies(params: {
  amount: number;
  receiptAttached: boolean;
  category: string;
  subscriptionExpectedAmount?: number;
  existingTxs: DemoCompanyExpenseCardTx[];
  merchant: string;
  cardLast4: string;
}): DemoCompanyExpenseCardTx["policyEvaluation"] {
  const checks: DemoPolicyCheck[] = [];

  // Rule 1: Receipt requirement above ₦25,000
  if (params.amount > 25000 && !params.receiptAttached) {
    checks.push({
      id: `chk_rcpt_${Date.now()}`,
      ruleName: "Receipt Requirement (> ₦25,000)",
      outcome: "violation",
      message: "Receipt required for corporate card charges above ₦25,000.",
    });
  } else {
    checks.push({
      id: `chk_rcpt_${Date.now()}`,
      ruleName: "Receipt Requirement (> ₦25,000)",
      outcome: "pass",
      message: params.receiptAttached
        ? "Supporting receipt attached."
        : "Under ₦25,000 threshold; receipt optional.",
    });
  }

  // Rule 2: Duplicate charge detection
  const duplicate = params.existingTxs.some(
    (t) =>
      t.merchant.toLowerCase() === params.merchant.toLowerCase() &&
      t.cardLast4 === params.cardLast4 &&
      t.amount === params.amount,
  );
  if (duplicate) {
    checks.push({
      id: `chk_dup_${Date.now()}`,
      ruleName: "Duplicate Card Charge Check",
      outcome: "warning",
      message: `Duplicate charge detected: ${params.merchant} for ₦${params.amount.toLocaleString()} on *${params.cardLast4}.`,
    });
  }

  // Rule 3: Category / Subscription variance check
  if (params.subscriptionExpectedAmount && params.subscriptionExpectedAmount > 0) {
    const pct =
      ((params.amount - params.subscriptionExpectedAmount) /
        params.subscriptionExpectedAmount) *
      100;
    if (Math.abs(pct) > 15) {
      checks.push({
        id: `chk_var_${Date.now()}`,
        ruleName: "Subscription Variance Policy (±15%)",
        outcome: "warning",
        message: `Charged ₦${params.amount.toLocaleString()} vs expected ₦${params.subscriptionExpectedAmount.toLocaleString()} (${pct > 0 ? "+" : ""}${pct.toFixed(1)}%).`,
      });
    } else {
      checks.push({
        id: `chk_var_${Date.now()}`,
        ruleName: "Subscription Variance Policy (±15%)",
        outcome: "pass",
        message: "Matches contracted subscription expectation.",
      });
    }
  } else {
    if (params.amount > 200000) {
      checks.push({
        id: `chk_cap_${Date.now()}`,
        ruleName: "Single-Swipe Policy Cap (₦200,000)",
        outcome: "warning",
        message: "Exceeds ₦200,000 standard card cap — flagged for Finance review.",
      });
    } else {
      checks.push({
        id: `chk_cap_${Date.now()}`,
        ruleName: "Single-Swipe Policy Cap (₦200,000)",
        outcome: "pass",
        message: `Within ${params.category} category spending cap.`,
      });
    }
  }

  const hasViolation = checks.some((c) => c.outcome === "violation");
  const hasWarning = checks.some((c) => c.outcome === "warning");
  const status = hasViolation ? "violation" : hasWarning ? "flagged" : "compliant";
  const summary =
    status === "violation"
      ? "Auto-submitted to Pending · Blocked by Expense Policy"
      : status === "flagged"
      ? "Auto-submitted to Pending · Flagged for Finance Policy Review"
      : "Auto-submitted to Pending · Compliant with all Expense Policies";

  return { status, summary, checks };
}

export const useBillPayDemoStore = create<BillPayDemoState & DemoActions>((set, get) => ({
  ...createInitialDemoState(),
  isEmptyMode: false,

  resetDemo: () => {
    const fresh = createInitialDemoState();
    persistExternalSupplierState(fresh.vendors, fresh.orgNotifications);
    set({ ...fresh, isEmptyMode: false });
  },

  clearToZero: () =>
    set((state) => ({
      vendors: state.vendors,
      vendorCredits: [],
      bills: [],
      intakes: [],
      schedules: [],
      occurrences: [],
      subscriptionCards: [],
      companyCardExpenses: [],
      payments: [],
      bankLines: [],
      journals: [],
      isEmptyMode: true,
    })),

  intakeBillFromOcr: (input) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === input.vendorId);
    if (!vendor) return { ok: false, message: "Vendor not found." };

    const normalized = input.invoiceNumber.trim().toLowerCase();
    const existingDup = state.bills.find(
      (b) =>
        b.vendorId === input.vendorId &&
        b.invoiceNumber.trim().toLowerCase() === normalized,
    );

    const id = `bill_${Date.now()}`;
    const billNumber = `BILL-2026-${Math.floor(110 + Math.random() * 880)}`;
    const isNoInvoice = input.supportType === "no_invoice_voucher";
    const isPo = !isNoInvoice && input.supportType === "po_backed" && Boolean(input.poNumber?.trim());
    const source = input.source || (isNoInvoice ? "manual" : "pdf_upload");
    const sourceChannelLabel =
      input.sourceChannelLabel ||
      (isNoInvoice ? "Payment Voucher (No Invoice)" : getSourceChannelLabel(source));
    const usesExtraction =
      !isNoInvoice && (source === "email_ocr" || source === "pdf_upload" || source === "whatsapp");

    const newBill: DemoBill = {
      id,
      billNumber,
      invoiceNumber: input.invoiceNumber.trim(),
      vendorId: vendor.id,
      vendorName: vendor.name,
      entityName: "Villeto Nigeria Ltd",
      department: input.department,
      category: input.category,
      glAccount: input.glAccount,
      supportType: isNoInvoice ? "no_invoice_voucher" : isPo ? "po_backed" : "non_po",
      invoiceAttached: isNoInvoice ? false : input.invoiceAttached ?? true,
      voucherType: input.voucherType,
      voucherReference: input.voucherReference || (isNoInvoice ? input.invoiceNumber.trim() : undefined),
      source,
      sourceChannelLabel,
      invoiceDate: "2026-11-19",
      dueDate: input.dueDate,
      currency: "NGN",
      originalAmount: input.amount,
      creditApplied: 0,
      paidAmount: 0,
      outstandingAmount: input.amount,
      approvalStatus: "PENDING_APPROVAL",
      matchingStatus: existingDup ? "EXCEPTION_HOLD" : isPo ? "MATCHED" : "NOT_APPLICABLE",
      paymentStatus: "UNPAID",
      reconciliationStatus: "NOT_STARTED",
      ocrConfidence: usesExtraction ? 0.96 : undefined,
      duplicateWarning: existingDup
        ? `Possible duplicate of ${existingDup.billNumber} (${existingDup.invoiceNumber})`
        : undefined,
      recurringScheduleId: input.recurringScheduleId,
      poReference: isPo
        ? {
            poNumber: input.poNumber!.trim(),
            grNumber: `GR-2026-${Math.floor(100 + Math.random() * 89)}`,
            lines: [
              {
                id: `line_${Date.now()}`,
                itemName: `${input.category} Order`,
                unitPrice: input.amount,
                poOrderedQty: 1,
                grAcceptedQty: 1,
                grRejectedQty: 0,
                invoicedQty: 1,
              },
            ],
          }
        : undefined,
      timeline: [
        {
          id: `tl_${Date.now()}_1`,
          timestamp: "Just now",
          actor: isNoInvoice ? "AP Specialist" : sourceChannelLabel,
          action: isNoInvoice
            ? `Payment Voucher recorded without supplier invoice`
            : usesExtraction
            ? `Received via ${sourceChannelLabel} & extracted (96% confidence)`
            : `Bill recorded via ${sourceChannelLabel}`,
          detail: isNoInvoice
            ? `Authorized payment obligation (${input.voucherType ? input.voucherType.replace(/_/g, " ") : "direct voucher"}) — Ref: ${input.invoiceNumber.trim()}`
            : existingDup
            ? `Duplicate check flagged ${existingDup.billNumber}`
            : "Duplicate invoice check passed",
          kind: existingDup ? "danger" : "success",
        },
        {
          id: `tl_${Date.now()}_2`,
          timestamp: "Just now",
          actor: "Finance Officer",
          action: "Submitted for approval",
          detail: `${input.department} · ${input.glAccount}`,
          kind: "info",
        },
      ],
    };

    set({ bills: [newBill, ...state.bills], isEmptyMode: false });
    return {
      ok: true,
      duplicate: Boolean(existingDup),
      billId: id,
      message: existingDup
        ? `${billNumber} created with DUPLICATE WARNING against ${existingDup.billNumber}.`
        : `${billNumber} ingested & submitted for approval.`,
    };
  },

  submitBillForApproval: (billId: string) => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    if (bill.approvalStatus === "PENDING_APPROVAL" || bill.approvalStatus === "APPROVED") {
      return { ok: false, message: "Bill is already submitted or approved." };
    }

    const vendor = state.vendors.find((v) => v.id === bill.vendorId);
    const isVendorUnapproved = Boolean(
      vendor &&
        !vendor.verifiedAccountNumber &&
        (vendor.externalOnboardingStatus === "pending_payment_details" ||
          vendor.externalOnboardingStatus === "pending_org_approval" ||
          vendor.externalOnboardingStatus === "correction_requested"),
    );
    if (isVendorUnapproved) {
      return {
        ok: false,
        message: `Bill ${bill.billNumber} cannot be processed until ${bill.vendorName}'s business & bank details are verified and approved by Finance.`,
      };
    }

    const steps = generateApprovalStepsForBill({
      amount: bill.originalAmount,
      department: bill.department,
      vendorName: bill.vendorName,
    });

    set((state) => ({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              approvalStatus: "PENDING_APPROVAL",
              approvalSteps: steps,
              currentApprovalStepIndex: 0,
              correctionReason: undefined,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: "Finance Officer",
                  action: "Submitted for multi-tier approval",
                  detail: `Routing through ${steps.length} approval tier(s) based on ₦${bill.originalAmount.toLocaleString()} policy`,
                  kind: "info",
                },
              ],
            }
          : b,
      ),
    }));

    return { ok: true, message: `${bill.billNumber} submitted for ${steps.length}-tier approval.` };
  },

  approveBillStep: (billId, stepId, actorName, comments) => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    if (bill.createdByRole && bill.createdByRole === state.currentDemoRole) {
      return {
        ok: false,
        message:
          "Segregation of Duties (SoD): The bill creator cannot approve their own bill. Switch persona in the top Role switcher to review.",
      };
    }
    if (bill.matchingStatus === "EXCEPTION_HOLD") {
      return {
        ok: false,
        message: "Resolve the matching / variance / duplicate exception hold before approving.",
      };
    }

    const steps = bill.approvalSteps || [];
    const stepIdx = steps.findIndex((s) => s.id === stepId);
    if (stepIdx === -1) return { ok: false, message: "Approval step not found." };

    const targetStep = steps[stepIdx];
    if (stepIdx !== (bill.currentApprovalStepIndex || 0)) {
      return {
        ok: false,
        message: "Sequential approval enforced: previous approval tiers must be completed first.",
      };
    }

    // Resolve required persona roleKey for this sequential tier
    const rt = `${targetStep.roleTitle} ${targetStep.assignedToName}`.toLowerCase();
    const requiredRoleKey = rt.includes("cfo") || rt.includes("chief") || rt.includes("adebayo")
      ? "CFO"
      : rt.includes("treasury") || rt.includes("chioma")
      ? "TREASURY"
      : rt.includes("controller") || rt.includes("finance") || rt.includes("chidi")
      ? "FINANCE_CONTROLLER"
      : rt.includes("dept") || rt.includes("department") || rt.includes("ngozi") || rt.includes("manager")
      ? "DEPT_MGR"
      : null;

    if (requiredRoleKey && state.currentDemoRole !== requiredRoleKey) {
      const requiredProfile = DEMO_ROLES.find((r) => r.roleKey === requiredRoleKey);
      return {
        ok: false,
        message: `Sequential Role Gate: Step ${targetStep.stepNumber} must be approved by ${
          requiredProfile ? `${requiredProfile.name} (${requiredProfile.title})` : targetStep.roleTitle
        }. Switch your active Role to continue.`,
      };
    }

    const activeProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actor = activeProfile?.name || actorName || targetStep.assignedToName;

    const updatedSteps = steps.map((s, idx) =>
      idx === stepIdx
        ? {
            ...s,
            status: "APPROVED" as const,
            decidedAt: "Just now",
            comments: comments || s.comments,
          }
        : s,
    );

    const isAllApproved = updatedSteps.every((s) => s.status === "APPROVED");
    const nextStepIdx = isAllApproved ? updatedSteps.length : stepIdx + 1;

    let updatedJournals = state.journals;
    const obligationId = isAllApproved ? `obl_${Date.now().toString().slice(-6)}` : undefined;
    const journalId = isAllApproved ? `jrn_${Date.now()}` : undefined;
    if (isAllApproved && journalId) {
      const gross = bill.originalAmount;
      const vat = bill.vatAmount || 0;
      const wht = bill.whtAmount || 0;
      const netAp = Math.max(0, gross - wht);
      const expenseBase = Math.max(0, gross - vat);
      const journalLines = [
        { account: bill.glAccount, debit: expenseBase, credit: 0 },
        ...(vat > 0 ? [{ account: "1410 · Input VAT Recoverable", debit: vat, credit: 0 }] : []),
        { account: "2000 · Accounts Payable Control", debit: 0, credit: netAp },
        ...(wht > 0 ? [{ account: "2210 · Withholding Tax (WHT) Payable", debit: 0, credit: wht }] : []),
      ];
      const journal: DemoJournalEntry = {
        id: journalId,
        date: "2026-11-19",
        stage: "Bill Posting",
        sourceRef: bill.billNumber,
        memo: `Accrue approved payable (${obligationId}) — ${bill.vendorName} (${bill.invoiceNumber})`,
        lines: journalLines,
        status: "POSTED",
      };
      updatedJournals = [journal, ...state.journals];
    }

    set({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              ...(isAllApproved
                ? {
                    postingStatus: "posted" as const,
                    financialObligationId: obligationId,
                    journalEntryId: journalId,
                  }
                : {}),
              approvalSteps: updatedSteps,
              currentApprovalStepIndex: nextStepIdx,
              approvalStatus: isAllApproved ? "APPROVED" : "PENDING_APPROVAL",
              paymentStatus: isAllApproved && b.paymentStatus === "UNPAID" ? "AWAITING_RELEASE" : b.paymentStatus,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor,
                  action: `Step ${targetStep.stepNumber}: ${targetStep.roleTitle} Approved`,
                  detail: comments
                    ? comments
                    : isAllApproved
                    ? `Final approval granted. Bill posted to Accounts Payable; eligible for Payment Release.`
                    : `Approved by ${actor}. Routed to Step ${targetStep.stepNumber + 1}.`,
                  kind: "success",
                },
              ],
            }
          : b,
      ),
      journals: updatedJournals,
    });

    return {
      ok: true,
      allApproved: isAllApproved,
      message: isAllApproved
        ? `${bill.billNumber} fully approved and posted to Accounts Payable (Awaiting Payment Release).`
        : `Step ${targetStep.stepNumber} approved by ${actor}. Next approver notified.`,
    };
  },

  requestBillCorrection: (billId, reason, actorName = "Reviewing Approver") => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };

    set({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              approvalStatus: "CORRECTION_REQUESTED",
              correctionReason: reason,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: actorName,
                  action: "Correction Requested",
                  detail: reason,
                  kind: "warning",
                },
              ],
            }
          : b,
      ),
    });

    return { ok: true, message: `Correction requested for ${bill.billNumber}: "${reason}"` };
  },

  approveBill: (billId, actor = "Chidi Okafor (Finance Controller)") => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    if (bill.createdByRole && bill.createdByRole === state.currentDemoRole) {
      return {
        ok: false,
        message:
          "Segregation of Duties (SoD): The bill creator cannot approve their own bill. Switch persona in the top Role switcher to review.",
      };
    }
    if (bill.matchingStatus === "EXCEPTION_HOLD") {
      return {
        ok: false,
        message: "Resolve the matching / variance / duplicate exception hold before approving.",
      };
    }

    const steps = (bill.approvalSteps || []).map((s) => ({
      ...s,
      status: "APPROVED" as const,
      decidedAt: s.decidedAt || "Just now",
    }));

    const journal: DemoJournalEntry = {
      id: `jrn_${Date.now()}`,
      date: "2026-11-19",
      stage: "Bill Posting",
      sourceRef: bill.billNumber,
      memo: `Accrue approved payable — ${bill.vendorName} (${bill.invoiceNumber})`,
      lines: [
        { account: bill.glAccount, debit: bill.outstandingAmount + bill.paidAmount, credit: 0 },
        {
          account: "2000 · Accounts Payable",
          debit: 0,
          credit: bill.outstandingAmount + bill.paidAmount,
        },
      ],
      status: "POSTED",
    };

    set({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              approvalStatus: "APPROVED",
              approvalSteps: steps,
              currentApprovalStepIndex: steps.length,
              paymentStatus: b.paymentStatus === "UNPAID" ? "AWAITING_RELEASE" : b.paymentStatus,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor,
                  action: "All approval steps completed & posted to Accounts Payable",
                  detail: `DR ${b.glAccount} / CR 2000 AP for ₦${b.outstandingAmount.toLocaleString()} · Ready for Payment Release`,
                  kind: "success",
                },
              ],
            }
          : b,
      ),
      journals: [journal, ...state.journals],
    });
    return { ok: true, message: `${bill.billNumber} approved and posted to AP ledger (Ready for Release).` };
  },

  rejectBill: (billId, reason, actorName = "Approver") => {
    set((state) => ({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              approvalStatus: "REJECTED",
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: actorName,
                  action: "Bill rejected",
                  detail: reason,
                  kind: "danger",
                },
              ],
            }
          : b,
      ),
    }));
  },

  createVendorCredit: (input) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === input.vendorId);
    const newCredit: DemoVendorCredit = {
      id: `cred_${Date.now()}`,
      creditNoteNumber: input.creditNoteNumber.trim() || `CN-${Date.now().toString().slice(-4)}`,
      vendorId: input.vendorId,
      vendorName: vendor ? vendor.name : "Vendor",
      originalAmount: input.amount,
      remainingBalance: input.amount,
      issuedDate: "2026-11-19",
      reason: input.reason.trim() || "Supplier price adjustment / damaged goods credit",
      status: "AVAILABLE",
      allocations: [],
    };

    set({
      vendorCredits: [newCredit, ...state.vendorCredits],
    });

    return {
      ok: true,
      message: `Credit Note ${newCredit.creditNoteNumber} (₦${input.amount.toLocaleString()}) recorded for ${newCredit.vendorName}.`,
    };
  },

  applyVendorCredit: (creditId, billId, amount) => {
    const state = get();
    const credit = state.vendorCredits.find((c) => c.id === creditId);
    const bill = state.bills.find((b) => b.id === billId);
    if (!credit || !bill) return { ok: false, message: "Credit or bill not found." };
    if (amount <= 0 || amount > credit.remainingBalance) {
      return { ok: false, message: "Invalid credit allocation amount." };
    }
    if (amount > bill.outstandingAmount) {
      return { ok: false, message: "Credit applied cannot exceed bill outstanding amount." };
    }

    const nextCreditBalance = credit.remainingBalance - amount;
    const nextOutstanding = bill.outstandingAmount - amount;
    const nextCreditApplied = bill.creditApplied + amount;

    const offsetJournal: DemoJournalEntry = {
      id: `jrn_${Date.now()}`,
      date: "2026-11-19",
      stage: "Bill Posting",
      sourceRef: credit.creditNoteNumber,
      memo: `Apply Credit Note ${credit.creditNoteNumber} against ${bill.billNumber}`,
      lines: [
        { account: "2000 · Accounts Payable", debit: amount, credit: 0 },
        { account: "5100 · Purchase Adjustments & Vendor Credits", debit: 0, credit: amount },
      ],
      status: "POSTED",
    };

    set({
      vendorCredits: state.vendorCredits.map((c) =>
        c.id === creditId
          ? {
              ...c,
              remainingBalance: nextCreditBalance,
              status: nextCreditBalance === 0 ? "FULLY_EXHAUSTED" : "PARTIALLY_APPLIED",
              allocations: [
                ...c.allocations,
                {
                  billId: bill.id,
                  billNumber: bill.billNumber,
                  amountApplied: amount,
                  appliedDate: "2026-11-19",
                },
              ],
            }
          : c,
      ),
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              creditApplied: nextCreditApplied,
              outstandingAmount: nextOutstanding,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: "AP Specialist",
                  action: `Applied Vendor Credit Note ${credit.creditNoteNumber}`,
                  detail: `Offset ₦${amount.toLocaleString()} against bill payable balance. Remaining due: ₦${nextOutstanding.toLocaleString()}`,
                  kind: "success",
                },
              ],
            }
          : b,
      ),
      journals: [offsetJournal, ...state.journals],
    });

    return {
      ok: true,
      message: `₦${amount.toLocaleString()} from ${credit.creditNoteNumber} applied to ${bill.billNumber}. Remaining due: ₦${nextOutstanding.toLocaleString()}.`,
    };
  },

  resolveThreeWayAcceptReceived: (billId) => {
    set((state) => ({
      bills: state.bills.map((b) => {
        if (b.id !== billId || !b.poReference) return b;
        const eligibleTotal = b.poReference.lines.reduce(
          (sum, l) => sum + l.grAcceptedQty * l.unitPrice,
          0,
        );
        const creditNeeded = Math.max(0, b.originalAmount - eligibleTotal);
        return {
          ...b,
          creditApplied: creditNeeded,
          outstandingAmount: Math.max(0, eligibleTotal - b.paidAmount),
          matchingStatus: "MATCHED",
          timeline: [
            ...b.timeline,
            {
              id: `tl_${Date.now()}`,
              timestamp: "Just now",
              actor: "AP Specialist",
              action: "Accepted receipt-verified quantity & applied Vendor Credit",
              detail: `Approved ₦${eligibleTotal.toLocaleString()} (18 units) · Credit Note ₦${creditNeeded.toLocaleString()} preserved separately`,
              kind: "success",
            },
          ],
        };
      }),
    }));
  },

  simulateRemainingDelivery: (billId) => {
    set((state) => ({
      bills: state.bills.map((b) => {
        if (b.id !== billId || !b.poReference) return b;
        return {
          ...b,
          matchingStatus: "MATCHED",
          poReference: {
            ...b.poReference,
            grNumber: `${b.poReference.grNumber} + GR-2026-094`,
            lines: b.poReference.lines.map((l) => ({
              ...l,
              grAcceptedQty: l.poOrderedQty,
            })),
          },
          timeline: [
            ...b.timeline,
            {
              id: `tl_${Date.now()}`,
              timestamp: "Just now",
              actor: "Receiving Officer",
              action: "Goods Receipt GR-2026-094 recorded remaining 2 units",
              detail: "3-Way Match passed (20 PO = 20 Received = 20 Invoiced)",
              kind: "success",
            },
          ],
        };
      }),
    }));
  },

  applyVendorCreditNote: (billId, amount, reason) => {
    set((state) => ({
      bills: state.bills.map((b) => {
        if (b.id !== billId) return b;
        const nextCredit = b.creditApplied + amount;
        const nextOutstanding = Math.max(0, b.originalAmount - nextCredit - b.paidAmount);
        return {
          ...b,
          creditApplied: nextCredit,
          outstandingAmount: nextOutstanding,
          matchingStatus:
            b.matchingStatus === "EXCEPTION_HOLD" ? "MATCHED" : b.matchingStatus,
          timeline: [
            ...b.timeline,
            {
              id: `tl_${Date.now()}`,
              timestamp: "Just now",
              actor: "AP Specialist",
              action: `Applied Vendor Credit Note (-₦${amount.toLocaleString()})`,
              detail: `${reason} · Original invoice ₦${b.originalAmount.toLocaleString()} preserved`,
              kind: "info",
            },
          ],
        };
      }),
    }));
  },

  createRecurringSchedule: (input) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === input.vendorId);
    const resolvedVendorId = vendor?.id || input.vendorId || `vnd_ext_${Date.now()}`;
    const resolvedVendorName = vendor?.name || input.vendorName?.trim() || "External Vendor";
    const resolvedEntityId =
      input.legalEntityId ||
      (state.activeLegalEntityId !== "all" ? state.activeLegalEntityId : "le_ng");
    const status = input.initialStatus ?? "PENDING_APPROVAL";
    const id = `rec_${Date.now()}`;
    const nextDate = input.startDate || "2026-12-25";
    const resolvedSettlementMethod =
      input.settlementMethod ||
      (input.paymentMethod === "card" ? "corporate_card" : "bank_transfer");
    const resolvedInitiator =
      input.settlementInitiator ||
      (resolvedSettlementMethod === "corporate_card" ||
      resolvedSettlementMethod === "direct_debit"
        ? "supplier"
        : resolvedSettlementMethod === "standing_instruction"
        ? "bank"
        : resolvedSettlementMethod === "external_payment"
        ? "external"
        : "company");
    const resolvedAuthRef =
      input.authorizationReference ||
      (resolvedSettlementMethod === "corporate_card"
        ? "Corporate P-Card (Reconcile-Only)"
        : resolvedSettlementMethod === "external_payment"
        ? "External Payment Evidence Required"
        : vendor?.verifiedBankName
        ? `${vendor.verifiedBankName} ${maskAccountNumber(vendor.verifiedAccountNumber)} (Verified)`
        : "Verified Supplier Bank Account");
    const resolvedCommitmentSource =
      input.commitmentSource ||
      (input.poReference
        ? "purchase_order"
        : input.agreementCode || input.agreementId
        ? "contract"
        : "standalone");

    const schedule: DemoRecurringSchedule = {
      id,
      name: input.name,
      vendorId: resolvedVendorId,
      vendorName: resolvedVendorName,
      legalEntityId: resolvedEntityId,
      agreementId: input.agreementId,
      agreementCode: input.agreementCode,
      poReference: input.poReference,
      commitmentSource: resolvedCommitmentSource,
      authorizedCommitmentLimit: input.authorizedCommitmentLimit,
      cumulativeBilledAmount: 0,
      poContractConflict: null,
      version: 1,
      effectiveFrom: input.startDate || "2026-12-01",
      versionHistory: [
        {
          version: 1,
          effectiveDate: input.startDate || "2026-12-01",
          expectedAmount: input.expectedAmount,
          tolerancePercent: input.tolerancePercent,
          changedBy: "Finance Admin",
          reason: "Initial recurring agreement setup",
        },
      ],
      department: input.department,
      category: input.category,
      glAccount: input.glAccount,
      frequency: input.frequency,
      billingDay: 25,
      amountType: input.amountType,
      expectedAmount: input.expectedAmount,
      invoiceRequired: input.invoiceRequired,
      approvalMode: input.approvalMode,
      tolerancePercent: input.tolerancePercent,
      paymentMethod: input.paymentMethod || (resolvedSettlementMethod === "corporate_card" ? "card" : "bank_transfer"),
      settlementInitiator: resolvedInitiator,
      settlementMethod: resolvedSettlementMethod,
      authorizationReference: resolvedAuthRef,
      invoiceFreeAccountingPolicy: !input.invoiceRequired
        ? {
            vatRecoverable: false,
            whtRate: 10,
            whtLabel: "10% WHT — Rent / Service Schedule",
            requiredSupportingDoc: "Approved Agreement & Internal Payment Voucher",
            entityAllowed: true,
          }
        : undefined,
      startDate: input.startDate || "2026-12-01",
      endDate: input.endDate ?? null,
      status,
      nextOccurrenceDate: nextDate,
      totalPaidToDate: 0,
      cycleProgressPercent: 0,
    };

    const nextOccurrences =
      status === "ACTIVE"
        ? [
            {
              id: `occ_${Date.now()}_init`,
              scheduleId: id,
              periodLabel: `Scheduled Cycle (${nextDate})`,
              expectedDate: nextDate,
              agreementVersion: 1,
              expectedAmount: input.expectedAmount,
              actualAmount: null,
              variancePercent: null,
              variancePolicyOutcome: null,
              invoiceAttached: false,
              supportingDocuments: [],
              billId: null,
              settlementStatus: "pending" as const,
              status: (input.invoiceRequired
                ? "AWAITING_INVOICE"
                : "UPCOMING") as DemoRecurringOccurrence["status"],
            },
            ...state.occurrences,
          ]
        : state.occurrences;

    set({ schedules: [schedule, ...state.schedules], occurrences: nextOccurrences });
    return id;
  },

  approveRecurringSchedule: (scheduleId, actorName) => {
    const state = get();
    const schedule = state.schedules.find((s) => s.id === scheduleId);
    if (!schedule) return { ok: false, message: "Recurring schedule not found." };
    if (schedule.status !== "PENDING_APPROVAL") {
      return { ok: false, message: "Schedule is already active or not awaiting approval." };
    }
    const roleProfile =
      DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole) || DEMO_ROLES[1];
    const approver = actorName || `${roleProfile.name} (${roleProfile.title})`;
    const hasOpenOccurrence = state.occurrences.some(
      (o) =>
        o.scheduleId === scheduleId &&
        (o.status === "UPCOMING" || o.status === "AWAITING_INVOICE") &&
        !o.billId,
    );
    const nextOccurrences = hasOpenOccurrence
      ? state.occurrences
      : [
          {
            id: `occ_${Date.now()}_act`,
            scheduleId: schedule.id,
            periodLabel: `Scheduled Cycle (${schedule.nextOccurrenceDate})`,
            expectedDate: schedule.nextOccurrenceDate,
            agreementVersion: schedule.version || 1,
            expectedAmount: schedule.expectedAmount,
            actualAmount: null,
            variancePercent: null,
            variancePolicyOutcome: null,
            invoiceAttached: false,
            supportingDocuments: [],
            billId: null,
            settlementStatus: "pending" as const,
            status: (schedule.invoiceRequired
              ? "AWAITING_INVOICE"
              : "UPCOMING") as DemoRecurringOccurrence["status"],
          },
          ...state.occurrences,
        ];

    set({
      schedules: state.schedules.map((s) =>
        s.id === scheduleId ? { ...s, status: "ACTIVE" } : s,
      ),
      occurrences: nextOccurrences,
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          timestamp: "Just now",
          actor: approver,
          actorRole: roleProfile.title,
          action: "Approved & Activated Recurring Agreement",
          entityType: "RECURRING",
          entityReference: schedule.name,
          details: `Approved recurring commitment v${schedule.version || 1} for ${schedule.vendorName} (₦${schedule.expectedAmount.toLocaleString()} / ${schedule.frequency}, ±${schedule.tolerancePercent}% tolerance). Individual bills remain subject to separate Bill Approval and Payment Authorization.`,
          status: "SUCCESS",
        },
        ...state.auditLogs,
      ],
    });
    return {
      ok: true,
      message: `Approved and activated "${schedule.name}" (v${schedule.version || 1}). Individual bills still require separate bill approval.`,
    };
  },

  attachSupportingDocToOccurrence: (occurrenceId, docLabel) => {
    const state = get();
    const occ = state.occurrences.find((o) => o.id === occurrenceId);
    if (!occ) return { ok: false, message: "Occurrence not found." };
    const trimmed = docLabel.trim();
    if (!trimmed) return { ok: false, message: "Document reference is required." };
    set({
      occurrences: state.occurrences.map((o) =>
        o.id === occurrenceId
          ? {
              ...o,
              invoiceAttached: true,
              supportingDocuments: [...(o.supportingDocuments || []), trimmed],
            }
          : o,
      ),
    });
    return {
      ok: true,
      message: `Attached "${trimmed}" as supporting evidence to ${occ.periodLabel} (1 occurrence → 1 payable preserved).`,
    };
  },

  toggleScheduleStatus: (scheduleId) => {
    set((state) => ({
      schedules: state.schedules.map((s) =>
        s.id === scheduleId && (s.status === "ACTIVE" || s.status === "PAUSED")
          ? { ...s, status: s.status === "ACTIVE" ? "PAUSED" : "ACTIVE" }
          : s,
      ),
    }));
  },

  generateAndSimulateCycle: (scheduleId, actualAmount) => {
    const state = get();
    const schedule = state.schedules.find((s) => s.id === scheduleId);
    if (!schedule) return "Schedule not found";
    if (schedule.status === "PENDING_APPROVAL") {
      return "HOLD: Recurring agreement must be approved and activated before generating bills.";
    }
    if (schedule.status !== "ACTIVE") {
      return `HOLD: Schedule is ${schedule.status.toLowerCase()}. Resume it before generating a cycle.`;
    }

    const openOccurrence = state.occurrences.find(
      (o) =>
        o.scheduleId === schedule.id &&
        (o.status === "UPCOMING" || o.status === "AWAITING_INVOICE") &&
        !o.billId,
    );

    // Idempotency invariant: 1 occurrence -> 1 bill for the same billing period
    if (!openOccurrence) {
      const existingCycleOcc = state.occurrences.find(
        (o) =>
          o.scheduleId === schedule.id &&
          o.expectedDate === schedule.nextOccurrenceDate &&
          Boolean(o.billId) &&
          o.status !== "SKIPPED",
      );
      if (existingCycleOcc) {
        return `HOLD: Idempotency guard blocked duplicate generation — a payable already exists for cycle ${existingCycleOcc.periodLabel} (${schedule.nextOccurrenceDate}). Attach additional documents as supporting evidence instead.`;
      }
    }

    const usedAmount = actualAmount ?? openOccurrence?.expectedAmount ?? schedule.expectedAmount;
    const expectedBase = openOccurrence?.expectedAmount ?? schedule.expectedAmount;
    const variancePct =
      expectedBase > 0 ? ((usedAmount - expectedBase) / expectedBase) * 100 : 0;
    const absVar = Math.abs(variancePct);

    const { outcome: varianceOutcome, tolerance, renewedThreshold } =
      evaluateRecurringVariance(absVar, schedule.tolerancePercent);

    // PO / Contract commitment cap & conflict validation
    const hasConflict = Boolean(schedule.poContractConflict);
    const currentCumulative = schedule.cumulativeBilledAmount ?? 0;
    const capExceeded =
      schedule.authorizedCommitmentLimit != null &&
      currentCumulative + usedAmount > schedule.authorizedCommitmentLimit;
    const commitmentException = hasConflict || capExceeded;

    const resolvedEntityId =
      schedule.legalEntityId ||
      (state.activeLegalEntityId !== "all" ? state.activeLegalEntityId : "le_ng");
    const entityName = resolveDemoEntityName(resolvedEntityId);

    const isReconcileOnly =
      schedule.settlementInitiator === "supplier" ||
      schedule.settlementInitiator === "bank" ||
      schedule.settlementInitiator === "external";

    const whtRate = !schedule.invoiceRequired
      ? (schedule.invoiceFreeAccountingPolicy?.whtRate ?? 10)
      : 0;
    const whtAmount = whtRate > 0 ? Math.round((usedAmount * whtRate) / 100) : 0;
    const netVendorPayable = usedAmount - whtAmount;

    const billId = `bill_rec_${Date.now()}`;
    const billNumber = `BILL-2026-${Math.floor(200 + Math.random() * 790)}`;
    const autoApprove =
      !commitmentException &&
      schedule.approvalMode === "auto_within_tolerance" &&
      varianceOutcome === "within_tolerance" &&
      (!schedule.invoiceRequired || actualAmount !== undefined);

    const generatedDocRef = schedule.invoiceRequired
      ? `INV-SIM-${Math.floor(1000 + Math.random() * 8999)}`
      : `INT-VOUCHER-${schedule.id.slice(-3).toUpperCase()}-V${schedule.version || 1}`;

    const newBill: DemoBill = {
      id: billId,
      billNumber,
      invoiceNumber: generatedDocRef,
      vendorId: schedule.vendorId,
      vendorName: schedule.vendorName,
      legalEntityId: resolvedEntityId,
      entityName,
      department: schedule.department,
      category: schedule.category,
      glAccount: schedule.glAccount,
      supportType:
        schedule.commitmentSource === "purchase_order"
          ? "po_backed"
          : schedule.invoiceRequired
          ? "non_po"
          : "no_invoice_voucher",
      voucherType: schedule.invoiceRequired ? undefined : "contract_lease",
      source: "recurring_schedule",
      sourceChannelLabel: isReconcileOnly
        ? "Recurring · Reconcile-Only (No Second Payment)"
        : schedule.invoiceRequired
        ? "Recurring Agreement · Invoice-Driven"
        : "Recurring Schedule · Internal Bill (Not Tax Invoice)",
      invoiceDate: "2026-12-01",
      dueDate: "2026-12-15",
      currency: "NGN",
      originalAmount: usedAmount,
      subtotalAmount: usedAmount,
      vatAmount: 0,
      whtAmount,
      netVendorPayable,
      creditApplied: 0,
      paidAmount: 0,
      outstandingAmount: usedAmount,
      approvalStatus: autoApprove ? "APPROVED" : "PENDING_APPROVAL",
      matchingStatus:
        !commitmentException && varianceOutcome === "within_tolerance"
          ? "MATCHED"
          : "EXCEPTION_HOLD",
      paymentStatus: "UNPAID",
      reconciliationStatus: "NOT_STARTED",
      recurringScheduleId: schedule.id,
      timeline: [
        {
          id: `tl_${Date.now()}_a`,
          timestamp: "Just now",
          actor: "Recurring Scheduler",
          action: `Generated independent bill ${billNumber} (Agreement v${schedule.version || 1})`,
          detail: commitmentException
            ? hasConflict
              ? `PO / Contract conflict detected: ${schedule.poContractConflict}`
              : `Authorized ${schedule.commitmentSource === "purchase_order" ? "PO" : "Contract"} cap exceeded (Remaining ₦${Math.max(0, (schedule.authorizedCommitmentLimit || 0) - currentCumulative).toLocaleString()} vs Billed ₦${usedAmount.toLocaleString()})`
            : schedule.invoiceRequired
            ? `Invoice attached · Expected ₦${expectedBase.toLocaleString()}, Actual ₦${usedAmount.toLocaleString()} (${variancePct >= 0 ? "+" : ""}${variancePct.toFixed(1)}% vs ±${tolerance}% tolerance)${isReconcileOnly ? " · Reconcile-only settlement (no company transfer initiated)" : ""}`
            : `Internal payment document (VAT not recoverable; ${whtRate}% WHT = ₦${whtAmount.toLocaleString()}, Net Payable ₦${netVendorPayable.toLocaleString()})`,
          kind:
            !commitmentException && varianceOutcome === "within_tolerance"
              ? "success"
              : commitmentException || varianceOutcome === "renewed_approval"
              ? "danger"
              : "warning",
        },
      ],
    };

    const nextOccurrences = openOccurrence
      ? state.occurrences.map((o) =>
          o.id === openOccurrence.id
            ? {
                ...o,
                agreementVersion: schedule.version || 1,
                actualAmount: usedAmount,
                variancePercent: Number(variancePct.toFixed(1)),
                variancePolicyOutcome: varianceOutcome,
                invoiceAttached: !schedule.invoiceRequired || actualAmount !== undefined,
                supportingDocuments: [
                  ...(o.supportingDocuments || []),
                  `${generatedDocRef}.pdf`,
                ],
                billId,
                settlementStatus: "pending" as const,
                status: (!commitmentException && varianceOutcome === "within_tolerance"
                  ? "BILL_CREATED"
                  : "VARIANCE_HOLD") as DemoRecurringOccurrence["status"],
              }
            : o,
        )
      : [
          {
            id: `occ_${Date.now()}`,
            scheduleId: schedule.id,
            periodLabel: `Cycle (${schedule.nextOccurrenceDate})`,
            expectedDate: schedule.nextOccurrenceDate,
            agreementVersion: schedule.version || 1,
            expectedAmount: expectedBase,
            actualAmount: usedAmount,
            variancePercent: Number(variancePct.toFixed(1)),
            variancePolicyOutcome: varianceOutcome,
            invoiceAttached: !schedule.invoiceRequired || actualAmount !== undefined,
            supportingDocuments: [`${generatedDocRef}.pdf`],
            billId,
            settlementStatus: "pending" as const,
            status: (!commitmentException && varianceOutcome === "within_tolerance"
              ? "BILL_CREATED"
              : "VARIANCE_HOLD") as DemoRecurringOccurrence["status"],
          },
          ...state.occurrences,
        ];

    const nextJournals = [...state.journals];
    if (autoApprove) {
      nextJournals.unshift({
        id: `jrn_${Date.now()}`,
        date: "2026-12-01",
        stage: "Bill Posting",
        sourceRef: billNumber,
        memo: `Auto-approved recurring bill — ${schedule.name}`,
        lines: [
          { account: schedule.glAccount, debit: usedAmount, credit: 0 },
          { account: "2000 · Accounts Payable", debit: 0, credit: usedAmount },
        ],
        status: "POSTED",
      });
    }

    set({
      bills: [newBill, ...state.bills],
      occurrences: nextOccurrences,
      schedules: state.schedules.map((s) =>
        s.id === schedule.id
          ? { ...s, cumulativeBilledAmount: (s.cumulativeBilledAmount ?? 0) + usedAmount }
          : s,
      ),
      journals: nextJournals,
    });

    if (hasConflict) {
      return `HOLD: PO / Contract terms conflict detected! ${billNumber} placed on EXCEPTION HOLD.`;
    }
    if (capExceeded) {
      return `HOLD: Authorized commitment limit exceeded (Cap ₦${schedule.authorizedCommitmentLimit?.toLocaleString()})! ${billNumber} placed on EXCEPTION HOLD.`;
    }
    if (varianceOutcome === "renewed_approval") {
      return `Variance ${variancePct >= 0 ? "+" : ""}${variancePct.toFixed(1)}% (>±${renewedThreshold}% limit) detected! ${billNumber} placed on RENEWED APPROVAL HOLD.`;
    }
    if (varianceOutcome === "finance_review") {
      return `Variance ${variancePct >= 0 ? "+" : ""}${variancePct.toFixed(1)}% (exceeds ±${tolerance}% tolerance) detected! ${billNumber} routed to Finance Review.`;
    }
    return autoApprove
      ? `Cycle generated & auto-approved (${billNumber}) within ±${tolerance}% tolerance.`
      : `Cycle generated (${billNumber}) under Agreement v${schedule.version || 1} and queued for separate Bill Approval.`;
  },

  issueSubscriptionCard: (input) => {
    const cardLast4 = String(Math.floor(1000 + Math.random() * 8999));
    const sub: DemoSubscriptionCard = {
      id: `sub_${Date.now()}`,
      subscriptionName: input.subscriptionName,
      vendorName: input.vendorName,
      department: input.department,
      glAccount: input.glAccount,
      cardLast4,
      cardType: "VIRTUAL",
      issuerCardholder: "Villeto Nigeria Ltd (Corporate Program)",
      accountableOwner: input.accountableOwner,
      cardAdmin: "Amina Bello (Finance Admin)",
      cadence: "monthly",
      expectedAmount: input.expectedAmount,
      monthlyLimit: input.monthlyLimit,
      perTransactionLimit: input.perTransactionLimit,
      latestChargeAmount: 0,
      remainingLimit: input.monthlyLimit,
      nextRenewalDate: "2026-12-20",
      cardStatus: "ACTIVE",
      subscriptionStatus: "ACTIVE",
      declineAlert: null,
    };
    set((state) => ({ subscriptionCards: [sub, ...state.subscriptionCards] }));
  },

  toggleCardFreeze: (subscriptionId) => {
    set((state) => ({
      subscriptionCards: state.subscriptionCards.map((s) =>
        s.id === subscriptionId
          ? { ...s, cardStatus: s.cardStatus === "ACTIVE" ? "FROZEN" : "ACTIVE" }
          : s,
      ),
    }));
  },

  simulateSubscriptionCharge: (subscriptionId, amount) => {
    const state = get();
    const sub = state.subscriptionCards.find((s) => s.id === subscriptionId);
    if (!sub) return { status: "declined", message: "Subscription card not found." };

    if (sub.cardStatus === "FROZEN") {
      const alert = {
        attemptedAmount: amount,
        difference: amount,
        timestamp: "Just now",
        reason: `Card *${sub.cardLast4} is FROZEN — issuer blocked charge without cancelling subscription record.`,
      };
      set({
        subscriptionCards: state.subscriptionCards.map((s) =>
          s.id === subscriptionId
            ? { ...s, subscriptionStatus: "FAILED_RENEWAL", declineAlert: alert }
            : s,
        ),
      });
      return { status: "declined", message: alert.reason };
    }

    if (amount > sub.monthlyLimit || amount > sub.perTransactionLimit) {
      const diff = amount - sub.expectedAmount;
      const alert = {
        attemptedAmount: amount,
        difference: diff,
        timestamp: "Just now",
        reason: `Issuer declined ₦${amount.toLocaleString()} (exceeds card limit ₦${sub.monthlyLimit.toLocaleString()} / per-tx ₦${sub.perTransactionLimit.toLocaleString()}). Limit NOT auto-increased.`,
      };
      set({
        subscriptionCards: state.subscriptionCards.map((s) =>
          s.id === subscriptionId
            ? { ...s, subscriptionStatus: "FAILED_RENEWAL", declineAlert: alert }
            : s,
        ),
      });
      return { status: "declined", message: alert.reason };
    }

    // Cleared charge -> Auto-ingest into Company Expenses tab & evaluate policies!
    const policyEvaluation = evaluateCardPolicies({
      amount,
      receiptAttached: true,
      category: "Cloud & SaaS Subscriptions",
      subscriptionExpectedAmount: sub.expectedAmount,
      existingTxs: state.companyCardExpenses,
      merchant: sub.vendorName,
      cardLast4: sub.cardLast4,
    });

    const txId = `exp_card_${Date.now()}`;
    const provRef = `prov_txn_${Math.floor(100000 + Math.random() * 899999)}`;
    const priceChanged = amount > sub.expectedAmount * 1.15;

    const newExpense: DemoCompanyExpenseCardTx = {
      id: txId,
      providerTxId: provRef,
      merchant: sub.vendorName,
      description: `${sub.subscriptionName} Cycle Charge`,
      cardLast4: sub.cardLast4,
      cardOwner: `${sub.accountableOwner} (Accountable Owner)`,
      department: sub.department,
      category: "Software & SaaS",
      glAccount: sub.glAccount,
      amount,
      currency: "NGN",
      transactionDate: "2026-11-19",
      clearingStatus: "CLEARED",
      workflowState: policyEvaluation.status === "compliant" ? "pending" : "flagged",
      autoSubmitted: true,
      linkedSubscriptionId: sub.id,
      receiptAttached: true,
      receiptFileName: `${sub.vendorName.toLowerCase().replace(/\s+/g, "-")}-charge.pdf`,
      policyEvaluation,
      reconciliationStatus: "PENDING",
    };

    const newBankLine = {
      id: `bnk_${Date.now()}`,
      date: "2026-11-19",
      description: `CARD SETTLEMENT / ${sub.vendorName.toUpperCase()} *${sub.cardLast4}`,
      reference: provRef,
      amount,
      channel: "Card Settlement Feed" as const,
      status: "UNMATCHED" as const,
    };

    set({
      subscriptionCards: state.subscriptionCards.map((s) =>
        s.id === subscriptionId
          ? {
              ...s,
              latestChargeAmount: amount,
              remainingLimit: Math.max(0, s.monthlyLimit - amount),
              subscriptionStatus: priceChanged ? "PRICE_CHANGED" : "ACTIVE",
              declineAlert: null,
            }
          : s,
      ),
      companyCardExpenses: [newExpense, ...state.companyCardExpenses],
      bankLines: [newBankLine, ...state.bankLines],
    });

    return {
      status: "cleared",
      message: `₦${amount.toLocaleString()} cleared on *${sub.cardLast4} -> Auto-submitted to Company Expenses (${policyEvaluation.status.toUpperCase()}).`,
    };
  },

  resolveCardDecline: (subscriptionId, action, newLimit) => {
    set((state) => ({
      subscriptionCards: state.subscriptionCards.map((s) => {
        if (s.id !== subscriptionId) return s;
        if (action === "increase_limit_approved" && newLimit) {
          return {
            ...s,
            monthlyLimit: newLimit,
            perTransactionLimit: newLimit,
            remainingLimit: Math.max(0, newLimit - s.latestChargeAmount),
            subscriptionStatus: "ACTIVE",
            declineAlert: null,
          };
        }
        return {
          ...s,
          subscriptionStatus: "ACTIVE",
          declineAlert: null,
        };
      }),
    }));
  },

  simulateEmployeeCardSwipe: (input) => {
    const state = get();
    const policyEvaluation = evaluateCardPolicies({
      amount: input.amount,
      receiptAttached: input.receiptAttached,
      category: input.category,
      existingTxs: state.companyCardExpenses,
      merchant: input.merchant,
      cardLast4: input.cardLast4,
    });

    const provRef = `prov_txn_${Math.floor(100000 + Math.random() * 899999)}`;
    const newTx: DemoCompanyExpenseCardTx = {
      id: `exp_card_${Date.now()}`,
      providerTxId: provRef,
      merchant: input.merchant,
      description: input.description,
      cardLast4: input.cardLast4,
      cardOwner: input.cardOwner,
      department: input.department,
      category: input.category,
      glAccount: "6310 · SaaS & Card Expenses",
      amount: input.amount,
      currency: "NGN",
      transactionDate: "2026-11-19",
      clearingStatus: "CLEARED",
      workflowState: policyEvaluation.status === "compliant" ? "pending" : "flagged",
      autoSubmitted: true,
      receiptAttached: input.receiptAttached,
      receiptFileName: input.receiptAttached ? "uploaded-card-receipt.pdf" : undefined,
      policyEvaluation,
      reconciliationStatus: "PENDING",
    };

    const newBankLine = {
      id: `bnk_${Date.now()}`,
      date: "2026-11-19",
      description: `CARD SETTLEMENT / ${input.merchant.toUpperCase()} *${input.cardLast4}`,
      reference: provRef,
      amount: input.amount,
      channel: "Card Settlement Feed" as const,
      status: "UNMATCHED" as const,
    };

    set({
      companyCardExpenses: [newTx, ...state.companyCardExpenses],
      bankLines: [newBankLine, ...state.bankLines],
    });

    return `Card swipe ₦${input.amount.toLocaleString()} auto-submitted to Company Expenses (${policyEvaluation.status.toUpperCase()}) — NO unpaid AP bill created.`;
  },

  attachCardExpenseReceipt: (expenseId, fileName) => {
    set((state) => ({
      companyCardExpenses: state.companyCardExpenses.map((tx) => {
        if (tx.id !== expenseId) return tx;
        const linkedSub = tx.linkedSubscriptionId
          ? state.subscriptionCards.find((s) => s.id === tx.linkedSubscriptionId)
          : undefined;
        const updatedEval = evaluateCardPolicies({
          amount: tx.amount,
          receiptAttached: true,
          category: tx.category,
          subscriptionExpectedAmount: linkedSub?.expectedAmount,
          existingTxs: state.companyCardExpenses.filter((t) => t.id !== expenseId),
          merchant: tx.merchant,
          cardLast4: tx.cardLast4,
        });
        return {
          ...tx,
          receiptAttached: true,
          receiptFileName: fileName,
          workflowState: updatedEval.status === "compliant" ? "pending" : "flagged",
          policyEvaluation: updatedEval,
        };
      }),
    }));
  },

  approveCompanyCardExpense: (expenseId) => {
    const state = get();
    const tx = state.companyCardExpenses.find((t) => t.id === expenseId);
    if (!tx) return;

    const journal: DemoJournalEntry = {
      id: `jrn_${Date.now()}`,
      date: tx.transactionDate,
      stage: "Card Expense Posting",
      sourceRef: tx.providerTxId,
      memo: `Post approved Company Card expense — ${tx.merchant} (*${tx.cardLast4})`,
      lines: [
        { account: tx.glAccount, debit: tx.amount, credit: 0 },
        { account: "2150 · Corporate Card Liability", debit: 0, credit: tx.amount },
      ],
      status: "POSTED",
    };

    set({
      companyCardExpenses: state.companyCardExpenses.map((t) =>
        t.id === expenseId ? { ...t, workflowState: "approved" } : t,
      ),
      journals: [journal, ...state.journals],
    });
  },

  // Phase 2 Implementation: Recurring Occurrence Skip & Series Modification
  skipOccurrence: (occurrenceId, reason, actorName = "Finance Officer") => {
    const state = get();
    const occurrence = state.occurrences.find((o) => o.id === occurrenceId);
    if (!occurrence) return { ok: false, message: "Occurrence not found." };
    if (occurrence.status === "PAID") {
      return { ok: false, message: "Cannot skip an occurrence that is already paid." };
    }
    set({
      occurrences: state.occurrences.map((o) =>
        o.id === occurrenceId
          ? {
              ...o,
              status: "SKIPPED",
              skippedReason: reason,
              skippedBy: actorName,
            }
          : o,
      ),
    });
    return {
      ok: true,
      message: `Skipped ${occurrence.periodLabel}. Recurring schedule cadence preserved for next cycle.`,
    };
  },

  updateRecurringScheduleSeries: (scheduleId, updates, scope, occurrenceId, meta) => {
    const state = get();
    const schedule = state.schedules.find((s) => s.id === scheduleId);
    if (!schedule) return { ok: false, message: "Schedule not found." };

    if (scope === "series") {
      const nextVersion = (schedule.version || 1) + 1;
      const effectiveDate = meta?.effectiveDate || schedule.nextOccurrenceDate || "2026-12-01";
      const reason = meta?.reason?.trim() || "Approved recurring agreement amendment";
      const roleProfile =
        DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole) || DEMO_ROLES[1];
      const changedBy = meta?.changedBy || `${roleProfile.name} (${roleProfile.title})`;
      const nextExpected = updates.expectedAmount ?? schedule.expectedAmount;
      const nextTolerance = updates.tolerancePercent ?? schedule.tolerancePercent;

      set({
        schedules: state.schedules.map((s) =>
          s.id === scheduleId
            ? {
                ...s,
                ...updates,
                version: nextVersion,
                effectiveFrom: effectiveDate,
                versionHistory: [
                  {
                    version: nextVersion,
                    effectiveDate,
                    expectedAmount: nextExpected,
                    tolerancePercent: nextTolerance,
                    changedBy,
                    reason,
                  },
                  ...(s.versionHistory || []),
                ],
              }
            : s,
        ),
        // Apply versioned amendment only to eligible future unbilled occurrences; never mutate posted/generated bills
        occurrences: state.occurrences.map((o) =>
          o.scheduleId === scheduleId &&
          (o.status === "UPCOMING" || o.status === "AWAITING_INVOICE") &&
          !o.billId
            ? {
                ...o,
                expectedAmount: nextExpected,
                agreementVersion: nextVersion,
              }
            : o,
        ),
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            timestamp: "Just now",
            actor: changedBy,
            actorRole: roleProfile.title,
            action: `Amended Recurring Agreement (v${nextVersion})`,
            entityType: "RECURRING",
            entityReference: schedule.name,
            details: `Effective ${effectiveDate}: ₦${nextExpected.toLocaleString()} (±${nextTolerance}%). Applied only to eligible future occurrences; historic bills unchanged. Reason: ${reason}`,
            status: "SUCCESS",
          },
          ...state.auditLogs,
        ],
      });
      return {
        ok: true,
        message: `Amended "${schedule.name}" to v${nextVersion} (effective ${effectiveDate}). Only future unbilled cycles updated; posted bills unchanged.`,
      };
    } else {
      if (!occurrenceId) {
        return { ok: false, message: "Occurrence ID required for single-occurrence update." };
      }
      set({
        occurrences: state.occurrences.map((o) =>
          o.id === occurrenceId
            ? {
                ...o,
                expectedAmount: updates.expectedAmount ?? o.expectedAmount,
              }
            : o,
        ),
      });
      return {
        ok: true,
        message: `Updated this cycle only. Schedule series parameters and version remain unchanged.`,
      };
    }
  },

  replaceVirtualCard: (subscriptionId, reason, actorName = "Amina Bello (Card Admin)") => {
    const state = get();
    const sub = state.subscriptionCards.find((s) => s.id === subscriptionId);
    if (!sub) return { ok: false, newCardLast4: "", message: "Subscription card not found." };

    const newLast4 = Math.floor(1000 + Math.random() * 9000).toString();
    const historyEntry = {
      oldCardLast4: sub.cardLast4,
      replacedAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      reason,
    };

    set({
      subscriptionCards: state.subscriptionCards.map((s) =>
        s.id === subscriptionId
          ? {
              ...s,
              cardLast4: newLast4,
              cardStatus: "ACTIVE",
              subscriptionStatus: "ACTIVE",
              declineAlert: null,
              cardReplacementHistory: [
                historyEntry,
                ...(s.cardReplacementHistory || []),
              ],
            }
          : s,
      ),
    });

    return {
      ok: true,
      newCardLast4: newLast4,
      message: `Zero-Downtime Replacement: Virtual card replaced with *${newLast4}. Commercial contracts, GL mappings, and accountable owner (${sub.accountableOwner}) retained seamlessly.`,
    };
  },

  settlePendingCardExpense: (expenseId, options) => {
    const state = get();
    const tx = state.companyCardExpenses.find((t) => t.id === expenseId);
    if (!tx) return { ok: false, message: "Expense transaction not found." };
    if (tx.clearingStatus === "CLEARED") {
      return { ok: false, message: "Transaction is already cleared." };
    }

    const variance = options?.fxVariance ?? 0;
    const bankFee = options?.bankFee ?? 0;
    const finalAmount = tx.amount + variance + bankFee;

    const clearingJournal: DemoJournalEntry = {
      id: `jrn_clr_${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      stage: "Payment Settlement",
      sourceRef: tx.providerTxId,
      memo: `Corporate Card Settlement cleared by Bank — ${tx.merchant} (*${tx.cardLast4})`,
      lines: [
        { account: "2150 · Corporate Card Liability", debit: tx.amount, credit: 0 },
        ...(variance !== 0
          ? [{ account: "6800 · FX & Card Processing Variance", debit: variance > 0 ? variance : 0, credit: variance < 0 ? Math.abs(variance) : 0 }]
          : []),
        { account: "1010 · Zenith Bank Operating", debit: 0, credit: finalAmount },
      ],
      status: "POSTED",
    };

    set({
      companyCardExpenses: state.companyCardExpenses.map((t) =>
        t.id === expenseId
          ? {
              ...t,
              clearingStatus: "CLEARED",
              workflowState: "approved",
              reconciliationStatus: "RECONCILED",
              settlementVariance: variance,
              clearedAt: "Just now",
            }
          : t,
      ),
      journals: [clearingJournal, ...state.journals],
    });

    return {
      ok: true,
      message: `Card swipe *${tx.cardLast4} cleared. Stage 2 GL settlement journal posted to Zenith Operating.`,
    };
  },

  disputeCardExpense: (expenseId, reason) => {
    const state = get();
    const tx = state.companyCardExpenses.find((t) => t.id === expenseId);
    if (!tx) return { ok: false, message: "Expense transaction not found." };

    set({
      companyCardExpenses: state.companyCardExpenses.map((t) =>
        t.id === expenseId
          ? {
              ...t,
              isDisputed: true,
              disputeReason: reason,
              workflowState: "flagged",
              clearingStatus: t.clearingStatus === "CLEARED" ? "REVERSED" : t.clearingStatus,
            }
          : t,
      ),
    });

    return {
      ok: true,
      message: `Charge of ₦${tx.amount.toLocaleString()} on *${tx.cardLast4} flagged for formal dispute with issuing bank.`,
    };
  },

  createPaymentRun: ({ billIds, fundingAccount, scheduledDate, batchName }) => {
    const state = get();
    const targetBills = state.bills.filter(
      (b) => billIds.includes(b.id) && b.approvalStatus === "APPROVED" && b.outstandingAmount > 0,
    );

    if (targetBills.length === 0) {
      return { ok: false, message: "No eligible approved bills selected for payment run." };
    }

    const totalBatchAmount = targetBills.reduce((sum, b) => sum + b.outstandingAmount, 0);
    const paymentId = `pay_batch_${Date.now()}`;
    const paymentRef = `RUN-2026-${Math.floor(100 + Math.random() * 899)}`;
    const effectiveBatchName = batchName?.trim() || `Treasury Payment Run · ${targetBills.length} Bills`;

    const allocations = targetBills.map((b) => ({
      billId: b.id,
      billNumber: b.billNumber,
      invoiceNumber: b.invoiceNumber,
      amount: b.outstandingAmount,
    }));

    const isFuture = scheduledDate > "2026-11-19";

    // Group bills into per-payee Payment Instructions (1 instruction per vendor + account)
    const groupedByVendor = new Map<string, DemoBill[]>();
    for (const b of targetBills) {
      const list = groupedByVendor.get(b.vendorId) || [];
      list.push(b);
      groupedByVendor.set(b.vendorId, list);
    }

    const instructions: DemoPaymentInstruction[] = Array.from(groupedByVendor.entries()).map(
      ([vendorId, vendorBills], idx) => {
        const vendor = state.vendors.find((v) => v.id === vendorId);
        return {
          instructionId: `inst_${Date.now()}_${idx + 1}`,
          vendorId,
          vendorName: vendor?.name || vendorBills[0].vendorName,
          bankName: vendor?.verifiedBankName || "Zenith Bank PLC",
          maskedAccount: maskAccountNumber(vendor?.verifiedAccountNumber || "1014582901"),
          amount: vendorBills.reduce((s, b) => s + b.outstandingAmount, 0),
          billIds: vendorBills.map((b) => b.id),
          billNumbers: vendorBills.map((b) => b.billNumber),
          status: "draft",
        };
      },
    );

    const newPayment: DemoPayment = {
      id: paymentId,
      paymentRef,
      vendorId: targetBills[0].vendorId,
      vendorName:
        instructions.length === 1
          ? instructions[0].vendorName
          : `Payment Run (${instructions.length} Payee Instructions · ${targetBills.length} Bills)`,
      method: "BANK_TRANSFER",
      executionChannel: "bank_file",
      fundingAccount,
      amount: totalBatchAmount,
      currency: "NGN",
      scheduledDate,
      status: "AWAITING_RELEASE",
      allocations,
      instructions,
      createdByRole: state.currentDemoRole,
      isBatchPayment: true,
      batchName: effectiveBatchName,
      attempts: [],
    };

    const targetBillIds = new Set(targetBills.map((b) => b.id));

    set({
      payments: [newPayment, ...state.payments],
      bills: state.bills.map((b) =>
        targetBillIds.has(b.id)
          ? {
              ...b,
              paymentStatus: "AWAITING_RELEASE",
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: "Treasury Manager",
                  action: `Queued in Payment Run ${paymentRef}`,
                  detail: `Batch total: ₦${totalBatchAmount.toLocaleString()} · Scheduled date: ${scheduledDate} · Awaiting dual-control release`,
                  kind: "info",
                },
              ],
            }
          : b,
      ),
    });

    return {
      ok: true,
      paymentId,
      message: `${effectiveBatchName} created (${paymentRef}) for ₦${totalBatchAmount.toLocaleString()}. Awaiting dual-control release.`,
    };
  },

  releasePayment: (paymentId, releaserName = "Adebayo Okonjo (CFO)", mode = "complete") => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return { ok: false, message: "Payment not found." };
    if (payment.status === "COMPLETED") {
      return { ok: false, message: "Payment has already been released and completed." };
    }

    const providerRef = `NIP-${Date.now().toString().slice(-8)}`;
    const attemptStatus =
      mode === "complete" ? "SUCCESS" : mode === "awaiting_webhook" ? "PENDING" : "FAILED";
    const newAttempt: DemoPaymentAttempt = {
      id: `att_${Date.now()}`,
      attemptNumber: (payment.attempts?.length || 0) + 1,
      timestamp: "Just now",
      method: payment.method,
      fundingAccount: payment.fundingAccount,
      status: attemptStatus,
      providerRef,
      failureReason:
        mode === "simulate_failure"
          ? "NIBSS central switch returned network error (Code 91) — bank retry eligible"
          : undefined,
    };

    const nextPaymentStatus =
      mode === "complete"
        ? "COMPLETED"
        : mode === "awaiting_webhook"
        ? "AWAITING_CONFIRMATION"
        : "FAILED";

    const allocMap = new Map(payment.allocations.map((a) => [a.billId, a.amount]));
    const nextJournals = [...state.journals];
    const nextBankLines = [...state.bankLines];

    if (mode === "complete") {
      nextJournals.unshift({
        id: `jrn_${Date.now()}`,
        date: "2026-11-19",
        stage: "Payment Settlement",
        sourceRef: payment.paymentRef,
        memo: `Release Payment Run ${payment.paymentRef} (${payment.allocations.length} allocations)`,
        lines: [
          { account: "2000 · Accounts Payable", debit: payment.amount, credit: 0 },
          { account: `1010 · ${payment.fundingAccount}`, debit: 0, credit: payment.amount },
        ],
        status: "POSTED",
      });

      nextBankLines.unshift({
        id: `bnk_${Date.now()}`,
        date: "2026-11-19",
        description: `NIP BATCH TRF / ${payment.paymentRef}`,
        reference: providerRef,
        amount: payment.amount,
        channel: "NIP Bank Transfer",
        status: "UNMATCHED",
      });
    }

    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: nextPaymentStatus,
              providerRef,
              releasedBy: releaserName,
              releasedAt: "Just now",
              failureReason: newAttempt.failureReason,
              attempts: [...(p.attempts || []), newAttempt],
            }
          : p,
      ),
      bills: state.bills.map((b) => {
        const allocated = allocMap.get(b.id);
        if (!allocated) return b;
        if (mode === "simulate_failure") {
          return { ...b, paymentStatus: "FAILED" };
        }
        if (mode === "awaiting_webhook") {
          return { ...b, paymentStatus: "AWAITING_CONFIRMATION" };
        }
        const nextPaid = b.paidAmount + allocated;
        const nextOutstanding = Math.max(0, b.originalAmount - b.creditApplied - nextPaid);
        return {
          ...b,
          paidAmount: nextPaid,
          outstandingAmount: nextOutstanding,
          paymentStatus: nextOutstanding === 0 ? "PAID" : "PARTIALLY_PAID",
          reconciliationStatus: "PENDING",
          timeline: [
            ...b.timeline,
            {
              id: `tl_${Date.now()}`,
              timestamp: "Just now",
              actor: releaserName,
              action: `Dual-Control Payment Released (${payment.paymentRef})`,
              detail: `Dispatched ₦${allocated.toLocaleString()} via NIBSS NIP · Settlement reference: ${providerRef}`,
              kind: "success",
            },
          ],
        };
      }),
      journals: nextJournals,
      bankLines: nextBankLines,
    });

    return {
      ok: true,
      message:
        mode === "complete"
          ? `${payment.paymentRef} released by ${releaserName}. Dispatched ₦${payment.amount.toLocaleString()} successfully.`
          : mode === "awaiting_webhook"
          ? `${payment.paymentRef} dispatched. Awaiting bank confirmation callback.`
          : `${payment.paymentRef} failed during gateway transmission. Available to retry.`,
    };
  },

  recordExternalPayment: ({ billId, amount, paymentDate, reference, proofFileName, memo }) => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    if (amount <= 0 || amount > bill.outstandingAmount) {
      return { ok: false, message: "Invalid payment amount." };
    }

    const paymentId = `pay_ext_${Date.now()}`;
    const paymentRef = `EXT-${reference.trim().toUpperCase()}`;
    const nextPaid = bill.paidAmount + amount;
    const nextOutstanding = Math.max(0, bill.originalAmount - bill.creditApplied - nextPaid);

    const newPayment: DemoPayment = {
      id: paymentId,
      paymentRef,
      vendorId: bill.vendorId,
      vendorName: bill.vendorName,
      method: "EXTERNAL_RECORD",
      fundingAccount: "Direct Bank Portal / Manual Wire",
      amount,
      currency: "NGN",
      scheduledDate: paymentDate,
      status: "COMPLETED",
      providerRef: reference.trim(),
      externalProofFileName: proofFileName || "corporate_bank_debit_advice.pdf",
      releasedBy: "Finance Officer (Manual Entry)",
      releasedAt: "Just now",
      allocations: [
        {
          billId: bill.id,
          billNumber: bill.billNumber,
          invoiceNumber: bill.invoiceNumber,
          amount,
        },
      ],
      attempts: [
        {
          id: `att_${Date.now()}`,
          attemptNumber: 1,
          timestamp: "Just now",
          method: "EXTERNAL_RECORD",
          fundingAccount: "Direct Corporate Banking Portal",
          status: "SUCCESS",
          providerRef: reference.trim(),
        },
      ],
    };

    const journal: DemoJournalEntry = {
      id: `jrn_${Date.now()}`,
      date: paymentDate,
      stage: "Payment Settlement",
      sourceRef: paymentRef,
      memo: memo?.trim() || `Manual external settlement for ${bill.billNumber} (${bill.vendorName})`,
      lines: [
        { account: "2000 · Accounts Payable", debit: amount, credit: 0 },
        { account: "1010 · Corporate Treasury Wire Account", debit: 0, credit: amount },
      ],
      status: "POSTED",
    };

    set({
      payments: [newPayment, ...state.payments],
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              paidAmount: nextPaid,
              outstandingAmount: nextOutstanding,
              paymentStatus: nextOutstanding === 0 ? "PAID" : "PARTIALLY_PAID",
              reconciliationStatus: "PENDING",
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: "Finance Officer",
                  action: `Recorded External Settlement (${paymentRef})`,
                  detail: `₦${amount.toLocaleString()} paid outside Villeto (Ref: ${reference.trim()}) · Proof attached`,
                  kind: "success",
                },
              ],
            }
          : b,
      ),
      journals: [journal, ...state.journals],
    });

    return {
      ok: true,
      message: `External settlement of ₦${amount.toLocaleString()} recorded for ${bill.billNumber}.`,
    };
  },

  initiateBillPayment: ({ billId, amount, fundingAccount, mode }) => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    if (bill.approvalStatus !== "APPROVED") {
      return { ok: false, message: "Bill must be APPROVED before releasing payment." };
    }

    const vendor = state.vendors.find((v) => v.id === bill.vendorId);
    if (vendor?.pendingBankChange) {
      return {
        ok: false,
        message: `Dual-Control Hold: ${vendor.name} has an unverified bank account change. Approve or keep verified bank details first.`,
      };
    }

    if (amount <= 0 || amount > bill.outstandingAmount) {
      return { ok: false, message: "Invalid payment allocation amount." };
    }

    const paymentId = `pay_${Date.now()}`;
    const paymentRef = `PAY-2026-${Math.floor(450 + Math.random() * 500)}`;
    const providerRef = `NIP-${Date.now().toString().slice(-8)}`;

    const paymentStatus: DemoPayment["status"] =
      mode === "complete"
        ? "COMPLETED"
        : mode === "awaiting_webhook"
        ? "AWAITING_CONFIRMATION"
        : "FAILED";

    const newPayment: DemoPayment = {
      id: paymentId,
      paymentRef,
      vendorId: bill.vendorId,
      vendorName: bill.vendorName,
      method: "BANK_TRANSFER",
      fundingAccount,
      amount,
      currency: "NGN",
      scheduledDate: "2026-11-19",
      status: paymentStatus,
      providerRef,
      releasedBy: "Chidi Okafor (Finance Controller)",
      releasedAt: "Just now",
      failureReason:
        mode === "simulate_failure"
          ? "Beneficiary bank rejected NIBSS credit (Invalid Name Match) — bill balance retained"
          : undefined,
      allocations: [
        {
          billId: bill.id,
          billNumber: bill.billNumber,
          invoiceNumber: bill.invoiceNumber,
          amount,
        },
      ],
      attempts: [
        {
          id: `att_${Date.now()}`,
          attemptNumber: 1,
          timestamp: "Just now",
          method: "BANK_TRANSFER",
          fundingAccount,
          status:
            mode === "complete" ? "SUCCESS" : mode === "awaiting_webhook" ? "PENDING" : "FAILED",
          providerRef,
          failureReason:
            mode === "simulate_failure"
              ? "Beneficiary bank rejected NIBSS credit (Invalid Name Match)"
              : undefined,
        },
      ],
    };

    const nextPaid = mode === "complete" ? bill.paidAmount + amount : bill.paidAmount;
    const nextOutstanding = Math.max(
      0,
      bill.originalAmount - bill.creditApplied - nextPaid,
    );
    const nextBillPayStatus: DemoBill["paymentStatus"] =
      mode === "simulate_failure"
        ? "FAILED"
        : mode === "awaiting_webhook"
        ? "AWAITING_CONFIRMATION"
        : nextOutstanding === 0
        ? "PAID"
        : "PARTIALLY_PAID";

    const nextJournals = [...state.journals];
    const nextBankLines = [...state.bankLines];

    if (mode === "complete") {
      nextJournals.unshift({
        id: `jrn_${Date.now()}`,
        date: "2026-11-19",
        stage: "Payment Settlement",
        sourceRef: paymentRef,
        memo: `Settle AP ${bill.billNumber} to ${bill.vendorName}`,
        lines: [
          { account: "2000 · Accounts Payable", debit: amount, credit: 0 },
          { account: `1010 · ${fundingAccount}`, debit: 0, credit: amount },
        ],
        status: "POSTED",
      });
      nextBankLines.unshift({
        id: `bnk_${Date.now()}`,
        date: "2026-11-19",
        description: `NIP TRF ${bill.vendorName.toUpperCase()} / ${bill.invoiceNumber}`,
        reference: providerRef,
        amount,
        channel: "NIP Bank Transfer",
        status: "UNMATCHED",
      });
    }

    set({
      payments: [newPayment, ...state.payments],
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              paidAmount: nextPaid,
              outstandingAmount: nextOutstanding,
              paymentStatus: nextBillPayStatus,
              reconciliationStatus: mode === "complete" ? "PENDING" : b.reconciliationStatus,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: "Payment Service",
                  action:
                    mode === "complete"
                      ? `Payment ${paymentRef} completed (₦${amount.toLocaleString()})`
                      : mode === "awaiting_webhook"
                      ? `Payment ${paymentRef} AWAITING_CONFIRMATION (webhook delayed)`
                      : `Payment ${paymentRef} FAILED — safe to inspect & retry`,
                  detail: `Remaining balance: ₦${nextOutstanding.toLocaleString()}`,
                  kind:
                    mode === "complete"
                      ? "success"
                      : mode === "awaiting_webhook"
                      ? "warning"
                      : "danger",
                },
              ],
            }
          : b,
      ),
      journals: nextJournals,
      bankLines: nextBankLines,
    });

    return {
      ok: true,
      message: `${paymentRef} -> ${paymentStatus}`,
    };
  },

  queryProviderStatus: (paymentId, outcome) => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return;

    const allocIds = new Set(payment.allocations.map((a) => a.billId));
    const nextJournals = [...state.journals];
    const nextBankLines = [...state.bankLines];

    if (outcome === "COMPLETED") {
      nextJournals.unshift({
        id: `jrn_${Date.now()}`,
        date: "2026-11-19",
        stage: "Payment Settlement",
        sourceRef: payment.paymentRef,
        memo: `Confirmed provider settlement for ${payment.vendorName}`,
        lines: [
          { account: "2000 · Accounts Payable", debit: payment.amount, credit: 0 },
          { account: `1010 · ${payment.fundingAccount}`, debit: 0, credit: payment.amount },
        ],
        status: "POSTED",
      });
      nextBankLines.unshift({
        id: `bnk_${Date.now()}`,
        date: "2026-11-19",
        description: `NIP TRF ${payment.vendorName.toUpperCase()} / ${payment.paymentRef}`,
        reference: payment.providerRef || payment.paymentRef,
        amount: payment.amount,
        channel: "NIP Bank Transfer",
        status: "UNMATCHED",
      });
    }

    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: outcome,
              failureReason:
                outcome === "FAILED"
                  ? "Provider confirmed transfer reversed — safe to initiate retry."
                  : undefined,
            }
          : p,
      ),
      bills: state.bills.map((b) => {
        if (!allocIds.has(b.id)) return b;
        if (outcome === "FAILED") {
          return { ...b, paymentStatus: "FAILED" };
        }
        const paidNow = b.paidAmount + payment.amount;
        const outstanding = Math.max(0, b.originalAmount - b.creditApplied - paidNow);
        return {
          ...b,
          paidAmount: paidNow,
          outstandingAmount: outstanding,
          paymentStatus: outstanding === 0 ? "PAID" : "PARTIALLY_PAID",
          reconciliationStatus: "PENDING",
        };
      }),
      journals: nextJournals,
      bankLines: nextBankLines,
    });
  },

  retryFailedPayment: (paymentId) => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return;

    const allocIds = new Set(payment.allocations.map((a) => a.billId));
    const newProviderRef = `NIP-${Date.now().toString().slice(-8)}`;
    const retryAttempt: DemoPaymentAttempt = {
      id: `att_${Date.now()}`,
      attemptNumber: (payment.attempts?.length || 0) + 1,
      timestamp: "Just now",
      method: payment.method,
      fundingAccount: payment.fundingAccount,
      status: "SUCCESS",
      providerRef: newProviderRef,
    };

    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: "COMPLETED",
              failureReason: undefined,
              providerRef: newProviderRef,
              attempts: [...(p.attempts || []), retryAttempt],
            }
          : p,
      ),
      bills: state.bills.map((b) => {
        if (!allocIds.has(b.id)) return b;
        const paidNow = b.paidAmount + payment.amount;
        const outstanding = Math.max(0, b.originalAmount - b.creditApplied - paidNow);
        return {
          ...b,
          paidAmount: paidNow,
          outstandingAmount: outstanding,
          paymentStatus: outstanding === 0 ? "PAID" : "PARTIALLY_PAID",
          reconciliationStatus: "PENDING",
        };
      }),
      bankLines: [
        {
          id: `bnk_${Date.now()}`,
          date: "2026-11-19",
          description: `NIP RETRY ${payment.vendorName.toUpperCase()} / ${payment.paymentRef}`,
          reference: payment.providerRef || payment.paymentRef,
          amount: payment.amount,
          channel: "NIP Bank Transfer",
          status: "UNMATCHED",
        },
        ...state.bankLines,
      ],
    });
  },

  approveVendorBankChange: (vendorId) => {
    set((state) => ({
      vendors: state.vendors.map((v) => {
        if (v.id !== vendorId || !v.pendingBankChange) return v;
        return {
          ...v,
          verifiedBankName: v.pendingBankChange.newBankName,
          verifiedAccountNumber: v.pendingBankChange.newAccountNumber,
          pendingBankChange: null,
        };
      }),
    }));
  },

  reconcileBankLine: (bankLineId, targetType, targetId) => {
    const state = get();
    const bankLine = state.bankLines.find((l) => l.id === bankLineId);
    if (!bankLine) return;

    if (targetType === "ap_payment") {
      const pay = state.payments.find((p) => p.id === targetId);
      const allocBillIds = new Set(pay?.allocations.map((a) => a.billId) || []);
      set({
        bankLines: state.bankLines.map((l) =>
          l.id === bankLineId
            ? { ...l, status: "MATCHED", matchedRecordType: "ap_payment", matchedRecordId: targetId }
            : l,
        ),
        payments: state.payments.map((p) =>
          p.id === targetId ? { ...p, reconciledBankTxId: bankLineId } : p,
        ),
        bills: state.bills.map((b) =>
          allocBillIds.has(b.id) ? { ...b, reconciliationStatus: "RECONCILED" } : b,
        ),
      });
    } else {
      set({
        bankLines: state.bankLines.map((l) =>
          l.id === bankLineId
            ? { ...l, status: "MATCHED", matchedRecordType: "card_expense", matchedRecordId: targetId }
            : l,
        ),
        companyCardExpenses: state.companyCardExpenses.map((tx) =>
          tx.id === targetId
            ? { ...tx, reconciliationStatus: "RECONCILED", reconciledBankTxId: bankLineId }
            : tx,
        ),
      });
    }
  },

  submitVendorPortalInvoice: (input) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === input.vendorId);
    if (!vendor) return { ok: false, message: "Vendor not found." };

    const normalized = input.invoiceNumber.trim().toLowerCase();
    const existingDup = state.bills.find(
      (b) =>
        b.vendorId === input.vendorId &&
        b.invoiceNumber.trim().toLowerCase() === normalized,
    );

    const isPo = input.supportType === "po_backed";
    const orderedQty = Math.max(1, input.orderedQty ?? 10);
    const receivedQty = Math.max(0, input.receivedQty ?? orderedQty);
    const invoicedQty = Math.max(1, input.invoicedQty ?? orderedQty);
    const hasQtyMismatch = isPo && invoicedQty > receivedQty;
    const exceptionHold = Boolean(existingDup) || hasQtyMismatch;

    const id = `bill_vp_${Date.now()}`;
    const billNumber = `BILL-2026-${Math.floor(300 + Math.random() * 680)}`;
    const poNumber = input.poNumber?.trim() || "PO-1794469015843-317";
    const grNumber = `GR-2026-${Math.floor(110 + Math.random() * 880)}`;
    const unitPrice = invoicedQty > 0 ? Math.round(input.amount / invoicedQty) : input.amount;

    const timeline = [
      {
        id: `tl_${Date.now()}_1`,
        timestamp: "Just now",
        actor: `${vendor.name} (Vendor Portal)`,
        action: `Supplier submitted invoice ${input.invoiceNumber.trim()} for ₦${input.amount.toLocaleString()}`,
        detail: input.notes?.trim()
          ? input.notes.trim()
          : isPo
          ? `Linked to Purchase Order ${poNumber}`
          : "Direct service invoice (No PO)",
        kind: "info" as const,
      },
      {
        id: `tl_${Date.now()}_2`,
        timestamp: "Just now",
        actor: "Villeto Duplicate & Compliance Gate",
        action: existingDup
          ? `Duplicate invoice detected (${existingDup.billNumber})`
          : "Duplicate & supplier verification passed",
        detail: existingDup
          ? "Placed on hold pending Finance review"
          : `Verified vendor bank: ${vendor.verifiedBankName}`,
        kind: existingDup ? ("danger" as const) : ("success" as const),
      },
    ];

    if (isPo) {
      timeline.push({
        id: `tl_${Date.now()}_3`,
        timestamp: "Just now",
        actor: "3-Way PO Matching Check",
        action: hasQtyMismatch
          ? `Held: Invoiced ${invoicedQty} units > Received ${receivedQty} units`
          : `3-Way Match Passed (${orderedQty} PO · ${receivedQty} Received · ${invoicedQty} Billed)`,
        detail: hasQtyMismatch
          ? `Ordered ${orderedQty}, Goods Receipt ${grNumber} confirmed ${receivedQty} units`
          : `Verified against ${poNumber} & ${grNumber}`,
        kind: hasQtyMismatch ? ("danger" as const) : ("success" as const),
      });
    }

    const newBill: DemoBill = {
      id,
      billNumber,
      invoiceNumber: input.invoiceNumber.trim(),
      vendorId: vendor.id,
      vendorName: vendor.name,
      entityName: "Villeto Nigeria Ltd",
      department: input.department,
      category: input.category,
      glAccount: input.glAccount,
      supportType: isPo ? "po_backed" : "non_po",
      source: "vendor_portal",
      sourceChannelLabel: "Vendor Portal",
      invoiceDate: "2026-11-19",
      dueDate: input.dueDate,
      currency: "NGN",
      originalAmount: input.amount,
      creditApplied: 0,
      paidAmount: 0,
      outstandingAmount: input.amount,
      approvalStatus: "PENDING_APPROVAL",
      matchingStatus: exceptionHold ? "EXCEPTION_HOLD" : isPo ? "MATCHED" : "NOT_APPLICABLE",
      paymentStatus: "UNPAID",
      reconciliationStatus: "NOT_STARTED",
      duplicateWarning: existingDup
        ? `Possible duplicate of ${existingDup.billNumber} (${existingDup.invoiceNumber})`
        : undefined,
      poReference: isPo
        ? {
            poNumber,
            grNumber,
            lines: [
              {
                id: `line_${Date.now()}`,
                itemName: `${input.category} Supply (${poNumber})`,
                unitPrice,
                poOrderedQty: orderedQty,
                grAcceptedQty: receivedQty,
                grRejectedQty: Math.max(0, orderedQty - receivedQty),
                invoicedQty,
              },
            ],
          }
        : undefined,
      timeline,
    };

    set({ bills: [newBill, ...state.bills], isEmptyMode: false });

    return {
      ok: true,
      duplicate: Boolean(existingDup),
      exceptionHold,
      billId: id,
      billNumber,
      message: exceptionHold
        ? `${billNumber} landed in Standard Bills on Exception Hold (${existingDup ? "duplicate check" : "qty billed exceeds delivery"}).`
        : `${billNumber} passed checks and landed in Standard Bills ready for Finance approval.`,
    };
  },

  createChannelIntake: (input) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === input.vendorId);
    if (!vendor) return { ok: false, message: "Vendor not found." };

    const intakeId = `int_${Date.now()}`;
    const defaultSender =
      input.channel === "whatsapp"
        ? "WhatsApp Bot (+234 803 555 0142)"
        : input.channel === "email_ocr"
        ? `Email Inbox (ap@villeto.ng) · billing@${vendor.name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10)}.com`
        : `${vendor.name} Vendor Portal`;

    const newIntake: DemoChannelIntake = {
      id: intakeId,
      channel: input.channel,
      senderLabel: input.senderLabel?.trim() || defaultSender,
      vendorId: vendor.id,
      vendorName: vendor.name,
      invoiceNumber: input.invoiceNumber.trim(),
      amount: input.amount,
      description: input.description.trim(),
      receivedAt: "Just now",
      poNumber: input.poNumber?.trim() || undefined,
      status: "pending_review",
    };

    set({ intakes: [newIntake, ...state.intakes], isEmptyMode: false });
    return {
      ok: true,
      intakeId,
      message: `Received ${input.invoiceNumber.trim()} via ${getSourceChannelLabel(input.channel)} in Intake Inbox.`,
    };
  },

  convertIntakeToBill: (intakeId, mode, options) => {
    const state = get();
    const intake = state.intakes.find((i) => i.id === intakeId);
    if (!intake) return { ok: false, message: "Intake message not found." };
    const vendor = state.vendors.find((v) => v.id === intake.vendorId);
    if (!vendor) return { ok: false, message: "Vendor not found." };

    const normalized = intake.invoiceNumber.trim().toLowerCase();
    const existingDup = state.bills.find(
      (b) =>
        b.vendorId === intake.vendorId &&
        b.invoiceNumber.trim().toLowerCase() === normalized,
    );

    const billId = `bill_in_${Date.now()}`;
    const billNumber = `BILL-2026-${Math.floor(400 + Math.random() * 580)}`;
    const channelLabel = getSourceChannelLabel(intake.channel);

    if (mode === "recurring_match") {
      const schedule =
        (options?.scheduleId &&
          state.schedules.find((s) => s.id === options.scheduleId)) ||
        state.schedules.find((s) => s.vendorId === intake.vendorId) ||
        state.schedules[0];

      if (schedule && schedule.status !== "ACTIVE") {
        return {
          ok: false,
          message: `Cannot match to "${schedule.name}" because its status is ${schedule.status.replace(/_/g, " ")}. Approve and activate the agreement first.`,
        };
      }

      const openOccurrence = schedule
        ? state.occurrences.find(
            (o) =>
              o.scheduleId === schedule.id &&
              (o.status === "UPCOMING" || o.status === "AWAITING_INVOICE") &&
              !o.billId,
          )
        : undefined;

      // Duplicate-obligation invariant: block creating a second payable for the same cycle
      if (schedule && !openOccurrence) {
        const existingCycleOccurrence = state.occurrences.find(
          (o) =>
            o.scheduleId === schedule.id &&
            o.expectedDate === schedule.nextOccurrenceDate &&
            Boolean(o.billId) &&
            o.status !== "SKIPPED",
        );
        if (existingCycleOccurrence) {
          const existingBill = state.bills.find(
            (b) => b.id === existingCycleOccurrence.billId,
          );
          return {
            ok: false,
            duplicate: true,
            message: `Duplicate obligation blocked: "${schedule.name}" already has a payable (${existingBill?.billNumber || existingCycleOccurrence.billId}) for cycle ${existingCycleOccurrence.periodLabel}. Match or review the existing bill instead of creating a second payable.`,
          };
        }
      }

      const expected = openOccurrence?.expectedAmount ?? schedule?.expectedAmount ?? intake.amount;
      const variancePct = expected > 0 ? ((intake.amount - expected) / expected) * 100 : 0;
      const absVar = Math.abs(variancePct);
      const { outcome: varianceOutcome, tolerance } = evaluateRecurringVariance(
        absVar,
        schedule?.tolerancePercent ?? 5,
      );
      const hasConflict = Boolean(schedule?.poContractConflict);
      const currentCumulative = schedule?.cumulativeBilledAmount ?? 0;
      const capExceeded =
        schedule?.authorizedCommitmentLimit != null &&
        currentCumulative + intake.amount > schedule.authorizedCommitmentLimit;
      const commitmentException = hasConflict || capExceeded;
      const exceptionHold =
        Boolean(existingDup) || commitmentException || varianceOutcome !== "within_tolerance";
      const autoApprove =
        !exceptionHold && schedule?.approvalMode === "auto_within_tolerance";

      const resolvedEntityId =
        schedule?.legalEntityId ||
        (state.activeLegalEntityId !== "all" ? state.activeLegalEntityId : "le_ng");
      const entityName = resolveDemoEntityName(resolvedEntityId);

      const newBill: DemoBill = {
        id: billId,
        billNumber,
        invoiceNumber: intake.invoiceNumber,
        vendorId: vendor.id,
        vendorName: vendor.name,
        legalEntityId: resolvedEntityId,
        entityName,
        department: schedule?.department || options?.department || "Administration",
        category: schedule?.category || options?.category || vendor.category,
        glAccount: schedule?.glAccount || options?.glAccount || "6210 · Bandwidth & Fiber",
        supportType:
          schedule?.commitmentSource === "purchase_order" ? "po_backed" : "non_po",
        source: intake.channel,
        sourceChannelLabel: `${channelLabel} · Matched to Recurring`,
        invoiceDate: "2026-11-19",
        dueDate: "2026-12-03",
        currency: "NGN",
        originalAmount: intake.amount,
        creditApplied: 0,
        paidAmount: 0,
        outstandingAmount: intake.amount,
        approvalStatus: autoApprove ? "APPROVED" : "PENDING_APPROVAL",
        matchingStatus: exceptionHold ? "EXCEPTION_HOLD" : "MATCHED",
        paymentStatus: "UNPAID",
        reconciliationStatus: "NOT_STARTED",
        ocrConfidence: intake.channel === "vendor_portal" ? undefined : 0.97,
        duplicateWarning: existingDup
          ? `Possible duplicate of ${existingDup.billNumber} (${existingDup.invoiceNumber})`
          : undefined,
        recurringScheduleId: schedule?.id,
        timeline: [
          {
            id: `tl_${Date.now()}_1`,
            timestamp: "Just now",
            actor: intake.senderLabel,
            action: `Received invoice ${intake.invoiceNumber} via ${channelLabel}`,
            detail: intake.description,
            kind: "info",
          },
          {
            id: `tl_${Date.now()}_2`,
            timestamp: "Just now",
            actor: "Recurring Matcher",
            action: schedule
              ? openOccurrence
                ? `Linked to expected cycle "${openOccurrence.periodLabel}" on ${schedule.name} (v${schedule.version || 1})`
                : `Matched to recurring schedule: ${schedule.name} (v${schedule.version || 1})`
              : "Classified as Recurring Vendor Bill",
            detail: commitmentException
              ? hasConflict
                ? `PO / Contract terms conflict: ${schedule?.poContractConflict}`
                : `Authorized ${schedule?.commitmentSource === "purchase_order" ? "PO" : "Contract"} cap exceeded (Remaining ₦${Math.max(0, (schedule?.authorizedCommitmentLimit || 0) - currentCumulative).toLocaleString()} vs Billed ₦${intake.amount.toLocaleString()})`
              : schedule
              ? `Expected ₦${expected.toLocaleString()}, Received ₦${intake.amount.toLocaleString()} (${variancePct >= 0 ? "+" : ""}${variancePct.toFixed(1)}% vs ±${tolerance}% tolerance)`
              : "Linked as recurring obligation",
            kind: exceptionHold ? "warning" : "success",
          },
        ],
      };

      const nextOccurrences = schedule
        ? openOccurrence
          ? state.occurrences.map((o) =>
              o.id === openOccurrence.id
                ? {
                    ...o,
                    agreementVersion: schedule.version || 1,
                    actualAmount: intake.amount,
                    variancePercent: Number(variancePct.toFixed(1)),
                    variancePolicyOutcome: varianceOutcome,
                    invoiceAttached: true,
                    supportingDocuments: [
                      ...(o.supportingDocuments || []),
                      `${intake.invoiceNumber}.pdf`,
                    ],
                    billId,
                    settlementStatus: "pending" as const,
                    status: (!commitmentException && varianceOutcome === "within_tolerance"
                      ? "BILL_CREATED"
                      : "VARIANCE_HOLD") as DemoRecurringOccurrence["status"],
                  }
                : o,
            )
          : [
              {
                id: `occ_${Date.now()}`,
                scheduleId: schedule.id,
                periodLabel: "Matched from Inbox",
                expectedDate: schedule.nextOccurrenceDate,
                agreementVersion: schedule.version || 1,
                expectedAmount: schedule.expectedAmount,
                actualAmount: intake.amount,
                variancePercent: Number(variancePct.toFixed(1)),
                variancePolicyOutcome: varianceOutcome,
                invoiceAttached: true,
                supportingDocuments: [`${intake.invoiceNumber}.pdf`],
                billId,
                settlementStatus: "pending" as const,
                status: (!commitmentException && varianceOutcome === "within_tolerance"
                  ? "BILL_CREATED"
                  : "VARIANCE_HOLD") as DemoRecurringOccurrence["status"],
              },
              ...state.occurrences,
            ]
        : state.occurrences;

      set({
        bills: [newBill, ...state.bills],
        occurrences: nextOccurrences,
        schedules: schedule
          ? state.schedules.map((s) =>
              s.id === schedule.id
                ? {
                    ...s,
                    cumulativeBilledAmount: (s.cumulativeBilledAmount ?? 0) + intake.amount,
                  }
                : s,
            )
          : state.schedules,
        intakes: state.intakes.map((i) =>
          i.id === intakeId ? { ...i, status: "converted", convertedBillId: billId } : i,
        ),
        isEmptyMode: false,
      });

      return {
        ok: true,
        billId,
        billNumber,
        duplicate: Boolean(existingDup),
        exceptionHold,
        message: `${billNumber} matched to ${schedule?.name || "Recurring Schedule"} and added to Bills.`,
      };
    }

    const isPo = mode === "standard_po";
    const poNumber = options?.poNumber?.trim() || intake.poNumber || "PO-1794469015843-317";
    const newBill: DemoBill = {
      id: billId,
      billNumber,
      invoiceNumber: intake.invoiceNumber,
      vendorId: vendor.id,
      vendorName: vendor.name,
      entityName: "Villeto Nigeria Ltd",
      department: options?.department || (isPo ? "Engineering" : "Administration"),
      category: options?.category || vendor.category,
      glAccount:
        options?.glAccount ||
        (isPo ? "1520 · Computer Hardware" : "6100 · Operating Expense"),
      supportType: isPo ? "po_backed" : "non_po",
      source: intake.channel,
      sourceChannelLabel: channelLabel,
      invoiceDate: "2026-11-19",
      dueDate: "2026-12-03",
      currency: "NGN",
      originalAmount: intake.amount,
      creditApplied: 0,
      paidAmount: 0,
      outstandingAmount: intake.amount,
      approvalStatus: "PENDING_APPROVAL",
      matchingStatus: existingDup ? "EXCEPTION_HOLD" : isPo ? "MATCHED" : "NOT_APPLICABLE",
      paymentStatus: "UNPAID",
      reconciliationStatus: "NOT_STARTED",
      ocrConfidence: intake.channel === "vendor_portal" ? undefined : 0.96,
      duplicateWarning: existingDup
        ? `Possible duplicate of ${existingDup.billNumber} (${existingDup.invoiceNumber})`
        : undefined,
      poReference: isPo
        ? {
            poNumber,
            grNumber: `GR-2026-${Math.floor(110 + Math.random() * 880)}`,
            lines: [
              {
                id: `line_${Date.now()}`,
                itemName: intake.description || `${vendor.category} PO Delivery`,
                unitPrice: intake.amount,
                poOrderedQty: 2,
                grAcceptedQty: 2,
                grRejectedQty: 0,
                invoicedQty: 2,
              },
            ],
          }
        : undefined,
      timeline: [
        {
          id: `tl_${Date.now()}_1`,
          timestamp: "Just now",
          actor: intake.senderLabel,
          action: `Received invoice ${intake.invoiceNumber} via ${channelLabel}`,
          detail: intake.description,
          kind: "info",
        },
        {
          id: `tl_${Date.now()}_2`,
          timestamp: "Just now",
          actor: "AP Classification",
          action: isPo
            ? `Converted to PO-Backed Standard Bill (${poNumber})`
            : "Converted to Standard Non-PO Bill (One-Time)",
          detail: existingDup
            ? `Duplicate warning flagged against ${existingDup.billNumber}`
            : "Duplicate check passed · Routed for Finance approval",
          kind: existingDup ? "danger" : "success",
        },
      ],
    };

    set({
      bills: [newBill, ...state.bills],
      intakes: state.intakes.map((i) =>
        i.id === intakeId ? { ...i, status: "converted", convertedBillId: billId } : i,
      ),
      isEmptyMode: false,
    });

    return {
      ok: true,
      billId,
      billNumber,
      duplicate: Boolean(existingDup),
      exceptionHold: Boolean(existingDup),
      message: `${billNumber} created from ${channelLabel} and placed in Standard Bills.`,
    };
  },

  setCurrentDemoRole: (roleKey) => {
    set({ currentDemoRole: roleKey });
  },

  setActiveLegalEntityId: (entityId) => {
    set({ activeLegalEntityId: entityId });
  },

  setCompanyCardCapabilityEnabled: (enabled) => {
    set({ companyCardCapabilityEnabled: enabled });
  },

  addAuditLogEntry: (entry) => {
    const newLog: DemoAuditEntry = {
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString().replace("T", " ").substring(0, 19),
      ...entry,
    };
    set((state) => ({
      auditLogs: [newLog, ...(state.auditLogs || [])],
    }));
  },

  updateVendorStatus: (vendorId, status) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor) return;
    set((s) => ({
      vendors: s.vendors.map((v) => (v.id === vendorId ? { ...v, status } : v)),
    }));
    get().addAuditLogEntry({
      actor: "Compliance Officer",
      actorRole: "Governance",
      action: "VENDOR_STATUS_UPDATED",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: `Vendor status changed from ${vendor.status} to ${status}.`,
      status: "SUCCESS",
    });
  },

  onboardVendor: (input) => {
    const vendorId = `vnd_${Date.now()}`;
    const newVendor: DemoVendor = {
      id: vendorId,
      name: input.name,
      category: input.category,
      portalStatus: "directory_only",
      onboardingMode: "buyer_managed",
      status: "approved",
      verifiedBankName: input.verifiedBankName,
      verifiedAccountNumber: input.verifiedAccountNumber,
      bankVerificationStatus: "pending",
      pendingBankChange: null,
      taxId: input.taxId?.trim() || undefined,
      contactEmail: input.contactEmail?.trim() || undefined,
      complianceRating: "B",
    };
    set((s) => ({
      vendors: [newVendor, ...s.vendors],
    }));
    get().addAuditLogEntry({
      actor: DEMO_ROLES.find((r) => r.roleKey === get().currentDemoRole)?.name || "Finance Officer",
      actorRole: get().currentDemoRole,
      action: "EXTERNAL_VENDOR_CREATED",
      entityType: "VENDOR",
      entityReference: newVendor.name,
      details: `Registered buyer-managed external supplier with pending bank account (${newVendor.verifiedBankName} ${maskAccountNumber(newVendor.verifiedAccountNumber)}).`,
      status: "SUCCESS",
    });
    return { ok: true, vendorId };
  },

  createStandardBillWizard: (input) => {
    const state = get();
    if (state.activeLegalEntityId === "all") {
      return { ok: false, message: "All-Entities view is read-only. Select a specific legal entity to create a bill." };
    }
    if (!input.lines || input.lines.length === 0) {
      return { ok: false, message: "Add at least one line item before saving." };
    }

    let vendor = state.vendors.find((v) => v.id === input.vendorId);
    let nextVendors = state.vendors;
    let isNewExternal = false;

    if (input.vendorMode === "new_external") {
      if (!input.newVendorName?.trim()) {
        return { ok: false, message: "Enter a name for the new external vendor." };
      }
      isNewExternal = true;
      const newVendorId = `vnd_ext_${Date.now()}`;
      vendor = {
        id: newVendorId,
        name: input.newVendorName.trim(),
        category: input.newVendorCategory || "External Services",
        portalStatus: "directory_only",
        onboardingMode: "buyer_managed",
        status: "invited",
        verifiedBankName: input.beneficiaryBank?.trim() || "Pending Bank",
        verifiedAccountNumber: input.accountNumber?.trim() || "",
        bankVerificationStatus: "pending",
        pendingBankChange: null,
        contactEmail: input.newVendorEmail?.trim() || undefined,
        complianceRating: "B",
      };
      nextVendors = [vendor, ...state.vendors];
    }

    if (!vendor) {
      return { ok: false, message: "Select an existing vendor or enter a new external vendor." };
    }

    const subtotal = input.lines.reduce((s, l) => s + l.subtotal, 0);
    const vatTotal = input.lines.reduce((s, l) => s + l.vatAmount, 0);
    const whtTotal = input.lines.reduce((s, l) => s + l.whtAmount, 0);
    const grossTotal = subtotal + vatTotal;
    const netVendorPayable = Math.max(0, grossTotal - whtTotal);

    // Check IPA commitment if linked
    let nextIpas = state.ipas;
    let matchedIpa: DemoIpa | undefined;
    let matchingStatus: DemoBill["matchingStatus"] =
      input.supportType === "po_backed" ? "MATCHED" : "NOT_APPLICABLE";

    if (input.supportType === "internal_purchase_approval" && input.ipaId) {
      matchedIpa = state.ipas.find((i) => i.id === input.ipaId);
      if (matchedIpa) {
        if (grossTotal > matchedIpa.remainingAmount) {
          matchingStatus = "EXCEPTION_HOLD";
        } else {
          matchingStatus = "MATCHED";
          const nextConsumed = matchedIpa.consumedAmount + grossTotal;
          const nextRemaining = Math.max(0, matchedIpa.approvedAmount - nextConsumed);
          nextIpas = state.ipas.map((i) =>
            i.id === matchedIpa!.id
              ? {
                  ...i,
                  consumedAmount: nextConsumed,
                  remainingAmount: nextRemaining,
                  status: nextRemaining === 0 ? "fully_consumed" : "partially_consumed",
                }
              : i,
          );
        }
      }
    }

    const billId = `bill_wiz_${Date.now()}`;
    const billNumber = `BILL-2026-${Math.floor(500 + Math.random() * 490)}`;
    const entity =
      DEMO_LEGAL_ENTITIES.find((e) => e.id === state.activeLegalEntityId) || DEMO_LEGAL_ENTITIES[0];
    const actor = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const steps = generateApprovalStepsForBill({
      amount: grossTotal,
      department: input.department,
      vendorName: vendor.name,
      isNewVendor: isNewExternal,
      hasBankChange: Boolean(vendor.pendingBankChange),
    });

    const newBill: DemoBill = {
      id: billId,
      billNumber,
      invoiceNumber:
        input.billType === "non_invoice_voucher"
          ? input.voucherReference?.trim() || `VCH-${Date.now().toString().slice(-4)}`
          : input.invoiceNumber?.trim() || `NO-INV-${Date.now().toString().slice(-4)}`,
      vendorId: vendor.id,
      vendorName: vendor.name,
      entityName: entity.legalName,
      legalEntityId: entity.id,
      department: input.department,
      category: input.lines[0]?.category || vendor.category,
      glAccount: input.lines[0]?.glAccount || "6100 · Electricity & Utilities",
      supportType: input.supportType,
      voucherType: input.billType === "non_invoice_voucher" ? input.voucherType : undefined,
      voucherReference: input.billType === "non_invoice_voucher" ? input.voucherReference : undefined,
      invoiceAttached: input.invoiceAttached,
      source: input.invoiceAttached ? "pdf_upload" : "manual",
      sourceChannelLabel: input.invoiceAttached ? "Scanned Invoice (OCR)" : "Manual Entry (Optional Invoice)",
      invoiceDate: "2026-12-01",
      dueDate: input.dueDate || "2026-12-31",
      paymentTermCode: input.paymentTermCode,
      currency: "NGN",
      originalAmount: grossTotal,
      subtotalAmount: subtotal,
      vatAmount: vatTotal,
      whtAmount: whtTotal,
      netVendorPayable,
      creditApplied: 0,
      paidAmount: 0,
      outstandingAmount: netVendorPayable,
      lines: input.lines,
      ipaId: matchedIpa?.id,
      ipaNumber: matchedIpa?.srpoNumber,
      createdByRole: state.currentDemoRole,
      postingStatus: "unposted",
      paymentPreference: {
        method: input.paymentMethod,
        vendorPaymentAccountLabel:
          input.paymentMethod === "bank_transfer"
            ? `${input.beneficiaryBank || vendor.verifiedBankName}`
            : "Company Card Instrument (*4821)",
        maskedAccountNumber:
          input.paymentMethod === "bank_transfer"
            ? maskAccountNumber(input.accountNumber || vendor.verifiedAccountNumber)
            : "••••4821",
        bankVerificationStatus: isNewExternal ? "pending" : "verified",
      },
      approvalStatus: input.submitImmediately ? "PENDING_APPROVAL" : "DRAFT",
      approvalSteps: input.submitImmediately ? steps : undefined,
      currentApprovalStepIndex: input.submitImmediately ? 0 : undefined,
      matchingStatus,
      paymentStatus: "UNPAID",
      reconciliationStatus: "NOT_STARTED",
      timeline: [
        {
          id: `tl_${Date.now()}`,
          timestamp: "Just now",
          actor: actor ? `${actor.name} (${actor.title})` : "Finance User",
          action: input.submitImmediately
            ? `Created & submitted ${billNumber} (${input.lines.length} line item${input.lines.length > 1 ? "s" : ""})`
            : `Saved ${billNumber} as Draft`,
          detail: `Gross ₦${grossTotal.toLocaleString()} · WHT ₦${whtTotal.toLocaleString()} · Net Payable ₦${netVendorPayable.toLocaleString()}${
            matchedIpa ? ` · Linked ${matchedIpa.srpoNumber}` : ""
          }${isNewExternal ? " · New external vendor queued for verification" : ""}`,
          kind: matchingStatus === "EXCEPTION_HOLD" ? "warning" : "success",
        },
      ],
    };

    set({
      vendors: nextVendors,
      ipas: nextIpas,
      bills: [newBill, ...state.bills],
      isEmptyMode: false,
    });

    get().addAuditLogEntry({
      actor: actor?.name || "Finance User",
      actorRole: state.currentDemoRole,
      action: input.submitImmediately ? "BILL_SUBMITTED" : "BILL_DRAFT_CREATED",
      entityType: "BILL",
      entityReference: billNumber,
      details: `Created bill for ${vendor.name} (Gross ₦${grossTotal.toLocaleString()}, Net Payable ₦${netVendorPayable.toLocaleString()}).`,
      status: matchingStatus === "EXCEPTION_HOLD" ? "WARNING" : "SUCCESS",
    });

    return {
      ok: true,
      billId,
      billNumber,
      message: input.submitImmediately
        ? `${billNumber} submitted into ${steps.length}-step approval workflow.${
            matchingStatus === "EXCEPTION_HOLD" ? " Held: exceeds IPA remaining balance." : ""
          }`
        : `${billNumber} saved as Draft.`,
    };
  },

  createIpa: (input) => {
    const ipaId = `ipa_${Date.now()}`;
    const srpoNumber = `IPA-2026-${Math.floor(100 + Math.random() * 899)}`;
    const actor = DEMO_ROLES.find((r) => r.roleKey === get().currentDemoRole);
    const newIpa: DemoIpa = {
      id: ipaId,
      srpoNumber,
      vendorId: `vnd_ipa_${Date.now()}`,
      vendorName: input.vendorName.trim(),
      department: input.department,
      category: input.category,
      glAccount: input.glAccount,
      description: input.description.trim(),
      approvedAmount: input.approvedAmount,
      consumedAmount: 0,
      remainingAmount: input.approvedAmount,
      validFrom: "2026-12-01",
      validTo: input.validTo || "2027-03-31",
      status: "approved",
      approvedBy: actor ? `${actor.name} (${actor.title})` : "Financial Controller",
      lines: [
        {
          id: `ipa_l_${Date.now()}`,
          description: input.description.trim(),
          quantity: 1,
          unitOfMeasure: "service",
          unitPrice: input.approvedAmount,
          glAccount: input.glAccount,
        },
      ],
    };
    set((s) => ({ ipas: [newIpa, ...s.ipas] }));
    get().addAuditLogEntry({
      actor: actor?.name || "Finance Officer",
      actorRole: get().currentDemoRole,
      action: "IPA_SRPO_APPROVED",
      entityType: "BILL",
      entityReference: srpoNumber,
      details: `Internal Purchase Approval (SRPO) created for ${newIpa.vendorName} — ₦${input.approvedAmount.toLocaleString()} (never issued to vendor).`,
      status: "SUCCESS",
    });
    return { ok: true, ipaId, srpoNumber };
  },

  resolveMatchingException: (billId, action, reason) => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    const actor = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);

    if (action === "override_variance" && state.currentDemoRole === "DEPT_MGR") {
      return {
        ok: false,
        message: "Only Financial Controller or CFO can authorize a matching variance override.",
      };
    }

    if (action === "request_supplier_correction") {
      return get().requestBillCorrection(billId, reason || "Invoice exceeds received quantity — supplier revision requested.", actor?.name);
    }

    if (action === "revise_to_accepted_qty" && bill.poReference) {
      const eligibleTotal = bill.poReference.lines.reduce(
        (sum, l) => sum + l.grAcceptedQty * l.unitPrice,
        0,
      );
      set({
        bills: state.bills.map((b) =>
          b.id === billId
            ? {
                ...b,
                outstandingAmount: Math.max(0, eligibleTotal - b.paidAmount - b.creditApplied),
                netVendorPayable: eligibleTotal,
                matchingStatus: "MATCHED",
                timeline: [
                  ...b.timeline,
                  {
                    id: `tl_${Date.now()}`,
                    timestamp: "Just now",
                    actor: actor?.name || "AP Specialist",
                    action: "Revised Payable Allocation to Accepted Receipt Qty",
                    detail: `Approved payable capped at ₦${eligibleTotal.toLocaleString()} (remaining PO qty stays open in Procurement; no fictional GRN or auto-credit created). Reason: ${reason}`,
                    kind: "success",
                  },
                ],
              }
            : b,
        ),
      });
      return { ok: true, message: `Payable aligned to accepted receipt value (₦${eligibleTotal.toLocaleString()}). Remaining PO quantity stays open.` };
    }

    set({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              matchingStatus: "OVERRIDE_APPROVED",
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: actor ? `${actor.name} (${actor.title})` : "Controller",
                  action: "Authorized Matching Variance Override",
                  detail: `Exception cleared under bill_pay.exception.resolve · Reason: ${reason}`,
                  kind: "warning",
                },
              ],
            }
          : b,
      ),
    });
    return { ok: true, message: "Matching variance override recorded and audited." };
  },

  voidOrReverseBill: (billId, reason) => {
    const state = get();
    const bill = state.bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, message: "Bill not found." };
    if (bill.paidAmount > 0) {
      return { ok: false, message: "Cannot void/reverse a bill with active payments. Record a payment return first." };
    }
    const isPosted = bill.postingStatus === "posted" || bill.approvalStatus === "APPROVED";
    const nextJournals = [...state.journals];
    if (isPosted) {
      nextJournals.unshift({
        id: `jrn_rev_${Date.now()}`,
        date: "2026-12-01",
        stage: "Bill Posting",
        sourceRef: `REV-${bill.billNumber}`,
        memo: `Reversal of posted bill ${bill.billNumber} — ${reason}`,
        lines: [
          { account: "2000 · Accounts Payable Control", debit: bill.outstandingAmount, credit: 0 },
          { account: bill.glAccount, debit: 0, credit: bill.outstandingAmount },
        ],
        status: "POSTED",
      });
    }
    set({
      bills: state.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              approvalStatus: "REJECTED",
              postingStatus: isPosted ? "reversed" : "unposted",
              outstandingAmount: 0,
              timeline: [
                ...b.timeline,
                {
                  id: `tl_${Date.now()}`,
                  timestamp: "Just now",
                  actor: DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole)?.name || "Finance Controller",
                  action: isPosted ? "Posted Bill Reversed (Open Fiscal Period)" : "Unposted Bill Voided",
                  detail: reason,
                  kind: "danger",
                },
              ],
            }
          : b,
      ),
      journals: nextJournals,
    });
    return {
      ok: true,
      message: isPosted
        ? `${bill.billNumber} reversed with immutable reversing GL journal.`
        : `${bill.billNumber} voided.`,
    };
  },

  authorizePaymentRun: (paymentId) => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return { ok: false, message: "Payment run not found." };
    const role = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    if (!role?.canReleasePayments) {
      return {
        ok: false,
        message: "Only CFO or Treasury Lead can authorize Payment Runs. Switch persona in the top Role switcher.",
      };
    }
    if (payment.createdByRole && payment.createdByRole === state.currentDemoRole) {
      return {
        ok: false,
        message: "Maker-Checker Violation: The user who created this Payment Run cannot authorize it. Switch to another Treasury/CFO persona.",
      };
    }
    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: "PROCESSING",
              authorizedBy: `${role.name} (${role.title})`,
              authorizedAt: "Just now",
              instructions: p.instructions?.map((inst) => ({ ...inst, status: "authorized" })),
            }
          : p,
      ),
    });
    get().addAuditLogEntry({
      actor: role.name,
      actorRole: role.title,
      action: "PAYMENT_RUN_AUTHORIZED",
      entityType: "PAYMENT",
      entityReference: payment.paymentRef,
      details: `Maker-Checker authorization granted for ${payment.paymentRef} (₦${payment.amount.toLocaleString()}). Ready for Bank File Export or Manual Recording.`,
      status: "SUCCESS",
    });
    return { ok: true, message: `${payment.paymentRef} authorized by ${role.name}. Ready for Bank File Export or Manual Payment Recording.` };
  },

  exportPaymentRunBankFile: (paymentId) => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return { ok: false, message: "Payment run not found." };
    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              exportedAt: "Just now",
              instructions: p.instructions?.map((inst) =>
                inst.status === "authorized" ? { ...inst, status: "exported" } : inst,
              ),
            }
          : p,
      ),
    });
    return {
      ok: true,
      message: `Exported bulk bank schedule CSV for ${payment.paymentRef} (${payment.instructions?.length || 1} payee instructions). Bills remain unpaid until external payment is recorded.`,
    };
  },

  recordInstructionManualPayment: (paymentId, instructionId, input) => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return { ok: false, message: "Payment run not found." };
    const inst = payment.instructions?.find((i) => i.instructionId === instructionId);
    if (!inst) return { ok: false, message: "Payee instruction not found." };

    const updatedInstructions = (payment.instructions || []).map((i) =>
      i.instructionId === instructionId
        ? {
            ...i,
            status: "payment_recorded" as const,
            bankReference: input.bankReference,
            paidAt: input.paymentDate,
          }
        : i,
    );
    const allRecorded = updatedInstructions.every((i) => i.status === "payment_recorded");
    const affectedBillIds = new Set(inst.billIds);

    const clearingJournal: DemoJournalEntry = {
      id: `jrn_pay_${Date.now()}`,
      date: input.paymentDate,
      stage: "Payment Settlement",
      sourceRef: `${payment.paymentRef} · ${input.bankReference}`,
      memo: `Manual bank settlement recorded for ${inst.vendorName} (clearing pending bank feed)`,
      lines: [
        { account: "2000 · Accounts Payable Control", debit: inst.amount, credit: 0 },
        { account: "1015 · Bank Clearing Account", debit: 0, credit: inst.amount },
      ],
      status: "POSTED",
    };

    const newBankLine = {
      id: `bnk_${Date.now()}`,
      date: input.paymentDate,
      description: `BANK TRF ${inst.vendorName.toUpperCase()} / ${input.bankReference}`,
      reference: input.bankReference,
      amount: inst.amount,
      channel: "NIP Bank Transfer" as const,
      status: "UNMATCHED" as const,
    };

    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: allRecorded ? "COMPLETED" : "PROCESSING",
              executionChannel: "manual_external",
              providerRef: input.bankReference,
              externalProofFileName: input.proofFileName || "bank_debit_advice.pdf",
              instructions: updatedInstructions,
            }
          : p,
      ),
      bills: state.bills.map((b) => {
        if (!affectedBillIds.has(b.id)) return b;
        return {
          ...b,
          paidAmount: b.paidAmount + b.outstandingAmount,
          outstandingAmount: 0,
          paymentStatus: "PAID",
          reconciliationStatus: "PENDING",
        };
      }),
      journals: [clearingJournal, ...state.journals],
      bankLines: [newBankLine, ...state.bankLines],
    });

    return {
      ok: true,
      message: `Recorded manual payment of ₦${inst.amount.toLocaleString()} to ${inst.vendorName} (Ref: ${input.bankReference}). Posted to Bank Clearing awaiting reconciliation.`,
    };
  },

  recordPaymentReturn: (paymentId, reason) => {
    const state = get();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return { ok: false, message: "Payment not found." };
    const allocMap = new Map(payment.allocations.map((a) => [a.billId, a.amount]));

    const reversalJournal: DemoJournalEntry = {
      id: `jrn_ret_${Date.now()}`,
      date: "2026-12-01",
      stage: "Payment Settlement",
      sourceRef: `RET-${payment.paymentRef}`,
      memo: `Bank return reversal for ${payment.paymentRef} — ${reason}`,
      lines: [
        { account: "1015 · Bank Clearing Account", debit: payment.amount, credit: 0 },
        { account: "2000 · Accounts Payable Control", debit: 0, credit: payment.amount },
      ],
      status: "POSTED",
    };

    set({
      payments: state.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: "RETURNED",
              returnedAmount: p.amount,
              returnReason: reason,
              instructions: p.instructions?.map((i) => ({ ...i, status: "returned" })),
            }
          : p,
      ),
      bills: state.bills.map((b) => {
        const returnedAmt = allocMap.get(b.id);
        if (!returnedAmt) return b;
        const nextPaid = Math.max(0, b.paidAmount - returnedAmt);
        const nextOut = b.outstandingAmount + returnedAmt;
        return {
          ...b,
          paidAmount: nextPaid,
          outstandingAmount: nextOut,
          paymentStatus: nextPaid > 0 ? "PARTIALLY_PAID" : "UNPAID",
          reconciliationStatus: "NOT_STARTED",
          timeline: [
            ...b.timeline,
            {
              id: `tl_${Date.now()}`,
              timestamp: "Just now",
              actor: "Treasury Operations",
              action: `Bank Payment Returned (${payment.paymentRef})`,
              detail: `₦${returnedAmt.toLocaleString()} returned by bank — liability reopened. Reason: ${reason}`,
              kind: "danger",
            },
          ],
        };
      }),
      journals: [reversalJournal, ...state.journals],
    });

    return {
      ok: true,
      message: `Bank return recorded for ${payment.paymentRef}. Reversal journal posted and AP bill liability reopened.`,
    };
  },

  addApprovalWorkflowRule: (rule) => {
    set((s) => ({
      approvalWorkflows: [{ id: `wf_${Date.now()}`, ...rule }, ...s.approvalWorkflows],
    }));
  },

  toggleApprovalWorkflowRule: (ruleId) => {
    set((s) => ({
      approvalWorkflows: s.approvalWorkflows.map((w) =>
        w.id === ruleId ? { ...w, isActive: !w.isActive } : w,
      ),
    }));
  },

  addPaymentAuthRule: (rule) => {
    set((s) => ({
      paymentAuthRules: [{ id: `par_${Date.now()}`, ...rule }, ...s.paymentAuthRules],
    }));
  },

  addFundingAccount: (account) => {
    set((s) => ({
      fundingAccounts: [{ id: `fa_${Date.now()}`, ...account }, ...s.fundingAccounts],
    }));
  },

  addCompanyApCard: (card) => {
    set((s) => ({
      companyApCards: [{ id: `ap_card_${Date.now()}`, ...card }, ...s.companyApCards],
    }));
  },

  importBankStatementLine: (input) => {
    const line = {
      id: `bnk_imp_${Date.now()}`,
      date: input.date,
      description: input.description.trim(),
      reference: input.reference.trim(),
      amount: input.amount,
      channel: input.channel,
      status: "UNMATCHED" as const,
    };
    set((s) => ({ bankLines: [line, ...s.bankLines] }));
    return {
      ok: true,
      message: `Imported bank statement line (${input.reference.trim()} · ₦${input.amount.toLocaleString()}) for reconciliation.`,
    };
  },

  reverseBankReconciliation: (bankLineId, reason) => {
    const state = get();
    const line = state.bankLines.find((l) => l.id === bankLineId);
    if (!line || line.status !== "MATCHED") {
      return { ok: false, message: "Bank line is not currently matched." };
    }
    const matchedId = line.matchedRecordId;
    const matchedType = line.matchedRecordType;
    set({
      bankLines: state.bankLines.map((l) =>
        l.id === bankLineId
          ? { ...l, status: "UNMATCHED", matchedRecordId: undefined, matchedRecordType: undefined }
          : l,
      ),
      payments:
        matchedType === "ap_payment"
          ? state.payments.map((p) =>
              p.id === matchedId ? { ...p, reconciledBankTxId: undefined } : p,
            )
          : state.payments,
      companyCardExpenses:
        matchedType === "card_expense"
          ? state.companyCardExpenses.map((e) =>
              e.id === matchedId
                ? { ...e, reconciliationStatus: "PENDING", reconciledBankTxId: undefined }
                : e,
            )
          : state.companyCardExpenses,
    });
    get().addAuditLogEntry({
      actor: DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole)?.name || "Treasury Lead",
      actorRole: state.currentDemoRole,
      action: "RECONCILIATION_REVERSED",
      entityType: "PAYMENT",
      entityReference: line.reference,
      details: `Unmatched bank statement line without reversing underlying payment. Reason: ${reason}`,
      status: "WARNING",
    });
    return { ok: true, message: `Reconciliation reversed for ${line.reference}. Line returned to Unmatched.` };
  },

  createExternalSupplierManual: (input) => {
    const state = get();
    const actorProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actorName = actorProfile?.name || "Chidi Okafor";
    const canAutoActivate =
      !input.requireOrgApproval &&
      (state.currentDemoRole === "CFO" || state.currentDemoRole === "FINANCE_CONTROLLER") &&
      input.nameMatchScore >= 90;

    const ruleName = canAutoActivate
      ? `Manual-Entry Approval Rule (${actorProfile?.title || "Finance"} + NIBSS ${input.nameMatchScore}% Match → Auto-Activate)`
      : "Manual-Entry Maker-Checker Rule (Requires Organization Approval)";

    const vendorId = `vnd_ext_${Date.now()}`;
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const submittedDetails: DemoSubmittedBankDetails = {
      bankName: input.bankName,
      bankCode: input.bankCode,
      accountNumber: input.accountNumber,
      resolvedAccountName: input.resolvedAccountName,
      nibssReference: input.nibssReference,
      nameMatchScore: input.nameMatchScore,
      verifiedAt: input.verifiedAt,
      submittedByName: actorName,
      submittedByEmail: input.contactEmail.trim(),
      submittedAt: `Today, ${nowLabel}`,
    };

    const newVendor: DemoVendor = {
      id: vendorId,
      name: input.name.trim(),
      category: input.category || "External Services",
      portalStatus: "directory_only",
      onboardingMode: "buyer_managed",
      status: canAutoActivate ? "active" : "invited",
      verifiedBankName: canAutoActivate ? input.bankName : "",
      verifiedAccountNumber: canAutoActivate ? input.accountNumber : "",
      verifiedAccountName: canAutoActivate ? input.resolvedAccountName : undefined,
      nibssReference: canAutoActivate ? input.nibssReference : undefined,
      bankVerificationStatus: canAutoActivate ? "verified" : "pending",
      externalOnboardingStatus: canAutoActivate ? "active" : "pending_org_approval",
      collectionMethod: "manual",
      submittedBankDetails: canAutoActivate ? null : submittedDetails,
      rejectionHistory: [],
      manualApprovalRuleApplied: {
        ruleName,
        outcome: canAutoActivate ? "auto_activated" : "pending_org_approval",
        appliedAt: `Today, ${nowLabel}`,
        appliedBy: actorName,
      },
      pendingBankChange: null,
      taxId: input.taxId?.trim() || undefined,
      contactEmail: input.contactEmail.trim(),
      complianceRating: canAutoActivate ? "A" : "B",
    };

    const nextNotifications: DemoOrgNotification[] = canAutoActivate
      ? state.orgNotifications
      : [
          {
            id: `notif_${Date.now()}`,
            vendorId,
            vendorName: newVendor.name,
            title: "Manual External Supplier Pending Approval",
            message: `${actorName} verified ${input.bankName} (${maskAccountNumber(input.accountNumber)}) for ${newVendor.name}. Awaiting organization approval.`,
            createdAt: `Today, ${nowLabel}`,
            read: false,
            kind: "supplier_submitted",
          },
          ...state.orgNotifications,
        ];

    const nextVendors = [newVendor, ...state.vendors];
    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    get().addAuditLogEntry({
      actor: actorName,
      actorRole: state.currentDemoRole,
      action: canAutoActivate ? "EXTERNAL_SUPPLIER_ACTIVATED" : "EXTERNAL_SUPPLIER_PENDING_APPROVAL",
      entityType: "VENDOR",
      entityReference: newVendor.name,
      details: `${ruleName}. Verified ${input.bankName} ${maskAccountNumber(input.accountNumber)} (${input.resolvedAccountName}, Ref: ${input.nibssReference}).`,
      status: "SUCCESS",
    });

    return {
      ok: true,
      vendorId,
      activated: canAutoActivate,
      ruleName,
      message: canAutoActivate
        ? `${newVendor.name} verified & activated — now available for bill selection.`
        : `${newVendor.name} verified and queued for Organization Approval.`,
    };
  },

  createExternalSupplierWithSecureLink: (input) => {
    const state = get();
    const actorProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actorName = actorProfile?.name || "Chidi Okafor";
    const slug = input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);
    const token = `ext-${slug || "supplier"}-${Math.floor(1000 + Math.random() * 9000)}`;
    const linkPath = `/supplier-onboarding/${token}`;
    const vendorId = `vnd_ext_${Date.now()}`;
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const newVendor: DemoVendor = {
      id: vendorId,
      name: input.name.trim(),
      category: input.category || "External Services",
      portalStatus: "directory_only",
      onboardingMode: "buyer_managed",
      status: "invited",
      verifiedBankName: "",
      verifiedAccountNumber: "",
      bankVerificationStatus: "pending",
      externalOnboardingStatus: "pending_payment_details",
      collectionMethod: "secure_link",
      secureLinkToken: token,
      secureLinkSentAt: `Today, ${nowLabel}`,
      secureLinkExpiresAt: "In 72 hours",
      secureLinkExpiresAtMs: Date.now() + 72 * 60 * 60 * 1000,
      secureLinkPurpose: "initial_onboarding",
      submittedBankDetails: null,
      rejectionHistory: [],
      pendingBankChange: null,
      taxId: input.taxId?.trim() || undefined,
      contactEmail: input.contactEmail.trim(),
      complianceRating: "B",
    };

    const nextVendors = [newVendor, ...state.vendors];
    set({ vendors: nextVendors });
    persistExternalSupplierState(nextVendors, state.orgNotifications);

    get().addAuditLogEntry({
      actor: actorName,
      actorRole: state.currentDemoRole,
      action: "EXTERNAL_SUPPLIER_SECURE_LINK_SENT",
      entityType: "VENDOR",
      entityReference: newVendor.name,
      details: `Created external supplier record (Pending Payment Details) and emailed one-time secure link to ${input.contactEmail.trim()}.`,
      status: "SUCCESS",
    });

    return {
      ok: true,
      vendorId,
      token,
      linkPath,
      message: `Secure link emailed to ${input.contactEmail.trim()}. ${newVendor.name} is now Pending Payment Details.`,
    };
  },

  submitExternalSupplierLinkDetails: (token, details) => {
    // Hydrate latest storage first in case we are in a separate browser tab
    get().syncExternalSuppliersFromStorage();
    const state = get();
    const vendor = state.vendors.find((v) => v.secureLinkToken === token);
    if (!vendor) {
      return { ok: false, message: "This secure onboarding link is invalid or has expired." };
    }

    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const submittedBankDetails: DemoSubmittedBankDetails = {
      bankName: details.bankName,
      bankCode: details.bankCode,
      accountNumber: details.accountNumber,
      resolvedAccountName: details.resolvedAccountName,
      nibssReference: details.nibssReference,
      nameMatchScore: details.nameMatchScore,
      verifiedAt: details.verifiedAt,
      submittedByName: details.submittedByName.trim() || vendor.name,
      submittedByEmail: details.submittedByEmail.trim() || vendor.contactEmail || "",
      businessRegNumber: details.businessRegNumber?.trim() || undefined,
      businessTaxId: details.businessTaxId?.trim() || vendor.taxId,
      businessAddress: details.businessAddress?.trim() || undefined,
      submittedAt: `Today, ${nowLabel}`,
    };

    const nextVendors = state.vendors.map((v) =>
      v.id === vendor.id
        ? {
            ...v,
            taxId: details.businessTaxId?.trim() || v.taxId,
            externalOnboardingStatus: "pending_org_approval" as const,
            bankVerificationStatus: "pending" as const,
            submittedBankDetails,
          }
        : v,
    );

    const newNotification: DemoOrgNotification = {
      id: `notif_${Date.now()}`,
      vendorId: vendor.id,
      vendorName: vendor.name,
      title: "External Supplier Submitted Bank Details",
      message: `${vendor.name} verified ${details.bankName} (${maskAccountNumber(details.accountNumber)}) via secure link and is pending organization approval.`,
      createdAt: `Today, ${nowLabel}`,
      read: false,
      kind: "supplier_submitted",
    };

    const nextNotifications = [newNotification, ...state.orgNotifications];
    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    get().addAuditLogEntry({
      actor: details.submittedByName.trim() || vendor.name,
      actorRole: "EXTERNAL_SUPPLIER",
      action: "EXTERNAL_SUPPLIER_DETAILS_SUBMITTED",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: `Supplier verified & submitted ${details.bankName} ${maskAccountNumber(details.accountNumber)} (${details.resolvedAccountName}, Ref: ${details.nibssReference}). Organization notified.`,
      status: "SUCCESS",
    });

    return {
      ok: true,
      vendorId: vendor.id,
      message: "Payment details verified and submitted for organization approval.",
    };
  },

  requestNewExpiredLink: (token) => {
    get().syncExternalSuppliersFromStorage();
    const state = get();
    const vendor = state.vendors.find((v) => v.secureLinkToken === token);
    if (!vendor) {
      return { ok: false, message: "Supplier record not found for this link." };
    }
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const newNotification: DemoOrgNotification = {
      id: `notif_exp_${Date.now()}`,
      vendorId: vendor.id,
      vendorName: vendor.name,
      title: "Supplier Requested Fresh Onboarding Link",
      message: `${vendor.name} clicked an expired secure link and requested a new 72-hour invitation.`,
      createdAt: `Today, ${nowLabel}`,
      read: false,
      kind: "correction_requested",
    };
    const nextNotifications = [newNotification, ...state.orgNotifications];
    set({ orgNotifications: nextNotifications });
    persistExternalSupplierState(state.vendors, nextNotifications);

    return {
      ok: true,
      message: `Notification sent to Villeto Nigeria Ltd to issue a fresh 72-hour secure link to ${vendor.contactEmail || "your email"}.`,
    };
  },

  approveExternalSupplierDetails: (vendorId) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor || !vendor.submittedBankDetails) {
      return { ok: false, message: "No pending bank details found to approve for this supplier." };
    }

    const actorProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actorName = actorProfile?.name || "Adebayo Okonjo";
    const sub = vendor.submittedBankDetails;
    const isBankChange =
      vendor.secureLinkPurpose === "bank_account_change" ||
      Boolean(vendor.verifiedBankName && vendor.verifiedAccountNumber);
    const previousSummary = isBankChange
      ? ` (replaced ${vendor.verifiedBankName} ${maskAccountNumber(vendor.verifiedAccountNumber)})`
      : "";

    const nextVendors = state.vendors.map((v) =>
      v.id === vendorId
        ? {
            ...v,
            status: "active" as const,
            externalOnboardingStatus: "active" as const,
            bankVerificationStatus: "verified" as const,
            verifiedBankName: sub.bankName,
            verifiedAccountNumber: sub.accountNumber,
            verifiedAccountName: sub.resolvedAccountName,
            nibssReference: sub.nibssReference,
            complianceRating: "A" as const,
            submittedBankDetails: null,
            pendingBankChange: null,
            secureLinkPurpose: undefined,
            bankChangeReason: undefined,
          }
        : v,
    );

    const nextNotifications = state.orgNotifications.map((n) =>
      n.vendorId === vendorId ? { ...n, read: true } : n,
    );

    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    get().addAuditLogEntry({
      actor: actorName,
      actorRole: state.currentDemoRole,
      action: isBankChange ? "EXTERNAL_SUPPLIER_BANK_CHANGED" : "EXTERNAL_SUPPLIER_ACTIVATED",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: `Approved payment details (${sub.bankName} ${maskAccountNumber(sub.accountNumber)} · ${sub.resolvedAccountName})${previousSummary}. Supplier active and ready for payouts.`,
      status: "SUCCESS",
    });

    return {
      ok: true,
      message: isBankChange
        ? `${vendor.name}'s settlement bank account updated to ${sub.bankName}. Payouts unpaused!`
        : `${vendor.name} approved and activated! Now available for bill selection.`,
    };
  },

  rejectExternalSupplierDetails: (vendorId, reason) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor || !vendor.submittedBankDetails) {
      return { ok: false, message: "No submitted bank details found to reject." };
    }

    const actorProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actorName = actorProfile?.name || "Chidi Okafor";
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const sub = vendor.submittedBankDetails;
    const token =
      vendor.secureLinkToken ||
      `ext-${vendor.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-${Math.floor(1000 + Math.random() * 9000)}`;

    const rejectionEntry = {
      id: `rej_${Date.now()}`,
      rejectedAt: `Today, ${nowLabel}`,
      rejectedBy: actorName,
      reason: reason.trim(),
      previousBankName: sub.bankName,
      previousAccountMasked: maskAccountNumber(sub.accountNumber),
    };

    const nextVendors = state.vendors.map((v) =>
      v.id === vendorId
        ? {
            ...v,
            externalOnboardingStatus: "correction_requested" as const,
            collectionMethod: "secure_link" as const,
            secureLinkToken: token,
            secureLinkSentAt: `Today, ${nowLabel} (Correction Link)`,
            secureLinkExpiresAt: "In 72 hours",
            secureLinkExpiresAtMs: Date.now() + 72 * 60 * 60 * 1000,
            submittedBankDetails: null,
            rejectionHistory: [rejectionEntry, ...(v.rejectionHistory || [])],
          }
        : v,
    );

    const nextNotifications = state.orgNotifications.map((n) =>
      n.vendorId === vendorId ? { ...n, read: true } : n,
    );

    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    get().addAuditLogEntry({
      actor: actorName,
      actorRole: state.currentDemoRole,
      action: "EXTERNAL_SUPPLIER_CORRECTION_REQUESTED",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: `Rejected submitted bank details (${sub.bankName} ${maskAccountNumber(sub.accountNumber)}). Reason: "${reason.trim()}". Re-emailed secure link to ${vendor.contactEmail || "supplier"}.`,
      status: "WARNING",
    });

    return {
      ok: true,
      token,
      message: `Correction requested for ${vendor.name}. A fresh secure link has been emailed to ${vendor.contactEmail || "the supplier"}.`,
    };
  },

  resendExternalSupplierLink: (vendorId) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, message: "Supplier not found." };

    const token =
      vendor.secureLinkToken ||
      `ext-${vendor.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const nextVendors = state.vendors.map((v) =>
      v.id === vendorId
        ? {
            ...v,
            secureLinkToken: token,
            secureLinkSentAt: `Today, ${nowLabel}`,
            secureLinkExpiresAt: "In 72 hours",
            secureLinkExpiresAtMs: Date.now() + 72 * 60 * 60 * 1000,
          }
        : v,
    );

    set({ vendors: nextVendors });
    persistExternalSupplierState(nextVendors, state.orgNotifications);

    return {
      ok: true,
      linkPath: `/supplier-onboarding/${token}`,
      message: `Fresh 72-hour secure link emailed to ${vendor.contactEmail || vendor.name}.`,
    };
  },

  initiateExternalBankChangeWithLink: (vendorId, reason) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, message: "Supplier not found." };

    const actorProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actorName = actorProfile?.name || "Chidi Okafor";
    const slug = vendor.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 20);
    const token = `ext-upd-${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
    const linkPath = `/supplier-onboarding/${token}`;
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const nextVendors = state.vendors.map((v) =>
      v.id === vendorId
        ? {
            ...v,
            externalOnboardingStatus: "pending_payment_details" as const,
            collectionMethod: "secure_link" as const,
            secureLinkToken: token,
            secureLinkSentAt: `Today, ${nowLabel}`,
            secureLinkExpiresAt: "In 72 hours",
            secureLinkExpiresAtMs: Date.now() + 72 * 60 * 60 * 1000,
            secureLinkPurpose: "bank_account_change" as const,
            bankChangeReason: reason.trim() || "Supplier requested settlement bank update",
            submittedBankDetails: null,
          }
        : v,
    );

    set({ vendors: nextVendors });
    persistExternalSupplierState(nextVendors, state.orgNotifications);

    get().addAuditLogEntry({
      actor: actorName,
      actorRole: state.currentDemoRole,
      action: "EXTERNAL_BANK_CHANGE_LINK_SENT",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: `Initiated bank account change via secure link to ${vendor.contactEmail || "supplier on file"}. Existing verified account preserved; payouts paused until verified & approved.`,
      status: "WARNING",
    });

    return {
      ok: true,
      token,
      linkPath,
      message: `Secure bank-update link emailed to ${vendor.contactEmail || vendor.name}. Existing account preserved while payouts are paused.`,
    };
  },

  initiateExternalBankChangeManual: (vendorId, details) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, message: "Supplier not found." };

    const actorProfile = DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole);
    const actorName = actorProfile?.name || "Chidi Okafor";
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const submittedBankDetails: DemoSubmittedBankDetails = {
      bankName: details.bankName,
      bankCode: details.bankCode,
      accountNumber: details.accountNumber,
      resolvedAccountName: details.resolvedAccountName,
      nibssReference: details.nibssReference,
      nameMatchScore: details.nameMatchScore,
      verifiedAt: details.verifiedAt,
      submittedByName: `${actorName} (Manual Bank Update)`,
      submittedByEmail: vendor.contactEmail || "",
      submittedAt: `Today, ${nowLabel}`,
    };

    const nextVendors = state.vendors.map((v) =>
      v.id === vendorId
        ? {
            ...v,
            externalOnboardingStatus: "pending_org_approval" as const,
            collectionMethod: "manual" as const,
            secureLinkPurpose: "bank_account_change" as const,
            bankChangeReason: details.reason.trim() || "Manual settlement bank update",
            submittedBankDetails,
          }
        : v,
    );

    const newNotification: DemoOrgNotification = {
      id: `notif_${Date.now()}`,
      vendorId: vendor.id,
      vendorName: vendor.name,
      title: "External Supplier Bank Change Pending Approval",
      message: `${actorName} submitted a verified bank change for ${vendor.name} (${details.bankName} ${maskAccountNumber(details.accountNumber)}). Dual-control approval required.`,
      createdAt: `Today, ${nowLabel}`,
      read: false,
      kind: "supplier_submitted",
    };

    const nextNotifications = [newNotification, ...state.orgNotifications];
    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    get().addAuditLogEntry({
      actor: actorName,
      actorRole: state.currentDemoRole,
      action: "EXTERNAL_BANK_CHANGE_SUBMITTED",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: `Submitted NIBSS-verified bank change to ${details.bankName} ${maskAccountNumber(details.accountNumber)}. Existing verified account preserved; routed for 2nd-person organization approval.`,
      status: "WARNING",
    });

    return {
      ok: true,
      message: `Verified bank change queued for 2nd-person Organization Approval. Existing verified account remains protected.`,
    };
  },

  cancelExternalBankChange: (vendorId) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, message: "Supplier not found." };

    const nextVendors = state.vendors.map((v) =>
      v.id === vendorId
        ? {
            ...v,
            externalOnboardingStatus: "active" as const,
            submittedBankDetails: null,
            secureLinkPurpose: undefined,
            bankChangeReason: undefined,
            pendingBankChange: null,
          }
        : v,
    );

    const nextNotifications = state.orgNotifications.map((n) =>
      n.vendorId === vendorId ? { ...n, read: true } : n,
    );

    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    return {
      ok: true,
      message: `Bank change cancelled for ${vendor.name}. Existing verified account (${vendor.verifiedBankName}) remains active.`,
    };
  },

  cancelExternalSupplierOnboarding: (vendorId) => {
    const state = get();
    const vendor = state.vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, message: "Supplier not found." };

    const nextVendors = state.vendors.filter((v) => v.id !== vendorId);
    const nextNotifications = state.orgNotifications.filter((n) => n.vendorId !== vendorId);
    set({ vendors: nextVendors, orgNotifications: nextNotifications });
    persistExternalSupplierState(nextVendors, nextNotifications);

    get().addAuditLogEntry({
      actor: DEMO_ROLES.find((r) => r.roleKey === state.currentDemoRole)?.name || "Finance Officer",
      actorRole: state.currentDemoRole,
      action: "EXTERNAL_ONBOARDING_CANCELLED",
      entityType: "VENDOR",
      entityReference: vendor.name,
      details: "Revoked pending secure onboarding link and cancelled external supplier onboarding.",
      status: "WARNING",
    });

    return {
      ok: true,
      message: `Secure link revoked and pending onboarding cancelled for ${vendor.name}.`,
    };
  },

  markOrgNotificationRead: (notificationId) => {
    const state = get();
    const nextNotifications = state.orgNotifications.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n,
    );
    set({ orgNotifications: nextNotifications });
    persistExternalSupplierState(state.vendors, nextNotifications);
  },

  markAllOrgNotificationsRead: () => {
    const state = get();
    const nextNotifications = state.orgNotifications.map((n) => ({ ...n, read: true }));
    set({ orgNotifications: nextNotifications });
    persistExternalSupplierState(state.vendors, nextNotifications);
  },

  syncExternalSuppliersFromStorage: () => {
    const stored = readExternalSupplierState();
    if (!stored) return;
    set((state) => ({
      vendors: stored.vendors,
      orgNotifications: stored.orgNotifications ?? state.orgNotifications,
    }));
  },
}));
