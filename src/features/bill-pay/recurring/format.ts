import { format, isValid, parseISO } from "date-fns";

export function parseIsoDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const parsed = parseISO(value.slice(0, 10));
  return isValid(parsed) ? parsed : undefined;
}

export function formatIsoDate(date?: Date): string {
  if (!date || !isValid(date)) return "";
  return format(date, "yyyy-MM-dd");
}

export function formatDate(value: string | null) {
  if (!value) return "—";
  try {
    return format(parseISO(value.slice(0, 10)), "dd MMM yyyy");
  } catch {
    return value;
  }
}

export function formatCurrency(
  amount: string | number | null,
  currency: string = "NGN",
) {
  if (amount == null || amount === "") return "Variable";
  const numeric = typeof amount === "number" ? amount : parseFloat(amount) || 0;
  return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(
    numeric,
  );
}
