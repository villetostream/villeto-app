"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/types/api-error";
import {
  useExternalSupplierInvitation,
  useReviewExternalSupplierBankDetails,
  useSendExternalSupplierInvitation,
  type ExternalSupplierBankReview,
} from "../external-payees/queries";
import { ExternalSupplierReviewDialog } from "../external-payees/ExternalSupplierReviewDialog";

interface ExternalSupplierDetailsRequestProps {
  externalPayeeId: string;
  legalEntityId: string;
  supplierName?: string;
  className?: string;
  onConfirmed?: () => void;
}

function formatExpiryTimestamp(raw?: string): string {
  if (!raw) return "";
  const parsed = parseISO(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return format(parsed, "dd MMM yyyy, h:mm a");
}

export function ExternalSupplierDetailsRequest({
  externalPayeeId,
  legalEntityId,
  supplierName,
  className,
  onConfirmed,
}: ExternalSupplierDetailsRequestProps) {
  const [review, setReview] = useState<ExternalSupplierBankReview | null>(null);

  const invitation = useExternalSupplierInvitation(
    legalEntityId,
    externalPayeeId,
  );
  const sendMutation = useSendExternalSupplierInvitation();
  const reviewMutation = useReviewExternalSupplierBankDetails();

  const details = invitation.data;

  if (
    !details ||
    (!details.enabled &&
      details.status !== "submitted" &&
      details.status !== "manually_confirmed")
  ) {
    return null;
  }

  const isSubmitted = details.status === "submitted";
  const isConfirmed = details.status === "manually_confirmed";
  const isExpired = details.status === "expired";
  const isSent = details.status === "sent";

  async function handleSendLink() {
    try {
      await sendMutation.mutateAsync({ legalEntityId, externalPayeeId });
      toast.success("Secure 72-hour supplier details link emailed.");
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not email the supplier details link."),
      );
    }
  }

  async function handleOpenReview() {
    try {
      const data = await reviewMutation.mutateAsync({
        legalEntityId,
        externalPayeeId,
      });
      setReview(data);
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not load supplier bank details."),
      );
    }
  }

  const statusConfig = isConfirmed
    ? {
        badge: "Confirmed by Finance",
        badgeClass: "bg-[#e7f6f2] text-[#087f70]",
        containerClass: "border-[#c8ece4] bg-[#f0faf8]/70",
        icon: CheckCircle2,
        iconClass: "text-[#087f70]",
        message: `Bank details${
          details.maskedIdentifier ? ` (${details.maskedIdentifier})` : ""
        } have been confirmed by Finance. Bills can now be submitted for review.`,
      }
    : isSubmitted
      ? {
          badge: "Awaiting Finance Review",
          badgeClass: "bg-amber-100 text-amber-900",
          containerClass: "border-amber-200 bg-amber-50/60",
          icon: ShieldCheck,
          iconClass: "text-amber-700",
          message: `Bank details received${
            details.maskedIdentifier ? ` (${details.maskedIdentifier})` : ""
          }. Review and confirm with the supplier to unlock bill submission.`,
        }
      : isExpired
        ? {
            badge: "Link Expired",
            badgeClass: "bg-rose-100 text-rose-800",
            containerClass: "border-rose-200 bg-rose-50/50",
            icon: ShieldAlert,
            iconClass: "text-rose-700",
            message:
              "The previous 72-hour supplier details link expired. Send a fresh link so the supplier can submit their bank details.",
          }
        : isSent
          ? {
              badge: "Link Sent",
              badgeClass: "bg-indigo-100 text-indigo-900",
              containerClass: "border-black/[0.08] bg-white",
              icon: Clock,
              iconClass: "text-indigo-700",
              message: `Secure link emailed${
                supplierName ? ` to ${supplierName}` : ""
              }. Expires ${formatExpiryTimestamp(details.expiresAt)}.`,
            }
          : {
              badge: "Action Required",
              badgeClass: "bg-[#eef1f0] text-[#52605b]",
              containerClass: "border-black/[0.08] bg-white",
              icon: Mail,
              iconClass: "text-[#087f70]",
              message:
                "Email the supplier a one-time 72-hour secure link to provide their settlement bank details.",
            };

  const StatusIcon = statusConfig.icon;

  return (
    <section
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3.5",
        statusConfig.containerClass,
        className,
      )}
    >
      <div role="status" className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusIcon className={cn("h-4 w-4 shrink-0", statusConfig.iconClass)} />
          <h2 className="text-[13px] font-bold text-[#10231d]">
            External Supplier Bank Details
          </h2>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
              statusConfig.badgeClass,
            )}
          >
            {statusConfig.badge}
          </span>
        </div>
        <p className="text-[12px] leading-relaxed text-[#52605b]">
          {statusConfig.message}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {isSubmitted ? (
          <Button
            type="button"
            disabled={reviewMutation.isPending}
            onClick={() => void handleOpenReview()}
            className="h-9 gap-1.5 rounded-[8px] bg-[#087f70] text-[12px] font-semibold text-white hover:bg-[#076b5e]"
          >
            {reviewMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading...
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                Review &amp; Confirm Bank Details
              </>
            )}
          </Button>
        ) : (
          !isConfirmed && (
            <Button
              type="button"
              variant={isExpired ? "default" : "outline"}
              disabled={sendMutation.isPending}
              onClick={() => void handleSendLink()}
              className={cn(
                "h-9 gap-1.5 rounded-[8px] text-[12px] font-semibold",
                isExpired
                  ? "bg-[#087f70] text-white hover:bg-[#076b5e]"
                  : "border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8]",
              )}
            >
              {sendMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Sending...
                </>
              ) : details.status === "not_requested" ? (
                <>
                  <Mail className="h-3.5 w-3.5" />
                  Send 72h Secure Link
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Resend 72h Link
                </>
              )}
            </Button>
          )
        )}
      </div>

      <ExternalSupplierReviewDialog
        open={Boolean(review)}
        onOpenChange={(open) => {
          if (!open) setReview(null);
        }}
        legalEntityId={legalEntityId}
        externalPayeeId={externalPayeeId}
        review={review}
        onConfirmed={onConfirmed}
      />
    </section>
  );
}
