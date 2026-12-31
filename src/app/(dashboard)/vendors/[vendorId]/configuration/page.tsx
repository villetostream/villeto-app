"use client";

import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { Skeleton } from "@/components/ui/skeleton";
import { VendorLegalEntityPanel } from "@/components/vendors/VendorLegalEntityPanel";
import { useAxios } from "@/hooks/useAxios";
import { useAuthStore } from "@/stores/auth-stores";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useVendorNetworkDetail,
  useMasterVendorDetail,
  useVendorSitesV2,
  useVendorEntityRelationships,
  useVendorReview,
  useApproveEntityRelationshipV2,
  useVendorStatusUpdate,
  resolveVendorLifecycleStatus,
  normalizeConnectedLegalEntities,
  deriveVendorRelationshipState,
  type RawEntityRelationship,
} from "@/queries/vendors/vendor-network";
import { DeactivateVendorOrgDialog } from "@/components/vendors/DeactivateVendorOrgDialog";
import {
  asArray,
  asRecord,
  getApiErrorMessage,
  getString,
  isRecord,
} from "@/lib/types/api-error";
import { toast } from "sonner";
import { logger } from "@/lib/logger";

function VendorConfigurationPage() {
  const { vendorId } = useParams() as { vendorId: string };
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromMaster = searchParams.get("from") === "master";
  const axiosInstance = useAxios();
  const policies = useAuthorizationPolicies();
  const workspaceSelection = useEntityWorkspaceStore((s) => s.selection);

  const { setBackHandler, clearBackHandler } = useHeaderBackStore();

  const canManageMasterList = useAuthStore(
    (state) =>
      state.can("vendor.master_list", "manage") ||
      state.can("vendor.entity_configuration", "manage"),
  );

  const [relationshipOverride, setRelationshipOverride] = useState<
    string | null
  >(null);
  const [deactivateOrgModalOpen, setDeactivateOrgModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // Use the exact same cached queries as the Profile page to avoid duplicate/blocking requests
  const { data: vendorResponse, isLoading: isVendorLoading } =
    useVendorNetworkDetail(vendorId, { enabled: !fromMaster });
  const { data: masterResponse, isLoading: isMasterLoading } =
    useMasterVendorDetail(vendorId, fromMaster && canManageMasterList);
  const { data: vendorSites = [] } = useVendorSitesV2(vendorId);
  const { data: entityRelationships = [] } = useVendorEntityRelationships(
    vendorId,
    !fromMaster,
  );

  const reviewMutation = useVendorReview(vendorId);
  const relationshipApprovalMutation = useApproveEntityRelationshipV2(vendorId);
  const statusMutation = useVendorStatusUpdate(vendorId);

  const rawVendor = asRecord(vendorResponse?.data ?? vendorResponse);
  const rawMaster = asRecord(masterResponse?.data ?? masterResponse);
  const merged = { ...rawMaster, ...rawVendor };
  const profile = asRecord(merged.profile);
  const business = asRecord(merged.businessDetails);

  const vendorDisplayName =
    getString(business.legalName) ||
    getString(merged.legalName) ||
    getString(profile.legalName) ||
    getString(business.displayName) ||
    getString(merged.displayName) ||
    getString(profile.displayName) ||
    "Vendor";

  const vendorDisplayEmail =
    getString(business.email) ||
    getString(merged.email) ||
    getString(profile.email) ||
    "";

  const vendorInitials = useMemo(() => {
    if (!vendorDisplayName || vendorDisplayName === "Vendor") return "VD";
    const parts = vendorDisplayName.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return vendorDisplayName.slice(0, 2).toUpperCase();
  }, [vendorDisplayName]);

  const activeEntityId =
    workspaceSelection && workspaceSelection !== "all"
      ? workspaceSelection
      : null;

  const { legalEntities: connectedLegalEntities } = useMemo(
    () =>
      normalizeConnectedLegalEntities(
        Object.keys(rawMaster).length > 0 ? rawMaster : rawVendor,
      ),
    [rawMaster, rawVendor],
  );

  const activeRelationship = useMemo(() => {
    if (!activeEntityId) return null;
    const found = entityRelationships.find((r) => {
      const le = r.legalEntity;
      return (
        le?.legalEntityId === activeEntityId ||
        r.legalEntityId === activeEntityId
      );
    });
    if (found) return found;

    const rels = asArray(rawVendor.entityRelationships).filter(isRecord);
    const matched = rels.find((rel) => {
      const le = asRecord(rel.legalEntity);
      return (
        getString(le.legalEntityId) === activeEntityId ||
        getString(rel.legalEntityId) === activeEntityId
      );
    });
    return (matched as unknown as RawEntityRelationship) || null;
  }, [entityRelationships, rawVendor, activeEntityId]);

  const activeEntitySummary = useMemo(() => {
    if (!activeEntityId) return null;
    return (
      connectedLegalEntities.find((e) => e.legalEntityId === activeEntityId) ||
      null
    );
  }, [connectedLegalEntities, activeEntityId]);

  const activeEntityRelationshipId = useMemo(() => {
    if (activeRelationship?.vendorEntityRelationshipId) {
      return activeRelationship.vendorEntityRelationshipId;
    }
    if (activeEntitySummary?.vendorEntityRelationshipId) {
      return activeEntitySummary.vendorEntityRelationshipId;
    }
    const directId =
      getString(rawVendor.vendorEntityRelationshipId) ||
      getString(rawVendor.relationshipId);
    if (directId) return directId;
    return null;
  }, [activeRelationship, activeEntitySummary, rawVendor]);

  const lifecycleStatus = useMemo(
    () =>
      resolveVendorLifecycleStatus(
        Object.keys(rawVendor).length > 0 ? rawVendor : rawMaster,
      ),
    [rawVendor, rawMaster],
  );

  const derivedRelationship = useMemo(
    () =>
      deriveVendorRelationshipState({
        relationshipOverride,
        relationshipParam: searchParams.get("relationship"),
        activeEntityId,
        connectedLegalEntities,
        activeRelationship,
        activeEntitySummary,
        rawVendor,
        lifecycleStatus,
      }),
    [
      relationshipOverride,
      searchParams,
      activeEntityId,
      connectedLegalEntities,
      activeRelationship,
      activeEntitySummary,
      rawVendor,
      lifecycleStatus,
    ],
  );

  const rawRelationships = asArray(
    rawVendor.entityRelationships || rawMaster.entityRelationships,
  ).filter(isRecord);

  const handleApproveVendor = async () => {
    try {
      if (activeEntityRelationshipId) {
        await relationshipApprovalMutation.mutateAsync({
          relationshipId: activeEntityRelationshipId,
          decision: "approved",
          reason: "Compliance checks completed",
        });
      } else {
        const activeSiteIds = vendorSites
          .filter((s) => s.status === "active")
          .map((s) => s.vendorSiteId);
        await reviewMutation.mutateAsync({
          decision: "approve",
          ...(activeSiteIds.length > 0 ? { siteIds: activeSiteIds } : {}),
        });
      }
      toast.success(`${vendorDisplayName} has been approved.`);
      setRelationshipOverride("connected");
    } catch (err) {
      logger.error("Failed to approve vendor:", err);
      toast.error(getApiErrorMessage(err, "Failed to approve vendor."));
    }
  };

  const handleRejectVendor = async () => {
    if (!rejectReason.trim()) {
      toast.error("Provide a reason so the vendor knows what to correct.");
      return;
    }
    try {
      if (activeEntityRelationshipId) {
        await relationshipApprovalMutation.mutateAsync({
          relationshipId: activeEntityRelationshipId,
          decision: "rejected",
          reason: rejectReason.trim(),
        });
      } else {
        await reviewMutation.mutateAsync({
          decision: "rejected",
          note: rejectReason.trim(),
          reason: rejectReason.trim(),
        });
      }
      toast.success("Vendor submission returned for correction.");
      setRejectModalOpen(false);
      setRejectReason("");
      setRelationshipOverride("pending_connection");
    } catch (err) {
      logger.error("Failed to reject vendor:", err);
      toast.error(getApiErrorMessage(err, "Failed to reject vendor."));
    }
  };

  const handleReactivateVendor = async () => {
    try {
      await statusMutation.mutateAsync({
        status: "Active",
        legalEntityId: activeEntityId,
        organizationWide: fromMaster,
      });
      toast.success(
        fromMaster
          ? "Vendor reactivated across the company."
          : "Vendor relationship reactivated.",
      );
      setRelationshipOverride("connected");
    } catch (err) {
      logger.error("Failed to reactivate vendor:", err);
      toast.error(getApiErrorMessage(err, "Failed to reactivate vendor."));
    }
  };

  const isActionPending =
    reviewMutation.isPending ||
    relationshipApprovalMutation.isPending ||
    statusMutation.isPending;

  const profileHref = fromMaster
    ? `/vendors/${vendorId}?from=master`
    : `/vendors/${vendorId}`;

  useEffect(() => {
    setBackHandler(() => {
      router.push(profileHref);
    });
    return () => {
      clearBackHandler();
    };
  }, [profileHref, router, setBackHandler, clearBackHandler]);

  useEffect(() => {
    if (
      fromMaster ||
      searchParams.get("relationship") === "not_connected"
    ) {
      router.replace(profileHref);
    }
  }, [fromMaster, searchParams, profileHref, router]);

  // Guard: redirect to profile if vendor is not yet approved/connected.
  // Only redirect after data has loaded to avoid false redirects during hydration.
  const hasVendorData = Object.keys(merged).length > 0;
  useEffect(() => {
    if (!hasVendorData) return; // still loading
    if (derivedRelationship !== "connected") {
      router.replace(profileHref);
    }
  }, [hasVendorData, derivedRelationship, profileHref, router]);

  const isInitialLoading =
    isVendorLoading &&
    (canManageMasterList ? isMasterLoading : true) &&
    Object.keys(merged).length === 0;

  if (isInitialLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-1/3" />
        <Skeleton className="h-10 w-56 rounded-[10px]" />
        <Skeleton className="h-[420px] w-full rounded-[14px]" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* ── Sticky Unified Vendor Header & Sub Navigation Tabs ── */}
      <div className="sticky -top-3 sm:-top-5 lg:-top-6 z-20 -mx-3 px-3 -mt-3 pt-3 sm:-mx-5 sm:px-5 sm:-mt-5 sm:pt-5 lg:-mx-6 lg:px-6 lg:-mt-6 lg:pt-6 pb-4 bg-[#f4f7f5]/95 backdrop-blur-xs space-y-5">
        {/* ── Unified Vendor Header matching Profile page ── */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-full bg-[#dff5ef] text-[#087f70] flex items-center justify-center font-bold text-[18px] shrink-0">
              {vendorInitials}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[20px] font-bold text-[#0b100e]">
                  {vendorDisplayName}
                </h1>
                {derivedRelationship === "not_connected" ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#f5f7f6] text-[#68726d] border border-black/[0.08]">
                    Not connected
                  </span>
                ) : derivedRelationship === "pending_connection" ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#fff9e6] text-[#b27b00] border border-[#ffe099]">
                    Pending connection
                  </span>
                ) : derivedRelationship === "under_review" ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#fff9e6] text-[#b27b00] border border-[#ffe099]">
                    Under Review
                  </span>
                ) : derivedRelationship === "invited" ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#f5f7f6] text-[#68726d] border border-black/[0.08]">
                    Invited
                  </span>
                ) : derivedRelationship === "rejected" ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#fdf2f2] text-[#d33d44] border border-[#fbd5d5]">
                    Rejected
                  </span>
                ) : derivedRelationship === "suspended" ||
                  derivedRelationship === "inactive" ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#fdf2f2] text-[#d33d44] border border-[#fbd5d5]">
                    {derivedRelationship === "inactive"
                      ? "Inactive"
                      : "Suspended"}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#e7f6f2] text-[#087f70] border border-[#c8ece4]">
                    {fromMaster ? "Connected" : "Active"}
                  </span>
                )}
              </div>

              <p className="text-[13px] text-[#68726d] mt-0.5">
                {vendorDisplayEmail}
              </p>

              {derivedRelationship === "connected" && (
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/vendors/${vendorId}/transactions`)
                  }
                  className="h-8 px-3.5 rounded-[6px] bg-[#00a389] hover:bg-[#008f78] text-white text-[12px] font-semibold flex items-center gap-1.5 transition-colors mt-2.5 cursor-pointer shadow-2xs"
                >
                  <span>View transaction history</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Action Buttons Top Right */}
          <div className="flex flex-wrap items-center gap-3">
            {derivedRelationship === "pending_connection" ? (
              <span className="h-10 px-4 inline-flex items-center rounded-[8px] bg-[#fff9e6] text-[#b27b00] border border-[#ffe099] text-[12px] font-semibold">
                Awaiting vendor acceptance
              </span>
            ) : derivedRelationship === "under_review" ? (
              <>
                {policies.vendors.canReject && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => setRejectModalOpen(true)}
                    className="h-10 px-5 rounded-[8px] border border-[#d33d44] text-[#d33d44] hover:bg-[#fdf2f2] text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Return for correction
                  </button>
                )}
                {policies.vendors.canApprove && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void handleApproveVendor()}
                    className="h-10 px-5 rounded-[8px] bg-[#00a389] hover:bg-[#008f78] text-white text-[13px] font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50 flex items-center gap-2"
                  >
                    {isActionPending && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    Approve vendor
                  </button>
                )}
              </>
            ) : derivedRelationship === "suspended" ||
              derivedRelationship === "inactive" ? (
              policies.vendors.canActivate && (
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => void handleReactivateVendor()}
                  className="h-10 px-5 rounded-[8px] bg-[#00a389] hover:bg-[#008f78] text-white text-[13px] font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  Reactivate vendor
                </button>
              )
            ) : derivedRelationship === "connected" ? (
              policies.vendors.canDeactivate && (
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => setDeactivateOrgModalOpen(true)}
                  className="h-10 px-5 rounded-[8px] bg-[#d33d44] hover:bg-[#be2f36] text-white text-[13px] font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  Deactivate vendor
                </button>
              )
            ) : null}
          </div>
        </div>

        {/* Sub Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#f5f7f6] w-fit">
          <Link
            href={profileHref}
            className="px-5 py-1.5 rounded-[8px] text-[13px] font-medium text-[#68726d] hover:text-[#0b100e] transition-colors"
          >
            Profile
          </Link>
          <span className="px-5 py-1.5 rounded-[8px] bg-white text-[13px] font-semibold text-[#0b100e] shadow-xs">
            Entity configuration
          </span>
        </div>
      </div>

      <VendorLegalEntityPanel
        vendorId={vendorId}
        axiosInstance={axiosInstance}
        initialSites={vendorSites as any}
        initialRelationships={rawRelationships as any}
      />

      <DeactivateVendorOrgDialog
        open={deactivateOrgModalOpen}
        onClose={() => setDeactivateOrgModalOpen(false)}
        vendorId={vendorId}
        vendorName={vendorDisplayName}
        organizationWide={fromMaster}
        legalEntityId={activeEntityId}
      />

      <Dialog
        open={rejectModalOpen}
        onOpenChange={(val) => !val && setRejectModalOpen(false)}
      >
        <DialogContent className="max-w-[460px] p-6 rounded-[18px] bg-white border border-black/[0.08]">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-[18px] font-bold text-[#0b100e]">
              Return vendor submission for correction?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#68726d]">
              The relationship will return to{" "}
              <span className="font-semibold text-[#0b100e]">
                pending vendor action
              </span>{" "}
              so {vendorDisplayName} can update its documents, banking, or
              payment terms and resubmit.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="config-vendor-reject-reason"
                className="text-[13px] font-medium text-[#0b100e] block"
              >
                Reason <span className="text-[#84908a]">(Required)</span>
              </label>
              <textarea
                id="config-vendor-reject-reason"
                rows={4}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. The requested tax clearance certificate has expired"
                className="w-full p-3.5 rounded-[8px] border border-black/[0.12] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#d33d44] resize-none"
              />
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="h-10 px-5 rounded-[8px] border border-black/[0.15] bg-white text-[13px] font-semibold text-[#0b100e] hover:bg-[#f5f7f6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || isActionPending}
                onClick={() => void handleRejectVendor()}
                className="h-10 px-5 rounded-[8px] bg-[#d33d44] hover:bg-[#be2f36] text-white text-[13px] font-semibold disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                {isActionPending && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                Return for Correction
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default withPermissions(VendorConfigurationPage, [
  { resource: "vendor.entity_configuration", action: "manage" },
  { resource: "vendor.master_list", action: "manage" },
]);
