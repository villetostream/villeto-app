export interface DemoBankOption {
  code: string;
  name: string;
  shortName: string;
}

export const DEMO_NIGERIAN_BANKS: DemoBankOption[] = [
  { code: "044", name: "Access Bank PLC", shortName: "Access Bank" },
  { code: "057", name: "Zenith Bank PLC", shortName: "Zenith Bank" },
  { code: "058", name: "Guaranty Trust Bank", shortName: "GTBank" },
  { code: "011", name: "First Bank of Nigeria", shortName: "FirstBank" },
  { code: "033", name: "United Bank for Africa", shortName: "UBA" },
  { code: "221", name: "Stanbic IBTC Bank", shortName: "Stanbic IBTC" },
  { code: "101", name: "Providus Bank", shortName: "Providus Bank" },
  { code: "070", name: "Fidelity Bank PLC", shortName: "Fidelity Bank" },
  { code: "035", name: "Wema Bank PLC", shortName: "Wema Bank" },
  { code: "232", name: "Sterling Bank PLC", shortName: "Sterling Bank" },
  { code: "50211", name: "Kuda Microfinance Bank", shortName: "Kuda Bank" },
];

export type BankVerificationErrorCode =
  | "INVALID_FORMAT"
  | "ACCOUNT_NOT_FOUND"
  | "NAME_MISMATCH"
  | "ACCOUNT_RESTRICTED";

export interface BankVerificationResult {
  ok: boolean;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  resolvedAccountName?: string;
  nameMatchScore?: number;
  nibssReference?: string;
  accountStatus?: "ACTIVE_CORPORATE" | "RESTRICTED" | "NOT_FOUND";
  verifiedAt?: string;
  errorCode?: BankVerificationErrorCode;
  errorTitle?: string;
  errorMessage?: string;
  suggestedFix?: string;
}

export function getBankByName(bankName: string): DemoBankOption {
  return (
    DEMO_NIGERIAN_BANKS.find(
      (b) =>
        b.name.toLowerCase() === bankName.toLowerCase() ||
        b.shortName.toLowerCase() === bankName.toLowerCase(),
    ) || DEMO_NIGERIAN_BANKS[0]
  );
}

/**
 * Deterministic, realistic NIBSS / NUBAN verification simulator for the Bill Pay demo.
 *
 * Demo trigger suffixes so presenters can test every branch of the flowchart:
 * - Ends with "00" (e.g. 0123456700) -> Account not found / invalid NUBAN checksum
 * - Ends with "99" (e.g. 0123456799) -> Account name mismatch (personal vs corporate)
 * - Ends with "88" (e.g. 0123456788) -> Account restricted / Post-No-Debit (PND)
 * - Any other valid 10-digit number -> Verified match with resolved corporate account name
 */
export function verifyDemoBankAccount(params: {
  bankName: string;
  accountNumber: string;
  expectedSupplierName: string;
}): BankVerificationResult {
  const bank = getBankByName(params.bankName);
  const digits = params.accountNumber.replace(/\D/g, "");
  const cleanSupplier = params.expectedSupplierName.trim();

  if (digits.length !== 10) {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: digits,
      errorCode: "INVALID_FORMAT",
      errorTitle: "Invalid NUBAN Account Number",
      errorMessage: `Account number must be exactly 10 digits (entered ${digits.length} digit${digits.length === 1 ? "" : "s"}).`,
      suggestedFix: "Enter a valid 10-digit Nigerian NUBAN account number and try again.",
    };
  }

  // Reject trivial invalid patterns (all same digit or 1234567890)
  if (/^(\d)\1{9}$/.test(digits) || digits === "1234567890" || digits === "0123456789") {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: digits,
      accountStatus: "NOT_FOUND",
      errorCode: "ACCOUNT_NOT_FOUND",
      errorTitle: "NUBAN Checksum Failed",
      errorMessage: `NIBSS Name Enquiry could not locate account ${digits} at ${bank.name}.`,
      suggestedFix: "Double-check the bank selection and 10-digit account number.",
    };
  }

  // Deterministic demo failure triggers
  if (digits.endsWith("00")) {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: digits,
      accountStatus: "NOT_FOUND",
      errorCode: "ACCOUNT_NOT_FOUND",
      errorTitle: "Account Not Found at Selected Bank",
      errorMessage: `NIBSS NIP Name Enquiry returned code 07 (Invalid Account) for ${digits} with ${bank.name} (CBN ${bank.code}).`,
      suggestedFix: "Verify the account number and bank name on the supplier's bank statement or invoice.",
    };
  }

  if (digits.endsWith("99")) {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: digits,
      resolvedAccountName: "ADEKUNLE O. PERSONAL VENTURES",
      nameMatchScore: 24,
      accountStatus: "ACTIVE_CORPORATE",
      errorCode: "NAME_MISMATCH",
      errorTitle: "Beneficiary Account Name Mismatch",
      errorMessage: `Bank returned "ADEKUNLE O. PERSONAL VENTURES" (24% match), which does not match "${cleanSupplier.toUpperCase()}".`,
      suggestedFix: "Use a corporate settlement account registered in the supplier's legal business name.",
    };
  }

  if (digits.endsWith("88")) {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: digits,
      resolvedAccountName: cleanSupplier.toUpperCase(),
      nameMatchScore: 96,
      accountStatus: "RESTRICTED",
      errorCode: "ACCOUNT_RESTRICTED",
      errorTitle: "Account Restricted / Dormant (PND)",
      errorMessage: `${bank.name} reports that account ${digits} is currently restricted from receiving corporate NIP transfers.`,
      suggestedFix: "Provide an active corporate settlement account for bill payouts.",
    };
  }

  // Successful verification
  const upperName = cleanSupplier
    ? cleanSupplier.toUpperCase().replace(/\s+/g, " ")
    : "VERIFIED CORPORATE SUPPLIER LTD";
  const normalizedLegal =
    upperName.endsWith("LTD") ||
    upperName.endsWith("LIMITED") ||
    upperName.endsWith("PLC") ||
    upperName.endsWith("NIG")
      ? upperName
      : `${upperName} LTD`;

  const scoreSeed = (parseInt(digits.slice(-2), 10) % 6) + 95; // 95-100%
  const refSuffix = `${bank.code}${digits.slice(-4)}${Math.floor(1000 + Math.random() * 8999)}`;

  return {
    ok: true,
    bankCode: bank.code,
    bankName: bank.name,
    accountNumber: digits,
    resolvedAccountName: normalizedLegal,
    nameMatchScore: Math.min(100, scoreSeed),
    nibssReference: `NIBSS-NE-${refSuffix}`,
    accountStatus: "ACTIVE_CORPORATE",
    verifiedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

export const DEMO_TEST_ACCOUNTS = [
  {
    label: "Valid Corporate NUBAN",
    accountNumber: "0128491024",
    bankName: "Zenith Bank PLC",
    outcome: "pass" as const,
  },
  {
    label: "Invalid NUBAN (Not Found)",
    accountNumber: "0128491000",
    bankName: "Zenith Bank PLC",
    outcome: "fail" as const,
  },
  {
    label: "Name Mismatch",
    accountNumber: "0128491099",
    bankName: "Access Bank PLC",
    outcome: "fail" as const,
  },
  {
    label: "Restricted Account (PND)",
    accountNumber: "0128491088",
    bankName: "Guaranty Trust Bank",
    outcome: "fail" as const,
  },
];
