export type AccountingOwnershipScope =
  | "organization"
  | "legal_entity"
  | "entity_or_shared";

export interface AccountingOwnershipRule {
  configuration: string;
  ownership: AccountingOwnershipScope;
  ownershipLabel: string;
}

export const ACCOUNTING_OWNERSHIP_BOUNDARY: AccountingOwnershipRule[] = [
  {
    configuration: "Master Chart of Accounts",
    ownership: "organization",
    ownershipLabel: "Organization",
  },
  {
    configuration: "Standard account codes",
    ownership: "organization",
    ownershipLabel: "Organization",
  },
  {
    configuration: "Account names and classifications",
    ownership: "organization",
    ownershipLabel: "Organization",
  },
  {
    configuration: "Account hierarchy",
    ownership: "organization",
    ownershipLabel: "Organization",
  },
  {
    configuration: "Account availability",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Expense category mapping",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Procurement category mapping",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Accounting posting rules",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Bank and wallet accounts",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Tax configuration",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Functional currency",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Fiscal periods",
    ownership: "entity_or_shared",
    ownershipLabel: "Legal entity or shared ledger",
  },
  {
    configuration: "Journal entries",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Account balances",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Reconciliation",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
  {
    configuration: "Trial balance",
    ownership: "legal_entity",
    ownershipLabel: "Legal entity",
  },
];
