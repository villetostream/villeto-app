import { describe, expect, it } from "vitest";
import { requiresInvoiceDocument } from "./invoice-document-requirement";
const intake = {
  invoiceIntakeId: "intake-1",
  source: "manual_entry",
  status: "completed",
};
describe("manual bill invoice document requirement", () => {
  it("requires an invoice document for a Non-PO bill", () => {
    expect(requiresInvoiceDocument({ intake })).toBe(true);
  });
  it("allows a bill linked to a PO to submit without an invoice document", () => {
    expect(
      requiresInvoiceDocument({
        intake,
        purchaseOrder: { purchaseOrderId: "po-1", poNumber: "PO-001" },
      }),
    ).toBe(false);
    expect(requiresInvoiceDocument({ intake, purchaseOrderId: "po-1" })).toBe(
      false,
    );
  });
  it("does not treat an empty PO reference as a linked order", () => {
    expect(requiresInvoiceDocument({ intake, purchaseOrderId: "" })).toBe(true);
  });
  it("preserves other intake sources' submission rules", () => {
    expect(
      requiresInvoiceDocument({
        intake: { ...intake, source: "vendor_portal" },
      }),
    ).toBe(false);
  });
});
