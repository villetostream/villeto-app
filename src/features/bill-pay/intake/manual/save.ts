import { format } from "date-fns";
import type { BillPayInvoiceDetail } from "@/queries/bill-pay/invoices";
import type { ManualBillDraftInput } from "./queries";
import type { EditableBillLineItem } from "./types";

type InvoicePayload = Omit<
  ManualBillDraftInput,
  "legalEntityId" | "idempotencyKey" | "file"
>;

export const MANUAL_BILL_ATTACHMENT_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
export const MANUAL_BILL_ATTACHMENT_MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export function validateManualBillAttachment(
  file: Pick<File, "type" | "size">,
): { ok: true } | { ok: false; message: string } {
  if (
    !ALLOWED_ATTACHMENT_MIME_TYPES.has(file.type) ||
    file.size > MANUAL_BILL_ATTACHMENT_MAX_BYTES
  ) {
    return {
      ok: false,
      message: "Choose a PDF, JPG, or PNG invoice up to 15 MB.",
    };
  }
  return { ok: true };
}

export interface ManualBillSubmitEligibility {
  canSubmit: boolean;
  requiresDocument: boolean;
  reason?: string;
}

export function getManualBillSubmitEligibility({
  purchaseOrderId,
  hasAttachment,
  externalPayeeCanSubmitBill,
}: {
  purchaseOrderId?: string | null;
  hasAttachment: boolean;
  externalPayeeCanSubmitBill?: boolean;
}): ManualBillSubmitEligibility {
  const requiresDocument = !Boolean(purchaseOrderId);
  if (externalPayeeCanSubmitBill === false) {
    return {
      canSubmit: false,
      requiresDocument,
      reason:
        "Confirm this external supplier's bank details before submitting.",
    };
  }
  if (requiresDocument && !hasAttachment) {
    return {
      canSubmit: false,
      requiresDocument,
      reason:
        "Attach an invoice document (PDF, JPG, or PNG) to submit this bill, or save it as a draft.",
    };
  }
  return { canSubmit: true, requiresDocument };
}

interface ManualBillSaveInput {
  financeEntityEligible: boolean;
  legalEntityId: string;
  vendorId: string;
  vendorSelected: boolean;
  purchaseOrderId?: string;
  billType?: string;
  departmentId?: string;
  paymentTermsName?: string;
  paymentTermsDays?: number;
  externalPayeeId?: string;
  nonPoReason?: string;
  vendorSiteId: string;
  siteRequired: boolean;
  invoiceNumber: string;
  invoiceDate?: Date;
  dueDate?: Date;
  description: string;
  currency: string;
  lineItems: EditableBillLineItem[];
  invoiceId?: string;
  draft?: BillPayInvoiceDetail;
}

type SavePreparation =
  | { ok: true; payload: InvoicePayload }
  | { ok: false; message: string };

export function prepareManualBillSave(
  input: ManualBillSaveInput,
): SavePreparation {
  const {
    financeEntityEligible,
    legalEntityId,
    vendorId,
    vendorSelected,
    purchaseOrderId,
    billType,
    departmentId,
    paymentTermsName,
    paymentTermsDays,
    externalPayeeId,
    nonPoReason,
    vendorSiteId,
    siteRequired,
    invoiceNumber,
    invoiceDate,
    dueDate,
    description,
    currency,
    lineItems,
    invoiceId,
    draft,
  } = input;

  if (!financeEntityEligible) {
    return {
      ok: false,
      message:
        "Select a legal entity with finance access before saving this bill.",
    };
  }
  if (
    !legalEntityId ||
    (!vendorSelected && !externalPayeeId) ||
    !invoiceDate ||
    !invoiceNumber.trim()
  ) {
    return {
      ok: false,
      message: "Complete the invoice details before saving.",
    };
  }
  if (externalPayeeId && (vendorId || vendorSiteId)) {
    return { ok: false, message: "Select one vendor or external supplier." };
  }
  if (!externalPayeeId && !purchaseOrderId && siteRequired && !vendorSiteId) {
    return { ok: false, message: "Select an invoicing site for this vendor." };
  }
  if (
    !billType ||
    !departmentId ||
    paymentTermsDays == null ||
    !Number.isInteger(paymentTermsDays) ||
    paymentTermsDays < 0 ||
    paymentTermsDays > 3650
  ) {
    return {
      ok: false,
      message:
        "Select a bill type, department and payment terms before saving.",
    };
  }
  if (externalPayeeId && purchaseOrderId)
    return {
      ok: false,
      message: "External suppliers cannot be linked to a PO.",
    };
  if (
    purchaseOrderId &&
    lineItems.some(
      (item) =>
        !item.purchaseOrderLineItemId ||
        (item.remainingQuantity != null &&
          item.quantity > item.remainingQuantity),
    )
  ) {
    return {
      ok: false,
      message:
        "Use PO lines and quantities within the remaining billable quantities.",
    };
  }
  if (
    !lineItems.length ||
    lineItems.some(
      (item) =>
        !item.description.trim() ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        !Number.isFinite(item.unitPrice) ||
        !item.unitPrice ||
        item.unitPrice <= 0,
    )
  ) {
    return {
      ok: false,
      message: "Add at least one line item with a unit price.",
    };
  }
  if (dueDate && dueDate < invoiceDate) {
    return {
      ok: false,
      message: "Due date must be on or after the invoice date.",
    };
  }
  if (
    invoiceId &&
    (!draft ||
      draft.status !== "draft" ||
      !draft.intake?.invoiceIntakeId ||
      draft.legalEntity?.legalEntityId !== legalEntityId)
  ) {
    return {
      ok: false,
      message: "Select this draft's legal entity before editing it.",
    };
  }

  return {
    ok: true,
    payload: {
      purchaseOrderId: purchaseOrderId || null,
      billType,
      departmentId,
      paymentTermsName,
      paymentTermsDays,
      ...(externalPayeeId
        ? { externalPayeeId, nonPoReason: nonPoReason?.trim() || undefined }
        : { vendorId, vendorSiteId: vendorSiteId || undefined }),
      nonPoReason: !purchaseOrderId
        ? nonPoReason?.trim() || undefined
        : undefined,
      invoiceNumber: invoiceNumber.trim(),
      invoiceDate: format(invoiceDate, "yyyy-MM-dd"),
      dueDate: dueDate ? format(dueDate, "yyyy-MM-dd") : undefined,
      deliveryDate: invoiceId
        ? draft?.deliveryDate?.slice(0, 10) || undefined
        : undefined,
      currency,
      shippingAmount: invoiceId ? draft?.shippingAmount : undefined,
      discountAmount: invoiceId ? draft?.discountAmount : undefined,
      withholdingAmount: invoiceId ? draft?.withholdingAmount : undefined,
      notes: description.trim() || undefined,
      lineItems: lineItems.map((item) => ({
        name: item.description.trim(),
        description: item.detail,
        quantity: item.quantity.toFixed(4),
        unitPrice: Number(item.unitPrice).toFixed(4),
        taxAmount: item.taxAmount,
        categoryId: item.categoryId,
        departmentId,
        purchaseOrderLineItemId: purchaseOrderId
          ? item.purchaseOrderLineItemId
          : undefined,
      })),
    },
  };
}
