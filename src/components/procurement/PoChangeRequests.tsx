"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  FileCheck2,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth-stores";
import { workspaceReadOnly } from "@/features/entity-workspace/store";
import {
  usePoChangeRequests,
  usePoChangeSettings,
  useUpdatePoChangeSettings,
} from "@/queries/procurement/po-change-requests";
import { PoChangeRequestDrawer } from "@/components/procurement/PoChangeRequestDrawer";
import { formatCurrency } from "@/lib/utils/currency";

type QueueTab = "needs_review" | "awaiting_vendor" | "resolved" | "all";
type SortKey = "poNumber" | "version" | "difference" | "status" | "expiresAt";

interface PoChangeRequestsProps {
  purchaseOrderId?: string;
}

function SortableHeader({
  title,
  sortKey,
  currentSort,
  onSort,
  alignRight = false,
}: {
  title: string;
  sortKey: SortKey;
  currentSort: { key: SortKey; direction: "asc" | "desc" } | null;
  onSort: (key: SortKey) => void;
  alignRight?: boolean;
}) {
  const isSorted = currentSort?.key === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      className={`py-3.5 px-5 bg-white sticky top-0 z-10 whitespace-nowrap select-none cursor-pointer group hover:text-[#0b100e] transition-colors ${
        alignRight ? "text-right" : "text-left"
      }`}
    >
      <div
        className={`inline-flex items-center gap-1.5 ${
          alignRight ? "justify-end" : ""
        }`}
      >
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

export function PoChangeRequests({ purchaseOrderId }: PoChangeRequestsProps) {
  const can = useAuthStore((state) => state.canPermission);
  const authorization = useAuthStore((state) => state.authorization);
  const readonly = workspaceReadOnly();

  const canRead =
    Boolean(authorization) &&
    ["read_company", "approval_decision", "issue"].some((action) =>
      can(`procurement.purchase_order.${action}`),
    );

  const canManageSettings = can("procurement_spend_program.manage");

  // State
  const [activeTab, setActiveTab] = useState<QueueTab>("needs_review");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  useEffect(() => {
    setPage(1);
  }, [activeTab, statusFilter, searchQuery, perPage]);

  // Settings dialog
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [validityDaysInput, setValidityDaysInput] = useState<number | "">("");

  const { data: settingsData } = usePoChangeSettings({
    enabled: canRead && !purchaseOrderId && isSettingsOpen,
  });

  const updateSettingsMutation = useUpdatePoChangeSettings();

  const queryStatusParam = useMemo(() => {
    if (statusFilter !== "all") {
      return statusFilter;
    }
    if (activeTab === "needs_review") {
      return undefined;
    }
    if (activeTab === "awaiting_vendor") {
      return "returned_for_correction";
    }
    return undefined;
  }, [activeTab, statusFilter]);

  const {
    data: responseData,
    isLoading,
    isRefetching,
    refetch,
  } = usePoChangeRequests(
    {
      page,
      limit: perPage,
      status: queryStatusParam,
      purchaseOrderId,
    },
    { enabled: canRead },
  );

  const { data: needsReviewData } = usePoChangeRequests(
    { status: "pending_review", limit: 1 },
    { enabled: canRead, staleTime: 30_000 },
  );
  const needsReviewCount = needsReviewData?.meta?.totalCount ?? 0;

  const { data: overviewData, isLoading: isOverviewLoading } = usePoChangeRequests(
    { limit: 100, purchaseOrderId },
    { enabled: canRead, staleTime: 60_000 },
  );

  const tabCounts = useMemo(() => {
    const items = overviewData?.data ?? [];
    let needsReview = 0;
    let awaitingVendor = 0;
    let resolved = 0;
    for (const item of items) {
      if (["pending_review", "approved_pending_issue"].includes(item.status)) {
        needsReview++;
      } else if (item.status === "returned_for_correction") {
        awaitingVendor++;
      } else {
        resolved++;
      }
    }
    return {
      needs_review: Math.max(needsReview, needsReviewCount),
      awaiting_vendor: awaitingVendor,
      resolved,
      all: overviewData?.meta?.totalCount ?? items.length,
    };
  }, [overviewData, needsReviewCount]);

  const allItems = useMemo(
    () => responseData?.data || [],
    [responseData?.data],
  );

  const filteredItems = useMemo(() => {
    let list = allItems.filter((item) => {
      if (statusFilter === "all") {
        if (activeTab === "needs_review") {
          if (
            !["pending_review", "approved_pending_issue"].includes(item.status)
          ) {
            return false;
          }
        } else if (activeTab === "awaiting_vendor") {
          if (item.status !== "returned_for_correction") {
            return false;
          }
        } else if (activeTab === "resolved") {
          if (
            [
              "pending_review",
              "approved_pending_issue",
              "returned_for_correction",
            ].includes(item.status)
          ) {
            return false;
          }
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const poMatch = item.poNumber?.toLowerCase().includes(q);
        const vendorMatch =
          item.vendorName?.toLowerCase().includes(q) ||
          item.vendorLegalName?.toLowerCase().includes(q);
        if (!poMatch && !vendorMatch) return false;
      }

      return true;
    });

    if (sortConfig) {
      list = [...list].sort((a, b) => {
        let valA: string | number = "";
        let valB: string | number = "";
        if (sortConfig.key === "poNumber") {
          valA = a.poNumber || "";
          valB = b.poNumber || "";
        } else if (sortConfig.key === "version") {
          valA = Number(a.version || 0);
          valB = Number(b.version || 0);
        } else if (sortConfig.key === "difference") {
          valA = Number(a.difference || 0);
          valB = Number(b.difference || 0);
        } else if (sortConfig.key === "status") {
          valA = a.status || "";
          valB = b.status || "";
        } else if (sortConfig.key === "expiresAt") {
          valA = a.expiresAt ? new Date(a.expiresAt).getTime() : 0;
          valB = b.expiresAt ? new Date(b.expiresAt).getTime() : 0;
        }
        if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
        if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    return list;
  }, [allItems, activeTab, statusFilter, searchQuery, sortConfig]);

  const handleSort = (key: SortKey) => {
    setSortConfig((curr) => {
      if (curr?.key === key) {
        return curr.direction === "asc" ? { key, direction: "desc" } : null;
      }
      return { key, direction: "asc" };
    });
  };

  if (!canRead) {
    return (
      <div className="p-8 text-center bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <AlertCircle className="w-8 h-8 text-amber-600 mx-auto mb-2" />
        <h3 className="text-[15px] font-semibold text-[#0b100e]">
          Access Restricted
        </h3>
        <p className="text-[13px] text-[#68726d] mt-1">
          You do not have permission to view purchase order price change
          requests.
        </p>
      </div>
    );
  }

  const handleOpenSettings = () => {
    if (settingsData?.validityDays) {
      setValidityDaysInput(settingsData.validityDays);
    }
    setIsSettingsOpen(true);
  };

  const handleSaveSettings = () => {
    const days = Number(validityDaysInput);
    if (!days || days < 1 || days > 365) return;
    updateSettingsMutation.mutate(days, {
      onSuccess: () => setIsSettingsOpen(false),
    });
  };

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {/* Readonly alert */}
      {readonly && (
        <div className="p-3.5 rounded-[12px] bg-amber-50 border border-amber-200 text-amber-800 text-[12px] flex items-start gap-2 shrink-0">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Workspace is in a multi-entity or read-only view. Select a specific
            active legal entity to approve, reject, or return price changes.
          </span>
        </div>
      )}

      {/* Main Unified Table Card */}
      <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
          {/* Status Tabs */}
          <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
            {(
              [
                { id: "needs_review", label: "Needs Review" },
                { id: "awaiting_vendor", label: "Awaiting Vendor" },
                { id: "resolved", label: "Resolved" },
                { id: "all", label: "All Requests" },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              const count = tabCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id !== "all") setStatusFilter("all");
                    setPage(1);
                  }}
                  className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                    isActive
                      ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                      : "text-[#68726d] hover:text-[#0b100e]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === "needs_review" && needsReviewCount > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-[#d33d44] text-white leading-none">
                      {needsReviewCount > 99 ? "99+" : needsReviewCount}
                    </span>
                  ) : (
                    !isOverviewLoading && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                          isActive
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-black/[0.06] text-[#52605b]"
                        }`}
                      >
                        {count}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#84908a] pointer-events-none" />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 min-w-[140px] rounded-[8px] border-black/[0.08] text-[13px] bg-white text-[#0b100e]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending_review">Pending Review</SelectItem>
                <SelectItem value="approved_pending_issue">
                  Awaiting Final Issue
                </SelectItem>
                <SelectItem value="returned_for_correction">
                  Returned for Correction
                </SelectItem>
                <SelectItem value="applied">Applied</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="withdrawn">Withdrawn</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>

            {!purchaseOrderId && canManageSettings && (
              <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                <DialogTrigger asChild>
                  <button
                    type="button"
                    onClick={handleOpenSettings}
                    className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer shrink-0"
                  >
                    <Settings2 className="w-3.5 h-3.5 text-[#68726d]" />
                    <span>
                      {settingsData?.validityDays
                        ? `Validity: ${settingsData.validityDays}d`
                        : "Validity"}
                    </span>
                  </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md bg-white">
                  <DialogHeader>
                    <DialogTitle className="text-base font-semibold text-[#0b100e]">
                      Price Change Proposal Validity
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#68726d]">
                      Sets the calendar days a vendor price proposal remains
                      valid from submission or corrected resubmission.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="py-4 space-y-2">
                    <label className="text-xs font-medium text-[#374151]">
                      Validity Period (Calendar Days)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={validityDaysInput}
                      onChange={(e) =>
                        setValidityDaysInput(
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      placeholder="14"
                      className="text-sm"
                    />
                    <p className="text-[11px] text-[#68726d]">
                      Applies to new submissions and vendor corrections.
                    </p>
                  </div>

                  <DialogFooter className="gap-2 sm:gap-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsSettingsOpen(false)}
                      className="rounded-lg h-8 px-3 text-xs border border-black/[0.12]"
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      disabled={
                        readonly ||
                        updateSettingsMutation.isPending ||
                        !validityDaysInput ||
                        Number(validityDaysInput) < 1
                      }
                      onClick={handleSaveSettings}
                      className="rounded-lg h-8 px-3.5 text-xs bg-[#087f70] hover:bg-[#076c5f] text-white disabled:opacity-40"
                    >
                      {updateSettingsMutation.isPending && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                      )}
                      Save Setting
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isRefetching || isLoading}
              className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#087f70] ${
                  isRefetching ? "animate-spin" : ""
                }`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4, 5].map((row) => (
                <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-16 px-6">
              <EmptyState
                icon={<FileCheck2 className="w-6 h-6 text-[#68726d]" />}
                title="No price change requests found"
                description={
                  searchQuery.trim()
                    ? "No proposals match your search query."
                    : activeTab === "needs_review"
                      ? "There are no pending price revisions requiring buyer review."
                      : activeTab === "awaiting_vendor"
                        ? "No proposals are currently awaiting vendor correction."
                        : "No price change requests in this view."
                }
              />
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                  <SortableHeader
                    title="Purchase Order & Vendor"
                    sortKey="poNumber"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <SortableHeader
                    title="Revision / Version"
                    sortKey="version"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <SortableHeader
                    title="Proposed Difference"
                    sortKey="difference"
                    currentSort={sortConfig}
                    onSort={handleSort}
                    alignRight
                  />
                  <SortableHeader
                    title="Status"
                    sortKey="status"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <SortableHeader
                    title="Valid Until"
                    sortKey="expiresAt"
                    currentSort={sortConfig}
                    onSort={handleSort}
                  />
                  <th className="py-3.5 px-5 bg-white sticky top-0 z-10 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.04]">
                {filteredItems.map((row) => {
                  const diffVal = Number(row.difference || 0);
                  const isIncrease = diffVal > 0;
                  const isDecrease = diffVal < 0;
                  const isActionable = [
                    "pending_review",
                    "approved_pending_issue",
                  ].includes(row.status);

                  return (
                    <tr
                      key={row.priceChangeRequestId}
                      onClick={() =>
                        setSelectedRequestId(row.priceChangeRequestId)
                      }
                      className="hover:bg-[#f9faf9] cursor-pointer transition-colors text-[13px]"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/procurement/purchase-order/${row.purchaseOrderId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-semibold text-[#0b100e] hover:text-[#087f70] transition-colors"
                        >
                          {row.poNumber}
                        </Link>
                        <p className="text-[12px] text-[#84908a] font-normal mt-0.5">
                          {row.vendorName || row.vendorLegalName || "Vendor"}
                        </p>
                      </td>

                      <td className="px-5 py-3.5 text-[#68726d]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-[#0b100e]">
                            Version {row.version}
                          </span>
                          {row.version > 1 ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#f0f6ff] text-[#0066cc]">
                              Amendment
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#f5f7f6] text-[#68726d]">
                              Initial
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <span
                          className={`font-semibold ${
                            isIncrease
                              ? "text-[#b27b00]"
                              : isDecrease
                                ? "text-[#087f70]"
                                : "text-[#0b100e]"
                          }`}
                        >
                          {isIncrease ? "+" : ""}
                          {formatCurrency(row.difference, row.currency)}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <StatusBadge
                          status={row.status}
                          className="border-transparent"
                        />
                      </td>

                      <td className="px-5 py-3.5 font-normal text-[#68726d]">
                        {row.expiresAt
                          ? format(new Date(row.expiresAt), "MMM dd, yyyy")
                          : "—"}
                      </td>

                      <td
                        className="px-5 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedRequestId(row.priceChangeRequestId)
                          }
                          className={
                            isActionable
                              ? "h-8 px-3 rounded-[8px] bg-[#087f70] hover:bg-[#076c5f] text-white text-[12px] font-semibold transition-colors cursor-pointer"
                              : "h-8 px-3 rounded-[8px] border border-black/[0.08] bg-white hover:bg-[#f9faf9] text-[#0b100e] text-[12px] font-medium transition-colors cursor-pointer"
                          }
                        >
                          {isActionable ? "Review" : "View"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {responseData?.meta && responseData.meta.totalCount > 0 && (
          <Pagination
            total={responseData.meta.totalCount}
            page={
              (responseData.meta as { currentPage?: number }).currentPage ??
              page
            }
            perPage={perPage}
            totalPages={responseData.meta.totalPages}
            onPage={setPage}
            onPerPage={setPerPage}
          />
        )}
      </div>

      {/* Review & Audit Modal */}
      <PoChangeRequestDrawer
        requestId={selectedRequestId}
        onClose={() => setSelectedRequestId(null)}
        vendorName={
          allItems.find((r) => r.priceChangeRequestId === selectedRequestId)
            ?.vendorName ||
          allItems.find((r) => r.priceChangeRequestId === selectedRequestId)
            ?.vendorLegalName
        }
      />
    </div>
  );
}
