"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  flexRender,
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  Settings,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
} from "lucide-react";
import { useDateFilterStore } from "@/stores/useDateFilterStore";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface ExpenseRow extends Record<string, unknown> {
  status?: string;
  description?: string;
  employee?: string;
  category?: string;
  amount?: number | string;
  reportId?: string;
  id?: string;
  date?: string;
}

export interface ExpenseServerPagination {
  page: number;
  currentPage?: number;
  pageSize: number;
  totalCount: number;
  totalPages?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

const STATUS_FILTER_OPTIONS = [
  { label: "All Statuses", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Declined", value: "declined" },
] as const;

const CATEGORY_FILTER_OPTIONS = [
  { label: "All Categories", value: "all" },
  { label: "Meals & Entertainment", value: "Meals & Entertainment" },
  { label: "Transportation", value: "Transportation" },
  { label: "Office Supplies", value: "Office Supplies" },
  { label: "Travel", value: "Travel" },
  { label: "Software", value: "Software" },
] as const;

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

const ExpenseTable = ({
  toolbarLeft,
  actionButton,
  statusFilter = null,
  serverStatusFiltered = false,
  serverPagination,
  onClientFilterActiveChange,
  data = [],
  onFilteredDataChange,
  columnsOverride,
  page = 1,
  scope,
  emptyState,
  isLoading = false,
}: {
  toolbarLeft?: React.ReactNode;
  actionButton?: React.ReactElement;
  statusFilter?: string | null;
  serverStatusFiltered?: boolean;
  serverPagination?: ExpenseServerPagination;
  onClientFilterActiveChange?: (active: boolean) => void;
  data?: ExpenseRow[];
  onFilteredDataChange?: (filteredData: ExpenseRow[]) => void;
  columnsOverride?: ColumnDef<ExpenseRow>[];
  page?: number;
  scope?: string;
  emptyState?: React.ReactNode;
  isLoading?: boolean;
}) => {
  "use no memo";

  const router = useRouter();
  const [globalSearch, setGlobalSearch] = useState("");
  const [statusDropdownFilter, setStatusDropdownFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    actions: false,
  });
  const [localPage, setLocalPage] = useState(page);
  const [localPageSize, setLocalPageSize] = useState(
    serverPagination?.pageSize ?? 20,
  );

  const onFilteredDataChangeRef = useRef(onFilteredDataChange);
  useEffect(() => {
    onFilteredDataChangeRef.current = onFilteredDataChange;
  });
  const { fromDate, toDate } = useDateFilterStore();

  const hasActiveDropdownFilter =
    statusDropdownFilter !== "all" || categoryFilter !== "all";

  const hasClientFilter = Boolean(
    globalSearch.trim() !== "" ||
      hasActiveDropdownFilter ||
      (fromDate && toDate),
  );

  useEffect(() => {
    onClientFilterActiveChange?.(hasClientFilter);
  }, [hasClientFilter, onClientFilterActiveChange]);

  const parseDate = (dateString: string): Date | null => {
    try {
      const date = new Date(dateString);
      if (!isNaN(date.getTime())) {
        return date;
      }
      return null;
    } catch {
      return null;
    }
  };

  const filteredData = useMemo(() => {
    let filtered = [...data];

    if (statusFilter && !serverStatusFiltered) {
      if (statusFilter === "pending" || statusFilter === "submitted") {
        filtered = filtered.filter(
          (item) =>
            item.status === "submitted" ||
            item.status === "pending" ||
            item.status === "pending_policy_check",
        );
      } else {
        filtered = filtered.filter((item) => item.status === statusFilter);
      }
    }

    if (globalSearch.trim() !== "") {
      const searchTerm = globalSearch.toLowerCase().trim();
      filtered = filtered.filter(
        (item) =>
          String(item.reportName ?? "").toLowerCase().includes(searchTerm) ||
          String(item.reportTitle ?? "").toLowerCase().includes(searchTerm) ||
          String(item.reportedBy ?? "").toLowerCase().includes(searchTerm) ||
          item.description?.toLowerCase().includes(searchTerm) ||
          item.employee?.toLowerCase().includes(searchTerm) ||
          item.category?.toLowerCase().includes(searchTerm) ||
          String(item.costCenter ?? "").toLowerCase().includes(searchTerm) ||
          item.amount?.toString().includes(searchTerm) ||
          item.date?.toLowerCase().includes(searchTerm) ||
          item.status?.toLowerCase().includes(searchTerm),
      );
    }

    if (statusDropdownFilter !== "all") {
      filtered = filtered.filter((item) => {
        if (statusDropdownFilter === "pending") {
          return (
            item.status === "pending" ||
            item.status === "submitted" ||
            item.status === "pending_policy_check"
          );
        }
        if (statusDropdownFilter === "declined") {
          return item.status === "declined" || item.status === "rejected";
        }
        return item.status === statusDropdownFilter;
      });
    }

    if (categoryFilter !== "all") {
      filtered = filtered.filter(
        (item) =>
          item.category === categoryFilter ||
          String(item.costCenter ?? "") === categoryFilter,
      );
    }

    if (fromDate && toDate) {
      filtered = filtered.filter((item) => {
        const rawDate =
          item.date ||
          (typeof item.createdAt === "string" ? item.createdAt : undefined);
        const itemDate = rawDate ? parseDate(rawDate) : null;
        if (!itemDate) return true;

        const startOfDay = new Date(fromDate);
        startOfDay.setHours(0, 0, 0, 0);

        const endOfDay = new Date(toDate);
        endOfDay.setHours(23, 59, 59, 999);

        return itemDate >= startOfDay && itemDate <= endOfDay;
      });
    }

    return filtered;
  }, [
    data,
    globalSearch,
    statusDropdownFilter,
    categoryFilter,
    statusFilter,
    serverStatusFiltered,
    fromDate,
    toDate,
  ]);

  useEffect(() => {
    onFilteredDataChangeRef.current?.(filteredData);
  }, [filteredData]);

  const useServerPaging = Boolean(serverPagination && !hasClientFilter);
  const currentPageSize = useServerPaging
    ? (serverPagination?.pageSize ?? 20)
    : localPageSize;
  const totalEntries = useServerPaging
    ? (serverPagination?.totalCount ?? filteredData.length)
    : filteredData.length;
  const totalPages = Math.max(
    1,
    useServerPaging
      ? (serverPagination?.totalPages ??
          Math.ceil(totalEntries / currentPageSize))
      : Math.ceil(totalEntries / currentPageSize),
  );
  const rawCurrentPage = useServerPaging
    ? (serverPagination?.currentPage ?? serverPagination?.page ?? 1)
    : localPage;
  const safePage = Math.min(Math.max(1, rawCurrentPage), totalPages);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    if (useServerPaging && serverPagination) {
      serverPagination.onPageChange(clamped);
    } else {
      setLocalPage(clamped);
    }
  };

