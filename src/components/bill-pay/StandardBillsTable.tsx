"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDebounce } from "use-debounce";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Search,
  ChevronDown,
  X,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useGetBillPayInvoices, type BillPayInvoice } from "@/queries/bill-pay";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { format, parseISO } from "date-fns";

// ── Source definitions ────────────────────────────────────────────────────────
const BILL_SOURCES = [
  { value: "vendor_portal", label: "Vendor Portal" },
  { value: "email",         label: "Email" },
  { value: "manual",        label: "Manual" },
  { value: "api",           label: "API" },
  { value: "ocr",           label: "OCR / Scan" },
  { value: "import",        label: "Import" },
] as const;

type SourceValue = (typeof BILL_SOURCES)[number]["value"];
type SortKey = "id" | "vendor" | "source" | "amount" | "dueDate" | "status";

function getSourceLabel(raw?: string): string {
  if (!raw) return "Manual";
  const found = BILL_SOURCES.find(
    (s) => s.value === raw.toLowerCase() || raw.toLowerCase().includes(s.value),
  );
  return (
    found?.label ??
    raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function formatCurrency(amount: number | string, currency: string = "NGN") {
  const numeric = typeof amount === "number" ? amount : parseFloat(amount) || 0;
  return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(
    numeric,
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  switch (status?.toLowerCase()) {
    case "awaiting_approval":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#fff9e6] text-[#b27b00] whitespace-nowrap">
          Awaiting Approval
        </span>
      );
    case "ready_for_payment":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f0f6ff] text-[#0066cc] whitespace-nowrap">
          Ready for Payment
        </span>
      );
    case "paid":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e7f6f2] text-[#087f70] whitespace-nowrap">
          Paid
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f5f7f6] text-[#68726d] whitespace-nowrap">
          Draft
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f5f7f6] text-[#68726d] capitalize whitespace-nowrap">
          {(status ?? "").replace(/_/g, " ")}
        </span>
      );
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

// ── Source filter dropdown ────────────────────────────────────────────────────
function SourceFilterDropdown({
  value,
  onChange,
}: {
  value: SourceValue | "";
  onChange: (v: SourceValue | "") => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const activeLabel = BILL_SOURCES.find((s) => s.value === value)?.label;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 h-9 px-3 rounded-[8px] border text-[13px] transition-colors shrink-0 bg-white cursor-pointer ${
          value
            ? "border-[#087f70]/40 text-[#087f70] font-medium"
            : "border-black/[0.08] text-[#0b100e] hover:bg-[#f9faf9]"
        }`}
      >
        {value ? (
          <>
            Source: {activeLabel}
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.stopPropagation();
                  onChange("");
                  setOpen(false);
                }
              }}
              className="ml-0.5 hover:text-[#d33d44]"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          </>
        ) : (
          <>
            <span>Source</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#84908a] transition-transform ${
                open ? "rotate-180" : ""
              }`}
            />
          </>
        )}
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1.5 z-30 bg-white border border-black/[0.08] rounded-[10px] shadow-lg min-w-[170px] py-1 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className={`w-full text-left px-3.5 py-2 text-[12px] transition-colors cursor-pointer ${
              !value
                ? "font-semibold text-[#087f70] bg-[#f0faf8]"
                : "text-[#0b100e] hover:bg-[#f9faf9]"
            }`}
          >
            All sources
          </button>
          {BILL_SOURCES.map((src) => (
            <button
              key={src.value}
              type="button"
              onClick={() => {
                onChange(src.value);
                setOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2 text-[12px] transition-colors cursor-pointer ${
                value === src.value
                  ? "font-semibold text-[#087f70] bg-[#f0faf8]"
                  : "text-[#0b100e] hover:bg-[#f9faf9]"
              }`}
            >
              {src.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export function StandardBillsTable({
  tabCounts,
}: {
  tabCounts?: {
    all?: number;
    awaiting?: number;
    for_payment?: number;
    paid?: number;
  };
} = {}) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const isSearchPending = search.trim() !== debouncedSearch;
  const [sourceFilter, setSourceFilter] = useState<SourceValue | "">("");
  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  function resetPage() {
    setCurrentPage(1);
  }

  const legalEntitiesQuery = useTransactionLegalEntities("finance");
  const legalEntitiesData = legalEntitiesQuery.data;
  const legalEntityId = legalEntitiesData?.data?.[0]?.legalEntityId ?? "";

  useEffect(() => {
    setCurrentPage(1);
  }, [legalEntityId]);

  const workflowStageParam =
    activeTab === "all"
      ? undefined
      : activeTab === "awaiting"
        ? "awaiting_approval"
        : activeTab === "for_payment"
          ? "ready_for_payment"
          : activeTab;

  const {
    data: invoicesResponse,
    isLoading: isQueryLoading,
    isError,
    refetch,
    isFetching,
  } = useGetBillPayInvoices(
    {
      legalEntityId,
      page: currentPage,
      limit: pageSize,
      search: debouncedSearch || undefined,
      source: sourceFilter || undefined,
      workflowStage: workflowStageParam,
    },
    {
      enabled: !!legalEntityId && !isSearchPending,
    },
  );
  const isLoading =
    isQueryLoading || isSearchPending || legalEntitiesQuery.isLoading;

  const invoices = useMemo(() => {
    const base: BillPayInvoice[] = invoicesResponse?.data?.data ?? [];
    if (!sortConfig) return base;
    return [...base].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      if (sortConfig.key === "id") {
        valA = a.invoiceNumber || "";
        valB = b.invoiceNumber || "";
      } else if (sortConfig.key === "vendor") {
        valA = (
          a.externalPayee?.name ||
          a.vendor?.displayName ||
          a.vendor?.legalName ||
          ""
        ).toLowerCase();
        valB = (
          b.externalPayee?.name ||
          b.vendor?.displayName ||
          b.vendor?.legalName ||
          ""
        ).toLowerCase();
      } else if (sortConfig.key === "source") {
        valA = getSourceLabel(a.source);
        valB = getSourceLabel(b.source);
      } else if (sortConfig.key === "amount") {
        valA = Number(a.amount || 0);
        valB = Number(b.amount || 0);
      } else if (sortConfig.key === "dueDate") {
        valA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
        valB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
      } else if (sortConfig.key === "status") {
        valA = a.workflowStage || "";
        valB = b.workflowStage || "";
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [invoicesResponse?.data?.data, sortConfig]);

  const handleSort = (key: SortKey) => {
    setSortConfig((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const meta = invoicesResponse?.data?.meta;
  const totalEntries = meta?.totalCount ?? 0;
  const totalPages = Math.max(
    1,
    meta?.totalPages ?? Math.ceil(totalEntries / pageSize),
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (totalEntries > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalEntries, currentPage, totalPages]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
      {/* ── Toolbar ── */}
      <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        {/* Status Sub-filter Tabs */}
        <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
          {[
            { key: "all", label: "All Bills", count: tabCounts?.all },
            { key: "awaiting", label: "Awaiting Approval", count: tabCounts?.awaiting },
            { key: "for_payment", label: "For Payment", count: tabCounts?.for_payment },
            { key: "paid", label: "Paid", count: tabCounts?.paid },
            { key: "draft", label: "Draft", count: undefined },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  resetPage();
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                    : "text-[#68726d] hover:text-[#0b100e]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count != null && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                      isActive
                        ? "bg-[#e7f6f2] text-[#087f70]"
                        : "bg-black/[0.06] text-[#52605b]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search, Source filter, and Refresh */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#84908a] pointer-events-none" />
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
              className="w-full h-9 pl-9 pr-8 rounded-[8px] border border-black/[0.08] text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] bg-white transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  resetPage();
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#84908a] hover:text-[#0b100e]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <SourceFilterDropdown
            value={sourceFilter}
            onChange={(v) => {
              setSourceFilter(v);
              resetPage();
            }}
          />

          <button
            type="button"
            onClick={() => {
              void refetch();
              toast.success("Invoices refreshed");
            }}
            disabled={isLoading || isFetching || !legalEntityId}
            title="Refresh invoices"
            className="flex items-center gap-2 h-9 px-3 rounded-[8px] border border-black/[0.08] text-[13px] font-medium text-[#0b100e] bg-white hover:bg-[#f9faf9] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#087f70] ${
                isLoading || isFetching ? "animate-spin" : ""
              }`}
            />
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
        ) : legalEntitiesQuery.isError ? (
          <div className="py-16 text-center">
            <p className="text-[13px] text-[#d33d44]">
              Could not load your eligible legal entities.
            </p>
            <button
              type="button"
              onClick={() => void legalEntitiesQuery.refetch()}
              className="mt-3 text-[13px] font-semibold text-[#087f70] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : !legalEntityId ? (
          <div className="py-16 text-center">
            <p className="text-[15px] font-semibold text-[#0b100e]">
              No eligible legal entity selected
            </p>
            <p className="mt-1 text-[13px] text-[#68726d]">
              Select an eligible workspace, or ask an administrator to check your
              Bill Pay entity access.
            </p>
          </div>
        ) : isError ? (
          <div className="py-16 text-center">
            <p className="text-[13px] text-[#d33d44]">
              Failed to load invoices.
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-3 text-[13px] font-semibold text-[#087f70] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : invoices.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-[15px] font-semibold text-[#0b100e]">
              No invoices found
            </p>
            <p className="mt-1 text-[13px] text-[#68726d]">
              {sourceFilter || search.trim()
                ? "Try adjusting your filters."
                : "Invoices will appear here once they are created."}
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.06] text-[11px] font-bold tracking-wider text-[#84908a] uppercase">
                <SortableHeader
                  title="ID"
                  sortKey="id"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
                <SortableHeader
                  title="VENDOR NAME"
                  sortKey="vendor"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
                <SortableHeader
                  title="SOURCE"
                  sortKey="source"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
                <SortableHeader
                  title="AMOUNT"
                  sortKey="amount"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
                <SortableHeader
                  title="DUE DATE"
                  sortKey="dueDate"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
                <SortableHeader
                  title="STATUS"
                  sortKey="status"
                  currentSort={sortConfig}
                  onSort={handleSort}
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {invoices.map((inv: BillPayInvoice, idx: number) => {
                const id = inv.vendorInvoiceId;
                const displayId = inv.invoiceNumber || "—";
                const vendorName =
                  inv.externalPayee?.name ||
                  inv.vendor?.displayName ||
                  inv.vendor?.legalName ||
                  "—";
                const nextDue = inv.dueDate
                  ? format(parseISO(inv.dueDate.slice(0, 10)), "dd MMM yyyy")
                  : "—";

                return (
                  <tr
                    key={id || idx}
                    onClick={() => router.push(`/bill-pay/${id}`)}
                    className="hover:bg-[#f9faf9] transition-colors cursor-pointer text-[13px]"
                  >
                    <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                      {displayId}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                      {vendorName}
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                      {getSourceLabel(inv.source)}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                      {formatCurrency(inv.amount, inv.currency)}
                    </td>
                    <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                      {nextDue}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <StatusBadge status={inv.workflowStage} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Pagination footer ── */}
      {!isLoading && totalEntries > 0 && (
        <Pagination
          total={totalEntries}
          page={safeCurrentPage}
          perPage={pageSize}
          totalPages={totalPages}
          onPage={setCurrentPage}
          onPerPage={(size) => {
            setPageSize(size);
            resetPage();
          }}
        />
      )}
    </div>
  );
}
