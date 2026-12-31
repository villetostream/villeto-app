"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Building2,
  MoreVertical,
  RotateCcw,
  RefreshCw,
  Link2,
  Plus,
} from "lucide-react";
import { format } from "date-fns";
import { AddVendorDialog } from "@/components/vendors/AddVendorDialog";
import { CreateSupplierMasterDialog } from "@/components/vendors/CreateSupplierMasterDialog";
import { Button } from "@/components/ui/button";
import { ConnectToEntityDialog } from "@/components/vendors/ConnectToEntityDialog";
import {
  RejectedVendorActionDialog,
  type RejectedVendorRecoveryMode,
} from "@/components/vendors/RejectedVendorActionDialog";
import {
  useMasterVendorList,
  useMyVendorsList,
  resolveVendorLifecycleStatus,
  normalizeConnectedLegalEntities,
  isVendorEligibleForEntityInvitation,
  type ConnectedLegalEntity,
  type VendorLifecycleStatus,
} from "@/queries/vendors/vendor-network";
import { useHeaderActionStore } from "@/stores/useHeaderActionStore";
import { useDateFilterStore } from "@/stores/useDateFilterStore";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { asRecord, getString, pickString } from "@/lib/types/api-error";

type MasterTab = "all" | "connected" | "not_connected";
type MasterRelationship = "connected" | "not_connected" | "pending_connection";
type MasterSortKey = "name" | "regNo" | "status" | "entities" | "invitedOn";

function MasterSortableHeader({
  title,
  sortKey,
  currentSort,
  onSort,
}: {
  title: string;
  sortKey: MasterSortKey;
  currentSort: { key: MasterSortKey; direction: "asc" | "desc" } | null;
  onSort: (key: MasterSortKey) => void;
}) {
  const isSorted = currentSort?.key === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      className="py-3.5 px-5 bg-white sticky top-0 z-10 whitespace-nowrap select-none cursor-pointer group hover:text-[#0b100e] transition-colors"
    >
      <div className="inline-flex items-center gap-1.5">
        <span className={isSorted ? "text-[#0b100e]" : ""}>{title}</span>
        {isSorted ? (
          currentSort.direction === "asc" ? (
            <ArrowUp className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
          )
        ) : (
          <ChevronsUpDown className="w-3.5 h-3.5 text-[#84908a]/50 group-hover:text-[#0b100e] transition-colors shrink-0" />
        )}
      </div>
    </th>
  );
}

interface MasterVendorItem {
  id: string;
  name: string;
  email: string;
  regNo: string;
  identityUnverified: boolean;
  lifecycleStatus: VendorLifecycleStatus;
  entityInvitationEligible: boolean;
  relationship: MasterRelationship;
  legalEntityCount: number;
  connectedLegalEntities: ConnectedLegalEntity[];
  invitedOn: string;
  invitedAtMs: number;
}

const MASTER_STATUS_BADGE: Record<
  VendorLifecycleStatus,
  { label: string; className: string }
> = {
  active: { label: "Active", className: "bg-[#e7f6f2] text-[#087f70]" },
  pending_company_approval: {
    label: "Pending",
    className: "bg-[#fff9e6] text-[#b27b00]",
  },
  pending_vendor_action: {
    label: "Pending",
    className: "bg-[#fff9e6] text-[#b27b00]",
  },
  invited: { label: "Invited", className: "bg-[#f5f7f6] text-[#68726d]" },
  rejected: { label: "Rejected", className: "bg-[#fdf2f2] text-[#d33d44]" },
  suspended: { label: "Suspended", className: "bg-[#fdf2f2] text-[#d33d44]" },
  inactive: { label: "Inactive", className: "bg-[#f5f7f6] text-[#68726d]" },
};

function formatShortDate(rawValue: unknown): string {
  const str = getString(rawValue);
  if (!str) return "—";
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return "—";
  return format(parsed, "dd-MM-yyyy");
}

function buildVisiblePages(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "...")[] = [1];
  if (current > 3) pages.push("...");
  for (
    let p = Math.max(2, current - 1);
    p <= Math.min(total - 1, current + 1);
    p++
  ) {
    pages.push(p);
  }
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