  const handlePageSizeChange = (nextSizeStr: string) => {
    const nextSize = Math.max(1, parseInt(nextSizeStr, 10) || 20);
    if (useServerPaging && serverPagination) {
      serverPagination.onPageSizeChange(nextSize);
      serverPagination.onPageChange(1);
    } else {
      setLocalPageSize(nextSize);
      setLocalPage(1);
    }
  };

  const columns = useMemo(() => columnsOverride ?? [], [columnsOverride]);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      columnVisibility,
      pagination: {
        pageIndex: safePage - 1,
        pageSize: currentPageSize,
      },
    },
    manualPagination: useServerPaging,
    manualSorting: false,
    pageCount: totalPages,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const rows = table.getRowModel().rows;
  const startEntry =
    totalEntries === 0
      ? 0
      : Math.min((safePage - 1) * currentPageSize + 1, totalEntries);
  const endEntry = Math.min(safePage * currentPageSize, totalEntries);
  const visiblePages = buildVisiblePages(safePage, totalPages);

  const handleRowClick = (row: ExpenseRow) => {
    if (!scope) {
      const isDraft = row.status === "draft";
      const path = isDraft
        ? `/expenses/personal/${row.reportId ?? row.id}/edit`
        : `/expenses/personal/${row.reportId ?? row.id}`;
      router.push(path);
    } else {
      router.push(`/expenses/company/${row.reportId ?? row.id}?scope=${scope}`);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
      {/* Unified Table Toolbar */}
      <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        {toolbarLeft ? (
          <div className="min-w-0 max-w-full">{toolbarLeft}</div>
        ) : (
          <div />
        )}

        {/* Right Controls: Search, Filter, Column Visibility, Refresh */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#84908a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setLocalPage(1);
              }}
              placeholder="Search..."
              className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "h-9 px-3 rounded-[8px] border bg-white text-[13px] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer shrink-0",
                  hasActiveDropdownFilter
                    ? "border-[#087f70]/40 text-[#087f70] font-medium"
                    : "border-black/[0.08] text-[#0b100e]",
                )}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#68726d]" />
                <span>Filter</span>
                <ChevronDown className="w-3 h-3 text-[#84908a]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 p-1.5">
              <DropdownMenuLabel className="text-[11px] font-bold uppercase tracking-wider text-[#84908a] px-2 py-1">
                Status
              </DropdownMenuLabel>
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => {
                    setStatusDropdownFilter(opt.value);
                    setLocalPage(1);
                  }}
                  className={cn(
                    "text-[12px] cursor-pointer rounded-[6px]",
                    statusDropdownFilter === opt.value
                      ? "font-semibold text-[#087f70] bg-[#f0faf8]"
                      : "text-[#0b100e]",
                  )}
                >
                  {opt.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator className="my-1" />
              <DropdownMenuLabel className="text-[11px] font-bold uppercase tracking-wider text-[#84908a] px-2 py-1">
                Category
              </DropdownMenuLabel>
              {CATEGORY_FILTER_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => {
                    setCategoryFilter(opt.value);
                    setLocalPage(1);
                  }}
                  className={cn(
                    "text-[12px] cursor-pointer rounded-[6px]",
                    categoryFilter === opt.value
                      ? "font-semibold text-[#087f70] bg-[#f0faf8]"
                      : "text-[#0b100e]",
                  )}
                >
                  {opt.label}
                </DropdownMenuItem>
              ))}
              {hasActiveDropdownFilter && (
                <>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem
                    onClick={() => {
                      setStatusDropdownFilter("all");
                      setCategoryFilter("all");
                      setLocalPage(1);
                    }}
                    className="text-[12px] cursor-pointer rounded-[6px] text-[#d33d44] font-medium justify-center"
                  >
                    Clear Filters
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Toggle columns"
                title="Toggle columns"
                className="h-9 w-9 rounded-[8px] border border-black/[0.08] bg-white text-[#68726d] hover:text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center justify-center cursor-pointer shrink-0"
              >
                <Settings className="w-4 h-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-48 p-2 max-h-[18rem] overflow-y-auto rounded-[12px] shadow-lg border-black/[0.06]"
            >
              {table
                .getAllColumns()
                .filter((column) => column.getCanHide())
                .map((column) => (
                  <DropdownMenuItem
                    key={column.id}
                    className="uppercase py-2 px-3 cursor-pointer border border-black/[0.055] rounded-[8px] mb-1.5 last:mb-0 hover:border-[#0ea894]/25 hover:bg-[#f8fbfa] focus:bg-[#f8fbfa] text-[10px] font-semibold tracking-wider text-[#17211d] flex items-center gap-2.5 transition-colors shadow-none"
                    onClick={(e) => {
                      e.preventDefault();
                      column.toggleVisibility(!column.getIsVisible());
                    }}
                  >
                    <div
                      className={cn(
                        "w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0 transition-colors",
                        column.getIsVisible()
                          ? "bg-[#087f70] border-[#087f70]"
                          : "border border-black/[0.1] bg-white",
                      )}
                    >
                      {column.getIsVisible() && (
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 12 12"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M10 3L4.5 8.5L2 6"
                            stroke="white"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </div>
                    <span className="truncate">
                      {typeof column.columnDef.header === "string"
                        ? column.columnDef.header
                        : column.id}
                    </span>
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {actionButton && <div className="shrink-0">{actionButton}</div>}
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
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            {emptyState ?? (
              <>
                <h3 className="text-[15px] font-semibold text-[#0b100e]">
                  No expenses found
                </h3>
                <p className="text-[13px] text-[#68726d] mt-1 max-w-xs">
                  Try switching to a different status tab or adjusting your
                  filters.
                </p>
              </>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider"
                >
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sortState = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        onClick={
                          canSort
                            ? header.column.getToggleSortingHandler()
                            : undefined
                        }
                        className={cn(
                          "py-3.5 px-5 bg-white sticky top-0 z-10 whitespace-nowrap select-none",
                          canSort &&
                            "cursor-pointer group hover:text-[#0b100e] transition-colors",
                        )}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          {canSort &&
                            (sortState === "asc" ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                            ) : sortState === "desc" ? (
                              <ArrowDown className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                            ) : (
                              <ChevronsUpDown className="w-3.5 h-3.5 text-[#84908a]/50 group-hover:text-[#0b100e] transition-colors shrink-0" />
                            ))}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (
                      target.closest(
                        'button, a, input, select, textarea, [role="menu"], [role="checkbox"], [data-prevent-row-click]',
                      )
                    ) {
                      return;
                    }
                    handleRowClick(row.original);
                  }}
                  className="hover:bg-[#f9faf9] transition-colors cursor-pointer text-[13px]"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="py-3.5 px-5 whitespace-nowrap text-left"
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Footer */}
      <div className="p-4 sm:p-5 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 text-[13px] text-[#68726d]">
        <div className="flex items-center gap-2">
          <span>
            Showing {startEntry}-{endEntry} of {totalEntries} entries
          </span>
          <div className="w-18">
            <Select
              value={String(currentPageSize)}
              onValueChange={handlePageSizeChange}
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
            onClick={() => handlePageChange(safePage - 1)}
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
                onClick={() => handlePageChange(p)}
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
            onClick={() => handlePageChange(safePage + 1)}
            className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExpenseTable;
