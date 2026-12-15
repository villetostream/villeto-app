export interface FundingAccount {
  fundingAccountId: string;
  name: string;
  maskedIdentifier: string;
  currency: string;
  isActive: boolean;
  accountType?: string;
}
export interface Beneficiary {
  vendorBeneficiaryId: string;
  name: string;
  maskedIdentifier: string;
  currency: string;
  vendor?: { vendorId?: string; displayName?: string; legalName?: string };
}
export interface Allocation {
  paymentRequestAllocationId: string;
  allocatedAmount: string;
  financialObligation: {
    financialObligationId: string;
    outstandingAmount: string;
    sourceType?: string;
    sourceId?: string;
  };
}
export interface PaymentRequest {
  paymentRequestId: string;
  amount: string;
  currency: string;
  status: string;
  legalEntity?: { legalEntityId: string; legalName?: string };
  fundingAccountId: string;
  destinationAccountId: string;
  createdBy?: { userId?: string; firstName: string; lastName: string };
  vendor?: { displayName?: string; legalName?: string };
  allocations: Allocation[];
  payments?: Payment[];
  vendorBeneficiary?: {
    vendorBeneficiaryId?: string;
    name?: string;
    maskedIdentifier?: string;
    currency?: string;
  };
  createdAt?: string;
  requestedExecutionDate?: string;
}
export interface Payment {
  paymentId: string;
  amount: string;
  currency: string;
  status: string;
  externalBankReference?: string;
  executionDate?: string;
  paymentRequest: PaymentRequest;
}
export interface BankTransaction {
  bankTransactionId: string;
  transactionDate: string;
  amount: string;
  currency: string;
  reference: string;
  matchStatus: string;
  fundingAccount?: { fundingAccountId: string; name?: string };
  matchedPayment?: { paymentId: string } | null;
}

export interface PageMeta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PageMeta;
}
