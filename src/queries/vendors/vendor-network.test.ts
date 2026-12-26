import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import { buildAuthorizationPolicies } from "@/features/auth/policies";
import { applyWorkspaceReadOnlyPolicies } from "@/features/entity-workspace/read-only-policies";
import { workspaceRoute } from "@/features/entity-workspace/transport";
import {
  resolveVendorLifecycleStatus,
  normalizeVendorSite,
  normalizeConnectedLegalEntities,
  normalizeVendorDocument,
  getVendorDocumentDedupeKey,
  isVendorEligibleForEntityInvitation,
  buildMasterListParams,
  buildStrictNetworkParams,
  getVendorApiErrorCode,
  getVendorApiErrorGuidance,
  isLegalEntitySelectionRequiredError,
} from "./vendor-network";

describe("vendor V2 lifecycle, sites, master directory & workspace boundaries", () => {
  it("restricts the registered tab while preserving the master and entity relationship lists", () => {
    const params = { directory: "registered" as const, page: 1, limit: 100 };
    expect(buildStrictNetworkParams(params).get("directory")).toBe("registered");
    expect(buildStrictNetworkParams({ page: 1 }).has("directory")).toBe(false);
    expect(buildMasterListParams(params).has("directory")).toBe(false);
  });

  it("prefers canonical lifecycleStatus and falls back safely for legacy payloads", () => {
    expect(
      resolveVendorLifecycleStatus({
        lifecycleStatus: "pending_vendor_action",
        status: "active",
      }),
    ).toBe("pending_vendor_action");

    expect(
      resolveVendorLifecycleStatus({
        lifecycleStatus: "pending_company_approval",
      }),
    ).toBe("pending_company_approval");

    expect(
      resolveVendorLifecycleStatus({
        onboardingStatus: "submitted",
        approvalStatus: "pending",
      }),
    ).toBe("pending_company_approval");

    expect(
      resolveVendorLifecycleStatus({
        status: "Active",
        approvalStatus: "approved",
      }),
    ).toBe("active");

    expect(
      resolveVendorLifecycleStatus({
        approvalStatus: "approved",
        deactivatedAt: "2026-10-01T00:00:00Z",
      }),
    ).toBe("inactive");
  });

  it("normalizes both address and addressLine1 on V2 vendor sites", () => {
    const fromAddress = normalizeVendorSite({
      vendorSiteId: "site-1",
      vendorId: "vendor-1",
      code: "LAGOS-HQ",
      name: "Lagos Head Office",
      address: "10 Marina Road",
      city: "Lagos",
      stateOrProvince: "Lagos",
      countryCode: "NG",
      isPrimary: true,
      isAttachedToEntity: true,
      legalEntityCount: 2,
      legalEntities: [
        { legalEntityId: "le-1", legalName: "Entity A" },
        { legalEntityId: "le-2", legalName: "Entity B" },
      ],
    });

    expect(fromAddress.addressLine1).toBe("10 Marina Road");
    expect(fromAddress.isPrimary).toBe(true);
    expect(fromAddress.isAssignedToLegalEntity).toBe(true);
    expect(fromAddress.legalEntityCount).toBe(2);
    expect(fromAddress.legalEntities).toHaveLength(2);

    const fromAddressLine1 = normalizeVendorSite({
      siteId: "site-2",
      code: "ABUJA-WH",
      name: "Abuja Warehouse",
      addressLine1: "25 Central Avenue",
      status: "inactive",
      isAssignedToLegalEntity: false,
    });

    expect(fromAddressLine1.vendorSiteId).toBe("site-2");
    expect(fromAddressLine1.addressLine1).toBe("25 Central Avenue");
    expect(fromAddressLine1.status).toBe("inactive");
    expect(fromAddressLine1.isAssignedToLegalEntity).toBe(false);
  });

  it("extracts connected legal entities from V2 master detail or legacy relationships", () => {
    const v2 = normalizeConnectedLegalEntities({
      legalEntityCount: 2,
      legalEntities: [
        { legalEntityId: "le-a", legalName: "Entity A" },
        { legalEntityId: "le-b", legalName: "Entity B" },
      ],
    });
    expect(v2.legalEntityCount).toBe(2);
    expect(v2.legalEntities.map((e) => e.legalEntityId)).toEqual([
      "le-a",
      "le-b",
    ]);

    const legacy = normalizeConnectedLegalEntities({
      entityRelationships: [
        { legalEntity: { legalEntityId: "le-x", legalName: "Entity X" } },
      ],
    });
    expect(legacy.legalEntityCount).toBe(1);
    expect(legacy.legalEntities[0].legalName).toBe("Entity X");
  });

  it("detects LEGAL_ENTITY_SELECTION_REQUIRED error payloads", () => {
    const axiosErr = new AxiosError(
      "Bad Request",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 400,
        statusText: "Bad Request",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          code: "LEGAL_ENTITY_SELECTION_REQUIRED",
          message: "Select a legal entity before sending invitation",
        },
      },
    );
    expect(isLegalEntitySelectionRequiredError(axiosErr)).toBe(true);
    expect(isLegalEntitySelectionRequiredError(new Error("Other"))).toBe(false);
  });

  it("exposes vendor.master_list.manage in policies and preserves it in All mode", () => {
    const policies = buildAuthorizationPolicies({
      schemaVersion: 1,
      revision: "master-list-test",
      capabilityGrants: [],
      permissions: ["vendor.directory.read", "vendor.master_list.manage"],
    });
    expect(policies.vendors.canManageMasterList).toBe(true);
    expect(
      applyWorkspaceReadOnlyPolicies(policies, true).vendors
        .canManageMasterList,
    ).toBe(true);
  });

  it("keeps master directory & entity-invitation endpoints outside global workspace mutation blocking while scoping My Vendors", () => {
    expect(workspaceRoute("/vendor-network/vendors")).toBe(true);
    expect(workspaceRoute("/vendor-network/vendors/v-1")).toBe(true);
    expect(workspaceRoute("/vendor-network/administration/vendors")).toBe(false);
    expect(workspaceRoute("/vendor-network/administration/vendors/v-1")).toBe(
      false,
    );
    expect(
      workspaceRoute("/vendor-network/v2/entity-invitations", "POST"),
    ).toBe(false);
  });

  it("normalizes enriched company site projection fields and per-entity assignments (§9.4)", () => {
    const site = normalizeVendorSite({
      vendorSiteId: "ce03d2c9-9762-4372-a5f0-15783e1ca39e",
      vendorId: "c369d49d-1ffd-48f3-a508-6cf56f70eec3",
      code: "LAGOS-HQ",
      name: "Lagos Head Office",
      addressLine1: "10 Marina Road",
      status: "active",
      isPrimary: true,
      legalEntityCount: 1,
      isAssignedToLegalEntity: true,
      relationshipId: "b33fe70c-ab21-40b2-9759-2c20cd7c7b89",
      sitePurposes: ["invoicing", "purchasing"],
      purchasingEnabled: true,
      invoicingEnabled: true,
      paymentEnabled: false,
      legalEntities: [
        {
          relationshipId: "b33fe70c-ab21-40b2-9759-2c20cd7c7b89",
          legalEntityId: "aa8a7cb0-ef7a-44f5-a867-b4a0e644a116",
          legalName: "Cristos Secondary Limited",
          purposes: ["invoicing", "purchasing"],
          assignments: [
            {
              assignmentId: "50000000-0000-4000-8000-000000000006",
              vendorEntitySiteAssignmentId: "50000000-0000-4000-8000-000000000006",
              purpose: "purchasing",
              status: "active",
              effectiveFrom: "2026-12-01T09:00:00.000Z",
              effectiveTo: null,
            },
          ],
          purchasingEnabled: true,
          invoicingEnabled: true,
          paymentEnabled: false,
        },
      ],
    });

    expect(site.relationshipId).toBe("b33fe70c-ab21-40b2-9759-2c20cd7c7b89");
    expect(site.sitePurposes).toEqual(["invoicing", "purchasing"]);
    expect(site.purchasingEnabled).toBe(true);
    expect(site.paymentEnabled).toBe(false);
    expect(site.legalEntities[0].purposes).toEqual(["invoicing", "purchasing"]);
    expect(site.legalEntities[0].assignments).toHaveLength(1);
    expect(site.legalEntities[0].assignments?.[0].assignmentId).toBe(
      "50000000-0000-4000-8000-000000000006",
    );
  });

  it("normalizes reusable vendor documents and deduplicates by document type (§6.1 & §7)", () => {
    const doc = normalizeVendorDocument({
      documentId: "60000000-0000-4000-8000-000000000007",
      scope: "onboarding",
      requestKey: "cac_certificate",
      label: "CAC certificate",
      originalName: "cac-certificate.pdf",
      mimeType: "application/pdf",
      fileSize: 428201,
      fileUrl: "https://cdn.example/vendor/cac-certificate.pdf",
      uploadedAt: "2026-12-01T10:00:00.000Z",
      legalEntityCount: 1,
      legalEntities: [
        {
          legalEntityId: "aa8a7cb0-ef7a-44f5-a867-b4a0e644a116",
          legalName: "Cristos Secondary Limited",
          relationshipId: "b33fe70c-ab21-40b2-9759-2c20cd7c7b89",
        },
      ],
    });

    expect(doc.documentId).toBe("60000000-0000-4000-8000-000000000007");
    expect(doc.scope).toBe("onboarding");
    expect(doc.legalEntityCount).toBe(1);
    expect(doc.legalEntities[0].legalName).toBe("Cristos Secondary Limited");
    expect(getVendorDocumentDedupeKey(doc)).toBe("cac_certificate");

    const swaggerDoc = normalizeVendorDocument({
      scope: "company_specific",
      fileUrl: "https://cdn.example/tax_certificate.pdf",
      fileSize: 61854,
      mimeType: "application/pdf",
      uploadedAt: "2026-11-12T07:25:54.047",
      documentType: "tax_certificate",
      originalName: "Villeto_Legal_Entity_Proposal.pdf",
      vendorDocumentId: "6e2cdd63-0a42-40bf-82d8-b20afac992de",
    });

    expect(swaggerDoc.documentId).toBe("6e2cdd63-0a42-40bf-82d8-b20afac992de");
    expect(swaggerDoc.label).toBe("Tax Certificate");
    expect(swaggerDoc.originalName).toBe("Villeto_Legal_Entity_Proposal.pdf");
    expect(getVendorDocumentDedupeKey(swaggerDoc)).toBe("tax_certificate");
  });

  it("evaluates entity invitation eligibility and builds canonical master list filters (§4.1)", () => {
    expect(
      isVendorEligibleForEntityInvitation({ entityInvitationEligible: true }),
    ).toBe(true);
    expect(
      isVendorEligibleForEntityInvitation({ entityInvitationEligible: false }),
    ).toBe(false);
    expect(
      isVendorEligibleForEntityInvitation({
        lifecycleStatus: "active",
        approvalStatus: "approved",
        onboardingStatus: "completed",
      }),
    ).toBe(true);
    expect(
      isVendorEligibleForEntityInvitation({
        lifecycleStatus: "rejected",
        approvalStatus: "rejected",
      }),
    ).toBe(false);

    const params = buildMasterListParams({
      page: 1,
      limit: 20,
      search: "supplies",
      entityInvitationEligible: true,
      status: "Active",
    });
    expect(params.get("search")).toBe("supplies");
    expect(params.get("entityInvitationEligible")).toBe("true");
    expect(params.get("status")).toBe("Active");
  });

  it("maps canonical §13 error codes to actionable guidance", () => {
    const reopenErr = new AxiosError(
      "Bad Request",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 400,
        statusText: "Bad Request",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { code: "VENDOR_REOPEN_NOT_ALLOWED" },
      },
    );
    expect(getVendorApiErrorCode(reopenErr)).toBe("VENDOR_REOPEN_NOT_ALLOWED");
    expect(getVendorApiErrorGuidance(reopenErr).message).toContain(
      "company-rejected vendors",
    );
  });
});
