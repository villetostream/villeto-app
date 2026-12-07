import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { calculateBillDueDate } from "./bill-details";
import { loadedLineItems } from "./types";
import type { BillPayInvoiceDetail } from "@/queries/bill-pay/invoices";
describe("manual bill due dates", () => {
  it("calculates across year and daylight-saving boundaries using calendar days", () => {
    expect(
      format(calculateBillDueDate(new Date(2026, 11, 20), 30)!, "yyyy-MM-dd"),
    ).toBe("2027-01-19");
    expect(
      format(calculateBillDueDate(new Date(2027, 2, 10), 7)!, "yyyy-MM-dd"),
    ).toBe("2027-03-17");
  });
  it("requires an invoice date and explicit terms, including zero", () => {
    expect(calculateBillDueDate(undefined, 30)).toBeUndefined();
    expect(calculateBillDueDate(new Date(), undefined)).toBeUndefined();
    expect(
      format(calculateBillDueDate(new Date(2026, 11, 7), 0)!, "yyyy-MM-dd"),
    ).toBe("2026-12-07");
  });
  it("keeps the PO source line and tax rate when reopening a draft", () => {
    const items = loadedLineItems({
      lineItems: [
        {
          name: "PO item",
          quantity: "2",
          unitPrice: "100",
          taxAmount: "15",
          purchaseOrderLineItemId: "line-1",
        },
      ],
    } as BillPayInvoiceDetail);
    expect(items[0]).toMatchObject({
      purchaseOrderLineItemId: "line-1",
      taxPerUnit: 7.5,
    });
  });
});
