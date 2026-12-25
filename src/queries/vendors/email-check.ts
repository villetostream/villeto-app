import { asArray, getString, isRecord } from "@/lib/types/api-error";

export type CanonicalEmailCheckAction =
  | "block"
  | "existing"
  | "link"
  | "proceed";

export interface VendorNetworkEmailCheckResult {
  available: boolean;
  exists: boolean;
  canProceed: boolean;
  registeredUser: boolean;
  registeredVendor: boolean;
  vendorInCompany: boolean;
  vendorLinkedToSelectedEntity: boolean;
  externalSupplier: boolean;
  externalSupplierInCompany: boolean;
  supplierLinkedToSelectedEntity: boolean;
  nextAction?: string;
  canonicalAction: CanonicalEmailCheckAction;
  availableActions: string[];
  message?: string;
}

export function normalizeEmailCheckAction(
  rawAction?: string | null,
): CanonicalEmailCheckAction {
  const clean = (rawAction || "").trim().toLowerCase();
  if (clean === "block" || clean === "blocked") return "block";
  if (clean === "link" || clean.startsWith("link_")) return "link";
  if (
    clean === "existing" ||
    clean.startsWith("existing_") ||
    clean.startsWith("use_existing")
  ) {
    return "existing";
  }
  return "proceed";
}

export function parseVendorNetworkEmailCheck(
  input: unknown,
): VendorNetworkEmailCheckResult {
  const raw = isRecord(input) ? input : {};
  const nextAction = getString(raw.nextAction) || undefined;
  const availableActions = asArray(raw.availableActions)
    .map((item) => getString(item).trim())
    .filter(Boolean);

  const canonicalAction = normalizeEmailCheckAction(nextAction);
  const allActionsBlocked =
    availableActions.length > 0 &&
    availableActions.every(
      (action) => normalizeEmailCheckAction(action) === "block",
    );

  const canProceed =
    typeof raw.canProceed === "boolean"
      ? raw.canProceed && canonicalAction !== "block" && !allActionsBlocked
      : canonicalAction !== "block" && !allActionsBlocked;

  return {
    available: Boolean(raw.available),
    exists: Boolean(raw.exists),
    canProceed,
    registeredUser: Boolean(raw.registeredUser),
    registeredVendor: Boolean(raw.registeredVendor),
    vendorInCompany: Boolean(raw.vendorInCompany),
    vendorLinkedToSelectedEntity: Boolean(raw.vendorLinkedToSelectedEntity),
    externalSupplier: Boolean(raw.externalSupplier),
    externalSupplierInCompany: Boolean(raw.externalSupplierInCompany),
    supplierLinkedToSelectedEntity: Boolean(raw.supplierLinkedToSelectedEntity),
    nextAction,
    canonicalAction: canProceed ? canonicalAction : "block",
    availableActions,
    message: getString(raw.message) || undefined,
  };
}

export type VendorInviteEmailDecision =
  | "blocked"
  | "existing_in_entity"
  | "link_company_vendor"
  | "prefill_known_vendor"
  | "existing_external_supplier"
  | "new_vendor";

export function evaluateEmailCheckForVendorInvite(
  check?: VendorNetworkEmailCheckResult | null,
): VendorInviteEmailDecision | null {
  if (!check) return null;

  if (!check.canProceed || check.canonicalAction === "block") {
    if (check.vendorLinkedToSelectedEntity) return "existing_in_entity";
    return "blocked";
  }

  if (check.vendorLinkedToSelectedEntity) {
    return "existing_in_entity";
  }

  if (check.vendorInCompany) {
    return "link_company_vendor";
  }

  if (check.registeredVendor) {
    return "prefill_known_vendor";
  }

  if (check.externalSupplierInCompany || check.supplierLinkedToSelectedEntity) {
    return "existing_external_supplier";
  }

  return "new_vendor";
}

export type ExternalSupplierEmailDecision =
  | "blocked"
  | "existing_in_entity"
  | "existing_registered_vendor"
  | "link_company_supplier"
  | "available";

export function evaluateEmailCheckForExternalSupplier(
  check?: VendorNetworkEmailCheckResult | null,
): ExternalSupplierEmailDecision | null {
  if (!check) return null;

  if (check.supplierLinkedToSelectedEntity) {
    return "existing_in_entity";
  }

  if (!check.canProceed || check.canonicalAction === "block") {
    if (
      check.registeredVendor ||
      check.vendorInCompany ||
      check.vendorLinkedToSelectedEntity
    ) {
      return "existing_registered_vendor";
    }
    return "blocked";
  }

  if (
    check.registeredVendor ||
    check.vendorInCompany ||
    check.vendorLinkedToSelectedEntity
  ) {
    return "existing_registered_vendor";
  }

  if (
    check.externalSupplierInCompany ||
    check.canonicalAction === "link" ||
    check.canonicalAction === "existing"
  ) {
    return "link_company_supplier";
  }

  return "available";
}
