import { isAxiosError } from "axios";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateVendorManagement } from "./cache";
import {
  useEntityWorkspaceStore,
  workspaceQueryKey,
} from "@/features/entity-workspace/store";
import { useAxios } from "@/hooks/useAxios";
import { STALE_TIMES } from "@/lib/constants/stale-times";
import { asArray, asRecord, getString, isRecord, pickString } from "@/lib/types/api-error";
import { logger } from "@/lib/logger";
import {
  parseVendorNetworkEmailCheck,
  type VendorNetworkEmailCheckResult,
} from "./email-check";

export {
  evaluateEmailCheckForExternalSupplier,
  evaluateEmailCheckForVendorInvite,
  normalizeEmailCheckAction,
  parseVendorNetworkEmailCheck,
  type CanonicalEmailCheckAction,
  type ExternalSupplierEmailDecision,
  type VendorInviteEmailDecision,
  type VendorNetworkEmailCheckResult,
} from "./email-check";

// ─── Canonical V2 Types ───────────────────────────────────────────────────────

/**
 * Canonical persisted lifecycle status returned on V2 vendor list & detail endpoints.
 */
export type VendorLifecycleStatus =
  | "invited"
  | "pending_vendor_action"
  | "pending_company_approval"
  | "active"
  | "rejected"
  | "suspended"
  | "inactive";

export type VendorSitePurposeV2 = "purchasing" | "invoicing" | "remit_to";

