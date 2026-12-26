import { asArray, asRecord, getApiErrorMessage, getApiErrorResponseData, getOptionalString, getString, isRecord } from "@/lib/types/api-error";

export type ExternalSupplierStatus =
  | "pending"
  | "pending_confirmation"
  | "active"
  | "inactive"
  | "archived";

export type ExternalSupplierPayeeStatus = "active" | "archived";

export type ExternalSupplierInvitationStatus =
  | "sent"
  | "expired"
  | "completed"
  | "revoked"
  | "delivery_failed"
  | "not_requested";

export type ExternalSupplierDestinationStatus =
  | "pending"
  | "active"
  | "inactive"
  | "revoked";

export type ExternalSupplierDraftStatus = "draft" | "submitted";

export type ExternalSupplierPaymentType = "manual" | "link";

export type ExternalSupplierPrimaryAction =
  | "view_invitation"
  | "review_and_confirm"
  | "select_supplier"
  | "view_only";

export function normalizeExternalSupplierStatus(
  raw?: string | null,
): ExternalSupplierStatus {
  switch (raw) {
    case "pending":
    case "pending_confirmation":
    case "active":
    case "inactive":
    case "archived":
      return raw;
    // Backward compatibility with legacy bill summary values
    case "manually_confirmed":
      return "active";
    case "submitted":
      return "pending_confirmation";
    default:
      return "pending";
  }
}

export function normalizeInvitationStatus(
  raw?: string | null,
): ExternalSupplierInvitationStatus {
  switch (raw) {
    case "sent":
    case "expired":
    case "completed":
    case "revoked":
    case "delivery_failed":
    case "not_requested":
      return raw;
    // Backward compatibility with older details-invitations responses
    case "submitted":
    case "manually_confirmed":
      return "completed";
    default:
      return "not_requested";
  }
}

/**
 * Determine supplier readiness strictly from top-level effective status.
 * Never infer readiness from payeeStatus, invitation existence,
 * invitation.status === "completed", or presence of a masked account number.
 */
export function isExternalSupplierReady(
  supplier?: { status?: string | null; canSubmitBill?: boolean } | null,
): boolean {
  if (!supplier) return false;
  if (typeof supplier.status === "string" && supplier.status.length > 0) {
    return normalizeExternalSupplierStatus(supplier.status) === "active";
  }
  return supplier.canSubmitBill === true;
}

export function supplierAction(
  status: ExternalSupplierStatus,
): ExternalSupplierPrimaryAction {
  switch (status) {
    case "pending":
      return "view_invitation";
    case "pending_confirmation":
      return "review_and_confirm";
    case "active":
      return "select_supplier";
    case "inactive":
      return "view_only";
    case "archived":
      return "view_only";
  }
}

export function canResendInvitation(status?: string | null): boolean {
  const normalized = normalizeInvitationStatus(status);
  return normalized === "expired" || normalized === "delivery_failed";
}

export function canSendFirstInvitation(
  status?: string | null,
  enabled?: boolean,
): boolean {
  return enabled !== false && normalizeInvitationStatus(status) === "not_requested";
}

export const EXTERNAL_SUPPLIER_STATUS_META: Record<
  ExternalSupplierStatus,
  {
    label: string;
    badgeClass: string;
    description: string;
  }
> = {
  pending: {
    label: "Waiting for supplier",
    badgeClass: "bg-amber-100 text-amber-900",
    description:
      "A secure invitation exists, but the supplier has not submitted details yet.",
  },
  pending_confirmation: {
    label: "Awaiting confirmation",
    badgeClass: "bg-blue-100 text-blue-900",
    description:
      "The supplier submitted details, but Finance has not independently confirmed the bank destination.",
  },
  active: {
    label: "Active",
    badgeClass: "bg-emerald-100 text-emerald-800",
    description: "Ready for supported Bill Pay operations.",
  },
  inactive: {
    label: "Inactive",
    badgeClass: "bg-gray-100 text-gray-700",
    description: "This legal entity has disabled the supplier relationship.",
  },
  archived: {
    label: "Archived",
    badgeClass: "bg-zinc-200 text-zinc-800",
    description: "The company-level supplier record is archived.",
  },
};

export const INVITATION_STATUS_META: Record<
  ExternalSupplierInvitationStatus,
  {
    label: string;
    badgeClass: string;
  }
> = {
  sent: {
    label: "Invitation sent",
    badgeClass: "bg-indigo-100 text-indigo-900",
  },
  expired: {
    label: "Expired",
    badgeClass: "bg-rose-100 text-rose-800",
  },
  completed: {
    label: "Submitted",
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
  revoked: {
    label: "Revoked",
    badgeClass: "bg-zinc-200 text-zinc-700",
  },
  delivery_failed: {
    label: "Delivery failed",
    badgeClass: "bg-rose-100 text-rose-800",
  },
  not_requested: {
    label: "Not requested",
    badgeClass: "bg-[#eef1f0] text-[#52605b]",
  },
};

export interface DraftIncompleteErrorResult {
  isIncomplete: boolean;
  message: string;
  fieldErrors: Record<string, string>;
}

export function parseDraftIncompleteErrors(
  error: unknown,
): DraftIncompleteErrorResult {
  const data = getApiErrorResponseData(error);
  const nested = asRecord(data.data);
  const payload =
    getOptionalString(data.code) || Array.isArray(data.fields) ? data : nested;

  const code = getString(payload.code);
  const rawFields = asArray(payload.fields);
  const fieldErrors: Record<string, string> = {};

  for (const item of rawFields) {
    if (!isRecord(item)) continue;
    const field = getString(item.field);
    if (!field) continue;
    const messages = asArray(item.messages)
      .map((m) => (typeof m === "string" ? m.trim() : ""))
      .filter(Boolean);
    if (messages.length > 0) {
      fieldErrors[field] = messages[0];
    }
  }

  return {
    isIncomplete:
      code === "EXTERNAL_PAYEE_DRAFT_INCOMPLETE" ||
      Object.keys(fieldErrors).length > 0,
    message: getApiErrorMessage(
      error,
      "Complete the required supplier details before submitting.",
    ),
    fieldErrors,
  };
}