export default function MasterVendorListPage() {
  const router = useRouter();
  const policies = useAuthorizationPolicies();
  const { setAction, clearAction } = useHeaderActionStore();
  const { fromDate, toDate } = useDateFilterStore();

  const canInviteVendor =
    policies.vendors.canInvite ||
    policies.vendors.canCreate ||
    policies.vendors.canManageMasterList;

  const [activeTab, setActiveTab] = useState<MasterTab>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showMasterModal, setShowMasterModal] = useState(false);
  const [pageSize, setPageSize] = useState("20");
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [sortConfig, setSortConfig] = useState<{
    key: MasterSortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const handleSort = (key: MasterSortKey) => {
    setSortConfig((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };
  const [recoveryTarget, setRecoveryTarget] = useState<{
    vendorId: string;
    vendorName: string;
    mode: RejectedVendorRecoveryMode;
  } | null>(null);
  const [connectTarget, setConnectTarget] = useState<MasterVendorItem | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!canInviteVendor) {
      clearAction();
      return;
    }
    setAction({
      label: "Add Vendor",
      onClick: () => setShowAddModal(true),
    });
    return () => clearAction();
  }, [canInviteVendor, setAction, clearAction]);

  const perPageNum = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
  const hasClientMasterFilter = Boolean(
    activeTab !== "all" || statusFilter !== "all" || fromDate || toDate,
  );

  // Pass supported §4.1 server filters (`entityInvitationEligible`, `search`, `page`, `limit`)
  // and only fall back to 100-row slice when local relationship/lifecycle/date filters are active.
  const vendorsApi = useMasterVendorList({
    search: debouncedSearch || undefined,
    page: hasClientMasterFilter ? 1 : currentPage,
    limit: hasClientMasterFilter ? 100 : perPageNum,
    ...(eligibleOnly ? { entityInvitationEligible: true } : {}),
  });

  // The entity-scoped list contains exactly the vendors that already have a
  // relationship with the selected legal entity, which drives "Connected".
  const myVendorsApi = useMyVendorsList({ page: 1, limit: 100 });

  const relationshipByVendorId = useMemo(() => {
    const map = new Map<string, string>();
    for (const raw of myVendorsApi.data?.data?.data || []) {
      const v = asRecord(raw);
      const id = getString(v.vendorId) || getString(v.id);
      if (id) map.set(id, getString(v.relationshipStatus).toLowerCase());
    }
    return map;
  }, [myVendorsApi.data]);

  const mappedVendors: MasterVendorItem[] = useMemo(() => {
    const list = vendorsApi.data?.data?.data || [];
    return list.map((raw, idx) => {
      const v = asRecord(raw);
      const id = getString(v.vendorId) || getString(v.id) || `v-${idx}`;
      const name =
        pickString(v, "legalName", "displayName", "name") || "Unnamed Vendor";
      const email = getString(v.email) || "—";
      const regNo =
        getString(v.registrationNumber) ||
        getString(v.cacNumber) ||
        getString(v.tin) ||
        "—";
      const { legalEntityCount, legalEntities: connectedLegalEntities } =
        normalizeConnectedLegalEntities(v);

      const relationshipStatus = relationshipByVendorId.get(id);
      const relationship: MasterRelationship = !relationshipStatus
        ? "not_connected"
        : relationshipStatus === "approved"
        ? "connected"
        : "pending_connection";

      return {
        id,
        name,
        email,
        regNo,
        identityUnverified: v.identityVerificationStatus === "unverified",
        lifecycleStatus: resolveVendorLifecycleStatus(v),
        entityInvitationEligible: isVendorEligibleForEntityInvitation(v),
        relationship,
        legalEntityCount,
        connectedLegalEntities,
        invitedOn: formatShortDate(v.identityVerificationStatus === "unverified" ? v.invitedAt : v.invitedAt ?? v.createdAt),
        invitedAtMs: new Date(
          getString(v.invitedAt) || getString(v.createdAt),
        ).getTime(),
      };
    });
  }, [vendorsApi.data, relationshipByVendorId]);

  const filteredVendors = useMemo(() => {
    const query = debouncedSearch.toLowerCase();
    const fromMs = fromDate ? new Date(fromDate).setHours(0, 0, 0, 0) : null;
    const toMs = toDate ? new Date(toDate).setHours(23, 59, 59, 999) : null;
    return mappedVendors.filter((v) => {
      if (
        activeTab === "connected" &&
        v.legalEntityCount === 0 &&
        v.relationship === "not_connected"
      ) {
        return false;
      }
      if (
        activeTab === "not_connected" &&
        (v.legalEntityCount > 0 || v.relationship !== "not_connected")
      ) {
        return false;
      }
      if (statusFilter !== "all" && v.lifecycleStatus !== statusFilter) {
        return false;
      }
      if (query) {
        const haystack = `${v.name} ${v.email} ${v.regNo}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (!Number.isNaN(v.invitedAtMs)) {
        if (fromMs !== null && v.invitedAtMs < fromMs) return false;
        if (toMs !== null && v.invitedAtMs > toMs) return false;
      }
      return true;
    });
  }, [mappedVendors, activeTab, statusFilter, debouncedSearch, fromDate, toDate]);

  const serverMeta = vendorsApi.data?.data?.meta;
  const totalEntries = hasClientMasterFilter
    ? filteredVendors.length
    : (serverMeta?.totalCount ?? filteredVendors.length);
  const totalPages = Math.max(
    1,
    hasClientMasterFilter
      ? Math.ceil(totalEntries / perPageNum)
      : (serverMeta?.totalPages ?? Math.ceil(totalEntries / perPageNum)),
  );
  const safePage = Math.min(currentPage, totalPages);
  const pagedVendors = useMemo(() => {
    const base = hasClientMasterFilter
      ? filteredVendors.slice(
          (safePage - 1) * perPageNum,
          safePage * perPageNum,
        )
      : mappedVendors;
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "name") {
        valA = a.name.toLowerCase();
        valB = b.name.toLowerCase();
      } else if (sortConfig.key === "regNo") {
        valA = a.regNo.toLowerCase();
        valB = b.regNo.toLowerCase();
      } else if (sortConfig.key === "status") {
        valA = a.lifecycleStatus;
        valB = b.lifecycleStatus;
      } else if (sortConfig.key === "entities") {
        valA = a.legalEntityCount;
        valB = b.legalEntityCount;
      } else if (sortConfig.key === "invitedOn") {
        valA = Number.isNaN(a.invitedAtMs) ? 0 : a.invitedAtMs;
        valB = Number.isNaN(b.invitedAtMs) ? 0 : b.invitedAtMs;
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [hasClientMasterFilter, filteredVendors, mappedVendors, safePage, perPageNum, sortConfig]);

  const startEntry =
    totalEntries === 0
      ? 0
      : Math.min((safePage - 1) * perPageNum + 1, totalEntries);
  const endEntry = Math.min(safePage * perPageNum, totalEntries);
  const visiblePages = buildVisiblePages(safePage, totalPages);

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {/* Add Vendor Dialog */}
      <CreateSupplierMasterDialog open={showMasterModal} onClose={() => setShowMasterModal(false)} onCreated={(master) => {
        setSearch(master.legalName); setActiveTab("all"); setStatusFilter("all"); setEligibleOnly(false);
        void vendorsApi.refetch();
      }} />
      <AddVendorDialog
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={() => void vendorsApi.refetch()}
      />

      {/* Connect Eligible Vendor to Legal Entity Dialog */}
      {connectTarget && (
        <ConnectToEntityDialog
          open={Boolean(connectTarget)}
          onClose={() => setConnectTarget(null)}
          vendorId={connectTarget.id}
          vendorName={connectTarget.name}
          connectedLegalEntities={connectTarget.connectedLegalEntities}
          onConnected={() => {
            void vendorsApi.refetch();
            void myVendorsApi.refetch();
          }}
        />
      )}

      {/* Reopen / Reinvite Rejected Vendor Dialog */}
      {recoveryTarget && (
        <RejectedVendorActionDialog
          open={Boolean(recoveryTarget)}
          mode={recoveryTarget.mode}
          vendorId={recoveryTarget.vendorId}
          vendorName={recoveryTarget.vendorName}
          onClose={() => setRecoveryTarget(null)}
          onSuccess={() => void vendorsApi.refetch()}
        />
      )}

      {/* Main Table Card */}
      <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
        {/* Table Filter Tabs & Search Bar */}
        <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
          {/* Tabs Pill Group */}
          <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6]">
            {(
              [
                { id: "all", label: "All Vendors" },
                { id: "connected", label: "Connected" },
                { id: "not_connected", label: "Not connected" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setCurrentPage(1);
                }}
                className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                    : "text-[#68726d] hover:text-[#0b100e]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Right Controls: Search & Custom Filter */}
          <div className="flex flex-wrap items-center gap-3">
            {policies.vendors.canCreate && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowMasterModal(true)}
                className="h-9 shrink-0 gap-1.5 rounded-[8px] border-[#087f70]/30 bg-[#f0faf8] px-3.5 text-[12px] font-semibold text-[#087f70] hover:bg-[#e7f6f2] hover:text-[#087f70]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create supplier master
              </Button>
            )}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#84908a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setEligibleOnly((prev) => !prev);
                setCurrentPage(1);
              }}
              className={`h-9 px-3 rounded-[8px] border text-[12px] font-medium transition-colors cursor-pointer shrink-0 ${
                eligibleOnly
                  ? "border-[#00a389] bg-[#e7f6f2] text-[#087f70] font-semibold"
                  : "border-black/[0.08] bg-white text-[#68726d] hover:bg-[#f9faf9]"
              }`}
              title="Show only active, approved, completed vendors eligible for entity invitation"
            >
              Entity-eligible only
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#68726d]" />
                  <span>Filter</span>
                  <ChevronDown className="w-3 h-3 text-[#84908a]" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 p-1">
                {(
                  [
                    { value: "all", label: "All Statuses" },
                    { value: "active", label: "Active" },
                    { value: "pending_company_approval", label: "Pending Review" },
                    { value: "pending_vendor_action", label: "Pending Vendor" },
                    { value: "invited", label: "Invited" },
                    { value: "rejected", label: "Rejected" },
                    { value: "suspended", label: "Suspended" },
                    { value: "inactive", label: "Inactive" },
                  ] as const
                ).map((opt) => (
                  <DropdownMenuItem
                    key={opt.value}
                    onClick={() => {
                      setStatusFilter(opt.value);
                      setCurrentPage(1);
                    }}
                    className={`text-[12px] cursor-pointer ${
                      statusFilter === opt.value
                        ? "font-semibold text-[#087f70]"
                        : ""
                    }`}
                  >
                    {opt.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-auto">
          {vendorsApi.isError ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center py-20 px-6 text-center"
            >
              <p className="text-[14px] font-semibold text-[#0b100e]">
                Could not load the organization master vendor directory.
              </p>
              <button
                type="button"
                onClick={() => void vendorsApi.refetch()}
                className="mt-3 h-9 px-4 rounded-[8px] border border-black/[0.12] text-[13px] font-semibold text-[#087f70] hover:bg-[#f0faf8] cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : vendorsApi.isLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4, 5].map((row) => (
                <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
              ))}
            </div>
          ) : filteredVendors.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-[#f5f7f6] flex items-center justify-center mb-4">
                <Building2 className="w-7 h-7 text-[#84908a]" />
              </div>
              <h3 className="text-[15px] font-semibold text-[#0b100e]">
                {debouncedSearch || activeTab !== "all" || statusFilter !== "all"
                  ? "No vendors match this filter"
                  : "No vendors in the master directory yet"}
              </h3>
              <p className="text-[13px] text-[#68726d] mt-1 max-w-xs">
                {debouncedSearch || activeTab !== "all" || statusFilter !== "all"
                  ? "Try switching tabs or clearing your search criteria."
                  : "Invite a supplier once and connect them across your legal entities."}
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                  <MasterSortableHeader
                    title="VENDOR NAME"
                    sortKey="name"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <MasterSortableHeader
                    title="REG NO."
                    sortKey="regNo"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <MasterSortableHeader
                    title="STATUS"
                    sortKey="status"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <MasterSortableHeader
                    title="CONNECTED ENTITIES"
                    sortKey="entities"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <MasterSortableHeader
                    title="INVITED ON"
                    sortKey="invitedOn"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <th className="py-3.5 px-5 bg-white sticky top-0 z-10 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.04]">
                {pagedVendors.map((vendor) => {
                  const badge =
                    MASTER_STATUS_BADGE[vendor.lifecycleStatus] ||
                    MASTER_STATUS_BADGE.invited;
                  return (
                    <tr
                      key={vendor.id}
                      onClick={() =>
                        router.push(
                          `/vendors/${vendor.id}?from=master&relationship=${vendor.relationship}`,
                        )
                      }
                      className="hover:bg-[#f9faf9] transition-colors cursor-pointer text-[13px]"
                    >
                      {/* Vendor Name + Email */}
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-[#0b100e]">
                          {vendor.name}
                        </p>
                        <p className="text-[12px] text-[#84908a] mt-0.5">
                          {vendor.email}
                        </p>
                      </td>

                      {/* Reg No. */}
                      <td className="py-3.5 px-5 font-normal text-[#68726d]">
                        {vendor.regNo}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.className}`}
                        >
                          {vendor.identityUnverified ? "Identity unverified" : badge.label}
                        </span>
                      </td>

                      {/* Connected Entities Count */}
                      <td className="py-3.5 px-5">
                        {vendor.legalEntityCount > 0 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#e7f6f2] text-[#087f70]">
                            {vendor.legalEntityCount}{" "}
                            {vendor.legalEntityCount === 1
                              ? "entity"
                              : "entities"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#f5f7f6] text-[#68726d]">
                            0 entities
                          </span>
                        )}
                      </td>

                      {/* Invited On */}
                      <td className="py-3.5 px-5 font-normal text-[#68726d]">
                        {vendor.invitedOn}
                      </td>

                      {/* Row Actions */}
                      <td
                        className="py-3.5 px-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Actions for ${vendor.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#68726d] hover:bg-[#f2f5f4] hover:text-[#0b100e] cursor-pointer"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52 p-1">
                            <DropdownMenuItem
                              onClick={() =>
                                router.push(
                                  `/vendors/${vendor.id}?from=master&relationship=${vendor.relationship}`,
                                )
                              }
                              className="text-[12px] cursor-pointer"
                            >
                              View details
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={!vendor.entityInvitationEligible}
                              onClick={() => setConnectTarget(vendor)}
                              className="text-[12px] cursor-pointer flex items-center gap-2"
                            >
                              <Link2 className="w-3.5 h-3.5 text-[#087f70]" />
                              <span>Add to legal entity</span>
                            </DropdownMenuItem>
                            {vendor.lifecycleStatus === "rejected" &&
                              policies.vendors.canManageMasterList && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      setRecoveryTarget({
                                        vendorId: vendor.id,
                                        vendorName: vendor.name,
                                        mode: "reopen",
                                      })
                                    }
                                    className="text-[12px] cursor-pointer flex items-center gap-2"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 text-[#087f70]" />
                                    <span>Reopen for correction</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      setRecoveryTarget({
                                        vendorId: vendor.id,
                                        vendorName: vendor.name,
                                        mode: "reinvite",
                                      })
                                    }
                                    className="text-[12px] cursor-pointer flex items-center gap-2"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5 text-[#087f70]" />
                                    <span>Reinvite vendor</span>
                                  </DropdownMenuItem>
                                </>
                              )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Custom Pagination Footer */}
        <div className="p-4 sm:p-5 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 text-[13px] text-[#68726d]">
          <div className="flex items-center gap-2">
            <span>
              Showing {startEntry}-{endEntry} of {totalEntries} entries
            </span>
            <div className="w-18">
              <Select
                value={pageSize}
                onValueChange={(val) => {
                  setPageSize(val);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-8 rounded-[8px] border-black/[0.1] text-[12px] bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="min-w-[4.5rem]">
                  <SelectItem value="10" className="text-[12px]">
                    10
                  </SelectItem>
                  <SelectItem value="20" className="text-[12px]">
                    20
                  </SelectItem>
                  <SelectItem value="50" className="text-[12px]">
                    50
                  </SelectItem>
                  <SelectItem value="100" className="text-[12px]">
                    100
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
              className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
            >
              Previous
            </button>

            {visiblePages.map((p, idx) =>
              p === "..." ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="w-8 h-8 inline-flex items-center justify-center text-[12px] text-[#84908a]"
                >
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className={`w-8 h-8 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                    safePage === p
                      ? "bg-[#00a389] text-white"
                      : "text-[#68726d] hover:bg-[#f5f7f6]"
                  }`}
                >
                  {p}
                </button>
              ),
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
              className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
