"use client";

import React, {
  useMemo,
  useCallback,
  useState,
  useEffect,
  useRef,
  type JSX,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  flexRender,
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  type ColumnDef,
  type TableOptions,
  type PaginationState,
  type SortingState,
  type RowSelectionState,
  type ColumnFiltersState,
  type VisibilityState,
  type HeaderContext,
  type CellContext,
  type Table as TanStackTable,
} from "@tanstack/react-table";
import { isRecord } from "@/lib/types/api-error";
// import MyLoader from "../loader-components";
import { EmptyState } from "@/components/ui/empty-state";
import exportCSV from "@/lib/exportCSV";
import { ITableHeader, TableHeader } from "./tableHeader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "../ui/pagination";
import { Checkbox } from "../ui/checkbox";
import {
  Table,
  TableHeader as TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowUp, ArrowDown, ChevronsUpDown } from "lucide-react";

const PAGE_SIZE_OPTIONS = [
  { label: "5", value: "5" },
  { label: "10", value: "10" },
  { label: "20", value: "20" },
  { label: "30", value: "30" },
  { label: "40", value: "40" },
  { label: "50", value: "50" },
  { label: "100", value: "100" },
];

// Stable module-level default so it never creates a new function reference
// on each render — prevents spurious re-runs of the selectedData memo and
// the two row-selection sync useEffects inside DataTable.
const defaultGetRowId = (row: Record<string, unknown>) =>
  String(row.id ?? row._id ?? "");

export type DataTableProps<Data extends object, Value = unknown> = {
  data: Data[];
  columns: ColumnDef<Data, Value>[];
  paginationProps?: {
    page: number;
    currentPage?: number;
    pageSize: number;
    total: number;
    totalPages?: number;
    setPage: (e: number) => void;
    setPageSize: (e: number) => void;
  };
  tableProps?: Partial<TableOptions<Data>>;
  isLoading?: boolean;
  manualPagination?: boolean;
  manualSorting?: boolean;
  manualFiltering?: boolean;
  initialSorting?: SortingState;
  initialColumnFilters?: ColumnFiltersState;
  initialColumnVisibility?: VisibilityState;
  height?: string | number;
  tableHeader?: ITableHeader;
  selectedDataIds?: Set<string>;
  setSelectedDataIds?: (selection: Set<string>) => void;
  enableRowSelection?: boolean;
  enableColumnVisibility?: boolean;
  getRowId?: (row: Data) => string;
  onSortingChange?: (sorting: SortingState) => void;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  onRowSelectionChange?: (selection: RowSelectionState) => void;
  onColumnVisibilityChange?: (visibility: VisibilityState) => void;
  onRowClick?: (row: Data) => void;
  emptyState?: React.ReactNode;
  embedded?: boolean;
};

