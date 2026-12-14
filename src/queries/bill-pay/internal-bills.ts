import { useQuery } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { unwrap } from "@/features/bill-pay/shared/query-utils";
import type { PaginatedResult } from "@/features/bill-pay/shared/types";

export type InternalBillStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "voided";

export interface InternalBillSummary {
  internalBillId: string;
  legalEntityId: string;
  recurringBillId: string;
  recurringBillOccurrenceId: string;
  purchaseOrderId: string | null;
  vendorId: string;
  description: string;
  amount: string;
  currency: string;
  dueDate: string;
  status: InternalBillStatus;
  version: number;
}

export interface InternalBillDetail extends InternalBillSummary {
  agreementVersionId: string;
  agreementVersionNumber: number;
  periodStart: string;
  periodEnd: string;
  expectedDate: string;
  billingReference: string | null;
  submittedAt: string | null;
  submittedById: string | null;
  approvedAt: string | null;
  approvedById: string | null;
  rejectedAt: string | null;
  rejectedById: string | null;
  rejectionReason: string | null;
}

export function useInternalBills(params: {
  legalEntityId: string;
  status: InternalBillStatus;
  page: number;
  limit: number;
}) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey(["bill-pay", "internal-bills", params]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<InternalBillSummary>>(
        (await axios.get("/bill-pay/internal-bills", { params, signal })).data,
      ),
    enabled: Boolean(params.legalEntityId && params.legalEntityId !== "all"),
  });
}

export function useInternalBill(id: string) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey(["bill-pay", "internal-bill", id]),
    queryFn: async ({ signal }) =>
      unwrap<InternalBillDetail>(
        (await axios.get(`/bill-pay/internal-bills/${id}`, { signal })).data,
      ),
    enabled: Boolean(id),
  });
}
