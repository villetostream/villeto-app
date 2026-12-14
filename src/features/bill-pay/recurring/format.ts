import { format, parseISO } from "date-fns";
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
