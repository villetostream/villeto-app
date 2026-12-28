"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useAxios } from "@/hooks/useAxios";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useAuthStore } from "@/stores/auth-stores";
import { Skeleton } from "@/components/ui/skeleton";

export function VendorSummary({
  fromMaster = false,
}: { fromMaster?: boolean } = {}) {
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
    queryFn: async () => (await axios.get(endpoint)).data.data,
  });

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-[1040px] space-y-4">
        <Skeleton className="h-28 w-full rounded-[16px]" />
        <Skeleton className="h-44 w-full rounded-[16px]" />
      </div>
    );
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="mx-auto flex w-full max-w-[1040px] items-center gap-3 rounded-[16px] border border-rose-200 bg-rose-50/70 p-6 text-[13px] font-medium text-rose-800"
      >
        <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
        <span>Could not load this organization vendor.</span>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-6 pb-10">
      <div>
        <Link
          href={fromMaster ? "/vendors/master" : "/vendors"}
          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#303834] transition-colors hover:bg-[#f5f7f6]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {fromMaster ? "Master Vendor List" : "Organization vendors"}
        </Link>
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e7f6f2] text-[#087f70]">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-[20px] font-bold text-[#10231d]">
                {vendor.legalName}
              </h1>
              {vendor.identityVerificationStatus === "unverified" && (
                <span className="inline-flex items-center rounded-full bg-[#fff9e6] px-2.5 py-0.5 text-[11px] font-semibold text-[#b27b00]">
                  Identity unverified
                </span>
              )}
            </div>
            {fromMaster && (
              <p className="font-mono text-[12px] text-[#68726d]">
                Vendor ID · {vendor.vendorId}
              </p>
            )}
          </div>
        </div>

        {!fromMaster && canManage && (
          <Link
            href={`/vendors/${vendorId}/configuration`}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[#087f70] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#076b5e]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Manage legal-entity relationships
          </Link>
        )}
      </div>

      <div className="rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[14px] font-bold text-[#10231d]">
          Organization Supplier Profile
        </h2>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-[13px]">
          {vendor.email && (
            <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
                <Mail className="h-3.5 w-3.5 text-[#087f70]" />
                Email
              </dt>
              <dd className="mt-1.5 break-all font-semibold text-[#10231d]">
                {vendor.email}
              </dd>
            </div>
          )}
          <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087f70]" />
              Supplier onboarding
            </dt>
            <dd className="mt-1.5 font-semibold capitalize text-[#10231d]">
              {vendor.onboardingStatus || "—"}
            </dd>
          </div>
          <div className="rounded-[12px] border border-black/[0.05] bg-[#f8fafa] p-3.5">
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#68726d]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087f70]" />
              Organization approval
            </dt>
            <dd className="mt-1.5 font-semibold capitalize text-[#10231d]">
              {vendor.approvalStatus || "Not reviewed"}
            </dd>
          </div>
        </dl>
        <p className="rounded-[10px] border border-black/[0.06] bg-[#f8fafa] px-4 py-3 text-[12px] text-[#52605b]">
          This supplier profile is shared across your organization. Each legal
          entity has its own approval, sites and operating controls.
        </p>
      </div>
    </div>
  );
}
