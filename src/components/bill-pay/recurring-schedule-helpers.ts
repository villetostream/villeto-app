import { addMonths, addWeeks, addYears, format, setDate, subDays } from "date-fns";

export type RecurringWizardStep = 1 | 2 | 3;

export const RECURRING_WIZARD_STEPS: Array<{
  num: RecurringWizardStep;
  label: string;
  subtitle: string;
}> = [
  {
    num: 1,
    label: "Schedule & Billing Info",
    subtitle: "Set up the vendor, bill generation mode, and recurrence schedule.",
  },
  {
    num: 2,
    label: "Line Items",
    subtitle: "Optionally break down recurring charges with GL account, VAT, and WHT.",
  },
  {
    num: 3,
    label: "Payment & Review",
    subtitle: "Configure approval rules, confirm payment details, and review upcoming bills.",
  },
];

export type NextBillTiming =
  | "on_billing_date"
  | "3_days_before"
  | "5_days_before"
  | "7_days_before"
  | "14_days_before"
  | "first_of_month";

export const NEXT_BILL_TIMING_OPTIONS: Array<{
  value: NextBillTiming;
  label: string;
  description: string;
}> = [
  {
    value: "on_billing_date",
    label: "On the billing date",
    description: "Generate on the exact scheduled date of each cycle.",
  },
  {
    value: "3_days_before",
    label: "3 days before billing date",
    description: "Gives Finance 3 days ahead of the cycle date.",
  },
  {
    value: "5_days_before",
    label: "5 days before billing date",
    description: "Gives Finance 5 days ahead of the cycle date.",
  },
  {
    value: "7_days_before",
    label: "7 days before billing date",
    description: "Generates 1 week early for review and approval.",
  },
  {
    value: "14_days_before",
    label: "14 days before billing date",
    description: "Generates 2 weeks early for multi-step approvals.",
  },
  {
    value: "first_of_month",
    label: "1st of the billing month",
    description: "Always generates on the first day of each billing month.",
  },
];

export const APPROVAL_WORKFLOW_OPTIONS = [
  {
    value: "standard_ap",
    label: "Standard AP Approval Workflow",
    description: "Department Lead → Finance Reviewer",
  },
  {
    value: "finance_dual",
    label: "Finance Manager + Controller (2-Step)",
    description: "Finance Manager → Financial Controller",
  },
  {
    value: "dept_then_finance",
    label: "Department Head → Finance Approval",
    description: "Cost Center Owner → Accounts Payable Lead",
  },
  {
    value: "executive_signoff",
    label: "Executive Sign-Off Workflow",
    description: "Finance Manager → CFO / Managing Director",
  },
] as const;

export interface RecurringOptionalLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  unitOfMeasure?: string;
  glAccount?: string;
  vatRate?: number;
  whtRate?: number;
}

export function getNextBillTimingLabel(value: NextBillTiming): string {
  return (
    NEXT_BILL_TIMING_OPTIONS.find((option) => option.value === value)?.label ??
    "On the billing date"
  );
}

export function getApprovalWorkflowLabel(value: string): string {
  return (
    APPROVAL_WORKFLOW_OPTIONS.find((option) => option.value === value)?.label ??
    "Standard AP Approval Workflow"
  );
}

export function computeNextGenerationDate(
  startDate: Date | undefined,
  timing: NextBillTiming,
): Date | null {
  if (!startDate || Number.isNaN(startDate.getTime())) return null;
  switch (timing) {
    case "3_days_before":
      return subDays(startDate, 3);
    case "5_days_before":
      return subDays(startDate, 5);
    case "7_days_before":
      return subDays(startDate, 7);
    case "14_days_before":
      return subDays(startDate, 14);
    case "first_of_month":
      return setDate(startDate, 1);
    case "on_billing_date":
    default:
      return startDate;
  }
}

export function computeUpcomingScheduledCycles(
  startDate: Date | undefined,
  cadence: "weekly" | "monthly" | "quarterly" | "yearly",
  count = 3,
): Array<{ label: string; dateLabel: string }> {
  const base =
    startDate && !Number.isNaN(startDate.getTime()) ? startDate : new Date();
  return Array.from({ length: count }, (_, index) => {
    let cycleDate = base;
    if (index > 0) {
      if (cadence === "weekly") cycleDate = addWeeks(base, index);
      else if (cadence === "quarterly") cycleDate = addMonths(base, index * 3);
      else if (cadence === "yearly") cycleDate = addYears(base, index);
      else cycleDate = addMonths(base, index);
    }
    const label =
      cadence === "weekly"
        ? `Bill (${format(cycleDate, "dd MMM")})`
        : cadence === "yearly"
          ? `Bill (${format(cycleDate, "MMM yyyy")})`
          : `Bill (${format(cycleDate, "MMM")})`;
    return {
      label,
      dateLabel: format(cycleDate, "dd MMM yyyy"),
    };
  });
}

export function sumOptionalLineItems(items: RecurringOptionalLineItem[]): number {
  return items.reduce((sum, item) => {
    const sub = item.quantity * item.unitPrice;
    const vat = Math.round((sub * (item.vatRate || 0)) / 100);
    const wht = Math.round((sub * (item.whtRate || 0)) / 100);
    return sum + Math.max(0, sub + vat - wht);
  }, 0);
}

export function stripAmountCommas(value: string): string {
  return value.replace(/,/g, "").trim();
}

export function formatAmountWithCommas(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, "");
  if (!cleaned) return "";
  const parts = cleaned.split(".");
  const integerPart = parts[0].replace(/^0+(?=\d)/, "");
  const formattedInt = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (parts.length > 1) {
    const decimalPart = parts.slice(1).join("").slice(0, 4);
    return `${formattedInt || "0"}.${decimalPart}`;
  }
  return formattedInt;
}