export interface VendorSiteAssignmentV2 {
  assignmentId: string;
  vendorEntitySiteAssignmentId: string;
  purpose: VendorSitePurposeV2 | string;
  status: "active" | "inactive";
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

export interface ConnectedLegalEntity {
  legalEntityId: string;
  legalName: string;
  relationshipId?: string;
  vendorEntityRelationshipId?: string;
  relationshipStatus?: string;
  lifecycleStatus?: VendorLifecycleStatus | string;
  onboardingStatus?: string;
  purposes?: (VendorSitePurposeV2 | string)[];
  assignments?: VendorSiteAssignmentV2[];
  purchasingEnabled?: boolean;
  invoicingEnabled?: boolean;
  paymentEnabled?: boolean;
}

export interface VendorSiteV2 {
  vendorSiteId: string;
  vendorId: string;
  vendorName?: string;
  companyId?: string;
  companyName?: string;
  code: string;
  name: string;
  /** Normalized street address across `address`, `addressLine1`, and `legacyAddressText`. */
  addressLine1: string;
  addressLine2: string | null;
  city: string | null;
  stateOrProvince: string | null;
  postalCode: string | null;
  countryCode: string | null;
  isPrimary: boolean;
  status: "active" | "inactive";
  isAssignedToLegalEntity: boolean;
  legalEntityCount: number;
  /** Populated only when projected to a single legal-entity relationship (§9.4). */
  relationshipId?: string | null;
  sitePurposes?: (VendorSitePurposeV2 | string)[];
  purchasingEnabled?: boolean;
  invoicingEnabled?: boolean;
  paymentEnabled?: boolean;
  legalEntities: ConnectedLegalEntity[];
  inactivationReason?: string | null;
}

export interface VendorDocumentLegalEntityLink {
  legalEntityId: string;
  legalName: string;
  relationshipId?: string;
}

export interface VendorDocumentV2 {
  documentId: string;
  scope: "onboarding" | "legal_entity" | string;
  requestKey: string | null;
  documentType: string | null;
  label: string;
  originalName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  fileUrl: string | null;
  uploadedAt: string | null;
  relationshipId: string | null;
  companyId: string | null;
  vendorId: string | null;
  legalEntityCount: number;
  legalEntities: VendorDocumentLegalEntityLink[];
}

export interface VendorDocumentsResponse {
  data: VendorDocumentV2[];
  meta: VendorNetworkMeta;
}

export type VendorNetworkErrorCode =
  | "LEGAL_ENTITY_SELECTION_REQUIRED"
  | "LEGAL_ENTITY_CONTEXT_CONFLICT"
  | "VENDOR_ENTITY_INVITATION_NOT_ELIGIBLE"
  | "VENDOR_ENTITY_RELATIONSHIP_EXISTS"
  | "VENDOR_DOCUMENT_SELECTION_INVALID"
  | "VENDOR_DOCUMENT_SELECTION_DUPLICATE_TYPE"
  | "REQUIRED_DOCUMENTS_MISSING"
  | "VENDOR_SITE_BATCH_DUPLICATE"
  | "VENDOR_SITE_ALREADY_EXISTS"
  | "VENDOR_PRIMARY_SITE_REPLACEMENT_REQUIRED"
  | "VENDOR_ENTITY_SITE_DUPLICATE"
  | "VENDOR_SITE_ASSIGNMENT_EXISTS"
  | "VENDOR_SITE_ASSIGNMENT_REQUIRED"
  | "VENDOR_ENTITY_BENEFICIARY_REQUIRED"
  | "VENDOR_REOPEN_NOT_ALLOWED";

export interface VendorNetworkMeta {
  totalCount: number;
  currentPage: number;
  limit: number;
  totalPages: number;
}

export interface VendorNetworkSummary {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
}

export interface VendorNetworkListResponse {
  data: {
    data: Record<string, unknown>[];
    meta: VendorNetworkMeta;
    summary?: VendorNetworkSummary;
  };
  message: string;
  status: number;
}

export interface VendorNetworkListParams {
  directory?: "registered";
  view?: string;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  status?: string;
  lifecycleStatus?: VendorLifecycleStatus | string;
  onboardingStatus?: string;
  approvalStatus?: string;
  isPaymentEnabled?: boolean | string;
  entityInvitationEligible?: boolean | string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}

export interface EntityInvitationSiteAssignmentInput {
  vendorSiteId: string;
  /** When omitted, backend assigns site to purchasing, invoicing, and payment/remit_to. */
  purposes?: VendorSitePurposeV2[];
}

export interface EntityInvitationAttachmentRequestInput {
  key: string;
  label: string;
  required: boolean;
}

export interface EntityInvitationPayload {
  vendorId?: string;
  email?: string;
  tin?: string;
  cacNumber?: string;
  legalEntityId: string;
  message?: string;
  /** Optional reusable document IDs. When omitted, onboarding documents are auto-linked. */
  documentIds?: string[];
  requestSeparatePaymentTerms?: boolean;
  requestSeparateBankDetails?: boolean;
  siteAssignments?: EntityInvitationSiteAssignmentInput[];
  attachmentRequests?: EntityInvitationAttachmentRequestInput[];
}

// ─── Normalizers & Helpers ────────────────────────────────────────────────────

const CANONICAL_LIFECYCLE_SET = new Set<VendorLifecycleStatus>([
  "invited",
  "pending_vendor_action",
  "pending_company_approval",
  "active",
  "rejected",
  "suspended",
  "inactive",
]);

/**
 * Resolves the canonical `lifecycleStatus` from a V2 payload, with safe fallback
 * for legacy vendor records that only expose `status` / `onboardingStatus` / `approvalStatus`.
 */
export function resolveVendorLifecycleStatus(
  raw: Record<string, unknown>,
): VendorLifecycleStatus {
  const explicit = getString(raw.lifecycleStatus).toLowerCase().trim() as VendorLifecycleStatus;
  if (CANONICAL_LIFECYCLE_SET.has(explicit)) {
    return explicit;
  }

  const status = getString(raw.status).toLowerCase().trim();
  const onboardingStatus = getString(raw.onboardingStatus).toLowerCase().trim();
  const approvalStatus = getString(raw.approvalStatus).toLowerCase().trim();
  const nextAction = getString(raw.nextAction).toLowerCase().trim();

  if (status === "suspended") return "suspended";
  if (status === "inactive" || status === "deactivated" || Boolean(raw.deactivatedAt)) {
    return "inactive";
  }

  const isAwaitingCompanyReview =
    nextAction === "awaiting_company_review" ||
    status === "pending_company_approval" ||
    status === "under_review" ||
    (onboardingStatus === "submitted" && approvalStatus !== "approved" && approvalStatus !== "rejected");

  if (isAwaitingCompanyReview) {
    return "pending_company_approval";
  }

  if (approvalStatus === "rejected" || status === "rejected" || status === "declined") {
    return "rejected";
  }

  if (status === "active" || approvalStatus === "approved") {
    return "active";
  }

  if (
    status === "pending_vendor_action" ||
    (onboardingStatus && onboardingStatus !== "invited")
  ) {
    return "pending_vendor_action";
  }

  return "invited";
}

export type DerivedVendorRelationship =
  | "not_connected"
  | "pending_connection"
  | "under_review"
  | "invited"
  | "rejected"
  | "suspended"
  | "inactive"
  | "connected";

export function deriveVendorRelationshipState(params: {
  relationshipOverride?: string | null;
  relationshipParam?: string | null;
  activeEntityId?: string | null;
  connectedLegalEntities: ConnectedLegalEntity[];
  activeRelationship?: RawEntityRelationship | null;
  activeEntitySummary?: ConnectedLegalEntity | null;
  rawVendor: Record<string, unknown>;
  lifecycleStatus: VendorLifecycleStatus;
}): DerivedVendorRelationship {
  const {
    relationshipOverride,
    relationshipParam,
    activeEntityId,
    connectedLegalEntities,
    activeRelationship,
    activeEntitySummary,
    rawVendor,
    lifecycleStatus,
  } = params;

  if (relationshipOverride) {
    return relationshipOverride as DerivedVendorRelationship;
  }
  if (relationshipParam === "not_connected") {
    if (
      activeEntityId &&
      connectedLegalEntities.some((e) => e.legalEntityId === activeEntityId)
    ) {
      return "connected";
    }
    return "not_connected";
  }
  if (
    activeEntityId &&
    connectedLegalEntities.length > 0 &&
    !connectedLegalEntities.some((e) => e.legalEntityId === activeEntityId)
  ) {
    return "not_connected";
  }

  const entityLifecycle = getString(activeEntitySummary?.lifecycleStatus)
    .toLowerCase()
    .trim();
  const effectiveLifecycle = entityLifecycle || lifecycleStatus;

  if (effectiveLifecycle === "pending_vendor_action") {
    return "pending_connection";
  }
  if (effectiveLifecycle === "pending_company_approval") {
    return "under_review";
  }
  if (effectiveLifecycle === "suspended") {
    return "suspended";
  }
  if (effectiveLifecycle === "inactive") {
    return "inactive";
  }
  if (effectiveLifecycle === "rejected") {
    return "rejected";
  }
  if (effectiveLifecycle === "invited") {
    return "invited";
  }

  const relStatus = (
    activeRelationship?.status ||
    activeEntitySummary?.relationshipStatus ||
    getString(rawVendor.relationshipStatus)
  )
    .toLowerCase()
    .trim();

  if (relStatus === "suspended") return "suspended";
  if (relStatus === "rejected" || relStatus === "declined") return "rejected";
  if (relStatus === "pending") return "pending_connection";

  return "connected";
}

function normalizeSiteAssignmentsList(rawList: unknown): VendorSiteAssignmentV2[] | undefined {
  const arr = asArray(rawList).filter(isRecord);
  if (arr.length === 0) return undefined;
  return arr
    .map((item): VendorSiteAssignmentV2 => {
      const assignmentId =
        getString(item.assignmentId) ||
        getString(item.vendorEntitySiteAssignmentId) ||
        getString(item.id);
      const statusRaw = getString(item.status).toLowerCase();
      return {
        assignmentId,
        vendorEntitySiteAssignmentId:
          getString(item.vendorEntitySiteAssignmentId) || assignmentId,
        purpose: getString(item.purpose),
        status: statusRaw === "inactive" ? "inactive" : "active",
        effectiveFrom: getString(item.effectiveFrom) || null,
        effectiveTo: getString(item.effectiveTo) || null,
      };
    })
    .filter((a) => Boolean(a.assignmentId || a.purpose));
}

export function normalizeConnectedLegalEntities(
  raw: Record<string, unknown>,
): { legalEntityCount: number; legalEntities: ConnectedLegalEntity[] } {
  const directEntities = asArray(raw.legalEntities)
    .filter(isRecord)
    .map((item) => {
      const relId =
        getString(item.relationshipId) ||
        getString(item.vendorEntityRelationshipId) ||
        undefined;
      const purposes = asArray(item.purposes)
        .map((p) => getString(p))
        .filter(Boolean);
      return {
        legalEntityId: getString(item.legalEntityId) || getString(item.id),
        legalName:
          pickString(item, "legalName", "displayName", "name") || "Legal Entity",
        relationshipId: relId,
        vendorEntityRelationshipId:
          getString(item.vendorEntityRelationshipId) || relId,
        relationshipStatus:
          getString(item.relationshipStatus) ||
          getString(item.status) ||
          undefined,
        lifecycleStatus: getString(item.lifecycleStatus) || undefined,
        onboardingStatus: getString(item.onboardingStatus) || undefined,
        purposes: purposes.length > 0 ? purposes : undefined,
        assignments: normalizeSiteAssignmentsList(item.assignments),
        purchasingEnabled:
          typeof item.purchasingEnabled === "boolean"
            ? item.purchasingEnabled
            : undefined,
        invoicingEnabled:
          typeof item.invoicingEnabled === "boolean"
            ? item.invoicingEnabled
            : undefined,
        paymentEnabled:
          typeof item.paymentEnabled === "boolean"
            ? item.paymentEnabled
            : undefined,
      };
    })
    .filter((item) => Boolean(item.legalEntityId));

  const relationshipEntities =
    directEntities.length > 0
      ? directEntities
      : asArray(raw.entityRelationships)
          .filter(isRecord)
          .map((rel) => {
            const le = asRecord(rel.legalEntity);
            const relId =
              getString(rel.relationshipId) ||
              getString(rel.vendorEntityRelationshipId) ||
              undefined;
            const purposes = asArray(rel.purposes)
              .map((p) => getString(p))
              .filter(Boolean);
            return {
              legalEntityId:
                getString(le.legalEntityId) || getString(rel.legalEntityId),
              legalName:
                pickString(le, "legalName", "displayName", "name") ||
                "Legal Entity",
              relationshipId: relId,
              vendorEntityRelationshipId:
                getString(rel.vendorEntityRelationshipId) || relId,
              relationshipStatus:
                getString(rel.relationshipStatus) ||
                getString(rel.status) ||
                undefined,
              lifecycleStatus: getString(rel.lifecycleStatus) || undefined,
              onboardingStatus: getString(rel.onboardingStatus) || undefined,
              purposes: purposes.length > 0 ? purposes : undefined,
              assignments: normalizeSiteAssignmentsList(
                rel.assignments ?? rel.siteAssignments,
              ),
              purchasingEnabled:
                typeof rel.purchasingEnabled === "boolean"
                  ? rel.purchasingEnabled
                  : undefined,
              invoicingEnabled:
                typeof rel.invoicingEnabled === "boolean"
                  ? rel.invoicingEnabled
                  : undefined,
              paymentEnabled:
                typeof rel.paymentEnabled === "boolean"
                  ? rel.paymentEnabled
                  : undefined,
            };
          })
          .filter((item) => Boolean(item.legalEntityId));

  const rawCount = Number(raw.legalEntityCount);
  const legalEntityCount = Number.isFinite(rawCount)
    ? rawCount
    : relationshipEntities.length;

  return {
    legalEntityCount,
    legalEntities: relationshipEntities,
  };
}

export function normalizeVendorSite(rawInput: unknown): VendorSiteV2 {
  const raw = asRecord(rawInput);
  const { legalEntityCount, legalEntities } = normalizeConnectedLegalEntities(raw);
  const statusRaw = getString(raw.status).toLowerCase();
  const sitePurposes = asArray(raw.sitePurposes)
    .map((p) => getString(p))
    .filter(Boolean);

  return {
    vendorSiteId: getString(raw.vendorSiteId) || getString(raw.siteId) || getString(raw.id),
    vendorId: getString(raw.vendorId),
    vendorName: getString(raw.vendorName) || undefined,
    companyId: getString(raw.companyId) || undefined,
    companyName: getString(raw.companyName) || undefined,
    code: getString(raw.code),
    name: getString(raw.name),
    addressLine1:
      getString(raw.addressLine1) ||
      getString(raw.address) ||
      getString(raw.legacyAddressText),
    addressLine2: getString(raw.addressLine2) || null,
    city: getString(raw.city) || null,
    stateOrProvince: getString(raw.stateOrProvince) || null,
    postalCode: getString(raw.postalCode) || null,
    countryCode: getString(raw.countryCode) || null,
    isPrimary: Boolean(raw.isPrimary),
    status: statusRaw === "inactive" ? "inactive" : "active",
    isAssignedToLegalEntity: Boolean(
      raw.isAssignedToLegalEntity ?? raw.isAttachedToEntity ?? false,
    ),
    legalEntityCount,
    relationshipId: getString(raw.relationshipId) || null,
    sitePurposes: sitePurposes.length > 0 ? sitePurposes : undefined,
    purchasingEnabled:
      typeof raw.purchasingEnabled === "boolean"
        ? raw.purchasingEnabled
        : undefined,
    invoicingEnabled:
      typeof raw.invoicingEnabled === "boolean"
        ? raw.invoicingEnabled
        : undefined,
    paymentEnabled:
      typeof raw.paymentEnabled === "boolean" ? raw.paymentEnabled : undefined,
    legalEntities,
    inactivationReason: getString(raw.inactivationReason) || null,
  };
}

function formatDocumentTypeLabel(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function normalizeVendorDocument(rawInput: unknown): VendorDocumentV2 {
  const raw = asRecord(rawInput);
  const legalEntities: VendorDocumentLegalEntityLink[] = asArray(raw.legalEntities)
    .filter(isRecord)
    .map((item) => ({
      legalEntityId: getString(item.legalEntityId) || getString(item.id),
      legalName:
        pickString(item, "legalName", "displayName", "name") || "Legal Entity",
      relationshipId:
        getString(item.relationshipId) ||
        getString(item.vendorEntityRelationshipId) ||
        undefined,
    }))
    .filter((item) => Boolean(item.legalEntityId));

  const rawCount = Number(raw.legalEntityCount);
  const legalEntityCount = Number.isFinite(rawCount)
    ? rawCount
    : legalEntities.length;
  const rawSize = Number(raw.fileSize);
  const documentType = getString(raw.documentType) || null;
  const requestKey = getString(raw.requestKey) || null;
  const rawLabel = getString(raw.label);
  const derivedLabel =
    rawLabel ||
    (documentType ? formatDocumentTypeLabel(documentType) : "") ||
    (requestKey ? formatDocumentTypeLabel(requestKey) : "") ||
    pickString(raw, "originalName", "fileName", "name") ||
    "Document";

  return {
    documentId:
      getString(raw.documentId) ||
      getString(raw.vendorDocumentId) ||
      getString(raw.id),
    scope: getString(raw.scope) || "onboarding",
    requestKey,
    documentType,
    label: derivedLabel,
    originalName: pickString(raw, "originalName", "fileName") || null,
    mimeType: getString(raw.mimeType) || null,
    fileSize: Number.isFinite(rawSize) && rawSize > 0 ? rawSize : null,
    fileUrl: pickString(raw, "fileUrl", "url") || null,
    uploadedAt: pickString(raw, "uploadedAt", "createdAt") || null,
    relationshipId: getString(raw.relationshipId) || null,
    companyId: getString(raw.companyId) || null,
    vendorId: getString(raw.vendorId) || null,
    legalEntityCount,
    legalEntities,
  };
}

/**
 * Canonical deduplication key per document type (§7 & §13):
 * a document type cannot be selected twice for the same entity invitation.
 */
export function getVendorDocumentDedupeKey(doc: VendorDocumentV2): string {
  return (
    doc.requestKey ||
    doc.documentType ||
    doc.label ||
    doc.documentId
  )
    .toLowerCase()
    .trim();
}

/**
 * Checks whether a master vendor is eligible to be invited to another legal entity (§4.1).
 * Uses `entityInvitationEligible` when provided, otherwise checks active + approved + completed.
 */
export function isVendorEligibleForEntityInvitation(
  raw: Record<string, unknown>,
): boolean {
  if (typeof raw.entityInvitationEligible === "boolean") {
    return raw.entityInvitationEligible;
  }
  const lifecycle = resolveVendorLifecycleStatus(raw);
  if (lifecycle !== "active") return false;
  const approvalStatus = getString(raw.approvalStatus).toLowerCase().trim();
  const onboardingStatus = getString(raw.onboardingStatus).toLowerCase().trim();
  if (approvalStatus && approvalStatus !== "approved") return false;
  if (onboardingStatus && onboardingStatus !== "completed") return false;
  return true;
}

function normalizeListPayload(
  responseBody: unknown,
  fallbackPage = 1,
  fallbackLimit = 20,
): VendorNetworkListResponse {
  const root = asRecord(responseBody);
  const inner = isRecord(root.data) ? root.data : root;

  const list = Array.isArray(inner.data)
    ? (inner.data as Record<string, unknown>[])
    : Array.isArray(root.data)
    ? (root.data as Record<string, unknown>[])
    : Array.isArray(inner.vendors)
    ? (inner.vendors as Record<string, unknown>[])
    : Array.isArray(responseBody)
    ? (responseBody as Record<string, unknown>[])
    : [];

  const rawMeta = isRecord(inner.meta)
    ? inner.meta
    : isRecord(root.meta)
    ? root.meta
    : {};

  const totalCount = Number(rawMeta.totalCount ?? rawMeta.total ?? list.length) || 0;
  const limit = Number(rawMeta.limit ?? fallbackLimit) || fallbackLimit;
  const currentPage = Number(rawMeta.currentPage ?? rawMeta.page ?? fallbackPage) || fallbackPage;
  const totalPages =
    Number(rawMeta.totalPages) || Math.max(1, Math.ceil(totalCount / limit));

  const rawSummary = isRecord(inner.summary)
    ? inner.summary
    : isRecord(root.summary)
    ? root.summary
    : null;

  const summary: VendorNetworkSummary | undefined = rawSummary
    ? {
        total: Number(rawSummary.total ?? totalCount) || 0,
        approved: Number(rawSummary.approved ?? rawSummary.active ?? rawSummary.verified ?? 0) || 0,
        pending:
          Number(
            rawSummary.pending ??
              rawSummary.pendingCompanyApproval ??
              rawSummary.underReview ??
              0,
          ) || 0,
        rejected: Number(rawSummary.rejected ?? 0) || 0,
      }
    : undefined;

  return {
    data: {
      data: list,
      meta: { totalCount, currentPage, limit, totalPages },
      summary,
    },
    message: getString(root.message) || "OK",
    status: Number(root.status ?? root.statusCode ?? 200),
  };
}

function buildListSearchParams(params: VendorNetworkListParams): URLSearchParams {
  const queryParams = new URLSearchParams();
  if (params.view && params.view !== "all") queryParams.set("view", params.view);
  if (params.sortBy) queryParams.set("sortBy", params.sortBy);
  if (params.sortDirection) queryParams.set("sortDirection", params.sortDirection);
  if (params.status) queryParams.set("status", params.status);
  if (params.lifecycleStatus)
    queryParams.set("lifecycleStatus", params.lifecycleStatus);
  if (params.onboardingStatus)
    queryParams.set("onboardingStatus", params.onboardingStatus);
  if (params.approvalStatus)
    queryParams.set("approvalStatus", params.approvalStatus);
  if (params.isPaymentEnabled !== undefined)
    queryParams.set("isPaymentEnabled", String(params.isPaymentEnabled));
  if (params.search) queryParams.set("search", params.search.trim());
  if (params.fromDate) queryParams.set("fromDate", params.fromDate);
  if (params.toDate) queryParams.set("toDate", params.toDate);
  if (params.page) queryParams.set("page", String(params.page));
  if (params.limit) queryParams.set("limit", String(params.limit));
  return queryParams;
}

/**
 * `/vendor-network/vendors` uses a whitelist-validated DTO.
 */
export function buildStrictNetworkParams(
  params: VendorNetworkListParams,
  options?: { allowSearch?: boolean },
): URLSearchParams {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.directory) query.set("directory", params.directory);
  if (options?.allowSearch && params.search?.trim())
    query.set("search", params.search.trim());
  return query;
}

/**
 * `/vendor-network/administration/vendors` supports canonical §4.1 filters.
 */
export function buildMasterListParams(
  params: VendorNetworkListParams,
): URLSearchParams {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.status) query.set("status", params.status);
  if (params.onboardingStatus)
    query.set("onboardingStatus", params.onboardingStatus);
  if (params.approvalStatus)
    query.set("approvalStatus", params.approvalStatus);
  if (params.isPaymentEnabled !== undefined)
    query.set("isPaymentEnabled", String(params.isPaymentEnabled));
  if (params.entityInvitationEligible !== undefined)
    query.set(
      "entityInvitationEligible",
      String(params.entityInvitationEligible),
    );
  return query;
}

