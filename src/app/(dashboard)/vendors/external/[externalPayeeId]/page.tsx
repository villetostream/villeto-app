"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  BadgeCheck,
  Building2,
  Clock,
  FilePlus2,
  Mail,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useExternalPayees } from "@/features/bill-pay/external-payees/queries";
import { ExternalSupplierDetailsRequest } from "@/features/bill-pay/intake/ExternalSupplierDetailsRequest";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";

function ExternalSupplierDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const externalPayeeId =
    typeof params?.externalPayeeId === "string" ? params.externalPayeeId : "";

  const { billPay, vendors } = useAuthorizationPolicies();
  const axios = useAxios();
  const queryClient = useQueryClient();
  const registration = useMutation({
    mutationFn: async (legalEntityId: string) => (
      await axios.post(`/vendor-network/external-suppliers/${externalPayeeId}/register`, { legalEntityId })
    ).data.data as { vendorId: string; externalPayeeId: string; invitationCreated: boolean },
    onSuccess: () => {
      toast.success("Supplier registration invitation is ready.");
      void queryClient.invalidateQueries();
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Could not invite supplier to register.")),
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
    { page: 1, limit: 100 },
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
      ) : !supplier ? (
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
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      supplier.canSubmitBill
                        ? "bg-[#e7f6f2] text-[#087f70]"
                        : "bg-[#fff9e6] text-[#b27b00]"
                    }`}
                  >
                    {supplier.canSubmitBill ? (
                      <>
                        <BadgeCheck className="h-3.5 w-3.5" />
                        Confirmed &amp; Ready
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        Pending Confirmation
                      </>
                    )}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[#68726d]">
                  Off-platform external supplier · Non-PO Standard Bills
                </p>
              </div>
            </div>

            {billPay.canCreateInvoice && (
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
                onClick={() => registration.mutate(effectiveEntityId)}
              >
                {registration.isSuccess ? "Registration invited" : registration.isPending ? "Inviting…" : "Invite to register"}
              </Button>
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
                  Bill Submission
                </dt>
                <dd className="mt-1.5 font-semibold text-[#10231d]">
                  {supplier.canSubmitBill
                    ? "Unlocked (Confirmed)"
                    : "Draft Only"}
                </dd>
              </div>
            </dl>
          </div>

          {/* Bank Details & Finance Confirmation Actions */}
          <div className="rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-4">
            <div>
              <h2 className="text-[14px] font-bold text-[#10231d]">
                Bank Details &amp; Finance Confirmation
              </h2>
              <p className="mt-0.5 text-[12px] text-[#68726d]">
                Send a secure 72-hour bank details link to the supplier, review
                their submission, or confirm their settlement account.
              </p>
            </div>

            {billPay.canEditInvoice && effectiveEntityId ? (
              <ExternalSupplierDetailsRequest
                key={`${effectiveEntityId}:${supplier.externalPayeeId}`}
                legalEntityId={effectiveEntityId}
                externalPayeeId={supplier.externalPayeeId}
                supplierName={supplier.name}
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
