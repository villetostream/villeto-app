import { describe, expect, it } from "vitest";
import {
  getManualBillSubmitEligibility,
  MANUAL_BILL_ATTACHMENT_MAX_BYTES,
  prepareManualBillSave,
  validateManualBillAttachment,
} from "./save";

const validBill = {
  billType: "services",
  departmentId: "dept-1",
  paymentTermsDays: 30,
  paymentTermsName: "Net 30",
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
  it("keeps the PO link, source line and one department for partial billing", () => {
    const result = prepareManualBillSave({
      ...validBill,
      purchaseOrderId: "po-1",
      siteRequired: true,
      lineItems: [
        {
          description: "Item",
          quantity: 2,
          unitPrice: 10,
          purchaseOrderLineItemId: "line-1",
          remainingQuantity: 5,
          departmentId: "old-line-department",
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.payload).toMatchObject({
        purchaseOrderId: "po-1",
        billType: "services",
        departmentId: "dept-1",
        paymentTermsDays: 30,
        lineItems: [
          {
            purchaseOrderLineItemId: "line-1",
            quantity: "2.0000",
            departmentId: "dept-1",
          },
        ],
      });
  });
  it("rejects partial billing above the remaining quantity", () => {
    const result = prepareManualBillSave({
      ...validBill,
      purchaseOrderId: "po-1",
      lineItems: [
        {
          description: "Item",
          quantity: 6,
          unitPrice: 10,
          purchaseOrderLineItemId: "line-1",
          remainingQuantity: 5,
        },
      ],
    });
    expect(result.ok).toBe(false);
  });
  it("requires explicit terms for a non-PO bill", () => {
    expect(
      prepareManualBillSave({ ...validBill, paymentTermsDays: undefined }).ok,
    ).toBe(false);
  });
  it("accepts zero-day terms", () => {
    expect(
      prepareManualBillSave({ ...validBill, paymentTermsDays: 0 }).ok,
    ).toBe(true);
  });
  it("rejects a PO on an external-supplier bill", () => {
    expect(
      prepareManualBillSave({
        ...validBill,
        vendorId: "",
        vendorSelected: false,
        externalPayeeId: "external-1",
        purchaseOrderId: "po-1",
      }).ok,
    ).toBe(false);
  });
  it("preserves the due-date override in the save contract", () => {
    const result = prepareManualBillSave({
      ...validBill,
      dueDate: new Date(2027, 0, 15),
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.payload.dueDate).toBe("2027-01-15");
  });
});

describe("manual bill submission eligibility and attachment validation", () => {
  it("restricts non-PO bills without an attachment to draft-only", () => {
    const result = getManualBillSubmitEligibility({
      purchaseOrderId: undefined,
      hasAttachment: false,
    });
    expect(result.canSubmit).toBe(false);
    expect(result.requiresDocument).toBe(true);
  });

  it("allows submitting a non-PO bill once an attachment is provided", () => {
    const result = getManualBillSubmitEligibility({
      purchaseOrderId: undefined,
      hasAttachment: true,
    });
    expect(result.canSubmit).toBe(true);
    expect(result.requiresDocument).toBe(true);
  });

  it("allows submitting a PO-backed bill without an attachment", () => {
    const result = getManualBillSubmitEligibility({
      purchaseOrderId: "po-1",
      hasAttachment: false,
    });
    expect(result.canSubmit).toBe(true);
    expect(result.requiresDocument).toBe(false);
  });

  it("blocks submission when an external supplier is not confirmed even with an attachment", () => {
    const result = getManualBillSubmitEligibility({
      purchaseOrderId: undefined,
      hasAttachment: true,
      externalPayeeCanSubmitBill: false,
    });
    expect(result.canSubmit).toBe(false);
  });

  it("accepts PDF/JPG/PNG files up to 15 MB and rejects others", () => {
    expect(
      validateManualBillAttachment({ type: "application/pdf", size: 1024 }).ok,
    ).toBe(true);
    expect(
      validateManualBillAttachment({ type: "image/png", size: 2048 }).ok,
    ).toBe(true);
    expect(
      validateManualBillAttachment({
        type: "application/pdf",
        size: MANUAL_BILL_ATTACHMENT_MAX_BYTES + 1,
      }).ok,
    ).toBe(false);
    expect(
      validateManualBillAttachment({ type: "text/plain", size: 100 }).ok,
    ).toBe(false);
  });
});
