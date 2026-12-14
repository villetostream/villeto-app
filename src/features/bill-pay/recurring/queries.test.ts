import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  invalidateQueries: vi.fn().mockResolvedValue(undefined),
  generation: 1,
}));
vi.mock("@/hooks/useAxios", () => ({ useAxios: () => state }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => options,
  useMutation: (options: unknown) => options,
  useQueryClient: () => state,
}));
vi.mock("@/features/entity-workspace/store", () => ({
  workspaceQueryKey: (key: unknown[]) => [
    "workspace",
    state.generation,
    ...key,
  ],
}));
vi.mock("@/features/bill-pay/shared/query-utils", () => ({
  unwrap: (value: { data?: unknown }) => value.data ?? value,
  invalidateInvoiceLists: vi.fn(),
}));
import {
  useRecurringReviews,
  useRecurringReview,
  useRecurringPurchaseOrders,
  useVerifyRecurringEvidence,
  useRecurringAgreementDecision,
} from "./queries";
type Query = {
  enabled: boolean;
  queryKey: unknown[];
  queryFn: (ctx: { signal: AbortSignal }) => Promise<unknown>;
  refetchInterval?: (q: {
    state: { data?: { status: string } };
  }) => number | false;
  refetchIntervalInBackground?: boolean;
};
type Mutation = {
  mutationFn: (input: unknown) => Promise<unknown>;
  onSuccess: () => Promise<unknown>;
};
describe("recurring API read boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.generation = 1;
    state.get.mockResolvedValue({
      data: { data: { data: [], meta: { totalCount: 0 } } },
    });
    state.post.mockResolvedValue({ data: { data: { version: 2 } } });
  });
  it("uses scoped summary pagination, cancellation, and no per-row detail calls", async () => {
    const query = useRecurringReviews(
      "entity-a",
      "needs_review",
      3,
    ) as unknown as Query;
    const signal = new AbortController().signal;
    await query.queryFn({ signal });
    expect(state.get).toHaveBeenCalledExactlyOnceWith(
      "/bill-pay/recurring-invoice-reviews",
      {
        params: {
          legalEntityId: "entity-a",
          status: "needs_review",
          page: 3,
          limit: 20,
        },
        signal,
      },
    );
    expect(
      (useRecurringReviews("all", "needs_review", 1) as unknown as Query)
        .enabled,
    ).toBe(false);
    expect(
      (useRecurringReviews("", "needs_review", 1) as unknown as Query).enabled,
    ).toBe(false);
  });
  it("loads detail only when opened and polls only queued detail", () => {
    const closed = useRecurringReview("invoice-a", false) as unknown as Query;
    expect(closed.enabled).toBe(false);
    expect(state.get).not.toHaveBeenCalled();
    const open = useRecurringReview("invoice-a", true) as unknown as Query;
    expect(open.enabled).toBe(true);
    expect(
      open.refetchInterval?.({ state: { data: { status: "pending" } } }),
    ).toBe(5000);
    for (const status of [
      "needs_review",
      "linked",
      "dismissed",
      "not_applicable",
    ])
      expect(open.refetchInterval?.({ state: { data: { status } } })).toBe(
        false,
      );
    expect(open.refetchInterval?.({ state: {} })).toBe(false);
    expect(open.refetchIntervalInBackground).toBe(false);
  });
  it("separates company workspace generations and supplier/entity PO choice caches", async () => {
    const a = useRecurringPurchaseOrders(
      "entity-a",
      "vendor-a",
      "PO-1",
      2,
    ) as unknown as Query;
    const b = useRecurringPurchaseOrders(
      "entity-b",
      "vendor-a",
      "PO-1",
      2,
    ) as unknown as Query;
    expect(a.queryKey).not.toEqual(b.queryKey);
    state.generation = 2;
    expect(a.queryKey).not.toEqual(
      (
        useRecurringPurchaseOrders(
          "entity-a",
          "vendor-a",
          "PO-1",
          2,
        ) as unknown as Query
      ).queryKey,
    );
    const signal = new AbortController().signal;
    await a.queryFn({ signal });
    expect(state.get).toHaveBeenCalledWith(
      "/bill-pay/recurring-purchase-orders",
      {
        params: {
          legalEntityId: "entity-a",
          vendorId: "vendor-a",
          search: "PO-1",
          page: 2,
          limit: 20,
        },
        signal,
      },
    );
    expect(
      (useRecurringPurchaseOrders("entity-a", "", "", 1) as unknown as Query)
        .enabled,
    ).toBe(false);
  });
  it("sends verified evidence to the canonical invoice, then refreshes both review and cycle caches", async () => {
    const mutation = useVerifyRecurringEvidence() as unknown as Mutation;
    const evidence = {
      billingReference: "account-1",
      servicePeriodStart: "2026-12-01",
      servicePeriodEnd: "2026-12-31",
      verificationNote: "Checked supplier invoice",
    };
    await mutation.mutationFn({ invoiceId: "invoice-a", ...evidence });
    expect(state.post).toHaveBeenCalledWith(
      "/bill-pay/invoices/invoice-a/recurring-evidence",
      evidence,
    );
    await mutation.onSuccess();
    expect(state.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["workspace", 1, "bill-pay", "recurring"],
    });
    expect(state.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["workspace", 1, "bill-pay", "recurring-reviews"],
    });
  });
  it("sends an approval version so stale decisions cannot overwrite terms", async () => {
    const mutation = useRecurringAgreementDecision() as unknown as Mutation;
    await mutation.mutationFn({
      id: "agreement-a",
      action: "approval-decisions",
      expectedVersion: 7,
      decision: "approve",
    });
    expect(state.post).toHaveBeenCalledWith(
      "/bill-pay/recurring-bills/agreement-a/approval-decisions",
      { expectedVersion: 7, decision: "approve" },
    );
  });
});
