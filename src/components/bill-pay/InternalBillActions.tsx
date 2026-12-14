"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  useInternalBillDecision,
  type InternalBillDetail,
} from "@/queries/bill-pay/internal-bills";

interface Props {
  bill: InternalBillDetail;
  canEdit: boolean;
  canApprove: boolean;
}

export function InternalBillActions({ bill, canEdit, canApprove }: Props) {
  const [reason, setReason] = useState("");
  const decision = useInternalBillDecision();
  const canSubmit = bill.status === "draft" && canEdit;
  const canVoid = bill.status === "draft" && canEdit;
  const canReject = bill.status === "pending_approval" && canApprove;
  if (!canSubmit && !canVoid && !canReject) return null;

  async function act(action: "submit" | "reject" | "void") {
    try {
      await decision.mutateAsync({
        id: bill.internalBillId,
        action,
        expectedVersion: bill.version,
        ...(action !== "submit" ? { reason: reason.trim() } : {}),
      });
      setReason("");
      toast.success(action === "submit" ? "Bill submitted for approval" : `Bill ${action}ed`);
    } catch {
      toast.error("Could not change this bill. Check its evidence and refresh its current version.");
    }
  }

  return (
    <section className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <h2 className="text-sm font-bold text-[#10231d]">Bill decision</h2>
      {canSubmit && (
        <p className="mt-2 text-xs text-gray-600">
          Submission checks Finance coding and, for a PO-backed bill, its
          distinct confirmed service receipt. Approval and AP posting follow
          as separate actions.
        </p>
      )}
      {(canVoid || canReject) && (
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          placeholder="Reason required for rejection or voiding"
          aria-label="Decision reason"
          className="mt-3 min-h-20 w-full rounded-lg border border-gray-200 p-3 text-xs"
        />
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {canSubmit && (
          <button type="button" disabled={decision.isPending || !bill.accountingCoding?.length || (Boolean(bill.purchaseOrderId) && !bill.serviceReceiptId)} onClick={() => void act("submit")} className="rounded-lg bg-[#087f70] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
            Submit for approval
          </button>
        )}
        {canReject && (
          <button type="button" disabled={decision.isPending || !reason.trim()} onClick={() => void act("reject")} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50">
            Reject bill
          </button>
        )}
        {canVoid && (
          <button type="button" disabled={decision.isPending || !reason.trim()} onClick={() => void act("void")} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-50">
            Void draft
          </button>
        )}
      </div>
    </section>
  );
}
