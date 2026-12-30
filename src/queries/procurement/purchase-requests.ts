import {
  workspaceQueryKey,
  useEntityWorkspaceStore,
} from "@/features/entity-workspace/store";
import {
  keepPreviousData,
  useQuery,
  useMutation,
  useQueryClient,
  UseQueryOptions,
  UseQueryResult,
  UseMutationResult,
} from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { PROCUREMENT_KEYS } from "@/lib/constants/apis";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import { STALE_TIMES } from "@/lib/constants/stale-times";

// ── Types ──────────────────────────────────────────────────────────────────

export type PRStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected"
  | "partially_converted"
  | "converted_to_po"
  | "cancelled";
export type PRPriority = "low" | "medium" | "urgent";
export type AccountingResolutionStatus = "unresolved" | "resolved";

export interface PurchaseRequestLineItem {
  purchaseRequestLineItemId: string;
  name: string;
  description?: string;
  quantity: number;
  unitPrice?: number;
  subtotal: number;
  taxAmount: number;
  lineTotal: number;
  sku?: string;
  unitOfMeasure?: string;
  categoryId?: string;
  categoryName?: string;
  departmentId?: string;
  accountingAccountRef?: string;
  accountingItemRef?: string;
  accountingClassRef?: string;
  accountingLocationRef?: string;
  accountingProjectRef?: string;
  accountingTaxCodeRef?: string;
  accountingResolutionStatus: AccountingResolutionStatus;
  resolvedVendorId?: string;
  conversionStatus?: "open" | "converted";
  convertedQuantity?: number;
  policyViolations?:
    | { type: string; message: string; ruleType?: string }[]
    | null;
}

export type ApprovalStatus =
  | "pending_approval"
  | "approved"
  | "rejected"
  | "not_required";

export interface TimelineEvent {
  action: string;
  performedBy: {
    firstName?: string;
    lastName?: string;
    roleName?: string | null;
  } | null;
  timestamp: string;
  notes?: string | null;
}

export interface PurchaseRequest {
  purchaseRequestId: string;
  requestNumber: string;
  title: string;
  description?: string;
  priority: PRPriority;
  status: PRStatus;
  /** Approval workflow state — use this (together with status) for display labels */
  approvalStatus?: ApprovalStatus | null;
  neededByDate: string;
  currency: string;
  legalEntity: {
    legalEntityId: string;
    code: string;
    legalName: string;
    baseCurrency: string;
    status: "active" | "inactive";
    readinessStatus: string;
  };
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  accountingResolutionStatus: AccountingResolutionStatus;
  departmentId: string;
  departmentName?: string;
  /** Flat name of the requester as returned by the API — prefer over nested user objects */
  requesterName?: string;
  requesterId?: string;
  creator?: { firstName?: string; lastName?: string; [key: string]: unknown };
  employee?: { firstName?: string; lastName?: string; [key: string]: unknown };
  lineItems: PurchaseRequestLineItem[];
  createdAt?: string;
  updatedAt?: string;
  submittedAt?: string;
  approvedAt?: string;
  rejectedAt?: string;
  rejectionReason?: string | null;
  /** Whether the currently logged-in user has a pending action on this request */
  currentUserActionRequired?: boolean;
  availableActions?: string[];
  timeline?: TimelineEvent[];
  purchaseOrders?: import("@/lib/types/purchase-request-helpers").PurchaseOrderRecord[];
}

export interface PurchaseRequestMeta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

interface ApiResponse<T> {
  message: string;
  status: number;
  data: T;
  meta?: PurchaseRequestMeta;
}

// ── Create Purchase Request Header ────────────────────────────────────────

export interface CreatePurchaseRequestPayload {
  legalEntityId?: string;
  title: string;
  description?: string;
  priority: PRPriority;
  neededByDate: string;
  currency?: string;
  departmentId: string;
}

