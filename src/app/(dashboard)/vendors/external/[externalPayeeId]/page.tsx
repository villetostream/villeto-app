"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Building2,
  FilePlus2,
  Landmark,
  Mail,
  ShieldCheck,
  Tag,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useExternalPayees } from "@/features/bill-pay/external-payees/queries";
import {
  EXTERNAL_SUPPLIER_STATUS_META,
  INVITATION_STATUS_META,
  isExternalSupplierReady,
} from "@/features/bill-pay/external-payees/status";
import { ExternalSupplierDetailsRequest } from "@/features/bill-pay/intake/ExternalSupplierDetailsRequest";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { toast } from "sonner";
import { asRecord, getApiErrorMessage, getApiErrorResponseData } from "@/lib/types/api-error";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";

function ExternalSupplierDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const externalPayeeId =
    typeof params?.externalPayeeId === "string" ? params.externalPayeeId : "";

  const { billPay, vendors } = useAuthorizationPolicies();
  const axios = useAxios();
  const queryClient = useQueryClient();
  const [masterMatches, setMasterMatches] = useState<Array<{vendorId: string; legalName: string}>>([]);
  const registration = useMutation({
    mutationFn: async (input: { legalEntityId: string; vendorId?: string; createDistinctVendor?: boolean }) => (
      await axios.post(`/vendor-network/external-suppliers/${externalPayeeId}/register`, input)
    ).data.data as { vendorId: string; externalPayeeId: string; invitationCreated: boolean },
    onSuccess: (result) => {
      setMasterMatches([]);
      toast.success(result.invitationCreated ? "Supplier registration invitation is ready." : "Supplier linked to its existing registration.");
      void queryClient.invalidateQueries();
    },
    onError: (error) => {
      const payload = getApiErrorResponseData(error);
      const response = asRecord(payload.data ?? payload);
      if (response.code === "SUPPLIER_MASTER_MATCH" && Array.isArray(response.candidates)) {
        setMasterMatches(response.candidates.flatMap((candidate) => {
          const row = asRecord(candidate);
          return typeof row.vendorId === "string" && typeof row.legalName === "string"
            ? [{vendorId: row.vendorId, legalName: row.legalName}] : [];
        }));
        return;
      }
      toast.error(getApiErrorMessage(error, "Could not invite supplier to register."));
    },
  });
  const { setBackHandler, clearBackHandler } = useHeaderBackStore();
  const {
    data: legalEntitiesData,
    workspaceEnabled,
    isLoading: entitiesLoading,
  } = useTransactionLegalEntities("finance");

  const legalEntities = useMemo(
    () =>
      (legalEntitiesData?.data ?? []).filter(
        (entity) => entity.legalEntityId && entity.legalEntityId !== "all",
      ),
    [legalEntitiesData?.data],
  );

  const [queryEntityId, setQueryEntityId] = useState("");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const fromUrl = new URLSearchParams(window.location.search).get(
      "legalEntityId",
    );
    if (fromUrl) setQueryEntityId(fromUrl);
  }, []);

  const effectiveEntityId = workspaceEnabled
    ? legalEntities[0]?.legalEntityId || queryEntityId
    : queryEntityId || legalEntities[0]?.legalEntityId || "";

  const legalEntity = legalEntities.find(
    (entity) => entity.legalEntityId === effectiveEntityId,
  );

  const payeesQuery = useExternalPayees(
    effectiveEntityId,
    "",
    Boolean(effectiveEntityId),
    { page: 1, limit: 100, includeInvitation: true },
  );

  const supplier = useMemo(
    () =>
      (payeesQuery.data?.data ?? []).find(
        (item) => item.externalPayeeId === externalPayeeId,
      ) ?? null,
    [payeesQuery.data?.data, externalPayeeId],
  );

  useEffect(() => {
    setBackHandler(() => router.push("/vendors?tab=external"));
    return () => clearBackHandler();
  }, [router, setBackHandler, clearBackHandler]);

  const isLoading = entitiesLoading || payeesQuery.isLoading;
  const statusMeta = supplier
    ? EXTERNAL_SUPPLIER_STATUS_META[supplier.status]
    : null;
  const isReady = isExternalSupplierReady(supplier);
  const isSelectableForBill =
    supplier && supplier.status !== "inactive" && supplier.status !== "archived";

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6 pb-10">
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-[16px]" />
          <Skeleton className="h-44 w-full rounded-[16px]" />
          <Skeleton className="h-56 w-full rounded-[16px]" />
        </div>
      ) : payeesQuery.isError ? (
        <div className="rounded-[16px] border border-black/[0.06] bg-white p-10 text-center space-y-3">
          <p className="text-[14px] font-semibold text-[#d33d44]">
            Could not load external supplier details.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void payeesQuery.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : !supplier || !statusMeta ? (
        <div className="rounded-[16px] border border-black/[0.06] bg-white p-12 text-center space-y-2">
          <Building2 className="mx-auto h-10 w-10 text-[#c2ccc8]" />
          <p className="text-[15px] font-semibold text-[#10231d]">
            External supplier not found
          </p>
          <p className="text-[13px] text-[#68726d]">
            This supplier may belong to another legal entity or no longer exists.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => router.push("/vendors?tab=external")}
          >
            Return to External Suppliers
          </Button>
        </div>
      ) : (
        <>
          {/* Header Summary Card */}
          <div className="flex flex-col justify-between gap-4 rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e7f6f2] text-[#087f70]">
                <Building2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="truncate text-[20px] font-bold text-[#10231d]">
                    {supplier.name}
                  </h1>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[#68726d]">
                  {statusMeta.description}
                </p>
              </div>
            </div>

            {billPay.canCreateInvoice && isSelectableForBill && (
              <Button
                type="button"
                onClick={() => {
                  const query = new URLSearchParams({
                    externalPayeeId: supplier.externalPayeeId,
                    ...(effectiveEntityId
                      ? { legalEntityId: effectiveEntityId }
                      : {}),
                  });
                  router.push(`/bill-pay/add?${query.toString()}`);
                }}
                className="h-10 shrink-0 gap-1.5 rounded-[10px] bg-[#087f70] px-4 text-[13px] font-semibold text-white hover:bg-[#076b5e]"
              >
                <FilePlus2 className="h-4 w-4" />
                Create Standard Bill
              </Button>
            )}
          </div>

          {vendors.canCreate && vendors.canInvite && (
            <div className="rounded-[16px] border border-black/[0.06] bg-white p-6 space-y-3">
              <h2 className="text-[14px] font-bold">Supplier registration</h2>
              <p className="text-[13px] text-[#68726d]">
                Invite this supplier to create a portal account and complete onboarding.
              </p>
              <Button
                disabled={!effectiveEntityId || registration.isPending || registration.isSuccess}
                onClick={() => registration.mutate({legalEntityId: effectiveEntityId})}
              >
                {registration.isSuccess ? (registration.data.invitationCreated ? "Registration invited" : "Registration already started") : registration.isPending ? "Inviting…" : "Invite to register"}
              </Button>
              {masterMatches.length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#d7e7e1] bg-[#f8fafa] p-4">
                  <p className="text-sm font-semibold">Choose this supplier’s master record</p>
                  <p className="text-sm text-[#68726d]">Review these possible matches before registration. Selecting an existing master keeps its registration and approvals.</p>
                  {masterMatches.map((match) => (
                    <div key={match.vendorId} className="flex flex-wrap items-center justify-between gap-3">
                      <div><p className="text-sm font-medium">{match.legalName}</p><p className="text-xs text-[#68726d]">{match.vendorId}</p></div>
                      <Button variant="outline" disabled={registration.isPending} onClick={() => registration.mutate({legalEntityId: effectiveEntityId, vendorId: match.vendorId})}>Use this master</Button>
                    </div>
                  ))}
                  <Button variant="outline" disabled={registration.isPending} onClick={() => registration.mutate({legalEntityId: effectiveEntityId, createDistinctVendor: true})}>This is a distinct business — create a master and invite</Button>
                </div>
              )}
              {registration.data && <p className="text-[12px] text-[#68726d]">
                Vendor ID · {registration.data.vendorId}<br />
                External payee ID · {registration.data.externalPayeeId}
              </p>}
            </div>
          )}

          {/* Supplier Identity Card */}
          <div className="rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-4">
            <h2 className="text-[14px] font-bold text-[#10231d]">
              Supplier Details
            </h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-[13px]">
              <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                  <Mail className="h-3.5 w-3.5 text-[#087f70]" />
                  Contact Email
                </dt>
                <dd className="mt-1.5 break-all font-semibold text-[#10231d]">
                  {supplier.contactEmail}
                </dd>
              </div>

              {supplier.preferredContactName && (
                <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                    <User className="h-3.5 w-3.5 text-[#087f70]" />
                    Preferred Contact
                  </dt>
                  <dd className="mt-1.5 font-semibold text-[#10231d]">
                    {supplier.preferredContactName}
                  </dd>
                </div>
              )}

              <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                  <Tag className="h-3.5 w-3.5 text-[#087f70]" />
                  Category
                </dt>
                <dd className="mt-1.5 font-semibold text-[#10231d]">
                  {supplier.category || "External Services"}
                </dd>
              </div>

              <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                  <Building2 className="h-3.5 w-3.5 text-[#087f70]" />
                  Legal Entity
                </dt>
                <dd className="mt-1.5 font-semibold text-[#10231d]">
                  {legalEntity?.legalName || "Active Entity"}
                </dd>
              </div>

              <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#087f70]" />
                  Bill Pay Readiness
                </dt>
                <dd className="mt-1.5 font-semibold text-[#10231d]">
                  {isReady ? "Active (Ready)" : statusMeta.label}
                </dd>
              </div>

              {supplier.paymentDestination && (
                <div className="rounded-[12px] border border-[#c8ece4] bg-[#f0faf8]/70 p-3.5 sm:col-span-2">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#087f70]">
                    <Landmark className="h-3.5 w-3.5" />
                    Verified Settlement Account
                  </dt>
                  <dd className="mt-1.5 space-y-0.5">
                    <p className="font-mono font-semibold text-[#10231d]">
                      {supplier.paymentDestination.maskedIdentifier || "Active"}
                      {supplier.paymentDestination.bankName
                        ? ` · ${supplier.paymentDestination.bankName}`
                        : ""}
                    </p>
                    {supplier.paymentDestination.accountName && (
                      <p className="text-[12px] text-[#52605b]">
                        {supplier.paymentDestination.accountName}
                      </p>
                    )}
                  </dd>
                </div>
              )}

              {supplier.invitation && (
                <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                    Invitation Status
                  </dt>
                  <dd className="mt-1.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        INVITATION_STATUS_META[supplier.invitation.status]
                          .badgeClass
                      }`}
                    >
                      {INVITATION_STATUS_META[supplier.invitation.status].label}
                    </span>
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Bank Details & Finance Confirmation Actions */}
          <div className="rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-4">
            <div>
              <h2 className="text-[14px] font-bold text-[#10231d]">
                Bank Details &amp; Finance Confirmation
              </h2>
              <p className="mt-0.5 text-[12px] text-[#68726d]">
                Manage secure supplier link invitations, review submitted bank
                details, and confirm settlement destinations.
              </p>
            </div>

            {supplier.status === "inactive" ||
            supplier.status === "archived" ? (
              <p className="rounded-[10px] border border-black/[0.08] bg-[#f9faf9] px-4 py-3 text-[12px] text-[#68726d]">
                This supplier is <strong>{statusMeta.label.toLowerCase()}</strong>{" "}
                and cannot be selected for new Bill Pay operations.
              </p>
            ) : supplier.status === "active" &&
              supplier.paymentMethodType === "manual" ? (
              <div className="rounded-[12px] border border-[#c8ece4] bg-[#f0faf8]/70 px-4 py-3.5 text-[12px] text-[#10231d]">
                <strong>Manually verified by company:</strong> Settlement bank
                details ({supplier.paymentDestination?.maskedIdentifier || "on file"}) are active and ready for Bill Pay.
              </div>
            ) : billPay.canEditInvoice && effectiveEntityId ? (
              <ExternalSupplierDetailsRequest
                key={`${effectiveEntityId}:${supplier.externalPayeeId}`}
                legalEntityId={effectiveEntityId}
                externalPayeeId={supplier.externalPayeeId}
                supplierName={supplier.name}
                supplierStatus={supplier.status}
                onConfirmed={() => void payeesQuery.refetch()}
              />
            ) : (
              <p className="rounded-[10px] border border-black/[0.08] bg-[#f9faf9] px-4 py-3 text-[12px] text-[#68726d]">
                You need Bill Pay invoice edit permissions to email supplier
                links or confirm bank details.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default withPermissions(ExternalSupplierDetailsPage, [
  { resource: "vendor.directory", action: "read" },
  { resource: "vendor", action: "read_company" },
]);
