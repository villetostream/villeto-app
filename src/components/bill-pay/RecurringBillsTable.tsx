"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDebounce } from "use-debounce";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Search,
  SlidersHorizontal,
  X,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Receipt2, Cards } from "iconsax-reactjs";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { format, parseISO } from "date-fns";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import {
  useRecurringOccurrences,
  useRecurringProfiles,
  type OccurrenceState,
  type RecurringProfile,
  type RecurringOccurrence,
} from "@/queries/bill-pay/recurring";
import { RecurringCardSubscriptionsTable } from "./RecurringCardSubscriptionsTable";

const VIEWS: Array<{ key: "schedules" | OccurrenceState; label: string }> = [
  { key: "schedules", label: "All Schedules" },
  { key: "upcoming",  label: "Upcoming" },
  { key: "due",       label: "Due" },
  { key: "overdue",   label: "Overdue" },
  { key: "matched",   label: "Matched" },
  { key: "skipped",   label: "Skipped" },
];

const CADENCES = [
  { value: "weekly",    label: "Weekly" },
  { value: "monthly",   label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly",    label: "Yearly" },
] as const;

const SCHEDULE_STATUSES = [
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "ended",  label: "Ended" },
] as const;

type SortKey = "id" | "vendor" | "description" | "amount" | "cadence" | "date" | "status";

function formatCurrency(amount: string | number | null, currency: string = "NGN") {
  if (amount == null || amount === "") return "Variable";
  const numeric = typeof amount === "number" ? amount : parseFloat(amount) || 0;
  return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(numeric);
}

