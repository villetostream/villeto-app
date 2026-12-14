import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const permissions = vi.hoisted(() => ({
  canEditInvoice: true,
  canApproveInvoice: false,
}));
vi.mock("@/features/auth/use-authorization-policies", () => ({
  useAuthorizationPolicies: () => ({ billPay: permissions }),
}));
vi.mock("./queries", () => ({
  useRecurringAgreementDecision: () => ({
    isPending: false,
    mutateAsync: vi.fn(),
  }),
}));
vi.mock("./ApprovalSettings", () => ({ ApprovalSettings: () => null }));
vi.mock("./RecurringAmendments", () => ({
  RecurringAmendments: () => <p>Future terms approval</p>,
}));
import { AgreementGovernance } from "./AgreementGovernance";
import type { RecurringProfile } from "@/queries/bill-pay/recurring";
const base = {
  recurringBillId: "agreement-1",
  legalEntityId: "entity-1",
  description: "Maintenance",
  version: 3,
  status: "draft",
} as RecurringProfile;
describe("agreement action gates", () => {
  beforeEach(() => {
    permissions.canEditInvoice = true;
    permissions.canApproveInvoice = false;
  });
  it("submits a draft but does not show agreement approval to an editor", () => {
    expect(
      renderToStaticMarkup(<AgreementGovernance profile={base} />),
    ).toContain("Submit for approval");
    const pending = renderToStaticMarkup(
      <AgreementGovernance profile={{ ...base, status: "pending_approval" }} />,
    );
    expect(pending).not.toContain("Approve agreement");
    expect(pending).not.toContain("Submit for approval");
  });
  it("offers approval only on pending terms to an authorized approver", () => {
    permissions.canApproveInvoice = true;
    expect(
      renderToStaticMarkup(
        <AgreementGovernance
          profile={{ ...base, status: "pending_approval" }}
        />,
      ),
    ).toContain("Approve agreement");
    expect(
      renderToStaticMarkup(
        <AgreementGovernance profile={{ ...base, status: "active" }} />,
      ),
    ).not.toContain("Approve agreement");
  });
  it("preserves read-only behavior and directs approved changes to future terms", () => {
    permissions.canEditInvoice = false;
    permissions.canApproveInvoice = false;
    expect(
      renderToStaticMarkup(<AgreementGovernance profile={base} />),
    ).not.toContain("Submit for approval");
    expect(
      renderToStaticMarkup(
        <AgreementGovernance profile={{ ...base, status: "paused" }} />,
      ),
    ).toContain("Future terms approval");
  });
});