export const useCreatePurchaseRequest = (): UseMutationResult<
  ApiResponse<PurchaseRequest>,
  Error,
  CreatePurchaseRequestPayload
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.post(
        PROCUREMENT_KEYS.PURCHASE_REQUESTS,
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── List Purchase Requests ────────────────────────────────────────────────

export interface GetPurchaseRequestsParams {
  view?: "summary" | "count";
  status?: string;
  priority?: string;
  search?: string;
  scope?: "own" | "team" | "department" | "company";
  /** Only return PRs currently in THIS user's approval queue */
  requiresMyApproval?: boolean;
  /** Only return PRs that are approved and awaiting conversion to PO by this user */
  requiresMyConversion?: boolean;
  page?: number;
  limit?: number;
}

export const useGetPurchaseRequests = <TData = ApiResponse<PurchaseRequest[]>>(
  params: GetPurchaseRequestsParams = {},
  options?: Omit<
    UseQueryOptions<ApiResponse<PurchaseRequest[]>, Error, TData>,
    "queryKey" | "queryFn"
  >,
): UseQueryResult<TData, Error> => {
  const axiosInstance = useAxios();
  return useQuery<ApiResponse<PurchaseRequest[]>, Error, TData>({
    queryKey: workspaceQueryKey([
      ...QUERY_KEYS.procurement.purchaseRequests,
      { ...params, view: params.view ?? "summary" },
    ]),
    queryFn: async () => {
      const query = new URLSearchParams();
      query.set("view", params.view ?? "summary");
      if (params.scope) query.set("scope", params.scope);
      if (params.status) query.set("status", params.status);
      if (params.priority) query.set("priority", params.priority);
      if (params.search) query.set("search", params.search);
      if (params.page) query.set("page", params.page.toString());
      if (params.limit) query.set("limit", params.limit.toString());
      // Caller explicitly requests filtering to their approval queue
      if (params.requiresMyApproval) query.set("requiresMyApproval", "true");
      // Caller explicitly requests filtering to PRs awaiting their PO conversion
      // TODO: Uncomment when backend supports requiresMyConversion
      // if (params.requiresMyConversion) query.set("requiresMyConversion", "true");
      const url = `${PROCUREMENT_KEYS.PURCHASE_REQUESTS}${query.toString() ? `?${query.toString()}` : ""}`;
      const res = await axiosInstance.get(url);
      return res.data;
    },
    staleTime: STALE_TIMES.NORMAL,
    placeholderData: keepPreviousData,
    ...options,
  });
};

// ── Get Single Purchase Request ───────────────────────────────────────────

export const useGetPurchaseRequestById = (
  id: string,
  options?: Omit<
    UseQueryOptions<ApiResponse<PurchaseRequest>, Error>,
    "queryKey" | "queryFn"
  >,
): UseQueryResult<ApiResponse<PurchaseRequest>, Error> => {
  const axiosInstance = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
    queryFn: async () => {
      const res = await axiosInstance.get(
        PROCUREMENT_KEYS.PURCHASE_REQUEST(id),
      );
      return res.data;
    },
    enabled: !!id,
    staleTime: STALE_TIMES.LIVE,
    ...options,
  });
};

// ── Update Purchase Request Header ────────────────────────────────────────

export const useUpdatePurchaseRequest = (
  id: string,
): UseMutationResult<
  ApiResponse<PurchaseRequest>,
  Error,
  Partial<CreatePurchaseRequestPayload>
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.patch(
        PROCUREMENT_KEYS.PURCHASE_REQUEST(id),
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── Delete Purchase Request (Draft) ───────────────────────────────────────

export const useDeletePurchaseRequest = (
  id: string,
): UseMutationResult<ApiResponse<unknown>, Error, void> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await axiosInstance.delete(
        PROCUREMENT_KEYS.PURCHASE_REQUEST(id),
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── Add Line Item ─────────────────────────────────────────────────────────

export interface LineItemPayload {
  name: string;
  description?: string;
  quantity: number;
  unitPrice?: number;
  taxAmount?: number;
  sku?: string;
  unitOfMeasure?: string;
  categoryId?: string;
  departmentId?: string;
  accountingAccountRef?: string;
  accountingItemRef?: string;
  accountingClassRef?: string;
  accountingLocationRef?: string;
  accountingProjectRef?: string;
  accountingTaxCodeRef?: string;
  accountingResolutionStatus?: AccountingResolutionStatus;
}

export const useAddLineItem = (
  purchaseRequestId: string,
): UseMutationResult<
  ApiResponse<unknown>,
  Error,
  { lineItems: LineItemPayload[] }
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.post(
        PROCUREMENT_KEYS.LINE_ITEMS(purchaseRequestId),
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(
          QUERY_KEYS.procurement.purchaseRequest(purchaseRequestId),
        ),
      });
    },
  });
};

