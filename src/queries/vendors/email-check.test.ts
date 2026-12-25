import { describe, expect, it } from "vitest";
import {
  evaluateEmailCheckForExternalSupplier,
  evaluateEmailCheckForVendorInvite,
  normalizeEmailCheckAction,
  parseVendorNetworkEmailCheck,
} from "./email-check";

describe("vendor-network email check classification", () => {
  it("normalizes existing, link, and block action variants", () => {
    expect(normalizeEmailCheckAction("block")).toBe("block");
    expect(normalizeEmailCheckAction("blocked")).toBe("block");
    expect(normalizeEmailCheckAction("link")).toBe("link");
    expect(normalizeEmailCheckAction("existing")).toBe("existing");
    expect(normalizeEmailCheckAction("use_existing_account")).toBe("existing");
    expect(normalizeEmailCheckAction(undefined)).toBe("proceed");
  });

  it("hard-blocks an existing Villeto user email even when registeredVendor is true", () => {
    const parsed = parseVendorNetworkEmailCheck({
      available: false,
      exists: true,
      canProceed: false,
      registeredUser: true,
      registeredVendor: true,
      vendorInCompany: false,
      vendorLinkedToSelectedEntity: false,
      externalSupplier: false,
      externalSupplierInCompany: false,
      supplierLinkedToSelectedEntity: false,
      nextAction: "blocked",
      availableActions: ["blocked"],
      message:
        "This email belongs to an existing Villeto user account and cannot be used to create or invite a vendor. Use a different supplier email.",
    });

    expect(parsed.canProceed).toBe(false);
    expect(parsed.canonicalAction).toBe("block");
    expect(evaluateEmailCheckForVendorInvite(parsed)).toBe("blocked");
    expect(evaluateEmailCheckForExternalSupplier(parsed)).toBe(
      "existing_registered_vendor",
    );

    // Pure buyer user without registeredVendor is blocked in both modals
    const buyerOnly = parseVendorNetworkEmailCheck({
      ...parsed,
      registeredVendor: false,
      nextAction: "block",
    });
    expect(evaluateEmailCheckForVendorInvite(buyerOnly)).toBe("blocked");
    expect(evaluateEmailCheckForExternalSupplier(buyerOnly)).toBe("blocked");
  });

  it("routes a registered Villeto vendor (canProceed=true) to prefill in AddVendorDialog and redirects in AddExternalSupplierModal", () => {
    const parsed = parseVendorNetworkEmailCheck({
      available: false,
      exists: true,
      canProceed: true,
      registeredUser: false,
      registeredVendor: true,
      vendorInCompany: false,
      vendorLinkedToSelectedEntity: false,
      externalSupplier: false,
      externalSupplierInCompany: false,
      supplierLinkedToSelectedEntity: false,
      nextAction: "existing",
      availableActions: ["existing", "link"],
    });

    expect(evaluateEmailCheckForVendorInvite(parsed)).toBe(
      "prefill_known_vendor",
    );
    expect(evaluateEmailCheckForExternalSupplier(parsed)).toBe(
      "existing_registered_vendor",
    );
  });

  it("routes company-existing vendors and external suppliers to link when not yet in the selected entity", () => {
    const vendorInOtherEntity = parseVendorNetworkEmailCheck({
      available: false,
      exists: true,
      canProceed: true,
      registeredVendor: true,
      vendorInCompany: true,
      vendorLinkedToSelectedEntity: false,
      nextAction: "link",
      availableActions: ["link"],
    });
    expect(evaluateEmailCheckForVendorInvite(vendorInOtherEntity)).toBe(
      "link_company_vendor",
    );

    const supplierInOtherEntity = parseVendorNetworkEmailCheck({
      available: false,
      exists: true,
      canProceed: true,
      registeredVendor: false,
      externalSupplier: true,
      externalSupplierInCompany: true,
      supplierLinkedToSelectedEntity: false,
      nextAction: "link",
      availableActions: ["link"],
    });
    expect(
      evaluateEmailCheckForExternalSupplier(supplierInOtherEntity),
    ).toBe("link_company_supplier");
  });

  it("flags records already linked to the selected legal entity", () => {
    const vendorInEntity = parseVendorNetworkEmailCheck({
      available: false,
      exists: true,
      canProceed: false,
      registeredVendor: true,
      vendorInCompany: true,
      vendorLinkedToSelectedEntity: true,
      nextAction: "existing",
    });
    expect(evaluateEmailCheckForVendorInvite(vendorInEntity)).toBe(
      "existing_in_entity",
    );

    const supplierInEntity = parseVendorNetworkEmailCheck({
      available: false,
      exists: true,
      canProceed: false,
      externalSupplier: true,
      externalSupplierInCompany: true,
      supplierLinkedToSelectedEntity: true,
      nextAction: "existing",
    });
    expect(evaluateEmailCheckForExternalSupplier(supplierInEntity)).toBe(
      "existing_in_entity",
    );
  });

  it("allows brand-new available emails to proceed in both flows", () => {
    const fresh = parseVendorNetworkEmailCheck({
      available: true,
      exists: false,
      canProceed: true,
    });
    expect(evaluateEmailCheckForVendorInvite(fresh)).toBe("new_vendor");
    expect(evaluateEmailCheckForExternalSupplier(fresh)).toBe("available");
  });
});
