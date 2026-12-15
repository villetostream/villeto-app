import { describe, expect, it, vi } from "vitest";
import type { AxiosInstance } from "axios";
import {
  invoiceFileError,
  manualBillSubmissionBlocker,
  submissionAttempt,
  submitManualBill,
} from "./submission";

const bill = {
  legalEntityId: "entity-1",
  vendorId: "vendor-1",
  invoiceNumber: "INV-1",
  invoiceDate: "2026-12-15",
  currency: "USD",
  lineItems: [{ name: "Service", quantity: "1.0000", unitPrice: "10.0000" }],
  idempotencyKey: "submit-key",
};
const pdf = () =>
  new File(["%PDF-1.4 invoice"], "invoice.pdf", {
    type: "application/pdf",
    lastModified: 1,
  });
const client = (
  value: unknown = {
    data: { submitted: true, invoice: { vendorInvoiceId: "invoice-1" } },
  },
) => {
  const post = vi.fn().mockResolvedValue({ data: value });
  return { post, api: { post } as unknown as Pick<AxiosInstance, "post"> };
};
describe("manual bill direct submission", () => {
  it("sends one multipart POST with the original file, entity header and idempotency key", async () => {
    const h = client(),
      file = pdf();
    expect(await submitManualBill(h.api, { ...bill, file })).toBe("invoice-1");
    expect(h.post).toHaveBeenCalledTimes(1);
    const [path, form, config] = h.post.mock.calls[0];
    expect(path).toBe("/bill-pay/intakes/invoice/submit");
    expect(form).toBeInstanceOf(FormData);
    expect(JSON.parse(form.get("bill"))).toMatchObject({
      legalEntityId: "entity-1",
      invoiceNumber: "INV-1",
      lineItems: bill.lineItems,
    });
    expect(JSON.parse(form.get("bill"))).not.toHaveProperty("idempotencyKey");
    expect(await form.get("file").text()).toBe(await file.text());
    expect(config.headers).toEqual({
      "Idempotency-Key": "submit-key",
      "X-Villeto-Legal-Entity": "entity-1",
      "Content-Type": undefined,
    });
  });
  it("submits PO-linked bills without a file", async () => {
    const h = client();
    await submitManualBill(h.api, { ...bill, purchaseOrderId: "po-1" });
    expect(h.post.mock.calls[0][1].has("file")).toBe(false);
  });
  it("uses the existing submit route for saved drafts", async () => {
    const h = client();
    await submitManualBill(h.api, {
      ...bill,
      file: pdf(),
      invoiceIntakeId: "intake-1",
    });
    expect(h.post.mock.calls[0][0]).toBe(
      "/bill-pay/intakes/intake-1/invoice/submit",
    );
    expect(JSON.parse(h.post.mock.calls[0][1].get("bill"))).not.toHaveProperty(
      "invoiceIntakeId",
    );
  });
  it("surfaces blockers and HTTP failures without falling back to draft creation", async () => {
    const h = client({
      data: { submitted: false, blockers: [{ message: "Duplicate invoice" }] },
    });
    await expect(submitManualBill(h.api, bill)).rejects.toThrow(
      "Duplicate invoice",
    );
    h.post.mockRejectedValueOnce(new Error("Network timeout"));
    await expect(submitManualBill(h.api, bill)).rejects.toThrow(
      "Network timeout",
    );
    expect(
      h.post.mock.calls.every(
        ([path]) => path === "/bill-pay/intakes/invoice/submit",
      ),
    ).toBe(true);
  });
  it("keeps the key on unchanged retries and rotates it when the bill or file changes", () => {
    const file = pdf();
    const first = submissionAttempt(null, bill, file);
    expect(submissionAttempt(first, bill, file).key).toBe(first.key);
    expect(
      submissionAttempt(first, { ...bill, invoiceNumber: "INV-2" }, file).key,
    ).not.toBe(first.key);
    expect(submissionAttempt(first, bill, pdf()).key).not.toBe(first.key);
  });
});
describe("submission eligibility", () => {
  it("requires evidence for non-PO bills and retains the PO exemption", () => {
    expect(manualBillSubmissionBlocker({ canSubmit: true })).toContain(
      "Attach an invoice document",
    );
    expect(
      manualBillSubmissionBlocker({ canSubmit: true, purchaseOrderId: "po-1" }),
    ).toBeNull();
    expect(
      manualBillSubmissionBlocker({ canSubmit: true, file: pdf() }),
    ).toBeNull();
    expect(
      manualBillSubmissionBlocker({ canSubmit: true, hasCleanDocument: true }),
    ).toBeNull();
  });
  it("preserves permission and external-supplier confirmation gates", () => {
    expect(
      manualBillSubmissionBlocker({
        canSubmit: false,
        purchaseOrderId: "po-1",
      }),
    ).toContain("permission");
    expect(
      manualBillSubmissionBlocker({
        canSubmit: true,
        externalSupplierReady: false,
        file: pdf(),
      }),
    ).toContain("Finance must confirm");
  });
  it("validates supplied files even for exempt PO bills", () => {
    const invalid = new File(["text"], "invoice.txt", { type: "text/plain" });
    expect(invoiceFileError(invalid)).toContain("PDF, JPG, or PNG");
    expect(
      manualBillSubmissionBlocker({
        canSubmit: true,
        purchaseOrderId: "po-1",
        file: invalid,
      }),
    ).toContain("PDF, JPG, or PNG");
    expect(
      invoiceFileError(new File([], "empty.pdf", { type: "application/pdf" })),
    ).toContain("15 MB");
    expect(
      invoiceFileError(
        new File([new Uint8Array(15 * 1024 * 1024 + 1)], "large.pdf", {
          type: "application/pdf",
        }),
      ),
    ).toContain("15 MB");
  });
});
