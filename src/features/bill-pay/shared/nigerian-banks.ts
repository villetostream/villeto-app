export interface NigerianBankOption {
  code: string;
  name: string;
  shortName: string;
}

export const NIGERIAN_BANKS: readonly NigerianBankOption[] = [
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
  { code: "214", name: "First City Monument Bank", shortName: "FCMB" },
  { code: "032", name: "Union Bank of Nigeria", shortName: "Union Bank" },
  { code: "050", name: "Ecobank Nigeria", shortName: "Ecobank" },
  { code: "076", name: "Polaris Bank", shortName: "Polaris Bank" },
  { code: "082", name: "Keystone Bank", shortName: "Keystone Bank" },
  { code: "50211", name: "Kuda Microfinance Bank", shortName: "Kuda Bank" },
  { code: "50515", name: "Moniepoint Microfinance Bank", shortName: "Moniepoint" },
  { code: "999992", name: "OPay Digital Services", shortName: "OPay" },
] as const;

export const OTHER_BANK_VALUE = "__other__";

export function maskAccountNumber(accountNumber?: string | null): string {
  if (!accountNumber) return "—";
  const cleaned = accountNumber.trim();
  if (cleaned.length <= 4) return cleaned;
  return `${"•".repeat(Math.max(4, cleaned.length - 4))}${cleaned.slice(-4)}`;
}
