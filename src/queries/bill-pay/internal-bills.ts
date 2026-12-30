import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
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
  billNumber?: string | null;
  legalEntityId: string;
  recurringBillId: string;
  recurringBillOccurrenceId: string;
  scheduleName?: string | null;
  purchaseOrderId: string | null;
  poNumber?: string | null;
  poRemainingAmount?: string | null;
  vendorId: string;
  vendorName?: string | null;
  description: string;
  amount: string;
  currency: string;
  dueDate: string;
  status: InternalBillStatus;
  version: number;
}

export interface InternalBillDetail extends InternalBillSummary {
  accountingCoding: InternalBillCodingLine[] | null;
  codingSetAt: string | null;
  codingSetById: string | null;
  serviceReceiptId: string | null;
  serviceReceiptLinkedAt: string | null;
  serviceReceiptLinkedById: string | null;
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
  approvalJournalEntryId: string | null;
  reversalJournalEntryId: string | null;
  financialObligationId: string | null;
  obligationStatus: string | null;
  outstandingAmount: string | null;
  paymentRequests: {
    paymentRequestId: string;
    status: string;
    amount: string;
    paymentId: string | null;
    paymentStatus: string | null;
  }[];
  rejectedAt: string | null;
  rejectedById: string | null;
  rejectionReason: string | null;
  voidedAt: string | null;
  voidedById: string | null;
  voidReason: string | null;
}

export interface InternalBillCodingLine {
  ledgerAccountId: string;
  amount: string;
  description: string;
}

export interface InternalBillCodingAccount {
  ledgerAccountId: string;
  code: string;
  name: string;
  accountType: string;
  purpose: string;
}

export interface AvailableServiceReceipt {
  deliveryReceiptId: string;
  receiptNumber: string;
  receivedAt: string;
}

export interface InternalBillPaymentOption {
  fundingAccountId?: string;
  vendorBeneficiaryId?: string;
  vendorSiteId?: string;
  name: string;
  maskedIdentifier?: string;
  code?: string;
  currency?: string;
}

export function useInternalBillPaymentOptions(
  id: string,
  kind: "funding" | "beneficiary" | "site",
  page: number,
  enabled: boolean,
) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "internal-bill-payment-options",
      id,
      kind,
      page,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<InternalBillPaymentOption>>(
        (
          await axios.get(`/bill-pay/internal-bills/${id}/payment-options`, {
            params: { kind, page, limit: 20 },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(id && enabled),
  });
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
    placeholderData: keepPreviousData,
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

export function useAvailableServiceReceipts(
  id: string,
  page: number,
  enabled: boolean,
) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "internal-bill-receipts",
      id,
      page,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<AvailableServiceReceipt>>(
        (
          await axios.get(`/bill-pay/internal-bills/${id}/service-receipts`, {
            params: { page, limit: 20 },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(id && enabled),
  });
}

export function useAttachInternalBillReceipt() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      serviceReceiptId: string;
      expectedVersion: number;
    }) =>
      unwrap<InternalBillDetail>(
        (
          await axios.put(
            `/bill-pay/internal-bills/${input.id}/service-receipt`,
            {
              serviceReceiptId: input.serviceReceiptId,
              expectedVersion: input.expectedVersion,
            },
          )
        ).data,
      ),
    onSuccess: async (bill) => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: workspaceQueryKey([
            "bill-pay",
            "internal-bill",
            bill.internalBillId,
          ]),
        }),
        client.invalidateQueries({
          queryKey: workspaceQueryKey([
            "bill-pay",
            "internal-bill-receipts",
            bill.internalBillId,
          ]),
        }),
      ]);
    },
  });
}

export function useInternalBillCodingAccounts(
  id: string,
  search: string,
  page: number,
) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "internal-bill-coding-accounts",
      id,
      search,
      page,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<InternalBillCodingAccount>>(
        (
          await axios.get(`/bill-pay/internal-bills/${id}/coding-accounts`, {
            params: { search: search || undefined, page, limit: 20 },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(id),
  });
}

export function useSaveInternalBillCoding() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      lines: InternalBillCodingLine[];
      expectedVersion: number;
    }) =>
      unwrap<InternalBillDetail>(
        (
          await axios.put(
            `/bill-pay/internal-bills/${input.id}/accounting-coding`,
            {
              lines: input.lines,
              expectedVersion: input.expectedVersion,
            },
          )
        ).data,
      ),
    onSuccess: async (bill) => {
      await client.invalidateQueries({
        queryKey: workspaceQueryKey([
          "bill-pay",
          "internal-bill",
          bill.internalBillId,
        ]),
      });
    },
  });
}

export function useInternalBillDecision() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      action: "submit" | "reject" | "void" | "approve" | "reverse-approval";
      expectedVersion: number;
      reason?: string;
    }) =>
      unwrap<InternalBillDetail>(
        (
          await axios.post(
            `/bill-pay/internal-bills/${input.id}/${input.action}`,
            {
              expectedVersion: input.expectedVersion,
              ...(input.reason ? { reason: input.reason } : {}),
            },
          )
        ).data,
      ),
    onSuccess: async (bill) => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: workspaceQueryKey([
            "bill-pay",
            "internal-bill",
            bill.internalBillId,
          ]),
        }),
        client.invalidateQueries({
          queryKey: workspaceQueryKey(["bill-pay", "internal-bills"]),
        }),
      ]);
    },
  });
}
