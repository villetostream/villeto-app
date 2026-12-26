"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useAuthStore } from "@/stores/auth-stores";
export function VendorSummary({ fromMaster = false }: { fromMaster?: boolean } = {}) {
  const { vendorId } = useParams() as { vendorId: string };
  const axios = useAxios();
  const canManage = useAuthStore((state) =>
    state.can("vendor.entity_configuration", "manage"),
  );
  const endpoint = fromMaster
    ? `/vendor-network/administration/vendors/${vendorId}`
    : `/vendor-management/${vendorId}`;
  const {
    data: vendor,
    isPending,
    isError,
  } = useQuery({
    queryKey: workspaceQueryKey(["vendor-summary", endpoint]),
    queryFn: async () =>
      (await axios.get(endpoint)).data.data,
  });
  if (isPending) return <p>Loading vendor…</p>;
  if (isError)
    return <p role="alert">Could not load this organization vendor.</p>;
  return (
    <div className="space-y-5">
      <Link href={fromMaster ? "/vendors/master" : "/vendors"} className="text-sm underline">
        {fromMaster ? "Master Vendor List" : "Organization vendors"}
      </Link>
      <h1 className="text-2xl font-semibold">{vendor.legalName}</h1>
      {fromMaster && <p>Vendor ID · {vendor.vendorId}</p>}
      {vendor.identityVerificationStatus === "unverified" && <p>Identity unverified</p>}
      {vendor.email && <p>{vendor.email}</p>}
      <p>
        Supplier onboarding: {vendor.onboardingStatus}. Organization approval:{" "}
        {vendor.approvalStatus || "Not reviewed"}.
      </p>
      <p>
        This supplier profile is shared across your organization. Each legal
        entity has its own approval, sites and operating controls.
      </p>
      {!fromMaster && canManage && (
        <Link
          href={`/vendors/${vendorId}/configuration`}
          className="inline-block rounded bg-[#087f70] px-4 py-2 text-white"
        >
          Manage legal-entity relationships
        </Link>
      )}
    </div>
  );
}
