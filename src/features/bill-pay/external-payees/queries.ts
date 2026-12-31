import { invalidateVendorManagement } from "@/queries/vendors/cache";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useAxios } from "@/hooks/useAxios";
import type { ExternalPayeeBillSummary } from "@/queries/bill-pay/invoices";
import type { PaginatedResult } from "../shared/types";
import { unwrap } from "../shared/query-utils";
import {
  isExternalSupplierReady,
  normalizeExternalSupplierStatus,
  normalizeInvitationStatus,
  type ExternalSupplierDestinationStatus,
  type ExternalSupplierDraftStatus,
  type ExternalSupplierInvitationStatus,
  type ExternalSupplierPayeeStatus,
  type ExternalSupplierPaymentType,
  type ExternalSupplierStatus,
} from "./status";

export interface ExternalPayeePaymentDestination {
  destinationId: string;
  maskedIdentifier: string | null;
  bankName?: string | null;
  accountName?: string | null;
  status: ExternalSupplierDestinationStatus;
}

export interface ExternalPayeeInvitationSummary {
  invitationId: string;
  externalPayeeId: string;
  payeeName?: string;
  recipientEmail?: string;
  legalEntity?: {
    legalEntityId: string;
    legalName: string;
  };
  status: ExternalSupplierInvitationStatus;
  expiresAt?: string | null;
  sentAt?: string | null;
  deliveryFailedAt?: string | null;
  createdAt?: string | null;
  destination?: ExternalPayeePaymentDestination | null;
  invitedBy?: {
    userId: string;
    name: string;
  } | null;
}

export interface ExternalPayeeOption extends ExternalPayeeBillSummary {
  vendorId?: string | null;
  preferredContactName?: string | null;
  contactEmail: string;
  category: string;
  status: ExternalSupplierStatus;
  payeeStatus?: ExternalSupplierPayeeStatus;
  relationshipStatus?: ExternalSupplierStatus;
  createdBy?: {
    userId: string;
    name: string;
  } | null;
  paymentMethodType?: ExternalSupplierPaymentType | null;
  paymentDestination?: ExternalPayeePaymentDestination | null;
  invitation?: ExternalPayeeInvitationSummary | null;
}

export interface ExternalSupplierInvitationDetails {
  enabled: boolean;
  status: ExternalSupplierInvitationStatus;
  invitationId?: string;
  expiresAt?: string | null;
  maskedIdentifier?: string | null;
  destinationStatus?: ExternalSupplierDestinationStatus | null;
}

export interface ExternalSupplierBankReview {
  destinationId: string;
  supplierName: string;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
}

export type ManualConfirmationMethod =
  | "supplier_call"
  | "bank_document"
  | "other";

export interface CreateExternalPayeeInput {
  vendorId?: string;
  createDistinctVendor?: boolean;
  sendInvitation?: boolean;
  legalEntityId: string;
  name: string;
  preferredContactName?: string;
  contactEmail: string;
  category?: string;
  paymentType: ExternalSupplierPaymentType;
  taxId?: string;
  // Manual-only fields (stripped automatically when paymentType === "link")
  address?: string;
  accountNumber?: string;
  accountName?: string;
  bankName?: string;
  rcNumber?: string;
}

export interface CreateExternalPayeeResult {
  vendorId?: string | null;
  externalPayeeId: string;
  legalEntityId: string;
  name: string;
  preferredContactName?: string | null;
  contactEmail: string;
  category?: string;
  paymentMethodType: ExternalSupplierPaymentType;
  paymentDestinationId: string | null;
  invitationSent: boolean;
  invitationStatus?: "not_requested" | "sent" | "delivery_failed";
  invitationId?: string | null;
  notificationQueued: boolean;
  relationshipSource?: string;
  status?: ExternalSupplierStatus;
}

export interface ExternalPayeeDraftData {
  vendorId?: string | null;
  createDistinctVendor?: boolean;
  name?: string;
  preferredContactName?: string;
  contactEmail?: string;
  category?: string;
  paymentType?: ExternalSupplierPaymentType;
  taxId?: string;
  address?: string;
  accountName?: string;
  bankName?: string;
  rcNumber?: string;
}

