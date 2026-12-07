import type { BillPayInvoiceDetail } from "@/queries/bill-pay/invoices";

export function requiresInvoiceDocument(
  invoice?: Pick<
    BillPayInvoiceDetail,
    "intake" | "purchaseOrder" | "purchaseOrderId"
  >,
): boolean {
  return (
    invoice?.intake?.source === "manual_entry" &&
    !Boolean(invoice.purchaseOrder?.purchaseOrderId || invoice.purchaseOrderId)
  );
}