export function getVendorApiErrorCode(
  error: unknown,
): VendorNetworkErrorCode | string | null {
  if (!isAxiosError(error)) return null;
  const payload = asRecord(error.response?.data);
  const nested = asRecord(payload.data);
  const code =
    getString(payload.code) ||
    getString(payload.errorCode) ||
    getString(nested.code) ||
    getString(nested.errorCode);
  return code || null;
}

const VENDOR_ERROR_MESSAGES: Record<VendorNetworkErrorCode, string> = {
  LEGAL_ENTITY_SELECTION_REQUIRED:
    "Select a specific legal entity before continuing.",
  LEGAL_ENTITY_CONTEXT_CONFLICT:
    "Your selected legal-entity workspace changed. Refresh and try again.",
  VENDOR_ENTITY_INVITATION_NOT_ELIGIBLE:
    "Only active, approved, and fully onboarded vendors can be invited to another legal entity.",
  VENDOR_ENTITY_RELATIONSHIP_EXISTS:
    "This vendor already has a relationship with the selected legal entity.",
  VENDOR_DOCUMENT_SELECTION_INVALID:
    "One or more selected documents are no longer valid. Refresh the document library and retry.",
  VENDOR_DOCUMENT_SELECTION_DUPLICATE_TYPE:
    "Only one canonical document can be selected per document type.",
  REQUIRED_DOCUMENTS_MISSING:
    "Required documents are still missing for this invitation.",
  VENDOR_SITE_BATCH_DUPLICATE:
    "Duplicate site code, name, or address detected. Nothing was saved.",
  VENDOR_SITE_ALREADY_EXISTS:
    "A matching site already exists. Refresh sites to resolve the conflict.",
  VENDOR_PRIMARY_SITE_REPLACEMENT_REQUIRED:
    "Select or create a replacement primary site before removing this primary site.",
  VENDOR_ENTITY_SITE_DUPLICATE:
    "Duplicate site rows were included in the request. Remove duplicates and retry.",
  VENDOR_SITE_ASSIGNMENT_EXISTS:
    "This site assignment already exists.",
  VENDOR_SITE_ASSIGNMENT_REQUIRED:
    "Add a replacement site assignment or confirm putting purchasing on hold.",
  VENDOR_ENTITY_BENEFICIARY_REQUIRED:
    "Configure an active beneficiary for this legal entity before enabling payment.",
  VENDOR_REOPEN_NOT_ALLOWED:
    "Reopen and reinvite are available only for company-rejected vendors.",
};