function formatDate(value: string | null) {
  if (!value) return "—";
  try {
    return format(parseISO(value.slice(0, 10)), "dd MMM yyyy");
  } catch {
    return value;
  }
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

function InvoiceRecurringBillsTable() {
  const router = useRouter();
  const entities = useTransactionLegalEntities("finance");
  const entityOptions = entities.data?.data || [];
  const [selectedEntityId] = useState("");
  const legalEntityId = entityOptions.some((entity) => entity.legalEntityId === selectedEntityId)
    ? selectedEntityId
    : entityOptions[0]?.legalEntityId || "";

  const [view, setView] = useState<(typeof VIEWS)[number]["key"]>("schedules");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const isSearchPending = search.trim() !== debouncedSearch;
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  useEffect(() => {
    setPage(1);
  }, [legalEntityId]);

  const [showFilters, setShowFilters] = useState(false);
  const [scheduleStatus, setScheduleStatus] = useState("");
  const [cadence, setCadence] = useState("");
  const [fromDate, setFromDate] = useState<Date>();
  const [toDate, setToDate] = useState<Date>();

  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setShowFilters(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fromDateString = useMemo(() => (fromDate ? format(fromDate, "yyyy-MM-dd") : undefined), [fromDate]);
  const toDateString = useMemo(() => (toDate ? format(toDate, "yyyy-MM-dd") : undefined), [toDate]);

  const schedulesQuery = useRecurringProfiles(
    {
      legalEntityId,
      status: scheduleStatus || undefined,
      cadence: cadence || undefined,
      search: debouncedSearch || undefined,
      page,
      limit: pageSize,
    },
    view === "schedules" && !isSearchPending,
  );

  const occurrencesQuery = useRecurringOccurrences(
    {
      legalEntityId,
      status: view === "schedules" ? undefined : view,
      from: fromDateString,
      to: toDateString,
      page,
      limit: pageSize,
    },
    view !== "schedules",
  );

  const activeQuery = view === "schedules" ? schedulesQuery : occurrencesQuery;
  const isLoading = activeQuery.isLoading || isSearchPending || entities.isLoading;
  const isError = activeQuery.isError;
  const isFetching = activeQuery.isFetching;

  const meta = activeQuery.data?.meta;
  const totalEntries = meta?.totalCount ?? 0;
  const totalPages = Math.max(
    1,
    meta?.totalPages ?? Math.ceil(totalEntries / pageSize),
  );
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (totalEntries > 0 && page > totalPages) {
      setPage(totalPages);
    }
  }, [totalEntries, page, totalPages]);

  const sortedSchedules = useMemo(() => {
    const base = schedulesQuery.data?.data || [];
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "id") {
        valA = a.recurringBillId;
        valB = b.recurringBillId;
      } else if (sortConfig.key === "vendor") {
        valA = (a.vendorName || "").toLowerCase();
        valB = (b.vendorName || "").toLowerCase();
      } else if (sortConfig.key === "description") {
        valA = (a.description || "").toLowerCase();
        valB = (b.description || "").toLowerCase();
      } else if (sortConfig.key === "amount") {
        valA = Number(a.expectedAmount || 0);
        valB = Number(b.expectedAmount || 0);
      } else if (sortConfig.key === "cadence") {
        valA = a.cadence || "";
        valB = b.cadence || "";
      } else if (sortConfig.key === "date") {
        valA = a.nextExpectedDate ? new Date(a.nextExpectedDate).getTime() : 0;
        valB = b.nextExpectedDate ? new Date(b.nextExpectedDate).getTime() : 0;
      } else if (sortConfig.key === "status") {
        valA = a.status || "";
        valB = b.status || "";
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [schedulesQuery.data?.data, sortConfig]);

  const sortedOccurrences = useMemo(() => {
    const base = occurrencesQuery.data?.data || [];
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "id") {
        valA = a.recurringBillOccurrenceId;
        valB = b.recurringBillOccurrenceId;
      } else if (sortConfig.key === "vendor") {
        valA = (a.vendorName || "").toLowerCase();
        valB = (b.vendorName || "").toLowerCase();
      } else if (sortConfig.key === "description") {
        valA = (a.description || "").toLowerCase();
        valB = (b.description || "").toLowerCase();
      } else if (sortConfig.key === "amount") {
        valA = Number(a.expectedAmount || 0);
        valB = Number(b.expectedAmount || 0);
      } else if (sortConfig.key === "cadence") {
        valA = a.cadence || "";
        valB = b.cadence || "";
      } else if (sortConfig.key === "date") {
        valA = a.expectedDate ? new Date(a.expectedDate).getTime() : 0;
        valB = b.expectedDate ? new Date(b.expectedDate).getTime() : 0;
      } else if (sortConfig.key === "status") {
        valA = a.status || "";
        valB = b.status || "";
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [occurrencesQuery.data?.data, sortConfig]);

  const handleSort = (key: SortKey) => {
    setSortConfig((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const hasActiveFilters = Boolean(
    scheduleStatus || cadence || fromDate || toDate || (!entities.workspaceEnabled && selectedEntityId),
  );

  function resetFilters() {
    setScheduleStatus("");
    setCadence("");
    setFromDate(undefined);
    setToDate(undefined);
    setPage(1);
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
      {/* ── Toolbar ── */}
      <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        {/* Status Tabs */}
        <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
          {VIEWS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setView(tab.key);
                setPage(1);
              }}
              className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                view === tab.key
                  ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                  : "text-[#68726d] hover:text-[#0b100e]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search, Filter & Actions */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {view === "schedules" && (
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
          )}

          {/* Filter Popover Button */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              className={`flex items-center gap-2 h-9 px-3 rounded-[8px] border text-[13px] transition-colors shrink-0 bg-white cursor-pointer ${
                hasActiveFilters
                  ? "border-[#087f70]/40 text-[#087f70] font-medium bg-[#f0faf8]"
                  : "border-black/[0.08] text-[#0b100e] hover:bg-[#f9faf9]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#68726d]" />
              <span>Filter</span>
              {hasActiveFilters && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#087f70]" />
              )}
            </button>

            {showFilters && (
              <div className="absolute right-0 top-full mt-2 z-30 w-72 rounded-[14px] border border-black/[0.08] bg-white p-4 shadow-xl space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-black/[0.06]">
                  <span className="text-[12px] font-semibold text-[#0b100e]">Filter Options</span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-[11px] font-medium text-[#087f70] hover:underline cursor-pointer"
                    >
                      Reset all
                    </button>
                  )}
                </div>

                {view === "schedules" ? (
                  <>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#68726d]">Frequency (Cadence)</label>
                      <Select
                        value={cadence || "all"}
                        onValueChange={(val) => {
                          setCadence(val === "all" ? "" : val);
                          setPage(1);
                        }}
                      >
                        <SelectTrigger className="w-full h-8 px-2.5 rounded-[8px] border-black/[0.08] text-[12px] bg-white text-[#0b100e]">
                          <SelectValue placeholder="All frequencies" />
                        </SelectTrigger>
                        <SelectContent className="rounded-[10px] border-black/[0.08] shadow-lg">
                          <SelectItem value="all" className="text-[12px]">All frequencies</SelectItem>
                          {CADENCES.map((c) => (
                            <SelectItem key={c.value} value={c.value} className="text-[12px]">
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#68726d]">Schedule Status</label>
                      <Select
                        value={scheduleStatus || "all"}
                        onValueChange={(val) => {
                          setScheduleStatus(val === "all" ? "" : val);
                          setPage(1);
                        }}
                      >
                        <SelectTrigger className="w-full h-8 px-2.5 rounded-[8px] border-black/[0.08] text-[12px] bg-white text-[#0b100e]">
                          <SelectValue placeholder="All statuses" />
                        </SelectTrigger>
                        <SelectContent className="rounded-[10px] border-black/[0.08] shadow-lg">
                          <SelectItem value="all" className="text-[12px]">All statuses</SelectItem>
                          {SCHEDULE_STATUSES.map((s) => (
                            <SelectItem key={s.value} value={s.value} className="text-[12px]">
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <label className="text-[11px] font-medium text-[#68726d]">Expected Date Range</label>
                    <div className="space-y-2">
                      <DatePicker
                        date={fromDate}
                        setDate={(d) => {
                          setFromDate(d);
                          setPage(1);
                        }}
                        placeholder="From date"
                        className="h-8 text-[12px] rounded-[8px]"
                        toDate={toDate}
                      />
                      <DatePicker
                        date={toDate}
                        setDate={(d) => {
                          setToDate(d);
                          setPage(1);
                        }}
                        placeholder="To date"
                        className="h-8 text-[12px] rounded-[8px]"
                        fromDate={fromDate}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void activeQuery.refetch();
              toast.success("Recurring bills refreshed");
            }}
            disabled={isLoading || isFetching || !legalEntityId}
            title="Refresh recurring bills"
            className="flex items-center gap-2 h-9 px-3 rounded-[8px] border border-black/[0.08] text-[13px] font-medium text-[#0b100e] bg-white hover:bg-[#f9faf9] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#087f70] ${isLoading || isFetching ? "animate-spin" : ""}`} />
            <span>{isLoading || isFetching ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* ── Table Content ── */}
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
            <p className="text-[15px] font-semibold text-[#0b100e]">No eligible legal entity selected</p>
            <p className="mt-1 text-[13px] text-[#68726d]">
              Select one legal entity to view recurring bills.
            </p>
          </div>
        ) : isError ? (
          <div className="py-16 text-center">
            <p className="text-[13px] text-[#d33d44]">Failed to load recurring bills.</p>
            <button
              type="button"
              onClick={() => void activeQuery.refetch()}
              className="mt-3 text-[13px] font-semibold text-[#087f70] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : (activeQuery.data?.data.length || 0) === 0 ? (
          <div className="py-20 text-center">
            <p className="text-[15px] font-semibold text-[#0b100e]">
              {view === "schedules" ? "No recurring schedules found" : `No ${view} occurrences found`}
            </p>
            <p className="mt-1 text-[13px] text-[#68726d]">
              {search || hasActiveFilters
                ? "Try adjusting your search or filters."
                : "Set up a recurring bill to automatically track and review expected vendor invoices."}
            </p>
            {view === "schedules" && !search && !hasActiveFilters && (
              <Button
                type="button"
                onClick={() => router.push("/bill-pay/add-recurring")}
                className="mt-4 h-9 rounded-[8px] bg-[#087f70] hover:bg-[#076a5e] text-white text-[13px] font-semibold"
              >
                <Plus className="w-4 h-4 mr-1.5" /> Set Up Recurring Bill
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.06] text-[11px] font-bold tracking-wider text-[#84908a] uppercase">
                <SortableHeader title="ID" sortKey="id" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="VENDOR NAME" sortKey="vendor" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="DESCRIPTION" sortKey="description" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="AMOUNT" sortKey="amount" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader title="FREQUENCY" sortKey="cadence" currentSort={sortConfig} onSort={handleSort} />
                <SortableHeader
                  title={view === "schedules" ? "NEXT DUE" : "EXPECTED DATE"}
                  sortKey="date"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
                <SortableHeader title="STATUS" sortKey="status" currentSort={sortConfig} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {view === "schedules"
                ? sortedSchedules.map((row: RecurringProfile) => (
                    <tr
                      key={row.recurringBillId}
                      onClick={() => router.push(`/bill-pay/recurring/${row.recurringBillId}`)}
                      className="hover:bg-[#f9faf9] transition-colors cursor-pointer text-[13px]"
                    >
                      <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                        {row.recurringBillId.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                        {row.vendorName || "Vendor"}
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
                        {formatDate(row.nextExpectedDate)}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <StatusBadge status={row.status} className="border-transparent" />
                      </td>
                    </tr>
                  ))
                : sortedOccurrences.map((row: RecurringOccurrence) => (
                    <tr
                      key={row.recurringBillOccurrenceId}
                      onClick={() => router.push(`/bill-pay/recurring/${row.recurringBillId}`)}
                      className="hover:bg-[#f9faf9] transition-colors cursor-pointer text-[13px]"
                    >
                      <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                        {row.recurringBillOccurrenceId.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                        {row.vendorName || "Vendor"}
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
                        {formatDate(row.expectedDate)}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <StatusBadge status={row.status} className="border-transparent" />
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
          page={safePage}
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

export function RecurringBillsTable() {
  const [type, setType] = useState<"invoice" | "card">("invoice");

  return (
    <div className="space-y-4 flex-1 flex flex-col min-h-0">
      {/* Sub-view toggle (Vendor Invoices vs Card Subscriptions) */}
      <div className="inline-flex self-start rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)] shrink-0">
        <button
          type="button"
          onClick={() => setType("invoice")}
          className={`flex items-center gap-2 rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
            type === "invoice"
              ? "bg-[#087f70] text-white shadow-xs"
              : "text-[#68726d] hover:text-[#10231d]"
          }`}
        >
          <Receipt2 variant={type === "invoice" ? "Bold" : "Linear"} className="w-4 h-4" />
          Vendor Invoices
        </button>
        <button
          type="button"
          onClick={() => setType("card")}
          className={`flex items-center gap-2 rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
            type === "card"
              ? "bg-[#087f70] text-white shadow-xs"
              : "text-[#68726d] hover:text-[#10231d]"
          }`}
        >
          <Cards variant={type === "card" ? "Bold" : "Linear"} className="w-4 h-4" />
          Company Card Subscriptions
        </button>
      </div>

      {type === "invoice" ? <InvoiceRecurringBillsTable /> : <RecurringCardSubscriptionsTable />}
    </div>
  );
}