export interface ExternalPayeeDraft {
  draftId: string;
  legalEntityId: string;
  status: ExternalSupplierDraftStatus;
  data: ExternalPayeeDraftData;
  maskedAccountNumber: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveExternalPayeeDraftInput extends ExternalPayeeDraftData {
  legalEntityId: string;
  accountNumber?: string;
}

function normalizePayeeRecord(raw: ExternalPayeeOption): ExternalPayeeOption {
  const status = normalizeExternalSupplierStatus(raw.status);
  const relationshipStatus = raw.relationshipStatus
    ? normalizeExternalSupplierStatus(raw.relationshipStatus)
    : status;
  const invitation = raw.invitation
    ? {
        ...raw.invitation,
        status: normalizeInvitationStatus(raw.invitation.status),
      }
    : (raw.invitation ?? null);

  return {
    ...raw,
    status,
    relationshipStatus,
    invitation,
    canSubmitBill: isExternalSupplierReady({
      status,
      canSubmitBill: raw.canSubmitBill,
    }),
    paymentDetailsRequestsEnabled: raw.paymentDetailsRequestsEnabled ?? true,
  };
}

function normalizeInvitationDetails(
  raw: Record<string, unknown>,
): ExternalSupplierInvitationDetails {
  const rawStatus = typeof raw.status === "string" ? raw.status : "not_requested";
  const status = normalizeInvitationStatus(rawStatus);
  let destinationStatus =
    typeof raw.destinationStatus === "string"
      ? (raw.destinationStatus as ExternalSupplierDestinationStatus)
      : null;

  // Backward compatibility if an older backend returns legacy invitation status strings
  if (!destinationStatus) {
    if (rawStatus === "submitted") destinationStatus = "pending";
    if (rawStatus === "manually_confirmed") destinationStatus = "active";
  }

  return {
    enabled: raw.enabled !== false,
    status,
    invitationId:
      typeof raw.invitationId === "string" ? raw.invitationId : undefined,
    expiresAt: typeof raw.expiresAt === "string" ? raw.expiresAt : null,
    maskedIdentifier:
      typeof raw.maskedIdentifier === "string" ? raw.maskedIdentifier : null,
    destinationStatus,
  };
}

function buildCreatePayload(input: CreateExternalPayeeInput) {
  const base: Record<string, string | boolean | undefined> = {
    vendorId: input.vendorId,
    createDistinctVendor: input.createDistinctVendor,
    sendInvitation: input.sendInvitation,
    name: input.name.trim(),
    preferredContactName: input.preferredContactName?.trim() || undefined,
    contactEmail: input.contactEmail.trim(),
    category: input.category?.trim() || undefined,
    paymentType: input.paymentType,
    taxId: input.taxId?.trim() || undefined,
  };

  // Section 8: never send manual-only fields when paymentType is "link"
  if (input.paymentType === "manual") {
    base.address = input.address?.trim() || undefined;
    base.accountNumber = input.accountNumber?.replace(/\D/g, "") || undefined;
    base.accountName = input.accountName?.trim() || undefined;
    base.bankName = input.bankName?.trim() || undefined;
    base.rcNumber = input.rcNumber?.trim() || undefined;
  }

  return base;
}

export function buildDraftPayload(input: SaveExternalPayeeDraftInput) {
  const payload: Record<string, string | boolean | null | undefined> = {};
  if (input.vendorId !== undefined) payload.vendorId = input.vendorId?.trim() || null;
  if (input.createDistinctVendor !== undefined) payload.createDistinctVendor = input.createDistinctVendor;
  if (input.name !== undefined) payload.name = input.name.trim() || undefined;
  if (input.preferredContactName !== undefined) {
    payload.preferredContactName =
      input.preferredContactName.trim() || undefined;
  }
  if (input.contactEmail !== undefined) {
    payload.contactEmail = input.contactEmail.trim() || undefined;
  }
  if (input.category !== undefined) {
    payload.category = input.category.trim() || undefined;
  }
  if (input.paymentType !== undefined) {
    payload.paymentType = input.paymentType;
  }
  if (input.taxId !== undefined) {
    payload.taxId = input.taxId.trim() || undefined;
  }

  if (input.paymentType !== "link") {
    if (input.address !== undefined) {
      payload.address = input.address.trim() || undefined;
    }
    if (input.accountNumber !== undefined) {
      const digits = input.accountNumber.replace(/\D/g, "");
      if (digits) payload.accountNumber = digits;
    }
    if (input.accountName !== undefined) {
      payload.accountName = input.accountName.trim() || undefined;
    }
    if (input.bankName !== undefined) {
      payload.bankName = input.bankName.trim() || undefined;
    }
    if (input.rcNumber !== undefined) {
      payload.rcNumber = input.rcNumber.trim() || undefined;
    }
  }

  return payload;
}

export function toExternalPayeeOptionFromCreate(
  created: CreateExternalPayeeResult,
  category = "External Services",
): ExternalPayeeOption {
  const status: ExternalSupplierStatus =
    created.status ??
    (created.paymentMethodType === "manual" ? "active" : "pending");
  return {
    vendorId: created.vendorId ?? null,
    externalPayeeId: created.externalPayeeId,
    name: created.name,
    preferredContactName: created.preferredContactName ?? null,
    contactEmail: created.contactEmail,
    category: created.category || category,
    status,
    payeeStatus: "active",
    relationshipStatus: status,
    paymentMethodType: created.paymentMethodType,
    paymentDestination: null,
    invitation: null,
    canSubmitBill: status === "active",
    paymentDetailsRequestsEnabled: true,
  };
}

export interface UseExternalPayeesOptions {
  page?: number;
  limit?: number;
  status?: ExternalSupplierStatus;
  invitationStatus?: ExternalSupplierInvitationStatus;
  includeInvitation?: boolean;
}

export function useExternalPayees(
  legalEntityId: string,
  search: string,
  enabled: boolean,
  options?: UseExternalPayeesOptions,
) {
  const axios = useAxios();
  const page = options?.page ?? 1;
  const limit = options?.limit ?? 20;
  const status = options?.status;
  const invitationStatus = options?.invitationStatus;
  const includeInvitation =
    options?.includeInvitation ?? Boolean(invitationStatus);

  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "external-payees",
      legalEntityId,
      search,
      page,
      limit,
      status ?? "",
      invitationStatus ?? "",
      includeInvitation,
    ]),
    queryFn: async ({ signal }) => {
      const result = unwrap<PaginatedResult<ExternalPayeeOption>>(
        (
          await axios.get("/bill-pay/external-payees", {
            headers: { "X-Villeto-Legal-Entity": legalEntityId },
            params: {
              legalEntityId,
              search: search || undefined,
              status: status || undefined,
              invitationStatus: invitationStatus || undefined,
              includeInvitation: includeInvitation ? "true" : undefined,
              page,
              limit,
            },
            signal,
          })
        ).data,
      );
      return {
        data: (result?.data ?? []).map(normalizePayeeRecord),
        meta: result?.meta ?? {
          totalCount: 0,
          totalPages: 0,
          currentPage: page,
          limit,
        },
      };
    },
    placeholderData: keepPreviousData,
    enabled: enabled && Boolean(legalEntityId) && legalEntityId !== "all",
  });
}

