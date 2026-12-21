"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { maskAccountNumber } from "../shared/nigerian-banks";
import {
  useConfirmExternalSupplierDetails,
  type ExternalSupplierBankReview,
  type ManualConfirmationMethod,
} from "./queries";

interface ExternalSupplierReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  legalEntityId: string;
  externalPayeeId: string;
  review: ExternalSupplierBankReview | null;
  onConfirmed?: () => void;
}

const CONFIRMATION_METHODS: {
  value: ManualConfirmationMethod;
  label: string;
}[] = [
  { value: "supplier_call", label: "Callback with known supplier contact" },
  { value: "bank_document", label: "Verified bank letter or statement" },
  { value: "other", label: "Other independent verification check" },
];

export function ExternalSupplierReviewDialog({
  open,
  onOpenChange,
  legalEntityId,
  externalPayeeId,
  review,
  onConfirmed,
}: ExternalSupplierReviewDialogProps) {
  const [revealAccount, setRevealAccount] = useState(false);
  const [method, setMethod] = useState<ManualConfirmationMethod | "">("");
  const [note, setNote] = useState("");

  const confirmMutation = useConfirmExternalSupplierDetails();

  // Section 12: ensure sensitive review UI state resets on close, review swap, or unmount
  useEffect(() => {
    if (!open || !review) {
      setRevealAccount(false);
      setMethod("");
      setNote("");
    }
    return () => {
      setRevealAccount(false);
    };
  }, [open, review]);

  function resetAndClose(nextOpen: boolean) {
    if (!nextOpen && confirmMutation.isPending) return;
    if (!nextOpen) {
      setRevealAccount(false);
      setMethod("");
      setNote("");
      confirmMutation.reset();
    }
    onOpenChange(nextOpen);
  }

  async function handleConfirm() {
    if (!review || !method || confirmMutation.isPending) return;
    try {
      await confirmMutation.mutateAsync({
        legalEntityId,
        externalPayeeId,
        destinationId: review.destinationId,
        confirmationMethod: method,
        note: note.trim() || undefined,
      });
      toast.success(
        "Supplier bank details confirmed. Draft bills can now be submitted for review.",
      );
      onConfirmed?.();
      resetAndClose(false);
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not confirm supplier bank details."),
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="sm:max-w-lg w-[95vw] rounded-[16px] p-6">
        <DialogHeader className="space-y-1.5 border-b border-black/[0.06] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-[16px] font-bold text-[#10231d]">
                Review External Supplier Bank Details
              </DialogTitle>
              <DialogDescription className="text-[12px] text-[#68726d]">
                Verify these settlement details with the supplier through an
                independent channel before confirming.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {review && (
          <div className="space-y-4 py-2">
            {/* Supplier & Bank Summary Card */}
            <div className="rounded-[12px] border border-[#c8ece4] bg-[#f7fbfa] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-bold text-[#087f70]">
                  <Landmark className="h-4 w-4" />
                  Submitted Settlement Account
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-900">
                  Pending Finance Confirmation
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-medium text-[#68726d]">
                    Supplier
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-[#10231d]">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[#68726d]" />
                    <span className="truncate">{review.supplierName}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium text-[#68726d]">
                    Settlement Bank
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[#10231d]">
                    {review.bankName}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium text-[#68726d]">
                    Account Holder Name
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[#10231d]">
                    {review.accountHolderName}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium text-[#68726d]">
                    Account Number (NUBAN)
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-2 font-mono font-semibold text-[#10231d]">
                    <span>
                      {revealAccount
                        ? review.accountNumber
                        : maskAccountNumber(review.accountNumber)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevealAccount((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-md border border-black/[0.08] bg-white px-2 py-0.5 font-sans text-[11px] font-medium text-[#52605b] hover:bg-[#f5f7f6]"
                    >
                      {revealAccount ? (
                        <>
                          <EyeOff className="h-3 w-3" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" />
                          Reveal
                        </>
                      )}
                    </button>
                  </dd>
                </div>
              </dl>
            </div>

            {/* Confirmation Method */}
            <div className="space-y-1.5">
              <Label
                htmlFor="supplier-confirmation-method"
                className="text-[12px] font-semibold text-[#10231d]"
              >
                Independent Verification Method{" "}
                <span className="text-[#d33d44]">*</span>
              </Label>
              <Select
                value={method}
                onValueChange={(value) =>
                  setMethod(value as ManualConfirmationMethod)
                }
              >
                <SelectTrigger
                  id="supplier-confirmation-method"
                  className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px]"
                >
                  <SelectValue placeholder="Select how you verified these details" />
                </SelectTrigger>
                <SelectContent className="rounded-[10px]">
                  {CONFIRMATION_METHODS.map((item) => (
                    <SelectItem
                      key={item.value}
                      value={item.value}
                      className="text-[13px]"
                    >
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Optional Note */}
            <div className="space-y-1.5">
              <Label
                htmlFor="supplier-confirmation-note"
                className="text-[12px] font-semibold text-[#10231d]"
              >
                Verification Note{" "}
                <span className="font-normal text-[#84908a]">(Optional)</span>
              </Label>
              <Textarea
                id="supplier-confirmation-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="e.g. Confirmed account number via phone call with supplier finance lead."
                className="rounded-[10px] border-black/[0.08] text-[13px]"
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={confirmMutation.isPending}
            onClick={() => resetAndClose(false)}
            className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!method || confirmMutation.isPending}
            onClick={() => void handleConfirm()}
            className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] text-[13px] font-semibold text-white hover:bg-[#076b5e]"
          >
            {confirmMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Confirming...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Confirm Supplier
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