export function getVendorApiErrorGuidance(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): { code: string | null; message: string } {
  const code = getVendorApiErrorCode(error);
  if (code && code in VENDOR_ERROR_MESSAGES) {
    return {
      code,
      message: VENDOR_ERROR_MESSAGES[code as VendorNetworkErrorCode],
    };
  }
  if (isAxiosError(error)) {
    const payload = asRecord(error.response?.data);
    const serverMsg = getString(payload.message);
    if (serverMsg) return { code, message: serverMsg };
  }
  if (error instanceof Error && error.message) {
    return { code, message: error.message };
  }
  return { code, message: fallback };
}

export function isLegalEntitySelectionRequiredError(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  const code = getVendorApiErrorCode(error);
  const payload = asRecord(error.response?.data);
  const message = getString(payload.message).toUpperCase();
  return (
    code === "LEGAL_ENTITY_SELECTION_REQUIRED" ||
    message.includes("LEGAL_ENTITY_SELECTION_REQUIRED")
  );
}

// ─── List & Detail Hooks ──────────────────────────────────────────────────────

/**
 * Legacy / shared organization vendor list hook (`/vendor-management`).
 */
export const useVendorNetworkList = (
  params: VendorNetworkListParams,
  enabled = true,
) => {
  const axiosInstance = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey(["vendor-network", "list", params]),
    enabled,
    queryFn: async () => {
      const queryStr = buildListSearchParams(params).toString();
      const url = `/vendor-management${queryStr ? `?${queryStr}` : ""}`;
      const response = await axiosInstance.get(url);
      return normalizeListPayload(response.data, params.page, params.limit);
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

/**
 * Entity-scoped "My Vendors" list (`/vendor-network/vendors`).
 * Automatically carries `X-Villeto-Legal-Entity` via the workspace transport interceptor.
 * Falls back cleanly to `/vendor-management` only on HTTP 404 (never on 401/403).
 */
export const useMyVendorsList = (
  params: VendorNetworkListParams,
  enabled = true,
) => {
  const axiosInstance = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "my-vendors",
      { page: params.page, limit: params.limit, directory: params.directory },
    ]),
    enabled,
    queryFn: async () => {
      const queryStr = buildStrictNetworkParams(params).toString();
      try {
        const response = await axiosInstance.get(
          `/vendor-network/vendors${queryStr ? `?${queryStr}` : ""}`,
        );
        return normalizeListPayload(response.data, params.page, params.limit);
      } catch (error) {
        if (!params.directory && isAxiosError(error) && error.response?.status === 404) {
          const fallback = await axiosInstance.get(
            `/vendor-management${queryStr ? `?${queryStr}` : ""}`,
          );
          return normalizeListPayload(fallback.data, params.page, params.limit);
        }
        throw error;
      }
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

/**
 * Company-wide "Master Vendor List" (`GET /vendor-network/administration/vendors`).
 * Directory readers see company summaries. Master-list managers retain their detailed view.
 * Creators without directory access can still view their own suppliers.
 * Includes vendors even when they have no relationship with the currently selected legal entity.
 */
export const useMasterVendorList = (
  params: VendorNetworkListParams,
  enabled = true,
) => {
  const axiosInstance = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "master-list",
      {
        page: params.page,
        limit: params.limit,
        search: params.search,
        status: params.status,
        onboardingStatus: params.onboardingStatus,
        approvalStatus: params.approvalStatus,
        isPaymentEnabled: params.isPaymentEnabled,
        entityInvitationEligible: params.entityInvitationEligible,
      },
    ]),
    enabled,
    queryFn: async () => {
      const queryStr = buildMasterListParams(params).toString();
      try {
        const response = await axiosInstance.get(
          `/vendor-network/administration/vendors${queryStr ? `?${queryStr}` : ""}`,
        );
        return normalizeListPayload(response.data, params.page, params.limit);
      } catch (error) {
        if (isAxiosError(error) && error.response?.status === 404) {
          const fallback = await axiosInstance.get(
            `/vendor-management${queryStr ? `?${queryStr}` : ""}`,
          );
          return normalizeListPayload(fallback.data, params.page, params.limit);
        }
        throw error;
      }
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

/**
 * Reopen a company-rejected vendor so they can correct their profile/documents
 * without sending a new invitation email (`POST /vendor-network/administration/vendors/:vendorId/reopen`).
 */
export const useReopenRejectedVendor = (vendorId?: string) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { vendorId?: string; reason: string }) => {
      const targetId = payload.vendorId || vendorId;
      if (!targetId) {
        throw new Error("Vendor ID is required to reopen a rejected vendor.");
      }
      const trimmedReason = payload.reason.trim();
      if (!trimmedReason) {
        throw new Error("Please provide a reason for reopening this vendor.");
      }
      const response = await axiosInstance.post(
        `/vendor-network/administration/vendors/${targetId}/reopen`,
        { reason: trimmedReason },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Reinvite a company-rejected vendor with a fresh invitation delivery
 * (`POST /vendor-network/administration/vendors/:vendorId/reinvite`).
 */
export const useReinviteRejectedVendor = (vendorId?: string) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { vendorId?: string; reason: string }) => {
      const targetId = payload.vendorId || vendorId;
      if (!targetId) {
        throw new Error("Vendor ID is required to reinvite a rejected vendor.");
      }
      const trimmedReason = payload.reason.trim();
      if (!trimmedReason) {
        throw new Error("Please provide a reason for reinviting this vendor.");
      }
      const response = await axiosInstance.post(
        `/vendor-network/administration/vendors/${targetId}/reinvite`,
        { reason: trimmedReason },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Reusable document library for a vendor (`GET /vendor-network/vendor/company/:vendorId/documents`).
 * Supports optional `legalEntityId` filtering and handles both `{ data: { documents: [...] } }`
 * and paginated `{ data: { data: [...], meta: {...} } }` response shapes.
 */
export const useVendorDocumentsV2 = (
  vendorId: string | null | undefined,
  params?: {
    page?: number;
    limit?: number;
    legalEntityId?: string | null;
    scope?: "relationship" | "master";
  },
  enabled = true,
) => {
  const axiosInstance = useAxios();
  const page = params?.page ?? 1;
  const limit = params?.limit ?? 20;
  const entityFilter =
    params?.legalEntityId && params.legalEntityId !== "all"
      ? params.legalEntityId
      : undefined;

  return useQuery<VendorDocumentsResponse>({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "documents-v2",
      vendorId,
      page,
      limit,
      entityFilter || "all",
      params?.scope ?? "relationship",
    ]),
    enabled: enabled && Boolean(vendorId),
    queryFn: async () => {
      const query = new URLSearchParams();
      if (entityFilter) {
        query.set("legalEntityId", entityFilter);
      }
      const isMaster = params?.scope === "master";
      if (isMaster) {
        query.set("page", String(page));
        query.set("limit", String(limit));
      }
      const path = isMaster
        ? `/vendor-network/v2/vendors/${vendorId}/documents`
        : `/vendor-network/vendor/company/${vendorId}/documents`;
      const queryStr = query.toString();
      const response = await axiosInstance.get(
        `${path}${queryStr ? `?${queryStr}` : ""}`,
      );
      const body = asRecord(response.data);
      const inner = isRecord(body.data) ? body.data : body;
      const rawDocs = Array.isArray(inner.documents)
        ? inner.documents
        : Array.isArray(inner.data)
        ? inner.data
        : Array.isArray(body.data)
        ? body.data
        : Array.isArray(response.data)
        ? response.data
        : [];
      const allDocs = rawDocs.map(normalizeVendorDocument);

      const rawMeta = isRecord(inner.meta)
        ? inner.meta
        : isRecord(body.meta)
        ? body.meta
        : null;

      if (rawMeta) {
        const totalCount =
          Number(rawMeta.totalCount ?? rawMeta.total ?? allDocs.length) || 0;
        const metaLimit = Number(rawMeta.limit ?? limit) || limit;
        const currentPage =
          Number(rawMeta.currentPage ?? rawMeta.page ?? page) || page;
        const totalPages =
          Number(rawMeta.totalPages) ||
          Math.max(1, Math.ceil(totalCount / metaLimit));
        return {
          data: allDocs,
          meta: { totalCount, currentPage, limit: metaLimit, totalPages },
        };
      }

      const totalCount = allDocs.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / limit));
      const safePage = Math.min(page, totalPages);
      const pagedDocs = allDocs.slice(
        (safePage - 1) * limit,
        safePage * limit,
      );
      return {
        data: pagedDocs,
        meta: { totalCount, currentPage: safePage, limit, totalPages },
      };
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

/**
 * Company-wide Master Vendor Detail (`GET /vendor-network/administration/vendors/:vendorId`).
 * Returns vendor identity plus `legalEntityCount` and `legalEntities` (`[{ legalEntityId, legalName }]`).
 */
export const useMasterVendorDetail = (vendorId: string, enabled = true) => {
  const axiosInstance = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey(["vendor-network", "master-detail", vendorId]),
    enabled: enabled && !!vendorId,
    queryFn: async () => {
      try {
        const response = await axiosInstance.get(
          `/vendor-network/administration/vendors/${vendorId}`,
        );
        return response.data;
      } catch (error) {
        if (isAxiosError(error) && error.response?.status === 404) {
          const fallback = await axiosInstance.get(
            `/vendor-management/${vendorId}/profile`,
          );
          return fallback.data;
        }
        throw error;
      }
    },
    staleTime: STALE_TIMES.LIVE,
  });
};

/**
 * Find an existing organization supplier before inviting (supports email, TIN, CAC, or general query).
 * Checks the master administration directory when `canManageMasterList` is true so cross-entity
 * matches are discovered before creating a duplicate invitation.
 */
export const useVendorLookup = (
  type: "email" | "tin" | "cacNumber" | "search",
  value: string,
  enabled = true,
  options?: { useMasterDirectory?: boolean; isPaymentEnabled?: boolean },
) => {
  const axiosInstance = useAxios();
  const trimmed = value.trim();

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "lookup",
      type,
      trimmed,
      Boolean(options?.useMasterDirectory),
      options?.isPaymentEnabled ?? "",
    ]),
    queryFn: async () => {
      if (!trimmed) return null;

      let candidates: Record<string, unknown>[] = [];
      if (options?.useMasterDirectory) {
        try {
          const paymentParam =
            options?.isPaymentEnabled !== undefined
              ? `&isPaymentEnabled=${String(options.isPaymentEnabled)}`
              : "";
          const res = await axiosInstance.get(
            `/vendor-network/administration/vendors?search=${encodeURIComponent(trimmed)}${paymentParam}&limit=5`,
          );
          candidates = normalizeListPayload(res.data, 1, 5).data.data;
        } catch (error) {
          if (isAxiosError(error) && error.response?.status === 404) {
            const fallback = await axiosInstance.get(
              `/vendor-management?search=${encodeURIComponent(trimmed)}&limit=5`,
            );
            candidates = normalizeListPayload(fallback.data, 1, 5).data.data;
          } else {
            throw error;
          }
        }
      } else {
        const paramKey = type === "email" ? "email" : "search";
        const res = await axiosInstance.get(
          `/vendor-management?${paramKey}=${encodeURIComponent(trimmed)}&limit=5`,
        );
        candidates = normalizeListPayload(res.data, 1, 5).data.data;
      }

      const normalizedTarget = trimmed.toLowerCase();
      const matched = candidates.find((candidate) => {
        if (type === "email") {
          return getString(candidate.email).toLowerCase() === normalizedTarget;
        }
        if (type === "tin") {
          return getString(candidate.tin).toLowerCase() === normalizedTarget;
        }
        if (type === "cacNumber") {
          return (
            getString(candidate.registrationNumber).toLowerCase() === normalizedTarget ||
            getString(candidate.cacNumber).toLowerCase() === normalizedTarget
          );
        }
        return (
          getString(candidate.email).toLowerCase() === normalizedTarget ||
          getString(candidate.tin).toLowerCase() === normalizedTarget ||
          getString(candidate.registrationNumber).toLowerCase() === normalizedTarget
        );
      });

      return { data: { found: !!matched, vendor: matched || null, candidates } };
    },
    enabled: enabled && !!trimmed,
    staleTime: STALE_TIMES.SLOW,
    retry: false,
  });
};

