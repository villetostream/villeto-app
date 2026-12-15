import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  canReview: true,
  status: "needs_review",
  invoiceStatus: "submitted",
  error: undefined as unknown,
  called: vi.fn(),
  mutation: vi.fn(),
  invalidateQueries: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: state.invalidateQueries }),
}));
vi.mock("@/features/auth/use-authorization-policies", () => ({
  useAuthorizationPolicies: () => ({
    billPay: { canReviewInvoice: state.canReview },
  }),
}));
vi.mock("./queries", () => ({
  useRecurringReview: (id: string, open: boolean) => {
    state.called(id, open);
    return {
      isPending: false,
      isError: Boolean(state.error),
      error: state.error,
      data: state.error
        ? undefined
        : {
            vendorInvoiceId: id,
            status: state.status,
            version: 2,
            reasonCodes: ["verified_reference_missing"],
            candidateOccurrenceIds:
              state.status === "linked" ? ["cycle-1"] : [],
            invoice: {
              invoiceNumber: "INV-1",
              status: state.invoiceStatus,
              billingReference: "account-1",
              referenceVerifiedAt: null,
              servicePeriodStart: "2026-12-01",
              servicePeriodEnd: "2026-12-31",
            },
          },
    };
  },
  useVerifyRecurringEvidence: () => ({
    isPending: false,
    mutateAsync: state.mutation,
  }),
  useResolveRecurringReview: () => ({
    isPending: false,
    mutateAsync: state.mutation,
  }),
}));
import { InvoiceRecurringReview } from "./InvoiceRecurringReview";
import { hasActiveInternalBillHold, validateRecurringEvidence } from "./review-copy";
describe("invoice recurring review permission and lifecycle controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.canReview = true;
    state.status = "needs_review";
    state.invoiceStatus = "submitted";
    state.error = undefined;
  });
  it("keeps evidence closed without an automatic detail read on the normal bill screen", () => {
    const html = renderToStaticMarkup(
      <InvoiceRecurringReview invoiceId="invoice-1" />,
    );
    expect(state.called).toHaveBeenCalledWith("invoice-1", false);
    expect(html).toContain("remains in Standard Bills");
    expect(html).not.toContain("Verify supplier evidence");
  });
  it("allows reviewers to verify full evidence while viewers cannot mutate", () => {
    const editable = renderToStaticMarkup(
      <InvoiceRecurringReview invoiceId="invoice-1" initiallyOpen />,
    );
    expect(editable).toContain("Verify evidence and evaluate");
    expect(editable).toContain("Service period end");
    expect(editable).toContain("Verification note");
    state.canReview = false;
    const readOnly = renderToStaticMarkup(
      <InvoiceRecurringReview invoiceId="invoice-1" initiallyOpen />,
    );
    expect(readOnly).toContain("No verified recurring reference");
    expect(readOnly).not.toContain("Verify evidence and evaluate");
    expect(readOnly).not.toContain("Dismiss recurring review");
  });
  it("does not offer invoice evidence edits after approval or dismissal of a linked association", () => {
    state.invoiceStatus = "approved";
    state.status = "linked";
    const html = renderToStaticMarkup(
      <InvoiceRecurringReview invoiceId="invoice-1" initiallyOpen />,
    );
    expect(html).not.toContain("Verify evidence and evaluate");
    expect(html).not.toContain("Dismiss recurring review");
    expect(html).toContain("Open invoice in Standard Bills");
    expect(html).not.toContain("before manually confirming an exception");
  });
  it("requires the entire service period and a verification note", () => {
    expect(
      validateRecurringEvidence("account-1", "2026-12-01", "", "checked"),
    ).toBeTruthy();
    expect(
      validateRecurringEvidence(
        "account-1",
        "2026-12-31",
        "2026-12-01",
        "checked",
      ),
    ).toContain("on or after");
    expect(
      validateRecurringEvidence("account-1", "2026-12-01", "2026-12-31", "  "),
    ).toBeTruthy();
    expect(
      validateRecurringEvidence(
        "account-1",
        "2026-12-01",
        "2026-12-31",
        "Checked invoice",
      ),
    ).toBeNull();
  });
  it("holds Finance decisions while the same cycle has an active internal bill", () => {
    const review = {
      reasonCodes: ["supplier_invoice_after_internal_bill"],
      internalBills: [
        { internalBillId: "bill-1", recurringBillOccurrenceId: "cycle-1", status: "draft" },
      ],
    };
    expect(hasActiveInternalBillHold(review)).toBe(true);
    expect(
      hasActiveInternalBillHold({
        ...review,
        internalBills: [{ ...review.internalBills[0], status: "voided" }],
      }),
    ).toBe(false);
  });
});
