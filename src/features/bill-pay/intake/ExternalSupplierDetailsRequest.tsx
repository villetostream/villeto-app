"use client";

import { useEffect, useState } from "react";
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
  useResendExternalSupplierInvitation,
  useReviewExternalSupplierBankDetails,
  useSendExternalSupplierInvitation,
  type ExternalSupplierBankReview,
} from "../external-payees/queries";
import {
  canResendInvitation,
  canSendFirstInvitation,
  INVITATION_STATUS_META,
  type ExternalSupplierStatus,
} from "../external-payees/status";
import { ExternalSupplierReviewDialog } from "../external-payees/ExternalSupplierReviewDialog";

interface ExternalSupplierDetailsRequestProps {
  externalPayeeId: string;
  legalEntityId: string;
  supplierName?: string;
  supplierStatus?: ExternalSupplierStatus;
  className?: string;
  onConfirmed?: () => void;
}

function formatExpiryTimestamp(raw?: string | null): string {
  if (!raw) return "";
  const parsed = parseISO(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return format(parsed, "dd MMM yyyy, h:mm a");
}

export function ExternalSupplierDetailsRequest({
  externalPayeeId,
  legalEntityId,
  supplierName,
  supplierStatus,
  className,
  onConfirmed,
}: ExternalSupplierDetailsRequestProps) {
  const [review, setReview] = useState<ExternalSupplierBankReview | null>(null);

  const invitation = useExternalSupplierInvitation(
    legalEntityId,
    externalPayeeId,
  );
  const sendMutation = useSendExternalSupplierInvitation();
  const resendMutation = useResendExternalSupplierInvitation();
  const reviewMutation = useReviewExternalSupplierBankDetails();

  // Section 12: clear sensitive bank review state when entity/supplier changes or component unmounts
  useEffect(() => {
    setReview(null);
    return () => {
      setReview(null);
    };
  }, [legalEntityId, externalPayeeId]);

  const details = invitation.data;

  const isPendingConfirmation =
    supplierStatus === "pending_confirmation" ||
    (details?.status === "completed" &&
      details?.destinationStatus === "pending");

  const isActiveConfirmed =
    supplierStatus === "active" ||
    (details?.status === "completed" &&
      details?.destinationStatus === "active");

  if (
    !details ||
    (!details.enabled && !isPendingConfirmation && !isActiveConfirmed)
  ) {
    return null;
  }

  const allowFirstSend =
    !isPendingConfirmation &&
    !isActiveConfirmed &&
    canSendFirstInvitation(details.status, details.enabled);
  const allowResend =
    !isPendingConfirmation &&
    !isActiveConfirmed &&
    details.enabled &&
    canResendInvitation(details.status);

  const invitationBadge = INVITATION_STATUS_META[details.status];

  async function handleSendFirstLink() {
    try {
      await sendMutation.mutateAsync({ legalEntityId, externalPayeeId });
      toast.success("Secure supplier details link emailed.");
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not email the supplier details link."),
      );
    }
  }

  async function handleResendLink() {
    try {
      await resendMutation.mutateAsync({ legalEntityId, externalPayeeId });
      toast.success("A new secure supplier details link has been emailed.");
    } catch (error) {
      toast.error(
        getApiErrorMessage(
          error,
          "Could not resend the supplier details link.",
        ),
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
      void invitation.refetch();
    }
  }

  const statusConfig = isActiveConfirmed
    ? {
        badge: "Active & Confirmed",
        badgeClass: "bg-emerald-100 text-emerald-800",
        containerClass: "border-[#c8ece4] bg-[#f0faf8]/70",
        icon: CheckCircle2,
        iconClass: "text-[#087f70]",
        message: `Bank details${
          details.maskedIdentifier ? ` (${details.maskedIdentifier})` : ""
        } have been confirmed by Finance. This supplier is active for Bill Pay.`,
      }
    : isPendingConfirmation
      ? {
          badge: "Awaiting confirmation",
          badgeClass: "bg-blue-100 text-blue-900",
          containerClass: "border-blue-200 bg-blue-50/50",
          icon: ShieldCheck,
          iconClass: "text-blue-700",
          message: `The supplier submitted bank details${
            details.maskedIdentifier ? ` (${details.maskedIdentifier})` : ""
          }. Review and independently confirm the account to activate this supplier.`,
        }
      : details.status === "expired"
        ? {
            badge: invitationBadge.label,
            badgeClass: invitationBadge.badgeClass,
            containerClass: "border-rose-200 bg-rose-50/50",
            icon: ShieldAlert,
            iconClass: "text-rose-700",
            message:
              "The previous secure link expired before the supplier submitted details. Resend a new link.",
          }
        : details.status === "delivery_failed"
          ? {
              badge: invitationBadge.label,
              badgeClass: invitationBadge.badgeClass,
              containerClass: "border-rose-200 bg-rose-50/50",
              icon: ShieldAlert,
              iconClass: "text-rose-700",
              message:
                "Email delivery of the secure link could not be confirmed. Resend the invitation when ready.",
            }
          : details.status === "revoked"
            ? {
                badge: invitationBadge.label,
                badgeClass: invitationBadge.badgeClass,
                containerClass: "border-black/[0.08] bg-[#f9faf9]",
                icon: ShieldAlert,
                iconClass: "text-[#68726d]",
                message:
                  "The previous invitation link was revoked and can no longer be used.",
              }
            : details.status === "sent"
              ? {
                  badge: invitationBadge.label,
                  badgeClass: invitationBadge.badgeClass,
                  containerClass: "border-amber-200 bg-amber-50/40",
                  icon: Clock,
                  iconClass: "text-amber-700",
                  message: `Waiting for supplier${
                    supplierName ? ` (${supplierName})` : ""
                  } to submit details.${
                    details.expiresAt
                      ? ` Link expires ${formatExpiryTimestamp(details.expiresAt)}.`
                      : ""
                  }`,
                }
              : {
                  badge: invitationBadge.label,
                  badgeClass: invitationBadge.badgeClass,
                  containerClass: "border-black/[0.08] bg-white",
                  icon: Mail,
                  iconClass: "text-[#087f70]",
                  message:
                    "Email the supplier a secure one-time link to provide their settlement bank details.",
                };

  const StatusIcon = statusConfig.icon;
  const isSending = sendMutation.isPending || resendMutation.isPending;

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
          <StatusIcon
            className={cn("h-4 w-4 shrink-0", statusConfig.iconClass)}
          />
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
        {isPendingConfirmation ? (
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
                Review &amp; Confirm
              </>
            )}
          </Button>
        ) : allowFirstSend ? (
          <Button
            type="button"
            variant="outline"
            disabled={isSending}
            onClick={() => void handleSendFirstLink()}
            className="h-9 gap-1.5 rounded-[8px] border-[#087f70]/40 text-[12px] font-semibold text-[#087f70] hover:bg-[#f0faf8]"
          >
            {isSending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Mail className="h-3.5 w-3.5" />
                Send Invitation
              </>
            )}
          </Button>
        ) : allowResend ? (
          <Button
            type="button"
            disabled={isSending}
            onClick={() => void handleResendLink()}
            className="h-9 gap-1.5 rounded-[8px] bg-[#087f70] text-[12px] font-semibold text-white hover:bg-[#076b5e]"
          >
            {isSending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Resending...
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                Resend Invitation
              </>
            )}
          </Button>
        ) : null}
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
