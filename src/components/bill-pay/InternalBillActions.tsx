"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  const canApproveBill = bill.status === "pending_approval" && canApprove;
  const canReverse = bill.status === "approved" && canApprove;
  if (!canSubmit && !canVoid && !canReject && !canReverse) return null;

  async function act(
    action: "submit" | "reject" | "void" | "approve" | "reverse-approval",
  ) {
    try {
      await decision.mutateAsync({
        id: bill.internalBillId,
        action,
        expectedVersion: bill.version,
        ...(["reject", "void", "reverse-approval"].includes(action)
          ? { reason: reason.trim() }
          : {}),
      });
      setReason("");
      toast.success(
        {
          submit: "Bill submitted for approval",
          approve: "Bill approved and posted",
          reject: "Bill rejected",
          void: "Draft bill voided",
          "reverse-approval": "Posting reversed and obligation voided",
        }[action],
      );
    } catch {
      toast.error(
        "Could not change this bill. Check its evidence and refresh its current version.",
      );
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <h2 className="text-sm font-bold text-[#10231d]">Bill decision</h2>
      {canSubmit && (
        <p className="text-xs text-[#68726d]">
          Submission checks Finance coding and, for a PO-backed bill, its
          distinct confirmed service receipt. Approval and AP posting follow as
          separate actions.
        </p>
      )}
      {canReverse && (
        <p className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
          Reversal posts a correcting AP journal and voids the obligation. A bill
          with payment activity stays on manual Finance hold. This does not
          approve the supplier invoice.
        </p>
      )}
      {(canVoid || canReject || canReverse) && (
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          placeholder="Reason required for rejection, voiding, or reversal"
          aria-label="Decision reason"
          className="min-h-20 w-full rounded-[10px] border border-black/10 bg-white p-3 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {canSubmit && (
          <Button
            type="button"
            disabled={
              decision.isPending ||
              !bill.accountingCoding?.length ||
              (Boolean(bill.purchaseOrderId) && !bill.serviceReceiptId)
            }
            onClick={() => void act("submit")}
            className="h-9 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
          >
            Submit for approval
          </Button>
        )}
        {canApproveBill && (
          <Button
            type="button"
            disabled={decision.isPending}
            onClick={() => void act("approve")}
            className="h-9 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
          >
            Approve and post AP
          </Button>
        )}
        {canReject && (
          <Button
            type="button"
            variant="outline"
            disabled={decision.isPending || !reason.trim()}
            onClick={() => void act("reject")}
            className="h-9 rounded-[10px] border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            Reject bill
          </Button>
        )}
        {canVoid && (
          <Button
            type="button"
            variant="outline"
            disabled={decision.isPending || !reason.trim()}
            onClick={() => void act("void")}
            className="h-9 rounded-[10px] border-black/10 px-4 text-xs font-semibold text-[#52605b]"
          >
            Void draft
          </Button>
        )}
        {canReverse && (
          <Button
            type="button"
            variant="outline"
            disabled={decision.isPending || !reason.trim()}
            onClick={() => void act("reverse-approval")}
            className="h-9 rounded-[10px] border-amber-300 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-50"
          >
            Reverse approval
          </Button>
        )}
      </div>
    </section>
  );
}