export function useExternalPayeeInvitations(
  legalEntityId: string,
  enabled: boolean,
  options?: {
    page?: number;
    limit?: number;
    status?: Exclude<ExternalSupplierInvitationStatus, "not_requested">;
  },
) {
  const axios = useAxios();
  const page = options?.page ?? 1;
  const limit = options?.limit ?? 20;
  const status = options?.status;

  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "external-payees",
      "invitations",
      legalEntityId,
      page,
      limit,
      status ?? "",
    ]),
    queryFn: async ({ signal }) => {
      const result = unwrap<PaginatedResult<ExternalPayeeInvitationSummary>>(
        (
          await axios.get("/bill-pay/external-payees/invitations", {
            headers: { "X-Villeto-Legal-Entity": legalEntityId },
            params: {
              legalEntityId,
              status: status || undefined,
              page,
              limit,
            },
            signal,
          })
        ).data,
      );
      return {
        data: (result?.data ?? []).map((inv) => ({
          ...inv,
          status: normalizeInvitationStatus(inv.status),
        })),
        meta: result?.meta ?? {
          totalCount: 0,
          totalPages: 0,
          currentPage: page,
          limit,
        },
      };
    },
    enabled: enabled && Boolean(legalEntityId) && legalEntityId !== "all",
  });
}

export function useCreateExternalPayee() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: CreateExternalPayeeInput & { skipRefetch?: boolean },
    ) =>
      unwrap<CreateExternalPayeeResult>(
        (
          await axios.post(
            "/bill-pay/external-payees",
            buildCreatePayload(input),
            {
              headers: { "X-Villeto-Legal-Entity": input.legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: workspaceQueryKey(["bill-pay", "external-payees"]),
          refetchType: variables.skipRefetch ? "none" : "active",
        }),
        invalidateVendorManagement(client),
      ]);
    },
  });
}

