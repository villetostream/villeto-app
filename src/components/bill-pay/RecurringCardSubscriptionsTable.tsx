"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useDebounce } from "use-debounce";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Search,
  X,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Cards } from "iconsax-reactjs";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import {
  useRecurringCardSubscriptions,
  type RecurringCardSubscription,
} from "@/queries/bill-pay/recurring-card";
import { resolveRecurringEntityId } from "./recurring-entity";

const STATUS_TABS = [
  { value: "",       label: "All" },
  { value: "draft",  label: "Draft" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "ended",  label: "Ended" },
] as const;

type SortKey = "merchant" | "description" | "amount" | "cadence" | "chargeDate" | "status";

function formatCurrency(amount: string | number | null, currency: string = "NGN") {
  if (amount == null || amount === "") return "Variable";
  const numeric = typeof amount === "number" ? amount : parseFloat(amount) || 0;
  return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(numeric);
}

function SortableHeader({
  title,
  sortKey,
  currentSort,
  onSort,
}: {
  title: string;
  sortKey: SortKey;
  currentSort: { key: SortKey; direction: "asc" | "desc" } | null;
  onSort: (key: SortKey) => void;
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

export function RecurringCardSubscriptionsTable() {
  const router = useRouter();
  const entities = useTransactionLegalEntities("finance");
  const options = entities.data?.data?.filter((entity) => entity.legalEntityId !== "all") || [];
  const [selectedEntityId] = useState("");
  const workspaceSelection = useEntityWorkspaceStore((state) => state.selection);
  const primaryAssignmentId = useEntityWorkspaceStore(
    (state) => state.snapshot?.primaryAssignment?.legalEntityId || null,
  );
  const legalEntityId = resolveRecurringEntityId(options, {
    workspaceEnabled: entities.workspaceEnabled,
    workspaceSelection,
    primaryAssignmentId,
    legacyChoiceId: selectedEntityId,
  });

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const isSearchPending = search.trim() !== debouncedSearch;

  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const subscriptionsQuery = useRecurringCardSubscriptions(
    {
      legalEntityId,
      search: debouncedSearch || undefined,
      status: status || undefined,
      page,
      limit: pageSize,
    },
    Boolean(legalEntityId && !isSearchPending),
  );

  const isLoading = subscriptionsQuery.isLoading || isSearchPending || entities.isLoading;
  const isError = subscriptionsQuery.isError;
  const isFetching = subscriptionsQuery.isFetching;

  const meta = subscriptionsQuery.data?.meta;
  const subscriptions = useMemo(() => {
    const base = subscriptionsQuery.data?.data || [];
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "merchant") {
        valA = (a.merchantName || "").toLowerCase();
        valB = (b.merchantName || "").toLowerCase();
      } else if (sortConfig.key === "description") {
        valA = (a.description || "").toLowerCase();
        valB = (b.description || "").toLowerCase();
      } else if (sortConfig.key === "amount") {
        valA = Number(a.expectedAmount || 0);
        valB = Number(b.expectedAmount || 0);
      } else if (sortConfig.key === "cadence") {
        valA = a.cadence || "";
        valB = b.cadence || "";
      } else if (sortConfig.key === "chargeDate") {
        valA = a.firstExpectedChargeDate ? new Date(a.firstExpectedChargeDate).getTime() : 0;
        valB = b.firstExpectedChargeDate ? new Date(b.firstExpectedChargeDate).getTime() : 0;
      } else if (sortConfig.key === "status") {
        valA = a.status || "";
        valB = b.status || "";
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [subscriptionsQuery.data?.data, sortConfig]);

  const handleSort = (key: SortKey) => {
    setSortConfig((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const totalEntries = meta?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
      {/* ── Toolbar ── */}
      <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
              }}
              className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                status === tab.value
                  ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                  : "text-[#68726d] hover:text-[#0b100e]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#84908a] pointer-events-none" />
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 pl-9 pr-8 rounded-[8px] border border-black/[0.08] text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] bg-white transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#84908a] hover:text-[#0b100e]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void subscriptionsQuery.refetch();
              toast.success("Card subscriptions refreshed");
            }}
            disabled={isLoading || isFetching || !legalEntityId}
            title="Refresh card subscriptions"
            className="flex items-center gap-2 h-9 px-3 rounded-[8px] border border-black/[0.08] text-[13px] font-medium text-[#0b100e] bg-white hover:bg-[#f9faf9] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#087f70] ${isLoading || isFetching ? "animate-spin" : ""}`} />
            <span>{isLoading || isFetching ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4, 5].map((row) => (
              <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
            ))}
          </div>
        ) : entities.isError ? (
          <div className="py-16 text-center">
            <p className="text-[13px] text-[#d33d44]">Could not load legal entity access.</p>
            <button
              type="button"
              onClick={() => void entities.refetch()}
              className="mt-3 text-[13px] font-semibold text-[#087f70] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : !legalEntityId ? (
          <div className="py-16 text-center">
            <p className="text-[15px] font-semibold text-[#0b100e]">No finance-eligible legal entity selected</p>
            <p className="mt-1 text-[13px] text-[#68726d]">
              Select one eligible legal entity to view company card subscriptions.
            </p>
          </div>
        ) : isError ? (
          <div className="py-16 text-center">
            <p className="text-[13px] text-[#d33d44]">Failed to load card subscriptions.</p>
            <button
              type="button"
              onClick={() => void subscriptionsQuery.refetch()}
              className="mt-3 text-[13px] font-semibold text-[#087f70] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : subscriptions.length === 0 ? (
          <div className="py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#f5f7f6] mx-auto flex items-center justify-center mb-4">
              <Cards variant="Bulk" className="w-7 h-7 text-[#84908a]" />
            </div>
            <p className="text-[15px] font-semibold text-[#0b100e]">No card subscriptions found</p>
            <p className="mt-1 text-[13px] text-[#68726d] max-w-sm mx-auto">
              {search || status
                ? "Try adjusting your search or filters."
                : "Set up a company card subscription to monitor recurring charges from SaaS and software vendors."}
            </p>
            {!search && !status && (
              <Button
                type="button"
                onClick={() => router.push("/bill-pay/add-recurring")}
                className="mt-4 h-9 rounded-[8px] bg-[#087f70] hover:bg-[#076a5e] text-white text-[13px] font-semibold"
              >
                <Plus className="w-4 h-4 mr-1.5" /> Set Up Card Subscription
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.06] text-[11px] font-bold tracking-wider text-[#84908a] uppercase">
                <SortableHeader title="MERCHANT" sortKey="merchant" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="PLAN / SUBSCRIPTION" sortKey="description" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="EXPECTED AMOUNT" sortKey="amount" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="CADENCE" sortKey="cadence" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="FIRST CHARGE DATE" sortKey="chargeDate" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="STATUS" sortKey="status" currentSort={sortConfig} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {subscriptions.map((row: RecurringCardSubscription) => (
                <tr
                  key={row.recurringCardSubscriptionId}
                  onClick={() =>
                    router.push(
                      `/bill-pay/recurring-card-subscriptions/${row.recurringCardSubscriptionId}`,
                    )
                  }
                  className="hover:bg-[#f9faf9] transition-colors cursor-pointer text-[13px]"
                >
                  <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                    {row.merchantName}
                  </td>
                  <td className="py-3.5 px-5 font-normal text-[#68726d] max-w-[220px] truncate">
                    {row.description}
                  </td>
                  <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                    {formatCurrency(row.expectedAmount, row.currency)}
                  </td>
                  <td className="py-3.5 px-5 font-normal text-[#68726d] capitalize whitespace-nowrap">
                    {row.cadence}
                  </td>
                  <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                    {row.firstExpectedChargeDate}
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <StatusBadge
                      status={row.status}
                      label={row.status === "draft" ? "Draft · Monitoring Pending" : undefined}
                      className="border-transparent"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Pagination Footer ── */}
      {!isLoading && totalEntries > 0 && (
        <Pagination
          total={totalEntries}
          page={page}
          perPage={pageSize}
          totalPages={totalPages}
          onPage={setPage}
          onPerPage={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