function DataTable<Data extends object, Value = unknown>(
  props: DataTableProps<Data, Value> & {
    onSearch?: (query: string) => void;
    onFilter?: (filters: Record<string, unknown>) => void;
    showCreateBulkButton?: boolean;
    onCreateBulk?: () => void;
  }
): JSX.Element {
  "use no memo";

  const {
    data,
    columns,
    paginationProps,
    tableProps,
    isLoading,
    manualPagination = false,
    manualSorting = false,
    manualFiltering = false,
    initialSorting = [],
    initialColumnFilters = [],
    initialColumnVisibility = {},
    tableHeader,
    selectedDataIds = new Set(),
    setSelectedDataIds,
    enableRowSelection = false,
    enableColumnVisibility = false,
    getRowId = defaultGetRowId as unknown as (row: Data) => string,
    onRowSelectionChange,
    onSortingChange,
    onColumnVisibilityChange,
    onRowClick,
    emptyState,
    embedded = false,
  } = props;

  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [columnFilters, _setColumnFilters] =
    useState<ColumnFiltersState>(initialColumnFilters);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(initialColumnVisibility);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  // Navigation context for conditional row click behavior
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isExpensesIndex = pathname === "/expenses";
  const currentTab = searchParams?.get("tab") ?? null;
  const expensesClickMode = isExpensesIndex
    ? currentTab === "personal-expenses"
      ? "personal"
      : "company"
    : null;

  // Derive scope for company expense row-click navigation
  const expensesScope = currentTab === "team-expenses" ? "team" : "company";

  // selectColumn is stable — only depends on enableRowSelection which never changes at runtime
  const selectColumn = useMemo(
    () =>
      enableRowSelection
        ? {
            id: "select",
            header: ({ table }: HeaderContext<Data, unknown>) => (
              <Checkbox
                checked={
                  table.getIsAllPageRowsSelected() ||
                  (table.getIsSomePageRowsSelected() && "indeterminate")
                }
                onCheckedChange={(value) =>
                  table.toggleAllPageRowsSelected(!!value)
                }
                aria-label="Select all"
              />
            ),
            cell: ({ row }: CellContext<Data, unknown>) => (
              <Checkbox
                checked={row.getIsSelected()}
                onCheckedChange={(value) => row.toggleSelected(!!value)}
                aria-label="Select row"
              />
            ),
            enableSorting: false,
            enableHiding: false,
          }
        : null,
    [enableRowSelection]
  );

  const allColumns = useMemo(
    () => (selectColumn ? [selectColumn, ...columns] : columns),
    [selectColumn, columns]
  );

  const pagination = useMemo<PaginationState>(
    () => ({
      pageIndex: paginationProps
        ? Math.max(0, (paginationProps.currentPage ?? paginationProps.page) - 1)
        : 0,
      pageSize: paginationProps?.pageSize || 20,
    }),
    [paginationProps]
  );

  const table = useReactTable({
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    columns: allColumns,
    data,
    state: {
      sorting,
      pagination,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
    manualPagination,
    manualSorting,
    manualFiltering,
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      setSorting(next);
      onSortingChange?.(next);
    },
    onColumnVisibilityChange: (updater) => {
      const newVisibility =
        typeof updater === "function" ? updater(columnVisibility) : updater;
      setColumnVisibility(newVisibility);
      onColumnVisibilityChange?.(newVisibility);
    },
    onRowSelectionChange: (updater) => {
      const newSelection =
        typeof updater === "function" ? updater(rowSelection) : updater;
      setRowSelection(newSelection);
      onRowSelectionChange?.(newSelection);
    },
    enableRowSelection: enableRowSelection,
    enableColumnFilters: true,
    pageCount: paginationProps
      ? Math.max(
          1,
          paginationProps.totalPages ??
            Math.ceil(paginationProps.total / pagination.pageSize),
        )
      : -1,
    ...tableProps,
  });

  const _rowModel = table.getRowModel();

  // Get selected data for bulk actions
  const selectedData = useMemo(() => {
    return data.filter((row) => selectedDataIds.has(getRowId(row)));
  }, [data, selectedDataIds, getRowId]);

  // Track previous row-selection state to avoid unnecessary Set comparisons
  const prevRowSelectionRef = useRef<RowSelectionState>({});

  // Sync row selection with selectedDataIds (one-way: props → state)
  useEffect(() => {
    if (!enableRowSelection || !setSelectedDataIds) return;

    const newSelection: RowSelectionState = {};
    data.forEach((row, index) => {
      if (selectedDataIds.has(getRowId(row))) {
        newSelection[index] = true;
      }
    });

    // Cheap key-count + per-key check instead of JSON.stringify
    const prevKeys = Object.keys(prevRowSelectionRef.current);
    const newKeys = Object.keys(newSelection);
    const changed =
      prevKeys.length !== newKeys.length ||
      newKeys.some((k) => prevRowSelectionRef.current[k as unknown as number] !== newSelection[k as unknown as number]);

    if (changed) {
      prevRowSelectionRef.current = newSelection;
      setRowSelection(newSelection);
    }
  }, [data, selectedDataIds, getRowId, enableRowSelection, setSelectedDataIds]);

  // Update selectedDataIds when row selection changes (one-way: state → props)
  useEffect(() => {
    if (!enableRowSelection || !setSelectedDataIds) return;

    const newSelectedIds = new Set<string>();
    Object.keys(rowSelection).forEach((index) => {
      if (rowSelection[parseInt(index)]) {
        const row = data[parseInt(index)];
        if (row) newSelectedIds.add(getRowId(row));
      }
    });

    // Only call setter when the Set content actually changed
    if (
      newSelectedIds.size !== selectedDataIds.size ||
      Array.from(newSelectedIds).some((id) => !selectedDataIds.has(id))
    ) {
      setSelectedDataIds(newSelectedIds);
    }
  }, [rowSelection, data, getRowId, enableRowSelection, setSelectedDataIds, selectedDataIds]);

  const handleRowChange = useCallback(
    (e: { value: string[] }) => {
      paginationProps?.setPageSize?.(Number(e.value[0]));
    },
    [paginationProps]
  );

  const handleExport = async () => {
    if (tableHeader?.downloadExportDataFunc) {
      const exportData = await tableHeader.downloadExportDataFunc();
      exportCSV(exportData, "exported-data");
      return;
    }
    exportCSV(data, "exported-data");
  };

  //  pagination helpers here
  const currentPage =
    paginationProps?.currentPage ?? paginationProps?.page ?? 1;
  const pageSize = paginationProps?.pageSize ?? 20;
  const total = paginationProps?.total ?? 0;
  const totalPages = Math.max(
    1,
    paginationProps?.totalPages ?? Math.ceil(total / pageSize),
  );

  const getPageNumbers = (current: number, total: number) => {
    const delta = 2; // how many pages before/after current
    const pages: number[] = [];
    for (
      let i = Math.max(1, current - delta);
      i <= Math.min(total, current + delta);
      i++
    ) {
      pages.push(i);
    }
    return pages;
  };

  const pageNumbers = getPageNumbers(currentPage, totalPages);

  return (
    <div className="flex flex-col w-full h-full border-0 overflow-hidden">
      <TableHeader
        tableHeader={tableHeader}
        handleExport={handleExport}
        selectedCount={selectedDataIds.size}
        selectedData={selectedData}
        enableColumnVisibility={enableColumnVisibility}
        table={table as unknown as TanStackTable<object>}
      />
      <div
        className={
          embedded
            ? "overflow-hidden bg-white flex-1 min-h-0 flex flex-col"
            : "rounded-[16px] overflow-hidden border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex-1 min-h-0 flex flex-col"
        }
      >
        <Table wrapperClassName="flex-1 overflow-auto" className="min-w-full border-collapse">
          <TableHead className="bg-white">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-black/[0.06]">
                {headerGroup.headers.map((header) => {
                  return (
                    <th
                      key={header.id}
                      className={`sticky top-0 z-10 bg-white px-5 py-3.5 text-left text-[11px] font-bold text-[#84908a] uppercase tracking-wider whitespace-nowrap ${
                        header.column.getCanSort()
                          ? 'cursor-pointer select-none group hover:text-[#0b100e] transition-colors'
                          : 'select-none'
                      }`}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {header.id !== "select" &&
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                        {header.column.getCanSort() && header.column.getIsSorted() && (
                            header.column.getIsSorted() === 'asc'
                              ? <ArrowUp className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                              : <ArrowDown className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                        )}
                        {header.column.getCanSort() && !header.column.getIsSorted() && (
                            <ChevronsUpDown className="w-3.5 h-3.5 text-[#84908a]/50 group-hover:text-[#0b100e] transition-colors shrink-0" />
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </TableHead>
          <TableBody className="bg-white divide-y divide-black/[0.04]">
            {!isLoading ? (
              table.getRowModel().rows.length > 0 ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className={`border-0 hover:bg-[#f9faf9] transition-colors text-[13px] ${
                      expensesClickMode || onRowClick ? "cursor-pointer" : ""
                    }`}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      // Ignore clicks on interactive elements
                      if (
                        target.closest(
                          'button, a, input, select, textarea, [role="menu"], [role="checkbox"], [data-prevent-row-click]'
                        )
                      ) {
                        return;
                      }
                      // Generic row click handler
                      if (onRowClick) {
                        onRowClick(row.original);
                        return;
                      }
                      if (!expensesClickMode) return;
                      const original = row.original;
                      const reportId = isRecord(original) ? original.reportId : undefined;
                      const status = isRecord(original) ? original.status : undefined;
                      const id = reportId != null ? String(reportId) : undefined;
                      if (id) {
                      // For personal expenses:
                      // - Draft -> Edit page (/expenses/personal/[id]/edit)
                      // - Pending/Others -> Detail page (/expenses/personal/[id])
                      if (expensesClickMode === "personal") {
                        if (status === "draft") {
                            router.push(`/expenses/personal/${id}/edit`);
                        } else {
                            router.push(`/expenses/personal/${id}`);
                        }
                      } else {
                        // Company expenses -> Detail page (/expenses/company/[id])
                        router.push(`/expenses/company/${id}?scope=${expensesScope}`);
                      }
                      }
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className="px-5 py-3.5 whitespace-nowrap text-left text-[#0b100e] text-[13px]"
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={table.getVisibleFlatColumns().length}
                    className="p-0 border-0"
                  >
                    {emptyState ? (
                      <div className="w-full flex justify-center py-10 px-4">{emptyState}</div>
                    ) : (
                      <EmptyState
                        className="my-10 mx-auto max-w-md border-0"
                        title="No data available"
                        description="There are no records to display matching your criteria."
                      />
                    )}
                  </TableCell>
                </TableRow>
              )
            ) : (
              // Skeleton Loading State
              Array.from({ length: 5 }).map((_, rowIndex) => (
                <TableRow key={`skeleton-row-${rowIndex}`} className="hover:bg-transparent">
                  {table.getVisibleFlatColumns().map((column, colIndex) => (
                    <TableCell key={`skeleton-cell-${rowIndex}-${colIndex}`} className="px-4 py-4 whitespace-nowrap">
                      <Skeleton className="h-4 w-full rounded" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      {paginationProps?.total ? (
        <div className="p-4 sm:p-5 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 text-[13px] text-[#68726d] bg-white">
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap">
              {total > 0 ? (
                <>
                  Showing {(currentPage - 1) * pageSize + 1}-
                  {Math.min(currentPage * pageSize, total)} of {total} entries
                </>
              ) : (
                <>Showing 0 of 0 entries</>
              )}
            </span>
            <div className="w-18">
              <Select
                value={String(paginationProps.pageSize)}
                onValueChange={(value) => {
                  handleRowChange({ value: [value] });
                  paginationProps.setPage(1);
                }}
              >
                <SelectTrigger className="h-8 rounded-[8px] border-black/[0.1] text-[12px] bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="min-w-[4.5rem]">
                  {PAGE_SIZE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value} className="text-[12px]">
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => paginationProps.setPage(Math.max(1, currentPage - 1))}
              className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
            >
              Previous
            </button>

            {pageNumbers[0] > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => paginationProps.setPage(1)}
                  className={`w-8 h-8 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                    1 === currentPage ? "bg-[#00a389] text-white" : "text-[#68726d] hover:bg-[#f5f7f6]"
                  }`}
                >
                  1
                </button>
                {pageNumbers[0] > 2 && (
                  <span className="w-8 h-8 inline-flex items-center justify-center text-[12px] text-[#84908a]">
                    …
                  </span>
                )}
              </>
            )}

            {pageNumbers.map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => paginationProps.setPage(page)}
                className={`w-8 h-8 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                  page === currentPage
                    ? "bg-[#00a389] text-white"
                    : "text-[#68726d] hover:bg-[#f5f7f6]"
                }`}
              >
                {page}
              </button>
            ))}

            {pageNumbers[pageNumbers.length - 1] < totalPages && (
              <>
                {pageNumbers[pageNumbers.length - 1] < totalPages - 1 && (
                  <span className="w-8 h-8 inline-flex items-center justify-center text-[12px] text-[#84908a]">
                    …
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => paginationProps.setPage(totalPages)}
                  className={`w-8 h-8 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                    totalPages === currentPage
                      ? "bg-[#00a389] text-white"
                      : "text-[#68726d] hover:bg-[#f5f7f6]"
                  }`}
                >
                  {totalPages}
                </button>
              </>
            )}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => paginationProps.setPage(Math.min(totalPages, currentPage + 1))}
              className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}

export { DataTable };