// ─── Invitations & Entity Connection Hooks ────────────────────────────────────

/**
 * First-time vendor invitation (`POST /vendor-network/invitations`).
 * Accepts optional `legalEntityId`; if omitted when user has multiple entities,
 * backend returns `LEGAL_ENTITY_SELECTION_REQUIRED`.
 */
export const useInviteVendorV2 = () => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      email: string;
      legalName: string;
      verificationRequested: boolean;
      legalEntityId?: string;
      method?: string;
      identifier?: string;
      verificationId?: string;
    }) => {
      const response = await axiosInstance.post(
        "/vendor-network/invitations",
        payload,
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Invite an existing company-directory vendor to another legal entity
 * (`POST /vendor-network/v2/entity-invitations`).
 * Exactly one of `vendorId`, `email`, `tin`, or `cacNumber` must be supplied.
 */
export const useInviteVendorToEntityV2 = () => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: EntityInvitationPayload) => {
      const identifiers = [
        payload.vendorId,
        payload.email,
        payload.tin,
        payload.cacNumber,
      ].filter((v) => Boolean(v && v.trim()));

      if (identifiers.length !== 1) {
        throw new Error(
          "Provide exactly one vendor identifier (vendorId, email, TIN, or CAC number).",
        );
      }
      if (!payload.legalEntityId) {
        throw new Error("Select a target legal entity to invite this vendor.");
      }

      const response = await axiosInstance.post(
        "/vendor-network/v2/entity-invitations",
        payload,
        {
          headers: {
            "X-Villeto-Legal-Entity": payload.legalEntityId,
          },
        },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

// ─── Vendor Detail, Sites & Relationship Review Hooks ─────────────────────────

/**
 * Get a single vendor's detail profile.
 * Uses entity-scoped `/vendor-network/vendors/:vendorId` by default with `X-Villeto-Legal-Entity`
 * from the active switcher selection (or explicit `options.legalEntityId`), falling back to
 * `/vendor-management/:vendorId/profile` on HTTP 404 or when `entityScoped` is explicitly `false`.
 */
export const useVendorNetworkDetail = (
  vendorId: string,
  options?: {
    entityScoped?: boolean;
    enabled?: boolean;
    legalEntityId?: string | null;
  },
) => {
  const axiosInstance = useAxios();
  const workspaceEnabled = useEntityWorkspaceStore((s) => s.snapshot?.enabled);
  const workspaceHydrated = useEntityWorkspaceStore((s) => s.snapshot !== null);
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);
  const defaultEntityId = useEntityWorkspaceStore(
    (s) =>
      s.snapshot?.defaultSelection ||
      s.snapshot?.primaryAssignment?.legalEntityId ||
      null,
  );
  const effectiveEntityHeader =
    options?.legalEntityId !== undefined
      ? options.legalEntityId
      : workspaceSelection || defaultEntityId;
  const shouldUseEntityScoped = options?.entityScoped ?? true;
  const isWorkspaceReady =
    options?.legalEntityId !== undefined ||
    !workspaceHydrated ||
    !workspaceEnabled ||
    Boolean(effectiveEntityHeader);
  const isEnabled =
    (options?.enabled ?? true) &&
    !!vendorId &&
    workspaceHydrated &&
    isWorkspaceReady;

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "detail",
      vendorId,
      shouldUseEntityScoped,
      effectiveEntityHeader || "none",
    ]),
    queryFn: async () => {
      if (!vendorId) return null;
      if (shouldUseEntityScoped) {
        const headers: Record<string, string> = {};
        if (effectiveEntityHeader) {
          headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
        }
        try {
          const res = await axiosInstance.get(
            `/vendor-network/vendors/${vendorId}`,
            { headers },
          );
          return res.data;
        } catch (error) {
          if (!isAxiosError(error) || error.response?.status !== 404) {
            throw error;
          }
        }
      }
      const response = await axiosInstance.get(
        `/vendor-management/${vendorId}/profile`,
      );
      return response.data;
    },
    enabled: isEnabled,
    staleTime: STALE_TIMES.LIVE,
  });
};

