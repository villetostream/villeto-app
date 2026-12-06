import { describe, expect, it } from "vitest";
import { prepareManualBillSave } from "./save";

const validBill = {
  financeEntityEligible: true,
  legalEntityId: "entity-1",
  vendorId: "vendor-1",
  vendorSelected: true,
  vendorSiteId: "",
  siteRequired: false,
  invoiceNumber: "INV-100",
  invoiceDate: new Date("2026-11-18T12:00:00"),
  description: "Monthly service",
  currency: "NGN",
  lineItems: [{ description: "Service", quantity: 1, unitPrice: 100 }],
};

describe("manual bill draft preparation", () => {
  it("allows a finance-eligible entity without a company workspace setting", () => {
    const result = prepareManualBillSave(validBill);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.vendorId).toBe("vendor-1");
      expect(result.payload.lineItems).toHaveLength(1);
    }
  });

  it("prepares a pending external supplier draft without a network vendor or site", () => {
    const result = prepareManualBillSave({
      ...validBill,
      vendorId: "",
      vendorSelected: false,
      siteRequired: true,
      externalPayeeId: "payee-1",
      nonPoReason: "  No purchase order was issued  ",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.externalPayeeId).toBe("payee-1");
      expect(result.payload.nonPoReason).toBe("No purchase order was issued");
      expect(result.payload).not.toHaveProperty("vendorId");
      expect(result.payload).not.toHaveProperty("vendorSiteId");
    }
  });

  it("rejects a network vendor and an external supplier on the same draft", () => {
    expect(
      prepareManualBillSave({ ...validBill, externalPayeeId: "payee-1" }),
    ).toEqual({
      ok: false,
      message: "Select one vendor or external supplier.",
    });
  });

  it("rejects a selected entity without finance eligibility", () => {
    expect(
      prepareManualBillSave({ ...validBill, financeEntityEligible: false }),
    ).toEqual({
      ok: false,
      message:
        "Select a legal entity with finance access before saving this bill.",
    });
  });
});
