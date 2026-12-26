import { describe, expect, it } from "vitest";
import {
  canResendInvitation,
  canSendFirstInvitation,
  isExternalSupplierReady,
  normalizeExternalSupplierStatus,
  normalizeInvitationStatus,
  parseDraftIncompleteErrors,
  supplierAction,
} from "./status";

describe("external supplier status helpers", () => {
  it("evaluates supplier readiness strictly from top-level effective status", () => {
    expect(isExternalSupplierReady({ status: "active" })).toBe(true);
    expect(isExternalSupplierReady({ status: "pending" })).toBe(false);
    expect(isExternalSupplierReady({ status: "pending_confirmation" })).toBe(
      false,
    );
    expect(isExternalSupplierReady({ status: "inactive" })).toBe(false);
    expect(isExternalSupplierReady({ status: "archived" })).toBe(false);
    expect(isExternalSupplierReady({ status: "manually_confirmed" })).toBe(
      true,
    );
    expect(isExternalSupplierReady(null)).toBe(false);
  });

  it("maps each effective supplier status to the recommended primary action", () => {
    expect(supplierAction("pending")).toBe("view_invitation");
    expect(supplierAction("pending_confirmation")).toBe("review_and_confirm");
    expect(supplierAction("active")).toBe("select_supplier");
    expect(supplierAction("inactive")).toBe("view_only");
    expect(supplierAction("archived")).toBe("view_only");
  });

  it("enables resend only for expired and delivery_failed invitations", () => {
    expect(canResendInvitation("expired")).toBe(true);
    expect(canResendInvitation("delivery_failed")).toBe(true);
    expect(canResendInvitation("sent")).toBe(false);
    expect(canResendInvitation("completed")).toBe(false);
    expect(canResendInvitation("revoked")).toBe(false);
    expect(canResendInvitation("not_requested")).toBe(false);
  });

  it("allows first send only when not_requested and enabled", () => {
    expect(canSendFirstInvitation("not_requested", true)).toBe(true);
    expect(canSendFirstInvitation("not_requested", false)).toBe(false);
    expect(canSendFirstInvitation("sent", true)).toBe(false);
    expect(canSendFirstInvitation("expired", true)).toBe(false);
  });

  it("normalizes legacy and current status strings safely", () => {
    expect(normalizeExternalSupplierStatus("pending_confirmation")).toBe(
      "pending_confirmation",
    );
    expect(normalizeExternalSupplierStatus("submitted")).toBe(
      "pending_confirmation",
    );
    expect(normalizeInvitationStatus("delivery_failed")).toBe(
      "delivery_failed",
    );
    expect(normalizeInvitationStatus("submitted")).toBe("completed");
  });

  it("parses EXTERNAL_PAYEE_DRAFT_INCOMPLETE field errors", () => {
    const error = {
      response: {
        data: {
          code: "EXTERNAL_PAYEE_DRAFT_INCOMPLETE",
          message: "Complete the required supplier details before submitting.",
          fields: [
            {
              field: "contactEmail",
              messages: ["contactEmail must be an email"],
            },
            {
              field: "accountNumber",
              messages: ["accountNumber is required"],
            },
          ],
        },
      },
    };

    const parsed = parseDraftIncompleteErrors(error);
    expect(parsed.isIncomplete).toBe(true);
    expect(parsed.fieldErrors).toEqual({
      contactEmail: "contactEmail must be an email",
      accountNumber: "accountNumber is required",
    });
  });
});
