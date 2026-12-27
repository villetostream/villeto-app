import type { CreateExternalPayeeResult } from "./queries";

export function externalPayeeCreationNotice(result: Pick<CreateExternalPayeeResult, "paymentMethodType" | "invitationSent" | "invitationStatus">) {
  if (result.paymentMethodType === "manual") {
    return { level: "success", message: "External supplier created and activated." } as const;
  }
  if (result.invitationStatus === "delivery_failed") {
    return { level: "warning", message: "Supplier created. Invitation email failed. Use Resend Invitation on the supplier record." } as const;
  }
  if (result.invitationSent) {
    return { level: "success", message: "External supplier created and secure details link emailed." } as const;
  }
  return { level: "success", message: "External supplier created." } as const;
}
