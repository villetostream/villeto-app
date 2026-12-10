export type DemoViewKey =
  | "cards"
  | "requests"
  | "subscriptions"
  | "statements"
  | "transactions"
  | "inbox";

export type DemoRoleId =
  | "finance_controller"
  | "dept_manager"
  | "employee"
  | "accountant";

export interface SubscriptionPermissionSet {
  viewScope: "entity" | "department" | "none";
  canCreate: boolean;
  canManageManager: boolean;
  canReviewVariance: boolean;
  canManageRenewal: boolean;
  canManageDocuments: boolean;
  canRequestCancellation: boolean;
}

export interface DemoRoleProfile {
  id: DemoRoleId;
  label: string;
  userName: string;
  department: string;
  // Card & treasury instrument permissions (independent from subscription permissions!)
  canIssueNativeCard: boolean;
  canConnectExternalCard: boolean;
  canManagePaymentInstrument: boolean;
  canFundPool: boolean;
  canFundCardsScope: "all" | "department" | "none";
  canApproveRequestsScope: "all" | "department" | "none";
  canSettleStatements: boolean;
  cardVisibilityScope: "company" | "department" | "own";
  // Granular subscription permissions
  subscriptionPermissions: SubscriptionPermissionSet;
}

export type CardInstrumentKind =
  | "external_debit"
  | "external_credit"
  | "native_virtual"
  | "single_use_virtual"
  | "employee_card";

export type CardNetwork = "Visa Commercial" | "Mastercard Corporate" | "Verve Corporate";

export type ExternalIngestionMethod =
  | "csv_statement"
  | "commercial_network_feed"
  | "mailbox_receipt_staging";

export type CardFundingMode =
  | "allocated_balance" // Pre-funded balance loaded onto this specific native card
  | "pooled_limit"      // Draws from company central wallet up to monthly limit
  | "external_issuer";  // Funded/settled at external issuing bank (not funded in Villeto)

export interface DemoVendorProfile {
  id: string;
  name: string;
  category: string;
  domains: string[];
  hasPostpaidBills: boolean;
  openBillPayBalanceNgn: number;
}

export interface DemoCardInstrument {
  id: string;
  legalEntityId: string;
  alias: string;
  issuer: string;
  network: CardNetwork;
  last4: string;
  expiry: string;
  currency: "USD" | "NGN" | "GHS";
  kind: CardInstrumentKind;
  fundingMode: CardFundingMode;
  availableCardBalance: number | null; // For pre-funded native cards
  lockedVendorName?: string | null;
  cardholderName: string;
  ownerUserName: string; // Matches role userName for "My Cards"
  department: string;
  isNewlyAdded?: boolean;
  monthlyLimit: number | null;
  monthlySpent: number;
  accountingAccount: string;
  // External card connection metadata
  ingestionMethod?: ExternalIngestionMethod;
  statementCutoffDay?: number | null;
  paymentDueDay?: number | null;
  lastSyncedAt?: string;
  status: "active" | "frozen" | "expired";
}

export type SubscriptionCadence = "weekly" | "monthly" | "quarterly" | "yearly";

export type SubscriptionStatus =
  | "active"
  | "renewal_due"
  | "payment_declined"
  | "paused"
  | "draft"
  | "cancelled";

export type PricingModel = "fixed" | "variable";

export interface DemoCardSubscription {
  id: string;
  legalEntityId: string;
  vendorId: string | null;
  merchantName: string;
  description: string;
  ownerName: string | null; // Subscription Manager (null = Department-managed queue)
  backupManagerName?: string | null;
  department: string;
  billingEmail: string;
  seatOrUnitInfo: string;
  glAccount: string;
  taxCode: string;
  cadence: SubscriptionCadence;
  pricingModel: PricingModel;
  currency: "USD" | "NGN" | "GHS";
  expectedAmount: number | null;
  lastChargeAmount: number | null;
  lastChargeDate: string | null;
  ytdSpend: number;
  chargeCount: number;
  matchedReceiptsCount: number;
  variancePercent: number | null;
  firstExpectedChargeDate: string;
  nextExpectedChargeDate: string;
  renewalNoticeDays: number;
  contractEndDate: string | null;
  autoRenew: boolean;
  status: SubscriptionStatus;
  statusReason?: string;
  cardInstrumentId: string | null;
  agreementId?: string | null;
  agreementCode?: string | null;
  commitmentSummary?: string | null;
}

