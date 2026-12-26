import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { invalidateVendorManagement } from "@/queries/vendors/cache";
import { useAxios } from "@/hooks/useAxios";
import type { ExternalPayeeBillSummary } from "@/queries/bill-pay/invoices";
import type { PaginatedResult } from "../shared/types";
import { unwrap } from "../shared/query-utils";

export interface ExternalPayeeOption extends ExternalPayeeBillSummary {
  vendorId?: string | null;
  contactEmail: string;
  category: string;
}

export type ExternalSupplierInvitationStatus =
  | { enabled: boolean; status: "not_requested" }
  | { enabled: boolean; status: "sent" | "expired"; expiresAt: string }
  | {
      enabled: boolean;
      status: "submitted" | "manually_confirmed";
      maskedIdentifier: string | null;
    };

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

export function useExternalPayees(
  legalEntityId: string,
  search: string,
  enabled: boolean,
  options?: { page?: number; limit?: number },
) {
  const axios = useAxios();
  const page = options?.page;
  const limit = options?.limit ?? 25;

  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "external-payees",
      legalEntityId,
      search,
      page ?? 1,
      limit,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<ExternalPayeeOption>>(
        (
          await axios.get("/bill-pay/external-payees", {
            headers: { "X-Villeto-Legal-Entity": legalEntityId },
            params: {
              legalEntityId,
              search: search || undefined,
              ...(page !== undefined ? { page } : {}),
              limit,
            },
            signal,
          })
        ).data,
      ),
    enabled: enabled && Boolean(legalEntityId) && legalEntityId !== "all",
  });
}

export function useCreateExternalPayee() {
  const axios = useAxios();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      legalEntityId: string;
      name: string;
      contactEmail: string;
      category: string;
      taxId?: string;
      vendorId?: string;
      createDistinctVendor?: boolean;
      sendInvitation?: boolean;
    }) =>
      unwrap<ExternalPayeeOption>(
        (await axios.post("/bill-pay/external-payees", input)).data,
      ),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: workspaceQueryKey(["bill-pay", "external-payees"]) }),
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

  return useQuery<ExternalSupplierInvitationStatus>({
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
    queryFn: async ({ signal }) =>
      unwrap<ExternalSupplierInvitationStatus>(
        (
          await axios.get(
            `/bill-pay/external-payees/${externalPayeeId}/details-invitations`,
            {
              params: { legalEntityId },
              signal,
              _skipErrorToast: true,
            },
          )
        ).data,
      ),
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
      unwrap<{ status: "sent"; expiresAt?: string }>(
        (
          await axios.post(
            `/bill-pay/external-payees/${externalPayeeId}/details-invitations`,
            { legalEntityId },
            { _skipErrorToast: true },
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
            { _skipErrorToast: true },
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
            { _skipErrorToast: true },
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