/**
 * List vendor-owned sites (`GET /vendor-network/v2/vendors/:vendorId/sites`).
 * Supports `status`, `isPrimary`, `assignment` (`all` | `assigned` | `unassigned`),
 * and explicit `X-Villeto-Legal-Entity` context so caches stay isolated per entity.
 */
export const useVendorSitesV2 = (
  vendorId: string,
  params?: {
    page?: number;
    limit?: number;
    status?: "active" | "inactive";
    isPrimary?: boolean;
    assignment?: "all" | "assigned" | "unassigned";
    legalEntityId?: string | null;
  },
  enabled = true,
) => {
  const axiosInstance = useAxios();
  const workspaceHydrated = useEntityWorkspaceStore((s) => s.snapshot !== null);
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);
  const effectiveEntityHeader =
    params?.legalEntityId !== undefined ? params.legalEntityId : workspaceSelection;
  const isReady = params?.legalEntityId !== undefined || workspaceHydrated;

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "sites-v2",
      vendorId,
      effectiveEntityHeader || "none",
      params,
    ]),
    enabled: enabled && !!vendorId && isReady,
    queryFn: async () => {
      const query = new URLSearchParams();
      if (params?.page) query.set("page", String(params.page));
      if (params?.limit) query.set("limit", String(params.limit));
      if (params?.status) query.set("status", params.status);
      if (params?.isPrimary !== undefined)
        query.set("isPrimary", String(params.isPrimary));
      if (params?.assignment) query.set("assignment", params.assignment);
      if (effectiveEntityHeader && effectiveEntityHeader !== "all") {
        query.set("legalEntityId", effectiveEntityHeader);
      }

      const queryStr = query.toString();
      const headers: Record<string, string> = {};
      if (effectiveEntityHeader) {
        headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
      }

      try {
        const response = await axiosInstance.get(
          `/vendor-network/v2/vendors/${vendorId}/sites${queryStr ? `?${queryStr}` : ""}`,
          { headers },
        );
        const body = asRecord(response.data);
        const inner = isRecord(body.data) ? body.data : body;
        const rawSites = Array.isArray(inner.data)
          ? inner.data
          : Array.isArray(inner.sites)
          ? inner.sites
          : Array.isArray(body.data)
          ? body.data
          : Array.isArray(response.data)
          ? response.data
          : [];
        return (rawSites as unknown[]).map(normalizeVendorSite);
      } catch (error) {
        if (isAxiosError(error) && error.response?.status === 404) {
          const fallback = await axiosInstance.get(
            `/vendor-management/${vendorId}/sites`,
          );
          const body = asRecord(fallback.data);
          const inner = isRecord(body.data) ? body.data : body;
          const rawSites = Array.isArray(body.data)
            ? body.data
            : Array.isArray(inner.sites)
            ? inner.sites
            : Array.isArray(fallback.data)
            ? fallback.data
            : [];
          return (rawSites as unknown[]).map(normalizeVendorSite);
        }
        throw error;
      }
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

export interface RawEntityRelationshipSiteAssignment {
  vendorEntitySiteAssignmentId: string;
  vendorSiteId: string | null;
  purpose: string;
  status: "active" | "inactive";
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  inactivationReason?: string | null;
  site?: Partial<VendorSiteV2> | null;
}

export interface RawEntityRelationship {
  vendorEntityRelationshipId: string;
  legalEntityId?: string;
  legalEntity?: {
    legalEntityId: string;
    code?: string;
    legalName?: string;
    displayName?: string | null;
  } | null;
  status: "pending" | "approved" | "suspended";
  purchasingEnabled: boolean;
  invoicingEnabled?: boolean;
  paymentEnabled?: boolean;
  siteAssignments?: RawEntityRelationshipSiteAssignment[];
}

/**
 * List legal-entity relationships for a vendor with site assignments and controls.
 * Uses workspace generation to keep in sync with entity workspace switches.
 */
export const useVendorEntityRelationships = (
  vendorId: string | undefined,
  enabled = true,
  legalEntityId?: string | null,
) => {
  const axiosInstance = useAxios();
  const workspaceHydrated = useEntityWorkspaceStore((s) => s.snapshot !== null);
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);
  const defaultEntityId = useEntityWorkspaceStore(
    (s) =>
      s.snapshot?.defaultSelection ||
      s.snapshot?.primaryAssignment?.legalEntityId ||
      null,
  );
  const workspaceGeneration = useEntityWorkspaceStore((s) => s.generation);
  const effectiveEntityHeader =
    legalEntityId !== undefined
      ? legalEntityId
      : workspaceSelection || defaultEntityId;
  const isReady = legalEntityId !== undefined || workspaceHydrated;

  return useQuery({
    queryKey: [
      "vendor-management",
      "entity-relationships",
      vendorId,
      effectiveEntityHeader || "none",
      workspaceGeneration,
    ],
    enabled: enabled && !!vendorId && isReady,
    queryFn: async () => {
      try {
        const headers: Record<string, string> = {};
        if (effectiveEntityHeader) {
          headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
        }
        const response = await axiosInstance.get(
          `/vendor-management/${vendorId}/entity-relationships`,
          { headers },
        );
        const body = asRecord(response.data);
        const data = body.data ?? response.data;
        if (Array.isArray(data)) return data as RawEntityRelationship[];
        if (isRecord(data) && Array.isArray(data.relationships)) {
          return data.relationships as RawEntityRelationship[];
        }
        return [] as RawEntityRelationship[];
      } catch (err) {
        logger.error("Failed to load vendor entity relationships:", err);
        return [] as RawEntityRelationship[];
      }
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

/**
 * View one vendor site (`GET /vendor-network/v2/sites/:siteId`).
 */
export const useVendorSiteDetailV2 = (siteId: string | null, enabled = true) => {
  const axiosInstance = useAxios();
  const workspaceHydrated = useEntityWorkspaceStore((s) => s.snapshot !== null);
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);
  const defaultEntityId = useEntityWorkspaceStore(
    (s) =>
      s.snapshot?.defaultSelection ||
      s.snapshot?.primaryAssignment?.legalEntityId ||
      null,
  );
  const effectiveEntityHeader = workspaceSelection || defaultEntityId;

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "site-detail-v2",
      siteId,
      effectiveEntityHeader || "none",
    ]),
    enabled: enabled && !!siteId && workspaceHydrated,
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (effectiveEntityHeader) {
        headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
      }
      const response = await axiosInstance.get(
        `/vendor-network/v2/sites/${siteId}`,
        { headers },
      );
      const body = asRecord(response.data);
      return normalizeVendorSite(body.data ?? response.data);
    },
    staleTime: STALE_TIMES.NORMAL,
  });
};

