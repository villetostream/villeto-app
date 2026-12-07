import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import type { ExternalPayeeBillSummary } from "@/queries/bill-pay/invoices";
import type { PaginatedResult } from "../../shared/types";
import { invalidateInvoiceLists, unwrap } from "../../shared/query-utils";

export interface EligibleInvoiceVendor {
  vendorId: string;
  name: string;
  sites: Array<{ vendorSiteId: string; code: string; name: string }>;
}

export interface EligibleInvoiceVendorsResult {
  siteRequired: boolean;
  vendors: EligibleInvoiceVendor[];
}

export function useEligibleInvoiceVendors(legalEntityId: string) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "eligible-invoice-vendors",
      legalEntityId,
    ]),
    queryFn: async () =>
      unwrap<EligibleInvoiceVendorsResult>(
        (
          await axios.get("/bill-pay/eligible-invoice-vendors", {
            params: { legalEntityId },
          })
        ).data,
      ),
    enabled: Boolean(legalEntityId && legalEntityId !== "all"),
  });
}

export interface ExternalPayeeOption extends ExternalPayeeBillSummary {
  contactEmail: string;
  category: string;
}

export function useExternalPayees(
  legalEntityId: string,
  search: string,
  enabled: boolean,
) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "external-payees",
      legalEntityId,
      search,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<ExternalPayeeOption>>(
        (
          await axios.get("/bill-pay/external-payees", {
            params: { legalEntityId, search: search || undefined, limit: 25 },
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
    }) =>
      unwrap<ExternalPayeeOption>(
        (await axios.post("/bill-pay/external-payees", input)).data,
      ),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "external-payees"]),
      }),
  });
}

export interface ManualBillDraftInput {
  legalEntityId: string;
  vendorId?: string;
  externalPayeeId?: string;
  nonPoReason?: string;
  vendorSiteId?: string;
  purchaseOrderId?: string | null;
  billType?: string;
  departmentId?: string;
  paymentTermsName?: string;
  paymentTermsDays?: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string;
  deliveryDate?: string;
  currency: string;
  shippingAmount?: string;
  discountAmount?: string;
  withholdingAmount?: string;
  notes?: string;
  lineItems: Array<{
    name: string;
    description?: string;
    quantity: string;
    unitPrice: string;
    taxAmount?: string;
    categoryId?: string;
    departmentId?: string;
    purchaseOrderLineItemId?: string;
  }>;
  idempotencyKey: string;
}

export function useSaveManualBillDraft() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      idempotencyKey,
      legalEntityId,
      ...invoice
    }: ManualBillDraftInput) => {
      const intakeResponse = await axios.post(
        "/bill-pay/intakes",
        {
          legalEntityId,
          source: "manual_entry",
          externalReference: invoice.invoiceNumber,
          structuredInput: { captureMethod: "manual" },
          idempotencyKey,
        },
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
      const intake = unwrap<{ invoiceIntakeId: string }>(intakeResponse.data);
      let completed = false;

      for (let attempt = 0; attempt < 30; attempt += 1) {
        const response = await axios.get(
          `/bill-pay/intakes/${intake.invoiceIntakeId}`,
        );
        const current = unwrap<{ status: string; failureMessage?: string }>(
          response.data,
        );
        if (current.status === "completed") {
          completed = true;
          break;
        }
        if (["failed", "rejected", "cancelled"].includes(current.status)) {
          throw new Error(
            current.failureMessage ||
              "Bill intake could not finish processing.",
          );
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      if (!completed) {
        throw new Error(
          "Bill intake is still processing. Try saving again shortly.",
        );
      }

      const capturedResponse = await axios.put(
        `/bill-pay/intakes/${intake.invoiceIntakeId}/invoice`,
        invoice,
      );
      const captured = unwrap<{ vendorInvoiceId: string }>(
        capturedResponse.data,
      );
      return captured.vendorInvoiceId;
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: workspaceQueryKey(["bill-pay"]) }),
  });
}

export function useAttachManualInvoiceDocument() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      invoiceIntakeId,
      file,
    }: {
      invoiceIntakeId: string;
      file: File;
    }) => {
      const formData = new FormData();
      formData.append("file", file);
      const response = await axios.post(
        `/bill-pay/intakes/${invoiceIntakeId}/documents`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      return unwrap<{ invoiceDocumentId: string; filename: string }>(
        response.data,
      );
    },
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay", "invoices"]),
      });
    },
  });
}

export interface UpdateManualBillDraftInput {
  invoiceIntakeId: string;
  vendorInvoiceId: string;
  invoice: Omit<ManualBillDraftInput, "legalEntityId" | "idempotencyKey">;
}

export function useUpdateManualBillDraft() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      invoiceIntakeId,
      vendorInvoiceId,
      invoice,
    }: UpdateManualBillDraftInput) => {
      const response = await axios.patch(
        `/bill-pay/intakes/${invoiceIntakeId}/invoice`,
        invoice,
      );
      const saved = unwrap<{ vendorInvoiceId: string }>(response.data);
      if (saved.vendorInvoiceId !== vendorInvoiceId) {
        throw new Error("The draft update returned a different invoice.");
      }
      return saved.vendorInvoiceId;
    },
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: workspaceQueryKey(["bill-pay"]),
      });
      invalidateInvoiceLists(client);
    },
  });
}

export interface BillPurchaseOrderSummary {
  purchaseOrderId: string;
  poNumber: string;
  currency: string;
  status?: string;
}
export interface BillPurchaseOrder extends BillPurchaseOrderSummary {
  paymentTerms: {
    code?: string | null;
    name?: string | null;
    days?: number | null;
  };
  lineItems: Array<{
    purchaseOrderLineItemId: string;
    name: string;
    description?: string | null;
    quantity: string;
    remainingQuantity: string;
    unitPrice: string;
    taxAmount: string;
    taxRate: number;
    categoryId?: string | null;
  }>;
}
export function useBillPurchaseOrders(
  legalEntityId: string,
  vendorId: string,
  search: string,
  page: number,
) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "eligible-purchase-orders",
      legalEntityId,
      vendorId,
      search,
      page,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<PaginatedResult<BillPurchaseOrderSummary>>(
        (
          await axios.get("/bill-pay/eligible-invoice-purchase-orders", {
            params: { legalEntityId, vendorId, search, page, limit: 20 },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(legalEntityId && legalEntityId !== "all" && vendorId),
  });
}
export function useBillDepartments(legalEntityId: string) {
  const axios = useAxios();
  return useQuery({
    queryKey: workspaceQueryKey([
      "bill-pay",
      "invoice-departments",
      legalEntityId,
    ]),
    queryFn: async ({ signal }) =>
      unwrap<Array<{ departmentId: string; name: string }>>(
        (
          await axios.get("/bill-pay/invoice-departments", {
            params: { legalEntityId },
            signal,
          })
        ).data,
      ),
    enabled: Boolean(legalEntityId && legalEntityId !== "all"),
  });
}
export function useLoadBillPurchaseOrder() {
  const axios = useAxios();
  return useMutation({
    mutationFn: async ({
      legalEntityId,
      vendorId,
      purchaseOrderId,
      vendorInvoiceId,
    }: {
      legalEntityId: string;
      vendorId: string;
      purchaseOrderId: string;
      vendorInvoiceId?: string;
    }) =>
      unwrap<BillPurchaseOrder>(
        (
          await axios.get(
            `/bill-pay/eligible-invoice-purchase-orders/${purchaseOrderId}`,
            { params: { legalEntityId, vendorId, vendorInvoiceId } },
          )
        ).data,
      ),
  });
}
