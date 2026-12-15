import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  data: undefined as
    | {
        reasonCodes: string[];
        internalBills: { internalBillId: string; recurringBillOccurrenceId: string; status: string }[];
      }
    | undefined,
  query: vi.fn(),
  isPending: false,
  isError: false,
}));
vi.mock("@/features/auth/use-authorization-policies", () => ({
  useAuthorizationPolicies: () => ({ billPay: { canApproveInvoice: true } }),
}));
vi.mock("@/features/bill-pay/recurring/queries", () => ({
  useRecurringReview: (id: string) => {
    state.query(id);
    return { data: state.data, isPending: state.isPending, isError: state.isError };
  },
}));
vi.mock("./queries", () => ({
  useBillPayInvoiceReviewAction: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("@/components/ui/confirm-dialog", () => ({ ConfirmDialog: () => null }));
vi.mock("./InvoiceRejectDialog", () => ({ InvoiceRejectDialog: () => null }));

import { BillPayInvoiceReviewActions } from "./BillPayInvoiceReviewActions";

describe("supplier invoice approval affordance", () => {
  it("loads recurring evidence before allowing invoice approval", () => {
    state.data = undefined;
    state.isPending = true;
    const html = renderToStaticMarkup(
      <BillPayInvoiceReviewActions invoiceId="invoice-1" status="submitted" />,
    );
    expect(state.query).toHaveBeenCalledWith("invoice-1");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Approve invoice<\/button>/);
    expect(html).toContain("Checking recurring invoice review");
  });
  it("disables approval while the matching internal bill is active", () => {
    state.isPending = false;
    state.data = {
      reasonCodes: ["supplier_invoice_after_internal_bill"],
      internalBills: [
        { internalBillId: "bill-1", recurringBillOccurrenceId: "cycle-1", status: "draft" },
      ],
    };
    const html = renderToStaticMarkup(
      <BillPayInvoiceReviewActions invoiceId="invoice-1" status="submitted" />,
    );
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Approve invoice<\/button>/);
    expect(html).toContain("Resolve the active internal bill first");
  });
});