/**
 * Add sites to a legal-entity relationship
 * (`POST /vendor-network/v2/vendors/:vendorId/entity-relationships/:relationshipId/site-assignments`).
 * Additive: retains existing assignments and adds missing site-purpose combinations.
 */
export const useAssignVendorSitesV2 = (vendorId: string, relationshipId?: string) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      relationshipId?: string;
      legalEntityId?: string | null;
      siteAssignments: EntityInvitationSiteAssignmentInput[];
    }) => {
      const targetRelationshipId = payload.relationshipId || relationshipId;
      if (!targetRelationshipId) {
        throw new Error("A legal-entity relationship ID is required to assign sites.");
      }
      const workspaceState = useEntityWorkspaceStore.getState();
      const effectiveEntityHeader =
        payload.legalEntityId !== undefined
          ? payload.legalEntityId
          : workspaceState.selection ||
            workspaceState.snapshot?.defaultSelection ||
            workspaceState.snapshot?.primaryAssignment?.legalEntityId ||
            null;
      const headers: Record<string, string> = {};
      if (effectiveEntityHeader) {
        headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
      }
      const response = await axiosInstance.post(
        `/vendor-network/v2/vendors/${vendorId}/entity-relationships/${targetRelationshipId}/site-assignments`,
        { siteAssignments: payload.siteAssignments },
        { headers },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * List documents uploaded specifically for a legal-entity relationship
 * (`GET /vendor-network/v2/vendors/:vendorId/entity-relationships/:relationshipId/documents`).
 */
export const useEntityRelationshipDocumentsV2 = (
  vendorId: string,
  relationshipId: string | null | undefined,
  enabled = true,
  legalEntityId?: string | null,
) => {
  const axiosInstance = useAxios();
  const workspaceHydrated = useEntityWorkspaceStore((s) => s.snapshot !== null);
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);
  const defaultEntityId = useEntityWorkspaceStore(
    (s) =>
      s.snapshot?.defaultSelection ||
      s.snapshot?.primaryAssignment?.legalEntityId ||
      null,
  );
  const effectiveEntityHeader =
    legalEntityId !== undefined
      ? legalEntityId
      : workspaceSelection || defaultEntityId;
  const isReady = legalEntityId !== undefined || workspaceHydrated;

  return useQuery({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "relationship-documents-v2",
      vendorId,
      relationshipId,
      effectiveEntityHeader || "none",
    ]),
    enabled: enabled && !!vendorId && !!relationshipId && isReady,
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (effectiveEntityHeader) {
        headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
      }
      const response = await axiosInstance.get(
        `/vendor-network/v2/vendors/${vendorId}/entity-relationships/${relationshipId}/documents`,
        { headers },
      );
      const body = asRecord(response.data);
      const inner = isRecord(body.data) ? body.data : body;
      return Array.isArray(inner.documents)
        ? inner.documents
        : Array.isArray(body.data)
        ? body.data
        : Array.isArray(response.data)
        ? response.data
        : [];
    },
    staleTime: STALE_TIMES.LIVE,
  });
};

/**
 * Approve or reject a specific legal-entity relationship
 * (`POST /vendor-network/v2/vendors/:vendorId/entity-relationships/:relationshipId/approve`).
 * Rejection returns the relationship to `pending_vendor_action` for vendor correction/resubmission.
 */