// ── Update Line Item ──────────────────────────────────────────────────────

export const useUpdateLineItem = (
  purchaseRequestId: string,
  lineItemId: string,
): UseMutationResult<
  ApiResponse<PurchaseRequestLineItem>,
  Error,
  LineItemPayload
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.patch(
        PROCUREMENT_KEYS.LINE_ITEM(purchaseRequestId, lineItemId),
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(
          QUERY_KEYS.procurement.purchaseRequest(purchaseRequestId),
        ),
      });
    },
  });
};

// ── Delete Line Item ──────────────────────────────────────────────────────

export const useDeleteLineItem = (
  purchaseRequestId: string,
): UseMutationResult<ApiResponse<null>, Error, string> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (lineItemId: string) => {
      const res = await axiosInstance.delete(
        PROCUREMENT_KEYS.LINE_ITEM(purchaseRequestId, lineItemId),
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(
          QUERY_KEYS.procurement.purchaseRequest(purchaseRequestId),
        ),
      });
    },
  });
};

// ── Submit Purchase Request ───────────────────────────────────────────────

export interface SubmitPurchaseRequestPayload {
  policyJustification?: string;
  spendProgramJustification?: string;
  spendProgramWarningsAccepted?: boolean;
}

export const useSubmitPurchaseRequest = (
  id: string,
): UseMutationResult<ApiResponse<PurchaseRequest>, Error, SubmitPurchaseRequestPayload | void> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.patch(
        PROCUREMENT_KEYS.SUBMIT(id),
        payload || {},
        {
          _skipErrorToast: true,
        } as any,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── Cancel Purchase Request ───────────────────────────────────────────────

export const useCancelPurchaseRequest = (
  id: string,
): UseMutationResult<ApiResponse<PurchaseRequest>, Error, void> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await axiosInstance.patch(PROCUREMENT_KEYS.CANCEL(id));
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

export interface DraftPurchaseOrderLineItem {
  purchaseRequestLineItemId: string;
  overrideReason?: string;
  quantity?: number;
  unitPrice?: number;
}

export interface DraftPurchaseOrder {
  vendorId: string;
  deliveryDate: string;
  notes?: string;
  lineItems: DraftPurchaseOrderLineItem[];
}

export interface ConvertToPOPayload {
  purchaseRequestId?: string;
  draftPurchaseOrders?: DraftPurchaseOrder[];
  vendorId?: string;
  vendorSiteId?: string;
  deliveryDate?: string;
  notes?: string;
  lineAssignments?: unknown[];
  policyJustification?: string;
  spendProgramJustification?: string;
  spendProgramWarningsAccepted?: boolean;
}

export const useConvertToPO = (
  id: string,
): UseMutationResult<
  ApiResponse<PurchaseRequest>,
  Error,
  ConvertToPOPayload
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.post(
        PROCUREMENT_KEYS.CONVERT_TO_PO(id),
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseOrders),
      });
    },
  });
};

// ── Procurement Categories ────────────────────────────────────────────────

export interface ProcurementCategory {
  categoryId: string;
  name: string;
  description: string | null;
  source: string;
  templateKey: string | null;
  module: string;
  isActive: boolean;
  sortOrder: number;
  parentCategoryId: string | null;
  mergedIntoCategoryId: string | null;
  isPolicyAttached: boolean;
  policies: unknown[];
  createdBy: {
    userId: string;
    firstName: string;
    lastName: string;
    email: string;
    [key: string]: unknown;
  } | null;
  children: ProcurementCategory[];
}

export const useGetProcurementCategories = (
  options?: Omit<
    UseQueryOptions<ApiResponse<ProcurementCategory[]>, Error>,
    "queryKey" | "queryFn"
  >,
): UseQueryResult<ApiResponse<ProcurementCategory[]>, Error> => {
  const axiosInstance = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey(QUERY_KEYS.procurement.categories),
    queryFn: async () => {
      const res = await axiosInstance.get(PROCUREMENT_KEYS.CATEGORIES);
      return res.data;
    },
    staleTime: STALE_TIMES.STATIC,
    ...options,
  });
};

