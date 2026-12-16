export type ReviewStatus =
  | "pending"
  | "needs_review"
  | "linked"
  | "not_applicable"
  | "dismissed";
export interface ReviewSummary {
  vendorInvoiceId: string;
  legalEntityId: string;
  status: ReviewStatus;
  reasonCodes: string[];
  version: number;
  updatedAt: string;
  invoiceNumber?: string | null;
  vendorName?: string | null;
  amount?: string | null;
  currency?: string | null;
  servicePeriodStart?: string | null;
  servicePeriodEnd?: string | null;
}
export interface ReviewDetail extends ReviewSummary {
  candidateOccurrenceIds: string[];
  internalBills: {
    internalBillId: string;
    recurringBillOccurrenceId: string;
    status: string;
  }[];
  sourceRevision: number;
  attempts: number;
  processedAt: string | null;
  resolvedById: string | null;
  resolutionNote: string | null;
  lastError: string | null;
  invoice: {
    invoiceNumber: string;
    status: string;
    amount: string;
    currency: string;
    billingReference: string | null;
    referenceVerifiedAt: string | null;
    referenceVerifiedById: string | null;
    servicePeriodStart: string | null;
    servicePeriodEnd: string | null;
  };
}
export interface EvidenceInput {
  billingReference: string;
  servicePeriodStart: string;
  servicePeriodEnd: string;
  verificationNote: string;
}
export interface AmendmentSummary {
  recurringBillAmendmentId: string;
  recurringBillId: string;
  status: "pending_approval" | "approved" | "rejected" | "withdrawn";
  createdById: string;
  createdAt: string;
  decidedAt: string | null;
  approvedVersionId: string | null;
  version: number;
}
export interface AmendmentDetail extends AmendmentSummary {
  reason: string;
  decisionReason: string | null;
  baseApprovedVersionId: string | null;
  terms: {
    firstBillingDate: string;
    description: string;
    cadence: "weekly" | "monthly" | "quarterly" | "yearly";
    endDate: string | null;
    expectedAmount: string | null;
    variancePercent: string | null;
    purchaseOrderId: string | null;
    billingReference: string | null;
  };
}
export interface PurchaseOrderChoice {
  purchaseOrderId: string;
  poNumber: string;
  currency: string;
  status: string;
  description?: string | null;
  totalAmount?: string | null;
  invoicedAmount?: string | null;
  reservedAmount?: string | null;
  consumedAmount?: string | null;
  remainingAmount?: string | null;
}
