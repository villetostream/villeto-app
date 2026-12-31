"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  FileEdit,
  Mail,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/custom-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { AddExternalSupplierModal } from "@/features/bill-pay/external-payees/AddExternalSupplierModal";
import {
  useExternalPayeeDrafts,
  useExternalPayees,
} from "@/features/bill-pay/external-payees/queries";
import {
  EXTERNAL_SUPPLIER_STATUS_META,
  INVITATION_STATUS_META,
  type ExternalSupplierInvitationStatus,
  type ExternalSupplierStatus,
} from "@/features/bill-pay/external-payees/status";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

type ListMode = "suppliers" | "drafts";
type SupplierStatusFilter = "all" | ExternalSupplierStatus;
type InvitationStatusFilter = "all" | ExternalSupplierInvitationStatus;
type SupplierSortKey = "name" | "email" | "bank" | "status" | "invitation";
type DraftSortKey = "name" | "email" | "method" | "updatedAt";

function SortableHeader<K extends string>({
  title,
  sortKey,
  currentSort,
  onSort,
}: {
  title: string;
  sortKey: K;
  currentSort: { key: K; direction: "asc" | "desc" } | null;
  onSort: (key: K) => void;
}) {
  const isSorted = currentSort?.key === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      className="px-5 py-3.5 bg-white sticky top-0 z-10 whitespace-nowrap select-none cursor-pointer group hover:text-[#0b100e] transition-colors"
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

interface ExternalSuppliersTabProps {
  addModalOpen: boolean;
  onAddModalOpenChange: (open: boolean) => void;
}

const DEFAULT_PAGE_LIMIT = 20;

function formatTimestamp(raw?: string | null): string {
  if (!raw) return "—";
  const parsed = parseISO(raw);
  if (Number.isNaN(parsed.getTime())) return "—";
  return format(parsed, "dd MMM yyyy, h:mm a");
}

export function ExternalSuppliersTab({
  addModalOpen,
  onAddModalOpenChange,
}: ExternalSuppliersTabProps) {
  const router = useRouter();
  const { billPay } = useAuthorizationPolicies();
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

  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [listMode, setListMode] = useState<ListMode>("suppliers");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SupplierStatusFilter>("all");
  const [invitationFilter, setInvitationFilter] =
    useState<InvitationStatusFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_LIMIT);
  const [resumeDraftId, setResumeDraftId] = useState<string | null>(null);
  const [supplierSort, setSupplierSort] = useState<{
    key: SupplierSortKey;
    direction: "asc" | "desc";
  } | null>(null);
  const [draftSort, setDraftSort] = useState<{
    key: DraftSortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const handleSupplierSort = (key: SupplierSortKey) => {
    setSupplierSort((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const handleDraftSort = (key: DraftSortKey) => {
    setDraftSort((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const workspaceEntityId = legalEntities[0]?.legalEntityId || "";
  const effectiveEntityId = workspaceEnabled
    ? workspaceEntityId
    : selectedEntityId || legalEntities[0]?.legalEntityId || "";

  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  // Section 16 & 17: reset pagination & close draft modal when legal entity, search, or filters change
  useEffect(() => {
    setPage(1);
  }, [effectiveEntityId, debouncedSearch, statusFilter, invitationFilter, listMode, pageSize]);

  useEffect(() => {
    setResumeDraftId(null);
  }, [effectiveEntityId]);

  const payeesQuery = useExternalPayees(
    effectiveEntityId,
    debouncedSearch,
    Boolean(effectiveEntityId) && listMode === "suppliers",
    {
      page,
      limit: pageSize,
      status: statusFilter === "all" ? undefined : statusFilter,
      invitationStatus:
        invitationFilter === "all" ? undefined : invitationFilter,
      includeInvitation: true,
    },
  );

  const draftsQuery = useExternalPayeeDrafts(
    effectiveEntityId,
    debouncedSearch,
    Boolean(effectiveEntityId),
    {
      page: listMode === "drafts" ? page : 1,
      limit: listMode === "drafts" ? pageSize : 1,
    },
  );

  const suppliers = useMemo(() => {
    const list = payeesQuery.data?.data ?? [];
    if (!supplierSort) return list;
    return [...list].sort((a, b) => {
      let valA = "";
      let valB = "";
      if (supplierSort.key === "name") {
        valA = a.name || "";
        valB = b.name || "";
      } else if (supplierSort.key === "email") {
        valA = a.contactEmail || "";
        valB = b.contactEmail || "";
      } else if (supplierSort.key === "bank") {
        valA =
          a.paymentDestination?.bankName ||
          a.paymentDestination?.maskedIdentifier ||
          a.invitation?.destination?.maskedIdentifier ||
          "";
        valB =
          b.paymentDestination?.bankName ||
          b.paymentDestination?.maskedIdentifier ||
          b.invitation?.destination?.maskedIdentifier ||
          "";
      } else if (supplierSort.key === "status") {
        valA = a.status || "";
        valB = b.status || "";
      } else if (supplierSort.key === "invitation") {
        valA = a.invitation?.status || a.paymentMethodType || "";
        valB = b.invitation?.status || b.paymentMethodType || "";
      }
      if (valA < valB) return supplierSort.direction === "asc" ? -1 : 1;
      if (valA > valB) return supplierSort.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [payeesQuery.data?.data, supplierSort]);
  const supplierMeta = payeesQuery.data?.meta;

  const drafts = useMemo(() => {
    const list = draftsQuery.data?.data ?? [];
    if (!draftSort) return list;
    return [...list].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (draftSort.key === "name") {
        valA = a.data?.name || "";
        valB = b.data?.name || "";
      } else if (draftSort.key === "email") {
        valA = a.data?.contactEmail || "";
        valB = b.data?.contactEmail || "";
      } else if (draftSort.key === "method") {
        valA = a.data?.paymentType || "";
        valB = b.data?.paymentType || "";
      } else if (draftSort.key === "updatedAt") {
        valA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        valB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      }
      if (valA < valB) return draftSort.direction === "asc" ? -1 : 1;
      if (valA > valB) return draftSort.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [draftsQuery.data?.data, draftSort]);
  const draftMeta = draftsQuery.data?.meta;

  const activeMeta = listMode === "suppliers" ? supplierMeta : draftMeta;
  const currentPage = activeMeta?.currentPage ?? page;
  const totalPages = activeMeta?.totalPages ?? 0;
  const totalCount = activeMeta?.totalCount ?? 0;

  const canCreateExternal =
    billPay.canCreateInvoice || billPay.canEditInvoice;

  const modalOpen = addModalOpen || Boolean(resumeDraftId);

  function handleModalOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setResumeDraftId(null);
      onAddModalOpenChange(false);
    } else {
      onAddModalOpenChange(true);
    }
  }

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0">
      {/* Add / Resume External Supplier Modal */}
      {effectiveEntityId && (
        <AddExternalSupplierModal
          open={modalOpen}
          onOpenChange={handleModalOpenChange}
          legalEntityId={effectiveEntityId}
          draftId={resumeDraftId}
          source="vendors"
          onSupplierCreated={(created) => {
            setResumeDraftId(null);
            router.push(
              `/vendors/external/${created.externalPayeeId}?legalEntityId=${encodeURIComponent(effectiveEntityId)}`,
            );
          }}
          onDraftSaved={() => {
            // Drafts query is already invalidated by the mutation hook
          }}
        />
      )}

      {/* Main Card */}
      <div className="flex flex-1 flex-col min-h-0 overflow-hidden rounded-[16px] border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        {/* Single Unified Toolbar matching Registered Vendors */}
        <div className="flex flex-col justify-between gap-4 border-b border-black/[0.06] p-4 sm:p-5 lg:flex-row lg:items-center shrink-0">
          {/* Status & Drafts Pill Tabs */}
          <div className="inline-flex max-w-full overflow-x-auto rounded-[10px] bg-[#f5f7f6] p-1">
            {(
              [
                { id: "all", label: "All Suppliers" },
                { id: "active", label: "Active" },
                { id: "pending", label: "Waiting for supplier" },
                { id: "pending_confirmation", label: "Awaiting confirmation" },
                { id: "inactive", label: "Inactive" },
                { id: "archived", label: "Archived" },
              ] as Array<{ id: SupplierStatusFilter; label: string }>
            ).map((tab) => {
              const isActive = listMode === "suppliers" && statusFilter === tab.id;
              const badgeCount = isActive ? supplierMeta?.totalCount : undefined;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setListMode("suppliers");
                    setStatusFilter(tab.id);
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-4 py-1.5 text-[13px] font-medium transition-all cursor-pointer ${
                    isActive
                      ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                      : "text-[#68726d] hover:text-[#0b100e]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {badgeCount != null && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none bg-[#e7f6f2] text-[#087f70]">
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setListMode("drafts")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-4 py-1.5 text-[13px] font-medium transition-all cursor-pointer ${
                listMode === "drafts"
                  ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                  : "text-[#68726d] hover:text-[#0b100e]"
              }`}
            >
              <span>Saved Drafts</span>
              {(draftMeta?.totalCount ?? 0) > 0 && (
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                    listMode === "drafts"
                      ? "bg-[#e7f6f2] text-[#087f70]"
                      : "bg-[#fff9e6] text-[#b27b00]"
                  }`}
                >
                  {draftMeta?.totalCount}
                </span>
              )}
            </button>
          </div>

          {/* Right Controls: Entity Picker, Search & Invitation Filter */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!workspaceEnabled && legalEntities.length > 1 && (
              <Select
                value={effectiveEntityId}
                onValueChange={setSelectedEntityId}
              >
                <SelectTrigger className="h-9 w-[200px] rounded-[8px] border-black/[0.08] bg-white text-[13px]">
                  <SelectValue placeholder="Select legal entity" />
                </SelectTrigger>
                <SelectContent className="rounded-[10px]">
                  {legalEntities.map((entity) => (
                    <SelectItem
                      key={entity.legalEntityId}
                      value={entity.legalEntityId}
                      className="text-[12px]"
                    >
                      {entity.legalName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#84908a]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  listMode === "drafts"
                    ? "Search saved drafts..."
                    : "Search..."
                }
                className="h-9 w-full rounded-[8px] border border-black/[0.08] bg-white pl-9 pr-3 text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:border-[#087f70] focus:outline-none transition-colors"
              />
            </div>

            {listMode === "suppliers" && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={`h-9 px-3 rounded-[8px] border bg-white text-[13px] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer shrink-0 ${
                      invitationFilter !== "all"
                        ? "border-[#087f70]/40 text-[#087f70] font-medium"
                        : "border-black/[0.08] text-[#0b100e]"
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#68726d]" />
                    <span>Filter</span>
                    <ChevronDown className="w-3 h-3 text-[#84908a]" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 p-1">
                  {(
                    [
                      { value: "all", label: "All Invitations" },
                      { value: "sent", label: "Invitation sent" },
                      { value: "expired", label: "Expired" },
                      { value: "completed", label: "Submitted" },
                      { value: "delivery_failed", label: "Delivery failed" },
                      { value: "not_requested", label: "Not requested" },
                    ] as const
                  ).map((opt) => (
                    <DropdownMenuItem
                      key={opt.value}
                      onClick={() => setInvitationFilter(opt.value)}
                      className={`text-[12px] cursor-pointer ${
                        invitationFilter === opt.value
                          ? "font-semibold text-[#087f70]"
                          : ""
                      }`}
                    >
                      {opt.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto">
          {!effectiveEntityId && !entitiesLoading ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Building2 className="h-10 w-10 text-[#c2ccc8]" />
              <p className="mt-3 text-[14px] font-semibold text-[#10231d]">
                Select an active legal entity
              </p>
              <p className="mt-1 max-w-md text-[12px] text-[#68726d]">
                External suppliers are scoped per legal entity. Switch from the
                read-only all-entities workspace to a single entity to view or
                manage external suppliers.
              </p>
            </div>
          ) : listMode === "suppliers" ? (
            payeesQuery.isLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-[8px]" />
                ))}
              </div>
            ) : payeesQuery.isError ? (
              <div className="px-6 py-14 text-center space-y-2">
                <p className="text-[13px] font-medium text-[#d33d44]">
                  Could not load external suppliers.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void payeesQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : suppliers.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <Mail className="h-10 w-10 text-[#c2ccc8]" />
                <p className="mt-3 text-[14px] font-semibold text-[#10231d]">
                  No external suppliers found
                </p>
                <p className="mt-1 max-w-sm text-[12px] text-[#68726d]">
                  Add an external supplier manually or email a secure one-time
                  link to collect their settlement bank details.
                </p>
                {canCreateExternal && (
                  <Button
                    type="button"
                    onClick={() => onAddModalOpenChange(true)}
                    className="mt-4 h-9 gap-1.5 rounded-[10px] bg-[#087f70] text-[12px] font-semibold text-white hover:bg-[#076b5e]"
                  >
                    <Plus className="h-4 w-4" />
                    Add External Supplier
                  </Button>
                )}
              </div>
            ) : (
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-bold uppercase tracking-wider text-[#84908a]">
                    <SortableHeader
                      title="SUPPLIER"
                      sortKey="name"
                      currentSort={supplierSort}
                      onSort={handleSupplierSort}
                    />
                    <SortableHeader
                      title="CONTACT & CATEGORY"
                      sortKey="email"
                      currentSort={supplierSort}
                      onSort={handleSupplierSort}
                    />
                    <SortableHeader
                      title="BANK ACCOUNT"
                      sortKey="bank"
                      currentSort={supplierSort}
                      onSort={handleSupplierSort}
                    />
                    <SortableHeader
                      title="SUPPLIER STATUS"
                      sortKey="status"
                      currentSort={supplierSort}
                      onSort={handleSupplierSort}
                    />
                    <SortableHeader
                      title="INVITATION"
                      sortKey="invitation"
                      currentSort={supplierSort}
                      onSort={handleSupplierSort}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04] text-[13px]">
                  {suppliers.map((supplier) => {
                    const statusMeta =
                      EXTERNAL_SUPPLIER_STATUS_META[supplier.status];
                    const invitationMeta = supplier.invitation
                      ? INVITATION_STATUS_META[supplier.invitation.status]
                      : null;
                    const activeDest = supplier.paymentDestination;
                    const pendingDest = supplier.invitation?.destination;

                    return (
                      <tr
                        key={supplier.externalPayeeId}
                        onClick={() =>
                          router.push(
                            `/vendors/external/${supplier.externalPayeeId}?legalEntityId=${encodeURIComponent(effectiveEntityId)}`,
                          )
                        }
                        className="cursor-pointer transition-colors hover:bg-[#f9faf9]"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#0b100e]">
                            {supplier.name}
                          </p>
                          {supplier.preferredContactName && (
                            <p className="text-[11px] text-[#68726d]">
                              {supplier.preferredContactName}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="text-[#10231d]">
                            {supplier.contactEmail}
                          </p>
                          <p className="text-[11px] text-[#68726d]">
                            {supplier.category || "External Services"}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          {activeDest ? (
                            <div>
                              <p className="font-mono text-[12px] font-semibold text-[#10231d]">
                                {activeDest.maskedIdentifier || "Active"}
                              </p>
                              {activeDest.bankName && (
                                <p className="text-[11px] text-[#68726d]">
                                  {activeDest.bankName}
                                </p>
                              )}
                            </div>
                          ) : pendingDest ? (
                            <div>
                              <p className="font-mono text-[12px] font-semibold text-blue-900">
                                {pendingDest.maskedIdentifier || "Submitted"}
                              </p>
                              <p className="text-[11px] text-[#68726d]">
                                Pending confirmation
                              </p>
                            </div>
                          ) : (
                            <span className="text-[12px] text-[#84908a]">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          {invitationMeta ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${invitationMeta.badgeClass}`}
                              >
                                {invitationMeta.label}
                              </span>
                              {supplier.invitation?.status === "sent" &&
                                supplier.invitation.expiresAt && (
                                  <p className="text-[10px] text-[#68726d]">
                                    Exp.{" "}
                                    {formatTimestamp(
                                      supplier.invitation.expiresAt,
                                    )}
                                  </p>
                                )}
                            </div>
                          ) : supplier.paymentMethodType === "manual" ? (
                            <span className="text-[11px] font-medium text-[#68726d]">
                              Manual setup
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#84908a]">
                              Not requested
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : draftsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-[8px]" />
              ))}
            </div>
          ) : draftsQuery.isError ? (
            <div className="px-6 py-14 text-center space-y-2">
              <p className="text-[13px] font-medium text-[#d33d44]">
                Could not load saved supplier drafts.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void draftsQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : drafts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <FileEdit className="h-10 w-10 text-[#c2ccc8]" />
              <p className="mt-3 text-[14px] font-semibold text-[#10231d]">
                No saved supplier drafts
              </p>
              <p className="mt-1 max-w-sm text-[12px] text-[#68726d]">
                Drafts you save for later while adding an external supplier
                appear here and never show in the active supplier list.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-black/[0.06] text-[11px] font-bold uppercase tracking-wider text-[#84908a]">
                  <SortableHeader
                    title="DRAFT SUPPLIER"
                    sortKey="name"
                    currentSort={draftSort}
                    onSort={handleDraftSort}
                  />
                  <SortableHeader
                    title="CONTACT EMAIL"
                    sortKey="email"
                    currentSort={draftSort}
                    onSort={handleDraftSort}
                  />
                  <SortableHeader
                    title="SETUP METHOD"
                    sortKey="method"
                    currentSort={draftSort}
                    onSort={handleDraftSort}
                  />
                  <SortableHeader
                    title="LAST UPDATED"
                    sortKey="updatedAt"
                    currentSort={draftSort}
                    onSort={handleDraftSort}
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.04] text-[13px]">
                {drafts.map((draft) => (
                  <tr
                    key={draft.draftId}
                    onClick={() => setResumeDraftId(draft.draftId)}
                    className="cursor-pointer transition-colors hover:bg-[#f9faf9]"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#0b100e]">
                        {draft.data?.name || "Untitled supplier draft"}
                      </p>
                      {draft.maskedAccountNumber && (
                        <p className="text-[11px] font-medium text-[#087f70]">
                          Account number saved ({draft.maskedAccountNumber})
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-[#68726d]">
                      {draft.data?.contactEmail || "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-full bg-[#eef1f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#52605b]">
                        {draft.data?.paymentType === "manual"
                          ? "Manual"
                          : draft.data?.paymentType === "link"
                            ? "Secure link"
                            : "Not selected"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-[12px] text-[#68726d]">
                      {formatTimestamp(draft.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {effectiveEntityId && totalCount > 0 && (
          <Pagination
            total={totalCount}
            page={currentPage}
            perPage={pageSize}
            totalPages={totalPages}
            onPage={setPage}
            onPerPage={setPageSize}
          />
        )}
      </div>
    </div>
  );
}