export const useApproveEntityRelationshipV2 = (
  vendorId: string,
  relationshipId?: string,
) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      relationshipId?: string;
      legalEntityId?: string | null;
      decision: "approved" | "rejected";
      reason: string;
      paymentTermsDecision?: "approved" | "rejected";
      paymentTermsReason?: string;
    }) => {
      const targetRelationshipId = payload.relationshipId || relationshipId;
      if (!targetRelationshipId) {
        throw new Error("A legal-entity relationship ID is required.");
      }
      const {
        relationshipId: _omit,
        legalEntityId,
        ...body
      } = payload;
      const workspaceState = useEntityWorkspaceStore.getState();
      const effectiveEntityHeader =
        legalEntityId !== undefined
          ? legalEntityId
          : workspaceState.selection ||
            workspaceState.snapshot?.defaultSelection ||
            workspaceState.snapshot?.primaryAssignment?.legalEntityId ||
            null;
      const headers: Record<string, string> = {};
      if (effectiveEntityHeader) {
        headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
      }
      const response = await axiosInstance.post(
        `/vendor-network/v2/vendors/${vendorId}/entity-relationships/${targetRelationshipId}/approve`,
        body,
        { headers },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * First-time vendor review (`PATCH /vendor-network/vendors/:vendorId/review`).
 * Supports optional `siteIds` selection during approval.
 */
export const useVendorReview = (vendorId: string) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      decision: "approve" | "approved" | "rejected";
      note?: string;
      reason?: string;
      siteIds?: string[];
      legalEntityId?: string | null;
    }) => {
      const { legalEntityId, ...body } = payload;
      const workspaceState = useEntityWorkspaceStore.getState();
      const effectiveEntityHeader =
        legalEntityId !== undefined
          ? legalEntityId
          : workspaceState.selection ||
            workspaceState.snapshot?.defaultSelection ||
            workspaceState.snapshot?.primaryAssignment?.legalEntityId ||
            null;
      const headers: Record<string, string> = {};
      if (effectiveEntityHeader) {
        headers["X-Villeto-Legal-Entity"] = effectiveEntityHeader;
      }
      const response = await axiosInstance.patch(
        `/vendor-network/vendors/${vendorId}/review`,
        body,
        { headers },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Activate or Deactivate a vendor relationship (`PATCH /vendor-network/vendors/:vendorId/status`)
 * or activate/deactivate a vendor across the entire company (`PATCH /vendor-network/administration/vendors/:vendorId/status`).
 */
export const useVendorStatusUpdate = (vendorId: string) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      status: "Active" | "Inactive" | "Suspended";
      reason?: string;
      legalEntityId?: string | null;
      organizationWide?: boolean;
    }) => {
      const { legalEntityId, organizationWide, ...body } = payload;
      const headers: Record<string, string> = {};
      if (legalEntityId && !organizationWide) {
        headers["X-Villeto-Legal-Entity"] = legalEntityId;
      }
      const endpoint = organizationWide
        ? `/vendor-network/administration/vendors/${vendorId}/status`
        : `/vendor-network/vendors/${vendorId}/status`;
      const response = await axiosInstance.patch(
        endpoint,
        body,
        { headers },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Enable or Disable payments for a vendor
 */
export const useVendorPaymentStatusUpdate = (vendorId: string) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { enabled: boolean; legalEntityId?: string | null }) => {
      const { legalEntityId, ...body } = payload;
      const headers: Record<string, string> = {};
      if (legalEntityId) {
        headers["X-Villeto-Legal-Entity"] = legalEntityId;
      }
      const response = await axiosInstance.patch(
        `/vendor-network/vendors/${vendorId}/payment-status`,
        body,
        { headers },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Load eligible legal entities for vendor invitation / entity connection pickers.
 */
export const useVendorLegalEntityOptions = (enabled = true) => {
  const axiosInstance = useAxios();
  const snapshotEntities = useEntityWorkspaceStore(
    (s) => s.snapshot?.entities,
  );

  return useQuery({
    queryKey: workspaceQueryKey(["vendor-network", "legal-entities-options"]),
    enabled,
    queryFn: async () => {
      try {
        const res = await axiosInstance.get("/vendor-management/legal-entities");
        const body = asRecord(res.data);
        const inner = isRecord(body.data) ? body.data : body;
        const rawList = asArray(inner.entities ?? body.data);
        const parsed = rawList
          .filter(isRecord)
          .map((e) => ({
            legalEntityId: getString(e.legalEntityId) || getString(e.id),
            code: getString(e.code),
            legalName:
              pickString(e, "displayName", "legalName", "name") || "Legal Entity",
            status: getString(e.status) || "active",
          }))
          .filter((e) => Boolean(e.legalEntityId));
        if (parsed.length > 0) return parsed;
      } catch {
        // Fall back to workspace snapshot entities when /vendor-management/legal-entities is restricted
      }

      return (snapshotEntities ?? [])
        .filter((e) => e.status === "active")
        .map((e) => ({
          legalEntityId: e.legalEntityId,
          code: e.code,
          legalName: e.legalName,
          status: e.status,
        }));
    },
    staleTime: STALE_TIMES.SLOW,
  });
};

// ─── Payment Terms ────────────────────────────────────────────────────────────

export interface VendorPaymentTerm {
  paymentTermId: string;
  companyId: string;
  companyName: string;
  vendorId: string;
  vendorName: string;
  code: string;
  name: string;
  days: number;
  status: "pending_review" | "approved" | "rejected";
  revision: number;
  isCurrent: boolean;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * List vendor payment terms awaiting or carrying company decisions.
 */
export const useCompanyPaymentTermsList = (params?: {
  status?: string;
  page?: number;
  limit?: number;
}) => {
  const axiosInstance = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey(["vendor-network", "payment-terms", "list", params]),
    queryFn: async () => {
      const queryParams = new URLSearchParams();
      if (params?.status) queryParams.set("status", params.status);
      if (params?.page) queryParams.set("page", String(params.page));
      if (params?.limit) queryParams.set("limit", String(params.limit || 100));

      const queryStr = queryParams.toString();
      const response = await axiosInstance.get(
        `/vendor-network/payment-terms${queryStr ? `?${queryStr}` : ""}`,
      );

      const body = asRecord(response.data);
      const inner = isRecord(body.data) ? body.data : body;
      const items = Array.isArray(inner.data)
        ? inner.data
        : Array.isArray(body.data)
        ? body.data
        : Array.isArray(response.data)
        ? response.data
        : [];
      return items as VendorPaymentTerm[];
    },
    staleTime: STALE_TIMES.LIVE,
  });
};

/**
 * Fetch a single payment term submission by ID.
 */
export const useVendorPaymentTerms = (
  paymentTermId: string | null | undefined,
) => {
  const axiosInstance = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey(["vendor-network", "payment-terms", paymentTermId]),
    queryFn: async () => {
      const response = await axiosInstance.get(
        `/vendor-network/payment-terms/${paymentTermId}`,
      );
      const body = asRecord(response.data);
      const inner = isRecord(body.data) ? body.data : body;
      const item = inner.data ?? body.data ?? response.data;
      return item as VendorPaymentTerm;
    },
    enabled: !!paymentTermId,
    staleTime: STALE_TIMES.LIVE,
  });
};

/**
 * Approve a vendor's payment terms — also activates the vendor.
 */
export const useApprovePaymentTerms = (
  paymentTermId?: string,
  _vendorId?: string,
) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (overrideId?: string) => {
      const targetId = overrideId || paymentTermId;
      if (!targetId) throw new Error("Payment term ID is required to approve");
      const response = await axiosInstance.post(
        `/vendor-network/payment-terms/${targetId}/approve`,
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * Reject a vendor's payment terms with a reason.
 */
export const useRejectPaymentTerms = (
  paymentTermId?: string,
  _vendorId?: string,
) => {
  const axiosInstance = useAxios();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { reason: string; paymentTermId?: string }) => {
      const targetId = payload.paymentTermId || paymentTermId;
      if (!targetId) throw new Error("Payment term ID is required to reject");
      const response = await axiosInstance.post(
        `/vendor-network/payment-terms/${targetId}/reject`,
        { reason: payload.reason },
      );
      return response.data;
    },
    onSuccess: () => {
      void invalidateVendorManagement(queryClient);
    },
  });
};

/**
 * POST /vendor-network/email/check
 * Check whether an email already has a Villeto identity (user, registered vendor, or external supplier)
 * before creating or inviting a vendor or external supplier.
 */
export const useVendorNetworkEmailCheck = (
  email: string,
  enabled: boolean,
  legalEntityId?: string,
) => {
  const axiosInstance = useAxios();
  const normalizedEmail = email.trim().toLowerCase();
  const entityHeader =
    legalEntityId && legalEntityId !== "all" ? legalEntityId : undefined;

  return useQuery<VendorNetworkEmailCheckResult>({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "email-check",
      entityHeader ?? "",
      normalizedEmail,
    ]),
    queryFn: async ({ signal }) => {
      const response = await axiosInstance.post(
        "/vendor-network/email/check",
        { email: normalizedEmail },
        {
          ...(entityHeader
            ? { headers: { "X-Villeto-Legal-Entity": entityHeader } }
            : {}),
          signal,
          _skipErrorToast: true,
        },
      );
      const body = asRecord(response.data);
      const raw = isRecord(body.data) ? body.data : body;
      return parseVendorNetworkEmailCheck(raw);
    },
    enabled: enabled && Boolean(normalizedEmail),
    retry: false,
    staleTime: 30_000,
  });
};

export type KnownVendorLookupType = "email" | "cac" | "tin";

export interface KnownVendorLookupVendor {
  legalName: string;
  email: string;
  country: string | null;
  businessAddress: string | null;
  registrationNumber: string | null;
  tin: string | null;
}

export interface KnownVendorLookupResult {
  found: boolean;
  vendor: KnownVendorLookupVendor | null;
}

/**
 * GET /vendor-network/vendor-lookup?type=<email|cac|tin>&value=<value>
 * Find known Villeto vendor details before sending an invitation so the modal
 * can prefill read-only details for an existing Villeto vendor.
 */
export const useKnownVendorLookup = (
  value: string,
  enabled: boolean,
  legalEntityId?: string,
  type: KnownVendorLookupType = "email",
) => {
  const axiosInstance = useAxios();
  const normalizedValue =
    type === "email" ? value.trim().toLowerCase() : value.trim();
  const entityHeader =
    legalEntityId && legalEntityId !== "all" ? legalEntityId : undefined;

  return useQuery<KnownVendorLookupResult>({
    queryKey: workspaceQueryKey([
      "vendor-network",
      "known-vendor-lookup",
      type,
      entityHeader ?? "",
      normalizedValue,
    ]),
    queryFn: async ({ signal }) => {
      const response = await axiosInstance.get("/vendor-network/vendor-lookup", {
        params: { type, value: normalizedValue },
        ...(entityHeader
          ? { headers: { "X-Villeto-Legal-Entity": entityHeader } }
          : {}),
        signal,
        _skipErrorToast: true,
      });
      const body = asRecord(response.data);
      const raw = isRecord(body.data) ? body.data : body;
      const found = Boolean(raw.found);
      const v = isRecord(raw.vendor) ? raw.vendor : null;
      return {
        found: found && Boolean(v),
        vendor:
          found && v
            ? {
                legalName: getString(v.legalName),
                email:
                  getString(v.email) ||
                  (type === "email" ? normalizedValue : ""),
                country: getString(v.country) || null,
                businessAddress: getString(v.businessAddress) || null,
                registrationNumber: getString(v.registrationNumber) || null,
                tin: getString(v.tin) || null,
              }
            : null,
      };
    },
    enabled: enabled && Boolean(normalizedValue),
    retry: false,
    staleTime: 30_000,
  });
};
