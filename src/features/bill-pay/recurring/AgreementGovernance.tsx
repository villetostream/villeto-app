"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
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
  const permissions = useAuthorizationPolicies().billPay;
  const mutation = useRecurringAgreementDecision();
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
      setReason("");
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not update this agreement."),
      );
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#087f70]" />
          <h2 className="text-sm font-bold text-[#10231d]">
            Agreement controls
          </h2>
          <StatusBadge status={profile.status} />
        </div>
        {profile.purchaseOrderId && (
          <Link
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] bg-[#fbfcfb] px-3 py-1.5 text-xs font-semibold text-[#087f70] hover:bg-[#f0faf8] transition-colors"
            href={`/procurement/purchase-order/${profile.purchaseOrderId}`}
          >
            {profile.poNumber
              ? `View PO · ${profile.poNumber}`
              : "View backing purchase order"}
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605b]">
        <span>
          <strong className="font-semibold text-[#10231d]">
            Billing reference:
          </strong>{" "}
          {profile.billingReference ||
            "Not set — automatic association unavailable"}
        </span>
      </div>

      {profile.poAuthorityBlockReason && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>PO authority needs attention:</strong>{" "}
            {profile.poAuthorityBlockReason.replace(/_/g, " ")}
          </span>
        </div>
      )}

      {["draft", "rejected"].includes(profile.status) &&
        permissions.canEditInvoice && (
          <div>
            <Button
              type="button"
              disabled={mutation.isPending}
              onClick={() => void decide("submit")}
              className="h-9 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
            >
              Submit for approval
            </Button>
          </div>
        )}

      {profile.status === "pending_approval" &&
        permissions.canApproveInvoice && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-black/[0.06] bg-[#f9fbfa] p-4">
            <div className="min-w-[220px] flex-1">
              <label
                htmlFor="agreement-decision-reason"
                className="block text-xs font-semibold text-[#10231d]"
              >
                Decision reason
              </label>
              <input
                id="agreement-decision-reason"
                className="mt-1.5 h-9.5 w-full rounded-[10px] border border-black/10 bg-white px-3 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
                value={reason}
                maxLength={1000}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Optional for approval; required for rejection"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                disabled={mutation.isPending}
                onClick={() => void decide("approve")}
                className="h-9.5 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
              >
                Approve agreement
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={mutation.isPending || !reason.trim()}
                onClick={() => void decide("reject")}
                className="h-9.5 rounded-[10px] border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Reject agreement
              </Button>
            </div>
          </div>
        )}

      <ApprovalSettings legalEntityId={profile.legalEntityId} />
      {["active", "paused"].includes(profile.status) && (
        <RecurringAmendments profile={profile} />
      )}
    </section>
  );
}
