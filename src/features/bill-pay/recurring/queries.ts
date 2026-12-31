import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import {
  unwrap,
  invalidateInvoiceLists,
} from "@/features/bill-pay/shared/query-utils";
import type { PaginatedResult } from "@/features/bill-pay/shared/types";
import type {
  RecurringInput,
  RecurringProfile,
} from "@/queries/bill-pay/recurring";
import type {
  AmendmentDetail,
  AmendmentSummary,
  EvidenceInput,
  PurchaseOrderChoice,
  ReviewDetail,
  ReviewStatus,
  ReviewSummary,
} from "./types";
export function useInvalidateRecurringMatching() {
  const client = useQueryClient();
  return async () => {
    invalidateInvoiceLists(client);
    await Promise.all([
      client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "recurring"]),
      }),
      client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "recurring-reviews"]),
      }),
    ]);
  };
}
export function useRecurringReviews(
  legalEntityId: string,
  status: ReviewStatus,
  page: number,
  limit = 20,
) {
  const api = useAxios();
  const safeLimit = Math.min(100, Math.max(1, limit));
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "recurring-reviews",
      "list",
      legalEntityId,
      status,
      page,
      safeLimit,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<ReviewSummary>>(
        (
          await api.get("/bill-pay/recurring-invoice-reviews", {
            params: { legalEntityId, status, page, limit: safeLimit },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(legalEntityId && legalEntityId !== "all"),
    retry: false,
    staleTime: 30000,
    placeholderData: (previousData) => previousData,
  });
}
export function useRecurringReview(invoiceId: string, enabled = true) {
  const api = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "recurring-reviews",
      "detail",
      invoiceId,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<ReviewDetail>(
        (
          await api.get(`/bill-pay/recurring-invoice-reviews/${invoiceId}`, {
            signal,
          })
        ).data,
      ),
    enabled: Boolean(invoiceId && enabled),
    retry: false,
    staleTime: 15000,
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ? 5000 : false,
    refetchIntervalInBackground: false,
  });
}
export function useVerifyRecurringEvidence() {
  const api = useAxios(),
    invalidate = useInvalidateRecurringMatching();
  return useMutation({
    mutationFn: async ({
      invoiceId,
      ...input
    }: EvidenceInput & { invoiceId: string }) =>
      (
        await api.post(
          `/bill-pay/invoices/${invoiceId}/recurring-evidence`,
          input,
        )
      ).data,
    onSuccess: invalidate,
  });
}
export function useResolveRecurringReview() {
  const api = useAxios(),
    invalidate = useInvalidateRecurringMatching();
  return useMutation({
    mutationFn: async ({
      invoiceId,
      ...input
    }: {
      invoiceId: string;
      action: "recheck" | "dismiss";
      expectedVersion: number;
      reason: string;
    }) =>
      unwrap<ReviewDetail>(
        (
          await api.post(
            `/bill-pay/recurring-invoice-reviews/${invoiceId}/resolutions`,
            input,
          )
        ).data,
      ),
    onSuccess: invalidate,
  });
}
export function useRecurringAgreementDecision() {
  const api = useAxios(),
    invalidate = useInvalidateRecurringMatching();
  return useMutation({
    mutationFn: async ({
      id,
      action,
      ...input
    }: {
      id: string;
      action: "submit" | "approval-decisions";
      expectedVersion: number;
      decision?: "approve" | "reject";
      reason?: string;
    }) =>
      unwrap<RecurringProfile>(
        (await api.post(`/bill-pay/recurring-bills/${id}/${action}`, input))
          .data,
      ),
    onSuccess: invalidate,
  });
}
export function useRecurringAmendments(id: string, enabled: boolean) {
  const api = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey(["bill-pay", "recurring", "amendments", id]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<AmendmentSummary>>(
        (
          await api.get(`/bill-pay/recurring-bills/${id}/amendments`, {
            params: { page: 1, limit: 20 },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(id && enabled),
    retry: false,
  });
}
export function useRecurringAmendment(id: string, amendmentId: string) {
  const api = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "recurring",
      "amendment",
      id,
      amendmentId,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<AmendmentDetail>(
        (
          await api.get(
            `/bill-pay/recurring-bills/${id}/amendments/${amendmentId}`,
            { signal },
          )
        ).data,
      ),
    enabled: Boolean(id && amendmentId),
    retry: false,
  });
}
export function useCreateRecurringAmendment() {
  const api = useAxios(),
    invalidate = useInvalidateRecurringMatching();
  return useMutation({
    mutationFn: async ({
      id,
      ...input
    }: Partial<RecurringInput> & {
      id: string;
      expectedVersion: number;
      reason: string;
      firstBillingDate: string;
    }) =>
      unwrap<AmendmentDetail>(
        (await api.post(`/bill-pay/recurring-bills/${id}/amendments`, input))
          .data,
      ),
    onSuccess: invalidate,
  });
}
export function useRecurringAmendmentDecision() {
  const api = useAxios(),
    invalidate = useInvalidateRecurringMatching();
  return useMutation({
    mutationFn: async ({
      id,
      amendmentId,
      action,
      ...input
    }: {
      id: string;
      amendmentId: string;
      action: "approval-decisions" | "withdraw";
      expectedVersion: number;
      decision?: "approve" | "reject";
      reason?: string;
    }) =>
      unwrap<AmendmentDetail>(
        (
          await api.post(
            `/bill-pay/recurring-bills/${id}/amendments/${amendmentId}/${action}`,
            input,
          )
        ).data,
      ),
    onSuccess: invalidate,
  });
}
export function useRecurringPurchaseOrders(
  legalEntityId: string,
  vendorId: string,
  search: string,
  page: number,
  enabled = true,
) {
  const api = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "recurring",
      "po-choices",
      legalEntityId,
      vendorId,
      search,
      page,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<PurchaseOrderChoice>>(
        (
          await api.get("/bill-pay/recurring-purchase-orders", {
            params: { legalEntityId, vendorId, search, page, limit: 20 },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(
      enabled && legalEntityId && legalEntityId !== "all" && vendorId,
    ),
    retry: false,
    staleTime: 30000,
  });
}
