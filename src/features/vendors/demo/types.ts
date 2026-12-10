export type AgreementType =
  | "software_subscription"
  | "cloud_infrastructure"
  | "telecom_connectivity"
  | "maintenance_retainer"
  | "facility_lease";

export type AgreementStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "pending_activation"
  | "active"
  | "renewal_review"
  | "cancellation_pending"
  | "suspended"
  | "expired"
  | "terminated";

export type BillingOccurrenceStatus =
  | "scheduled"
  | "awaiting_invoice"
  | "draft_bill_created"
  | "invoice_received"
  | "matching_exception"
  | "matched"
  | "bill_approved"
  | "payment_pending"
  | "paid"
  | "reconciled";

export type AgreementPricingModel = "fixed" | "per_unit" | "usage_based" | "tiered";

export type AgreementBillingFrequency = "monthly" | "quarterly" | "yearly";

export type AgreementBillingTiming = "in_advance" | "in_arrears";

export type AgreementPaymentTerms = "due_immediately" | "net_7" | "net_15" | "net_30";

export type AgreementPaymentMethod = "company_card" | "bank_transfer";

export type AgreementPaymentResponsibility = "vendor_autopay" | "villeto_managed";

export type AgreementAutomationMode = "expected_invoice" | "draft_bill_generation";

export type CancellationStep =
  | "none"
  | "requested"
  | "internal_approval"
  | "notice_sent"
  | "vendor_confirmed"
  | "final_reconciliation"
  | "terminated";

export interface AgreementLineItem {
  id: string;
  productName: string;
  productSku: string;
  pricingModel: AgreementPricingModel;
  quantity: number;
  unitLabel: string;
  unitPrice: number;
  expectedPeriodAmount: number;
}

export interface OccurrenceMatchCheck {
  vendorMatched: boolean;
  agreementActive: boolean;
  notDuplicateInvoice: boolean;
  periodMatched: boolean;
  expectedQuantity: number;
  billedQuantity: number;
  quantityMatched: boolean;
  expectedUnitPrice: number;
  billedUnitPrice: number;
  unitPriceMatched: boolean;
  withinVarianceTolerance: boolean;
  currencyMatched: boolean;
  exceptionSummary?: string;
}

export interface AgreementBillingOccurrence {
  id: string;
  agreementId: string;
  periodLabel: string;
  servicePeriod: string;
  expectedInvoiceDate: string;
  dueDate: string;
  expectedAmount: number;
  actualBilledAmount: number | null;
  invoiceNumber: string | null;
  billedQuantity: number | null;
  billedUnitPrice: number | null;
  taxAmount: number | null;
  currency: "USD" | "NGN" | "GHS";
  status: BillingOccurrenceStatus;
  settlementTarget: "card_reconciliation" | "bill_pay_ap";
  settlementReference?: string;
  matchCheck?: OccurrenceMatchCheck;
}

export type AmendmentType =
  | "quantity_change"
  | "price_change"
  | "plan_upgrade"
  | "term_extension"
  | "renewal_terms";

export interface AgreementAmendment {
  id: string;
  amendmentCode: string;
  amendmentType: AmendmentType;
  effectiveDate: string;
  recordedAt: string;
  previousQuantity: number;
  newQuantity: number;
  previousUnitPrice: number;
  newUnitPrice: number;
  previousPeriodAmount: number;
  newPeriodAmount: number;
  financialImpactLabel: string;
  reason: string;
  supportingEvidence: string;
  approvedBy: string;
}

export type ObligationInitiationFlow = "card_funded_charge" | "invoice_led_payable";

export interface AgreementPaymentArrangement {
  id: string;
  arrangementCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "active" | "scheduled" | "superseded";
  obligationFlow: ObligationInitiationFlow;
  paymentMethod: AgreementPaymentMethod;
  paymentResponsibility: AgreementPaymentResponsibility;
  paymentTerms: AgreementPaymentTerms;
  automationMode: AgreementAutomationMode;
  paymentSourceLabel: string;
  linkedCardInstrumentId: string | null;
  linkedCardSubscriptionId: string | null;
  linkedRecurringScheduleId: string | null;
  reason?: string;
}

export interface AgreementSupportingDoc {
  id: string;
  title: string;
  filename: string;
  docType: "signed_contract" | "order_form" | "quotation" | "amendment_order" | "termination_notice";
  uploadedAt: string;
  uploadedBy: string;
}

export interface AgreementActivityEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export interface DemoVendorAgreement {
  id: string;
  agreementCode: string;
  legalEntityId: string;
  invoicingVendorId: string | null;
  invoicingVendorName: string;
  serviceProviderName: string; // Can differ from invoicingVendorName (e.g., CSP reseller vs Microsoft)
  agreementName: string;
  externalReference: string;
  agreementType: AgreementType;
  department: string;
  ownerName: string;
  costSharingNote?: string;
  poReference?: string | null;

  startDate: string;
  endDate: string | null;
  commitmentTermMonths: number; // Separate from billingFrequency!
  currency: "USD" | "NGN" | "GHS";

  items: AgreementLineItem[];
  variableChargesEnabled: boolean;
  varianceTolerancePercent: number;
  expectedPeriodAmount: number;
  totalCommittedExposure: number; // Evaluated for procurement approval!

  billingFrequency: AgreementBillingFrequency;
  firstBillingDate: string;
  billingAnchorDay: number;
  billingTiming: AgreementBillingTiming;
  paymentTerms: AgreementPaymentTerms;
  paymentMethod: AgreementPaymentMethod;
  paymentResponsibility: AgreementPaymentResponsibility;
  automationMode: AgreementAutomationMode;
  paymentSourceLabel: string;
  linkedCardInstrumentId: string | null;
  linkedCardSubscriptionId: string | null;
  linkedRecurringScheduleId: string | null;
  nextExpectedInvoiceDate: string;
  glAccount: string;
  taxConfiguration: string;

  autoRenew: boolean;
  renewalDurationMonths: number;
  renewalDate: string | null;
  cancellationNoticeDays: number;
  cancellationNoticeDeadline: string | null;
  earlyTerminationPenalty: string;
  reminderScheduleDays: number[];

  status: AgreementStatus;
  cancellationStep: CancellationStep;
  terminationEffectiveDate?: string | null;

  occurrences: AgreementBillingOccurrence[];
  paymentArrangements: AgreementPaymentArrangement[];
  amendments: AgreementAmendment[];
  documents: AgreementSupportingDoc[];
  activities: AgreementActivityEntry[];
}
