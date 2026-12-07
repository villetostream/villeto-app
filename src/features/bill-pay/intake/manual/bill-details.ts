import { addDays, format } from "date-fns";
export const BILL_TYPES = [
  ["goods", "Goods"],
  ["services", "Services"],
  ["utilities", "Utilities"],
  ["rent_and_leases", "Rent and leases"],
  ["software_and_subscriptions", "Software and subscriptions"],
  ["professional_fees", "Professional fees"],
  ["maintenance", "Maintenance"],
  ["other", "Other"],
] as const;
export function calculateBillDueDate(date?: Date, days?: number | null) {
  if (
    !date ||
    days == null ||
    !Number.isInteger(days) ||
    days < 0 ||
    days > 3650
  )
    return undefined;
  return addDays(date, days);
}
export function sameBillDate(a?: Date, b?: Date) {
  return a && b ? format(a, "yyyy-MM-dd") === format(b, "yyyy-MM-dd") : a === b;
}