export const useCreateProcurementCategory = (): UseMutationResult<
  ApiResponse<ProcurementCategory>,
  Error,
  { name: string; description?: string; parentCategoryId?: string }
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const data = {
        categories: [
          {
            name: payload.name,
            module: "procurement",
            ...(payload.description
              ? { description: payload.description }
              : {}),
            ...(payload.parentCategoryId
              ? { parentCategoryId: payload.parentCategoryId }
              : {}),
          },
        ],
      };
      const res = await axiosInstance.post(PROCUREMENT_KEYS.CATEGORIES, data);

      const responseData = res.data;
      if (Array.isArray(responseData.data)) {
        responseData.data = responseData.data[0];
      }
      return responseData;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.categories),
      });
    },
  });
};
// ── Approve Purchase Request ──────────────────────────────────────────────────

export const useApprovePurchaseRequest = (
  id: string,
): UseMutationResult<ApiResponse<PurchaseRequest>, Error, void> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await axiosInstance.patch(PROCUREMENT_KEYS.APPROVE(id));
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── Reject Purchase Request ───────────────────────────────────────────────────

export const useRejectPurchaseRequest = (
  id: string,
): UseMutationResult<
  ApiResponse<PurchaseRequest>,
  Error,
  { reason: string }
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.patch(
        PROCUREMENT_KEYS.REJECT(id),
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── Withdraw (Cancel) Purchase Request with justification ─────────────────────

export const useWithdrawPurchaseRequest = (
  id: string,
): UseMutationResult<
  ApiResponse<PurchaseRequest>,
  Error,
  { reason: string }
> => {
  const axiosInstance = useAxios();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await axiosInstance.patch(
        PROCUREMENT_KEYS.WITHDRAW(id),
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequest(id)),
      });
      qc.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.procurement.purchaseRequests),
      });
    },
  });
};

// ── Vendor Types ──────────────────────────────────────────────────────────────

export interface Vendor {
  vendorId: string;
  legalName: string | null;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  status: string;
  approvalStatus: string;
  isPaymentEnabled?: boolean;
  sites?: Array<{
    vendorSiteId: string;
    code: string;
    name: string;
    isPrimary: boolean;
  }>;
}

export const useGetVendors = (
  options?: Omit<
    UseQueryOptions<ApiResponse<Vendor[]>, Error>,
    "queryKey" | "queryFn"
  >,
): UseQueryResult<ApiResponse<Vendor[]>, Error> => {
  const axiosInstance = useAxios();
  const workspace = useEntityWorkspaceStore();
  return useQuery({
    queryKey: workspaceQueryKey([
      ...QUERY_KEYS.vendors.approved,
      workspace.snapshot?.enabled ? "entity-eligible" : "legacy-directory",
    ]),
    queryFn: async () => {
      if (workspace.snapshot?.enabled) {
        const response = await axiosInstance.get(
          `/legal-entities/${workspace.selection}/eligible-vendors?purpose=purchasing`,
        );
        const payload = response.data?.data || response.data;
        return {
          ...response.data,
          data: (payload.vendors || []).map((vendor: Vendor) => ({
            ...vendor,
            status: "Active",
            approvalStatus: "approved",
          })),
        } as ApiResponse<Vendor[]>;
      }
      // Procurement selection only needs safe lookup fields. The full /vendors
      // endpoint intentionally requires sensitive-vendor access.
      const url = `/vendors/directory?page=1&limit=100&approvalStatus=approved`;
      const res = await axiosInstance.get(url);
      return res.data;
    },
    staleTime: STALE_TIMES.SLOW,
    ...options,
    enabled:
      options?.enabled !== false &&
      (!workspace.snapshot?.enabled ||
        (!!workspace.selection &&
          workspace.selection !== "all" &&
          !workspace.snapshot.entities.find(
            (entity) => entity.legalEntityId === workspace.selection,
          )?.readOnly)),
  });
};
