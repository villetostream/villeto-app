"use client";

import withPermissions from "@/components/permissions/permission-protected-routes";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  MoreHorizontal,
  FileText,
  CheckCircle2,
  XCircle,
  Banknote,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
} from "lucide-react";
import { PageLoader } from "@/components/PageLoader/PageLoader";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/custom-pagination";

// ─── Types ─────────────────────────────────────────────────────────────────────

type TabStatus = "all" | "approved" | "rejected" | "pending";
type SortKey = "employee" | "department" | "category" | "amount" | "status" | "date";

interface ReimbursementRow {
  id: string;
  employee: string;
  avatar?: string;
  department?: { departmentName?: string };
  category: string;
  amount: number;
  status: string;
  date: string;
}

const getStatusLabel = (status: string): string => {
  switch (status) {
    case "paid":
      return "Paid Out";
    case "declined":
    case "rejected":
      return "Rejected";
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
};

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

// ─── Page ───────────────────────────────────────────────────────────────────────

function ReimbursementsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabStatus>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);

  // Stats
  const pendingCount = 0;
  const approvedCount = 0;
  const rejectedCount = 0;
  const totalPayout = 0;

  const rows: ReimbursementRow[] = useMemo(() => [], []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (activeTab !== "all" && r.status !== activeTab) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.employee} ${r.department?.departmentName ?? ""} ${r.category} ${r.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortConfig) {
      list = [...list].sort((a, b) => {
        let valA: string | number = "";
        let valB: string | number = "";
        if (sortConfig.key === "employee") {
          valA = a.employee;
          valB = b.employee;
        } else if (sortConfig.key === "department") {
          valA = a.department?.departmentName ?? "";
          valB = b.department?.departmentName ?? "";
        } else if (sortConfig.key === "category") {
          valA = a.category;
          valB = b.category;
        } else if (sortConfig.key === "amount") {
          valA = a.amount;
          valB = b.amount;
        } else if (sortConfig.key === "status") {
          valA = a.status;
          valB = b.status;
        } else if (sortConfig.key === "date") {
          valA = new Date(a.date || 0).getTime();
          valB = new Date(b.date || 0).getTime();
        }
        if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
        if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    return list;
  }, [rows, activeTab, statusFilter, search, sortConfig]);

  const handleSort = (key: SortKey) => {
    setSortConfig((curr) => {
      if (curr?.key === key) {
        return curr.direction === "asc" ? { key, direction: "desc" } : null;
      }
      return { key, direction: "asc" };
    });
  };

  const tabs: { key: TabStatus; label: string; count: number }[] = [
    { key: "all", label: "All", count: rows.length },
    { key: "approved", label: "Approved", count: approvedCount },
    { key: "rejected", label: "Rejected", count: rejectedCount },
    { key: "pending", label: "Pending", count: pendingCount },
  ];

  const paginated = filtered.slice((page - 1) * perPage, page * perPage);

  return (
    <PageLoader>
      <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
        {/* Unified Table Card */}
        <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
            <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
              {tabs.map((t) => {
                const isActive = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(t.key);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                        : "text-[#68726d] hover:text-[#0b100e]"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                        isActive
                          ? "bg-[#e7f6f2] text-[#087f70]"
                          : "bg-black/[0.06] text-[#52605b]"
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#84908a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
                />
              </div>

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
                <DropdownMenuContent align="end" className="w-44 p-1">
                  {(
                    [
                      { value: "all", label: "All Statuses" },
                      { value: "pending", label: "Pending" },
                      { value: "approved", label: "Approved" },
                      { value: "rejected", label: "Rejected" },
                      { value: "paid", label: "Paid Out" },
                    ] as const
                  ).map((opt) => (
                    <DropdownMenuItem
                      key={opt.value}
                      onClick={() => {
                        setStatusFilter(opt.value);
                        setPage(1);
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

          {/* Table */}
          <div className="flex-1 overflow-auto">
            {paginated.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-[#f5f7f6] flex items-center justify-center mb-4">
                  <FileText className="w-7 h-7 text-[#84908a]" />
                </div>
                <h3 className="text-[15px] font-semibold text-[#0b100e]">
                  No reimbursements found
                </h3>
                <p className="text-[13px] text-[#68726d] mt-1 max-w-xs">
                  Try switching tabs or clearing your search criteria.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                    <th className="w-10 py-3.5 px-5 bg-white sticky top-0 z-10">
                      <input type="checkbox" className="rounded border-black/[0.2]" />
                    </th>
                    <SortableHeader
                      title="Requested By"
                      sortKey="employee"
                      currentSort={sortConfig}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      title="Department"
                      sortKey="department"
                      currentSort={sortConfig}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      title="Category"
                      sortKey="category"
                      currentSort={sortConfig}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      title="Amount"
                      sortKey="amount"
                      currentSort={sortConfig}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      title="Status"
                      sortKey="status"
                      currentSort={sortConfig}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      title="Date"
                      sortKey="date"
                      currentSort={sortConfig}
                      onSort={handleSort}
                    />
                    <th className="py-3.5 px-5 bg-white sticky top-0 z-10 whitespace-nowrap">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04]">
                  {paginated.map((r) => {
                    const initials = r.employee
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase()
                      .slice(0, 2);

                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-[#f9faf9] cursor-pointer transition-colors text-[13px]"
                        onClick={() =>
                          router.push(`/expenses/reimbursements/${r.id}`)
                        }
                      >
                        <td
                          className="py-3.5 px-5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            className="rounded border-black/[0.2]"
                          />
                        </td>

                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="w-8 h-8">
                              <AvatarImage src={r.avatar} alt={r.employee} />
                              <AvatarFallback className="text-[11px] font-semibold bg-[#f5f7f6] text-[#5d6b64]">
                                {initials}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-semibold text-[#0b100e]">
                              {r.employee}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-5 font-normal text-[#68726d]">
                          {r.department?.departmentName ?? "—"}
                        </td>

                        <td className="py-3.5 px-5 font-normal text-[#68726d]">
                          {r.category}
                        </td>

                        <td className="py-3.5 px-5 font-semibold text-[#0b100e]">
                          ${r.amount.toFixed(2)}
                        </td>

                        <td className="py-3.5 px-5">
                          <StatusBadge
                            status={r.status}
                            label={getStatusLabel(r.status)}
                            className="border-transparent"
                          />
                        </td>

                        <td className="py-3.5 px-5 font-normal text-[#68726d]">
                          {r.date}
                        </td>

                        <td
                          className="py-3.5 px-5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="h-8 w-8 flex items-center justify-center rounded-[6px] hover:bg-[#f5f7f6] text-[#68726d] transition-colors cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(
                                    `/expenses/reimbursements/${r.id}`,
                                  )
                                }
                              >
                                View Details
                              </DropdownMenuItem>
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

          <Pagination
            total={filtered.length}
            page={page}
            perPage={perPage}
            onPage={setPage}
            onPerPage={setPerPage}
          />
        </div>
      </div>
    </PageLoader>
  );
}

export default withPermissions(ReimbursementsPage, [
  { resource: "expense.report", action: "read_own" },
  { resource: "expense.report", action: "read_department" },
  { resource: "expense.report", action: "read_company" },
]);