export type SubscriptionTaskKind =
  | "renewal_review"
  | "variance_investigation"
  | "invoice_collection"
  | "cancellation_request";

export interface DemoSubscriptionTask {
  id: string;
  legalEntityId: string;
  subscriptionId: string;
  subscriptionName: string;
  department: string;
  kind: SubscriptionTaskKind;
  title: string;
  detail: string;
  assigneeUserName: string | null; // null = Departmental Responsibility Queue
  dueDate: string;
  status: "open" | "completed";
}

export type CardRequestType =
  | "subscription_virtual_card"
  | "one_off_vendor_spend"
  | "employee_te_card"
  | "card_top_up";

export type CardRequestStatus = "pending" | "approved" | "rejected";

export interface DemoCardRequest {
  id: string;
  legalEntityId: string;
  requestType: CardRequestType;
  cardAssignmentMode?: "new_virtual_card" | "existing_card";
  targetCardId?: string | null;
  requesterName: string;
  department: string;
  vendorOrPurpose: string;
  justification: string;
  currency: "USD" | "NGN" | "GHS";
  requestedLimit: number;
  cadence: SubscriptionCadence | "one_off";
  requestedAt: string;
  status: CardRequestStatus;
}

export interface DemoCardFundingEvent {
  id: string;
  legalEntityId: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  eventType: "pool_deposit" | "card_allocation" | "limit_update";
  targetLabel: string;
  ownershipType: "Company Treasury Pool" | "Company Subscription Card" | "Employee T&E Card";
  currency: "USD" | "NGN" | "GHS";
  amount: number;
  note: string;
}

export interface DemoCardStatement {
  id: string;
  legalEntityId: string;
  cardInstrumentId: string;
  periodLabel: string;
  cutoffDayLabel: string;
  closingDate: string;
  dueDate: string;
  currency: "USD" | "NGN" | "GHS";
  totalCharged: number;
  transactionCount: number;
  reconciledCount: number;
  settlementBankLabel: string;
  settlementType: "credit_liability_payable" | "direct_bank_debit";
  status: "open_payable" | "reconciling" | "settled";
  settledAt?: string | null;
}

export type CardTransactionReceiptStatus =
  | "missing_receipt"
  | "matched"
  | "variance_review";

export interface DemoCardTransaction {
  id: string;
  legalEntityId: string;
  subscriptionId: string | null;
  spendType: "subscription" | "one_off_vendor" | "employee_card";
  shadowItRecurringFlag?: boolean;
  cycleKey: string;
  cardInstrumentId: string;
  merchantName: string;
  glAccount: string;
  taxLabel: string;
  description: string;
  chargeDate: string;
  amount: number;
  currency: "USD" | "NGN" | "GHS";
  source: "statement_import" | "card_feed";
  receiptStatus: CardTransactionReceiptStatus;
  attachedDocumentIds: string[];
  varianceApproved?: boolean;
  statementReference: string;
  cardholderUserName?: string;
  isNewlyAdded?: boolean;
}

export interface CsvPreviewRow {
  tempId: string;
  chargeDate: string;
  merchantName: string;
  description: string;
  statementReference: string;
  amount: number;
  currency: "USD" | "NGN" | "GHS";
  glAccount: string;
  matchedSubscriptionId: string | null;
  matchedSubscriptionLabel: string | null;
  isDuplicateRef: boolean;
}

export type IntakeClassificationStatus =
  | "needs_review"
  | "linked_to_card"
  | "sent_to_bill_pay"
  | "duplicate";

export type SupportingDocKind = "invoice" | "receipt" | "credit_note";

export interface DemoIntakeDocument {
  id: string;
  legalEntityId: string;
  docKind: SupportingDocKind;
  senderEmail: string;
  subject: string;
  filename: string;
  receivedAt: string;
  vendorId: string | null;
  vendorName: string;
  invoiceNumber: string;
  billingCycle: string;
  amount: number;
  currency: "USD" | "NGN" | "GHS";
  summaryNote: string;
  matchHint: string;
  status: IntakeClassificationStatus;
  linkedSubscriptionId: string | null;
  linkedTransactionIds: string[];
}
