import { describe, expect, it } from "vitest";
import { externalPayeeCreationNotice } from "./creation-notice";

describe("supplier creation delivery outcome", () => {
  it("reports a saved supplier and an explicit retry action when delivery failed", () => {
    const notice = externalPayeeCreationNotice({ paymentMethodType: "link", invitationSent: false, invitationStatus: "delivery_failed" });
    expect(notice.level).toBe("warning");
    expect(notice.message).toContain("Supplier created");
    expect(notice.message).toContain("Resend Invitation");
    expect(notice.message).not.toContain("link emailed");
  });
  it("only claims email delivery for a confirmed send", () => {
    expect(externalPayeeCreationNotice({ paymentMethodType: "link", invitationSent: true, invitationStatus: "sent" }).message).toContain("link emailed");
    expect(externalPayeeCreationNotice({ paymentMethodType: "link", invitationSent: false, invitationStatus: "not_requested" }).message).toBe("External supplier created.");
  });
  it("keeps manual activation separate from email delivery", () => {
    expect(externalPayeeCreationNotice({ paymentMethodType: "manual", invitationSent: false }).message).toContain("activated");
  });
});