export function externalSupplierInvitationQueryKey(
  legalEntityId: string,
  externalPayeeId: string,
) {
  return workspaceQueryKey([
    "bill-pay",
    "external-supplier-details",
    legalEntityId,
    externalPayeeId,
  ]);
}

export function useExternalSupplierInvitation(
  legalEntityId: string,
  externalPayeeId: string,
  enabled = true,
) {
  const axios = useAxios();

  return useQuery<ExternalSupplierInvitationDetails>({
    queryKey: externalSupplierInvitationQueryKey(
      legalEntityId,
      externalPayeeId,
    ),
    enabled:
      enabled &&
      Boolean(legalEntityId) &&
      legalEntityId !== "all" &&
      Boolean(externalPayeeId),
    refetchOnWindowFocus: "always",
    refetchInterval: (query) =>
      query.state.data?.status === "sent" ? 15_000 : false,
    queryFn: async ({ signal }) => {
      const raw = unwrap<Record<string, unknown>>(
        (
          await axios.get(
            `/bill-pay/external-payees/${externalPayeeId}/details-invitations`,
            {
              headers: { "X-Villeto-Legal-Entity": legalEntityId },
              params: { legalEntityId },
              signal,
              _skipErrorToast: true,
            },
          )
        ).data,
      );
      return normalizeInvitationDetails(raw ?? {});
    },
  });
}

export function useSendExternalSupplierInvitation() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      legalEntityId,
      externalPayeeId,
    }: {
      legalEntityId: string;
      externalPayeeId: string;
    }) =>
      unwrap<{ invitationId?: string; status: "sent"; expiresAt?: string }>(
        (
          await axios.post(
            `/bill-pay/external-payees/${externalPayeeId}/details-invitations`,
            { legalEntityId },
            {
              headers: { "X-Villeto-Legal-Entity": legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSettled: (_data, _error, variables) => {
      void client.invalidateQueries({
        queryKey: externalSupplierInvitationQueryKey(
          variables.legalEntityId,
          variables.externalPayeeId,
        ),
      });
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees"]),
      });
    },
  });
}

export function useResendExternalSupplierInvitation() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      legalEntityId,
      externalPayeeId,
    }: {
      legalEntityId: string;
      externalPayeeId: string;
    }) =>
      unwrap<{ invitationId?: string; status: "sent"; expiresAt?: string }>(
        (
          await axios.post(
            `/bill-pay/external-payees/${externalPayeeId}/details-invitations/resend`,
            { legalEntityId },
            {
              headers: { "X-Villeto-Legal-Entity": legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSettled: (_data, _error, variables) => {
      void client.invalidateQueries({
        queryKey: externalSupplierInvitationQueryKey(
          variables.legalEntityId,
          variables.externalPayeeId,
        ),
      });
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees"]),
      });
    },
  });
}

export function useReviewExternalSupplierBankDetails() {
  const axios = useAxios();

  return useMutation({
    mutationFn: async ({
      legalEntityId,
      externalPayeeId,
    }: {
      legalEntityId: string;
      externalPayeeId: string;
    }) =>
      unwrap<ExternalSupplierBankReview>(
        (
          await axios.post(
            `/bill-pay/external-payees/${externalPayeeId}/bank-details/review`,
            { legalEntityId },
            {
              headers: {
                "X-Villeto-Legal-Entity": legalEntityId,
                "Cache-Control": "no-store",
              },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
  });
}

export function useConfirmExternalSupplierDetails() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      legalEntityId,
      externalPayeeId,
      destinationId,
      confirmationMethod,
      note,
    }: {
      legalEntityId: string;
      externalPayeeId: string;
      destinationId: string;
      confirmationMethod: ManualConfirmationMethod;
      note?: string;
    }) =>
      unwrap<{ status: "manually_confirmed" }>(
        (
          await axios.post(
            `/bill-pay/external-payees/${externalPayeeId}/manual-confirmation`,
            {
              legalEntityId,
              destinationId,
              confirmationMethod,
              note: note?.trim() || undefined,
            },
            {
              headers: { "X-Villeto-Legal-Entity": legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSuccess: (_data, variables) => {
      void client.invalidateQueries({
        queryKey: externalSupplierInvitationQueryKey(
          variables.legalEntityId,
          variables.externalPayeeId,
        ),
      });
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees"]),
      });
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "invoices"]),
      });
    },
  });
}

