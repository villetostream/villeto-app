"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getVendorApiErrorGuidance,
  useReinviteRejectedVendor,
  useReopenRejectedVendor,
} from "@/queries/vendors/vendor-network";
import { toast } from "sonner";
import { logger } from "@/lib/logger";

export type RejectedVendorRecoveryMode = "reopen" | "reinvite";

interface RejectedVendorActionDialogProps {
  open: boolean;
  mode: RejectedVendorRecoveryMode;
  vendorId: string;
  vendorName: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export function RejectedVendorActionDialog({
  open,
  mode,
  vendorId,
  vendorName,
  onClose,
  onSuccess,
}: RejectedVendorActionDialogProps) {
  const [reason, setReason] = useState("");

  const reopenMutation = useReopenRejectedVendor(vendorId);
  const reinviteMutation = useReinviteRejectedVendor(vendorId);
  const activeMutation = mode === "reopen" ? reopenMutation : reinviteMutation;

  useEffect(() => {
    if (!open) {
      setReason("");
    }
  }, [open]);

  const isReopen = mode === "reopen";
  const title = isReopen ? "Reopen Rejected Vendor" : "Reinvite Rejected Vendor";
  const description = isReopen
    ? `Reopen ${vendorName} so they can update their profile or documents without sending a new invitation email.`
    : `Reset ${vendorName} to the invited onboarding journey and send a fresh invitation email.`;

  const handleSubmit = async () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      toast.error("Please enter a reason before continuing.");
      return;
    }

    try {
      await activeMutation.mutateAsync({ vendorId, reason: trimmed });
      toast.success(
        isReopen
          ? `${vendorName} has been reopened for correction.`
          : `A fresh invitation has been requested for ${vendorName}.`,
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      logger.error(`Failed to ${mode} rejected vendor:`, err);
      const { message } = getVendorApiErrorGuidance(
        err,
        isReopen
          ? "Failed to reopen vendor. Please try again."
          : "Failed to reinvite vendor. Please try again.",
      );
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
      <DialogContent className="max-w-[460px] rounded-[18px] bg-white border border-black/[0.08] p-6 shadow-[0_8px_30px_rgba(0,0,0,0.12)]">
        <DialogHeader className="space-y-1.5 text-left">
          <DialogTitle className="text-[18px] font-bold text-[#0b100e] flex items-center gap-2">
            {isReopen ? (
              <RotateCcw className="w-4 h-4 text-[#087f70]" />
            ) : (
              <RefreshCw className="w-4 h-4 text-[#087f70]" />
            )}
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[#68726d]">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 space-y-2">
          <label
            htmlFor="rejected-vendor-recovery-reason"
            className="text-[13px] font-medium text-[#0b100e] block"
          >
            Reason <span className="text-[#d33d44]">*</span>
          </label>
          <textarea
            id="rejected-vendor-recovery-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              isReopen
                ? "e.g., Please correct the expired registration document."
                : "e.g., A new onboarding invitation was requested."
            }
            className="w-full p-3 rounded-[8px] border border-black/[0.12] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] resize-none"
          />
        </div>

        <DialogFooter className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={activeMutation.isPending}
            className="h-9 px-4 rounded-[8px] border border-black/[0.12] bg-white text-[13px] font-semibold text-[#0b100e] hover:bg-[#f5f7f6] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={activeMutation.isPending || !reason.trim()}
            className="h-9 px-4 rounded-[8px] bg-[#00a389] hover:bg-[#008f78] text-white text-[13px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {activeMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isReopen ? "Reopening..." : "Reinviting..."}</span>
              </>
            ) : (
              <span>{isReopen ? "Reopen Vendor" : "Send Reinvite"}</span>
            )}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
