"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Landmark,
  Mail,
  RotateCcw,
  ShieldCheck,
  XCircle,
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
import { Checkbox } from "@/components/ui/checkbox";
import { maskAccountNumber, type DemoVendor } from "./demo-data";
import { useBillPayDemoStore } from "./useBillPayDemoStore";

interface DemoExternalSupplierReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendor: DemoVendor | null;
  onApproved?: (vendorId: string) => void;
}

export function DemoExternalSupplierReviewModal({
  open,
  onOpenChange,
  vendor,
  onApproved,
}: DemoExternalSupplierReviewModalProps) {
  const {
    approveExternalSupplierDetails,
    rejectExternalSupplierDetails,
    cancelExternalBankChange,
  } = useBillPayDemoStore();

  const [revealAccount, setRevealAccount] = useState(false);
  const [callbackConfirmed, setCallbackConfirmed] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [reopenedLinkPath, setReopenedLinkPath] = useState<string | null>(null);

  if (!vendor) return null;

  const submitted = vendor.submittedBankDetails;
  const isBankChange =
    vendor.secureLinkPurpose === "bank_account_change" ||
    Boolean(vendor.verifiedBankName && vendor.verifiedAccountNumber);

  function handleClose(nextOpen: boolean) {
    if (!nextOpen) {
      setRejectMode(false);
      setRejectionReason("");
      setRevealAccount(false);
      setCallbackConfirmed(false);
      setReopenedLinkPath(null);
    }
    onOpenChange(nextOpen);
  }

  function handleApprove() {
    if (!vendor) return;
    const res = approveExternalSupplierDetails(vendor.id);
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    toast.success(res.message);
    if (onApproved) onApproved(vendor.id);
    handleClose(false);
  }

  function handleReject() {
    if (!vendor) return;
    if (!rejectionReason.trim()) {
      toast.error("Please enter a correction reason for the supplier.");
      return;
    }
    const res = rejectExternalSupplierDetails(vendor.id, rejectionReason.trim());
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    toast.warning(res.message);
    if (res.token) {
      setReopenedLinkPath(`/supplier-onboarding/${res.token}`);
    } else {
      handleClose(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-xl w-[95vw] rounded-2xl p-6">
        <DialogHeader className="space-y-1.5 pb-3 border-b border-black/[0.06]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center text-amber-800 shrink-0">
              <ShieldCheck className="w-4.5 h-4.5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-[#10231d]">
                {isBankChange
                  ? "Review External Supplier Bank Change"
                  : "Review External Supplier Payment Details"}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#68726d]">
                {isBankChange
                  ? "Compare the existing verified settlement account against the new NIBSS-verified account before replacing it."
                  : "Verify the NIBSS-validated settlement account before activating this supplier for bill selection."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {reopenedLinkPath ? (
          <div className="space-y-4 py-3 text-xs">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <RotateCcw className="w-4 h-4 text-amber-700" />
                Details Rejected &amp; Correction Link Re-Emailed
              </div>
              <p className="text-[11px] text-amber-900">
                <strong>{vendor.name}</strong> has been emailed a reopened secure link with your correction note:{" "}
                <em>&ldquo;{rejectionReason}&rdquo;</em>.
              </p>
              <div className="pt-1">
                <a
                  href={reopenedLinkPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 h-8.5 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Reopened Supplier Link (New Tab)
                </a>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
                className="rounded-xl text-xs h-9"
              >
                Close
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-2 text-xs">
            {/* Supplier Identity Summary */}
            <div className="p-3.5 rounded-xl bg-[#fbfcfb] border border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#e7f6f2] text-[#087f70] font-bold flex items-center justify-center">
                  {vendor.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="font-bold text-sm text-[#10231d]">{vendor.name}</p>
                  <p className="text-[11px] text-[#68726d] inline-flex items-center gap-1.5">
                    <Mail className="w-3 h-3" /> {vendor.contactEmail || "No email on file"} &middot;{" "}
                    {vendor.category}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                Pending Organization Approval
              </span>
            </div>

            {/* Side-by-Side Current Account Box when updating an already-approved supplier */}
            {isBankChange && vendor.verifiedBankName && (
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-bold text-gray-500">
                    Current Verified Account (To Be Replaced)
                  </p>
                  <p className="font-bold text-gray-800 mt-0.5">
                    {vendor.verifiedBankName} &middot;{" "}
                    <span className="font-mono">{maskAccountNumber(vendor.verifiedAccountNumber)}</span>
                  </p>
                  {vendor.bankChangeReason && (
                    <p className="text-[11px] text-gray-600 mt-0.5">
                      Reason: <em>{vendor.bankChangeReason}</em>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res = cancelExternalBankChange(vendor.id);
                    if (res.ok) {
                      toast.info(res.message);
                      handleClose(false);
                    }
                  }}
                  className="text-[11px] font-semibold text-gray-600 hover:text-gray-900 underline"
                >
                  Cancel Change &amp; Keep Existing
                </button>
              </div>
            )}

            {/* Submitted & Verified Bank Details */}
            {submitted ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Villeto NIBSS Verification Certificate
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200/70 text-emerald-900">
                    {submitted.nameMatchScore}% Name Match · Verified
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/80 rounded-xl p-3 border border-emerald-200/70">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#68726d] font-semibold">
                      Settlement Bank
                    </p>
                    <p className="font-bold text-[#10231d] inline-flex items-center gap-1.5 mt-0.5">
                      <Landmark className="w-3.5 h-3.5 text-[#087f70]" />
                      {submitted.bankName} (CBN {submitted.bankCode})
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#68726d] font-semibold">
                      NUBAN Account Number
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono font-bold text-[#087f70]">
                        {revealAccount
                          ? submitted.accountNumber
                          : maskAccountNumber(submitted.accountNumber)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevealAccount((v) => !v)}
                        className="text-[10px] text-[#68726d] hover:text-[#10231d] inline-flex items-center gap-1"
                      >
                        {revealAccount ? (
                          <>
                            <EyeOff className="w-3 h-3" /> Mask
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" /> Reveal
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#68726d] font-semibold">
                      NIBSS Resolved Account Name
                    </p>
                    <p className="font-bold text-[#10231d] mt-0.5">
                      {submitted.resolvedAccountName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#68726d] font-semibold">
                      NIBSS Reference &amp; Timestamp
                    </p>
                    <p className="font-mono text-[11px] text-[#10231d] mt-0.5">
                      {submitted.nibssReference} · {submitted.verifiedAt}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                    Submitted by <strong>{submitted.submittedByName || vendor.name}</strong> ({submitted.submittedAt})
                  </span>
                  {(submitted.businessRegNumber || submitted.businessTaxId) && (
                    <span className="font-mono text-[10px] bg-white/80 px-2 py-0.5 rounded border border-emerald-200/80 text-emerald-900">
                      {submitted.businessRegNumber ? `RC: ${submitted.businessRegNumber}` : ""}
                      {submitted.businessRegNumber && submitted.businessTaxId ? " · " : ""}
                      {submitted.businessTaxId ? `TIN: ${submitted.businessTaxId}` : ""}
                    </span>
                  )}
                </div>
                {submitted.businessAddress && (
                  <p className="text-[11px] text-emerald-800">
                    <strong>Business Address:</strong> {submitted.businessAddress}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-[#68726d]">
                No submitted bank details are currently awaiting review.
              </div>
            )}

            {/* Prior Rejection History (if supplier resubmitted) */}
            {vendor.rejectionHistory && vendor.rejectionHistory.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1.5">
                <p className="text-[11px] font-bold text-amber-900 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                  Previous Correction Request ({vendor.rejectionHistory.length})
                </p>
                {vendor.rejectionHistory.map((rej) => (
                  <p key={rej.id} className="text-[11px] text-amber-900/90">
                    <strong>{rej.rejectedAt}</strong> by {rej.rejectedBy} ({rej.previousBankName}{" "}
                    {rej.previousAccountMasked}): &ldquo;{rej.reason}&rdquo;
                  </p>
                ))}
              </div>
            )}

            {/* Reject & Request Correction Input */}
            {rejectMode && (
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
                <label className="font-bold text-rose-900 block">
                  Correction Instructions for Supplier *
                </label>
                <textarea
                  rows={2}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Please submit the corporate settlement account registered under the company name rather than a branch sub-account."
                  className="w-full rounded-xl border border-rose-200 bg-white p-2.5 text-xs focus:outline-none focus:border-rose-400"
                />
                <p className="text-[11px] text-rose-800">
                  Rejecting will automatically re-email a secure onboarding link to{" "}
                  <strong>{vendor.contactEmail || "the supplier"}</strong> with your correction note.
                </p>
              </div>
            )}

            {/* Anti-BEC Callback Confirmation when changing an existing approved supplier's bank */}
            {isBankChange && !rejectMode && submitted && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer select-none">
                <Checkbox
                  checked={callbackConfirmed}
                  onCheckedChange={(checked) => setCallbackConfirmed(Boolean(checked))}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 data-[state=checked]:!bg-[#087f70] data-[state=checked]:!border-[#087f70]"
                />
                <span className="text-[11px] text-amber-950 leading-relaxed">
                  <strong>Dual-Control Callback Confirmed:</strong> I independently confirmed this
                  bank account change with {vendor.name}&apos;s finance contact on a known phone
                  number (BEC fraud prevention).
                </span>
              </label>
            )}

            <DialogFooter className="flex flex-wrap items-center sm:justify-between gap-2 pt-3 border-t border-black/[0.06]">
              {!rejectMode ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRejectMode(true)}
                    className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold h-9 gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject &amp; Request Correction
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleClose(false)}
                      className="rounded-xl text-xs h-9"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      disabled={!submitted || (isBankChange && !callbackConfirmed)}
                      onClick={handleApprove}
                      className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBankChange
                        ? "Approve Bank Change & Unpause"
                        : "Approve & Activate Supplier"}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRejectMode(false)}
                    className="rounded-xl text-xs h-9"
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    onClick={handleReject}
                    className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold h-9 px-4 gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Confirm Rejection &amp; Re-Send Link
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