/* ─── Drafts ─────────────────────────────────────────────────────────────── */

export function useExternalPayeeDrafts(
  legalEntityId: string,
  search: string,
  enabled: boolean,
  options?: { page?: number; limit?: number },
) {
  const axios = useAxios();
  const page = options?.page ?? 1;
  const limit = options?.limit ?? 20;

  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "external-payees",
      "drafts",
      legalEntityId,
      search,
      page,
      limit,
    ]),
    queryFn: async ({ signal }) => {
      const result = unwrap<PaginatedResult<ExternalPayeeDraft>>(
        (
          await axios.get("/bill-pay/external-payees/drafts", {
            headers: { "X-Villeto-Legal-Entity": legalEntityId },
            params: {
              legalEntityId,
              search: search || undefined,
              page,
              limit,
            },
            signal,
          })
        ).data,
      );
      return {
        data: result?.data ?? [],
        meta: result?.meta ?? {
          totalCount: 0,
          totalPages: 0,
          currentPage: page,
          limit,
        },
      };
    },
    enabled: enabled && Boolean(legalEntityId) && legalEntityId !== "all",
  });
}

export function useExternalPayeeDraft(
  legalEntityId: string,
  draftId: string,
  enabled: boolean,
) {
  const axios = useAxios();

  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "external-payees",
      "draft",
      legalEntityId,
      draftId,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<ExternalPayeeDraft>(
        (
          await axios.get(`/bill-pay/external-payees/drafts/${draftId}`, {
            headers: { "X-Villeto-Legal-Entity": legalEntityId },
            params: { legalEntityId },
            signal,
            _skipErrorToast: true,
          })
        ).data,
      ),
    enabled:
      enabled &&
      Boolean(legalEntityId) &&
      legalEntityId !== "all" &&
      Boolean(draftId),
  });
}

export function useCreateExternalPayeeDraft() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (input: SaveExternalPayeeDraftInput) =>
      unwrap<ExternalPayeeDraft>(
        (
          await axios.post(
            "/bill-pay/external-payees/drafts",
            buildDraftPayload(input),
            {
              headers: { "X-Villeto-Legal-Entity": input.legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees", "drafts"]),
      });
    },
  });
}

export function useUpdateExternalPayeeDraft() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      draftId,
      skipInvalidate: _skipInvalidate,
      ...input
    }: SaveExternalPayeeDraftInput & {
      draftId: string;
      skipInvalidate?: boolean;
    }) =>
      unwrap<ExternalPayeeDraft>(
        (
          await axios.patch(
            `/bill-pay/external-payees/drafts/${draftId}`,
            buildDraftPayload(input),
            {
              headers: { "X-Villeto-Legal-Entity": input.legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSuccess: async (saved, variables) => {
      const draftKey = workspaceQueryKey([
        "bill-pay", "external-payees", "draft", variables.legalEntityId, variables.draftId,
      ]);
      await client.cancelQueries({ queryKey: draftKey, exact: true });
      client.setQueryData(draftKey, saved);
      if (variables.skipInvalidate) return;
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees", "drafts"]),
      });
      void client.invalidateQueries({
        queryKey: workspaceQueryKey([
          "bill-pay",
          "external-payees",
          "draft",
          variables.legalEntityId,
          variables.draftId,
        ]),
        refetchType: "none",
      });
    },
  });
}

export function useSubmitExternalPayeeDraft() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      legalEntityId,
      draftId,
    }: {
      legalEntityId: string;
      draftId: string;
      skipRefetch?: boolean;
    }) =>
      unwrap<CreateExternalPayeeResult>(
        (
          await axios.post(
            `/bill-pay/external-payees/drafts/${draftId}/submit`,
            {},
            {
              headers: { "X-Villeto-Legal-Entity": legalEntityId },
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
    onSuccess: (_data, variables) => {
      void invalidateVendorManagement(client);
      client.removeQueries({
        queryKey: workspaceQueryKey([
          "bill-pay",
          "external-payees",
          "draft",
          variables.legalEntityId,
          variables.draftId,
        ]),
      });
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees"]),
        refetchType: variables.skipRefetch ? "none" : "active",
      });
    },
  });
}
