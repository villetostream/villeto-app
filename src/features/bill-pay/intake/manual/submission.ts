import type { AxiosInstance } from "axios";
import type { ManualBillDraftInput } from "./queries";
import { unwrap } from "../../shared/query-utils";

export type ManualBillSubmissionInput = ManualBillDraftInput & {
  file?: File | null;
  invoiceIntakeId?: string;
};

export function invoiceFileError(file: File): string | null {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type))
    return "Choose a PDF, JPG, or PNG invoice document.";
  if (!file.size || file.size > 15 * 1024 * 1024)
    return "Choose an invoice document between 1 byte and 15 MB.";
  return null;
}

export function manualBillSubmissionBlocker(input: {
  canSubmit: boolean;
  purchaseOrderId?: string | null;
  externalSupplierReady?: boolean;
  hasCleanDocument?: boolean;
  file?: File | null;
}): string | null {
  if (!input.canSubmit)
    return "You do not have permission to submit this bill.";
  if (input.externalSupplierReady === false)
    return "Finance must confirm the external supplier details before submission. You can save a draft.";
  if (input.file) return invoiceFileError(input.file);
  if (!input.purchaseOrderId && !input.hasCleanDocument)
    return "Attach an invoice document before submitting this non-PO bill. You can save a draft without it.";
  return null;
}

export function submissionAttempt(
  previous: { signature: string; file?: File | null; key: string } | null,
  payload: unknown,
  file?: File | null,
) {
  const signature = JSON.stringify(payload);
  return previous?.signature === signature && previous.file === file
    ? previous
    : { signature, file, key: crypto.randomUUID() };
}

export async function submitManualBill(
  client: Pick<AxiosInstance, "post">,
  { file, idempotencyKey, invoiceIntakeId, ...bill }: ManualBillSubmissionInput,
) {
  const form = new FormData();
  form.append("bill", JSON.stringify(bill));
  if (file) form.append("file", file);
  const path = invoiceIntakeId
    ? `/bill-pay/intakes/${invoiceIntakeId}/invoice/submit`
    : "/bill-pay/intakes/invoice/submit";
  const response = await client.post(path, form, {
    headers: {
      // Clear the shared JSON default so the browser sets the multipart boundary.
      "Content-Type": undefined,
      "Idempotency-Key": idempotencyKey,
      "X-Villeto-Legal-Entity": bill.legalEntityId,
    },
    timeout: 120_000,
  });
  const result = unwrap<{
    submitted: boolean;
    invoice?: { vendorInvoiceId: string };
    blockers?: Array<{ message: string }>;
  }>(response.data);
  if (!result.submitted || !result.invoice?.vendorInvoiceId)
    throw new Error(
      result.blockers?.[0]?.message ||
        "The bill could not be submitted for review.",
    );
  return result.invoice.vendorInvoiceId;
}
