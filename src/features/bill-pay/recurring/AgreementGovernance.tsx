"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import type { RecurringProfile } from "@/queries/bill-pay/recurring";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useRecurringAgreementDecision } from "./queries";
import { ApprovalSettings } from "./ApprovalSettings";
import { RecurringAmendments } from "./RecurringAmendments";
export function AgreementGovernance({
  profile,
}: {
  profile: RecurringProfile;
}) {
  const permissions = useAuthorizationPolicies().billPay,
    mutation = useRecurringAgreementDecision();
  const [reason, setReason] = useState("");
  async function decide(action: "submit" | "approve" | "reject") {
    try {
      await mutation.mutateAsync({
        id: profile.recurringBillId,
        action: action === "submit" ? "submit" : "approval-decisions",
        expectedVersion: profile.version,
        ...(action === "submit"
          ? {}
          : { decision: action, reason: reason.trim() || undefined }),
      });
      toast.success(
        action === "submit"
          ? "Agreement submitted for approval"
          : `Agreement ${action === "approve" ? "approved" : "rejected"}`,
      );
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not update this agreement."),
      );
    }
  }
  return (
    <section className="space-y-4 rounded-2xl border bg-white p-5">
      <h2 className="font-semibold">Agreement controls</h2>
      <p className="text-sm">
        Billing reference:{" "}
        {profile.billingReference ||
          "Not set — automatic association unavailable"}
      </p>
      {profile.purchaseOrderId && (
        <Link
          prefetch={false}
          className="text-sm underline"
          href={`/procurement/purchase-order/${profile.purchaseOrderId}`}
        >
          View backing purchase order
        </Link>
      )}
      {profile.poAuthorityBlockReason && (
        <p role="alert" className="text-sm text-amber-800">
          PO authority needs attention:{" "}
          {profile.poAuthorityBlockReason.replace(/_/g, " ")}
        </p>
      )}
      {["draft", "rejected"].includes(profile.status) &&
        permissions.canEditInvoice && (
          <Button
            disabled={mutation.isPending}
            onClick={() => void decide("submit")}
          >
            Submit for approval
          </Button>
        )}
      {profile.status === "pending_approval" &&
        permissions.canApproveInvoice && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm">
              Decision reason
              <input
                className="ml-2 rounded border p-2"
                value={reason}
                maxLength={1000}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Required for rejection"
              />
            </label>
            <Button
              disabled={mutation.isPending}
              onClick={() => void decide("approve")}
            >
              Approve agreement
            </Button>
            <Button
              variant="outline"
              disabled={mutation.isPending || !reason.trim()}
              onClick={() => void decide("reject")}
            >
              Reject agreement
            </Button>
          </div>
        )}
      <ApprovalSettings legalEntityId={profile.legalEntityId} />
      {["active", "paused"].includes(profile.status) && (
        <RecurringAmendments profile={profile} />
      )}
    </section>
  );
}
