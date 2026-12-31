"use client";

import { useSummaryPage } from "@/queries/efficiency/use-summary-page";
import { QUERY_KEYS } from "@/shared/lib/query/keys";

import { useMemo, useState, useCallback } from "react";
import {
  Clock,
  Eye,
  FileText,
  MoreHorizontal,
  RefreshCcw,
  Search,
  ShieldCheck,
  Loader2,
  ShoppingCart,
  Pencil,
  Trash2,
  ChevronDown,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PolicySummaryStrip, type PolicySummaryItem } from "@/components/policies/PolicyWorkspace";
import { DataTable } from "@/components/datatable";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ColumnDef } from "@tanstack/react-table";
import { ProcurementPolicyDetailsModal } from "./ProcurementPolicyDetailsModal";
import { SPEND_PROGRAM_GROUPS } from "./constants";
import type { SpendProgramListItem } from "./types";
import {
  useDeleteSpendProgramDraft,
  useApproveSpendProgram,
  useRejectSpendProgram,
  useGetSpendProgramSettings,
  useDeleteSpendProgram,
} from "@/queries/procurement/policies";
import { saveSpendProgramRejection } from "@/lib/policies/rejection-store";
import { isUserCreatorOfSpendProgram } from "@/lib/policies/spend-program-creator-store";
import { useAuthStore } from "@/stores/auth-stores";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { PROCUREMENT_KEYS } from "@/lib/constants/apis";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// ─── Helpers ────────────────────────────────────────────────────────────────

const groupLabel = (group: string) =>
  SPEND_PROGRAM_GROUPS.find((item) => item.value === group)?.shortLabel ?? group;

const formatDate = (iso: string) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "-") : "—";

const capitalizeName = (n: string) => n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : "";

const createdByName = (
  record: SpendProgramListItem,
  details?: any,
  currentUserId?: string,
  currentUserName?: string
) => {
  const cb =
    details?.createdBy ||
    record.createdBy ||
    (details as any)?.creator ||
    (record as any)?.creator ||
    (details as any)?.user ||
    (record as any)?.user;

  if (!cb) {
    if ((details as any)?.createdByName) return (details as any).createdByName;
    if ((record as any).createdByName) return (record as any).createdByName;
    if ((details as any)?.creatorName) return (details as any).creatorName;
    if ((record as any).creatorName) return (record as any).creatorName;
    const progId =
      record.procurementSpendProgramId ||
      (record as any).procurementPolicyId ||
      (record as any).id;
    if (
      isUserCreatorOfSpendProgram({
        id: progId,
        name: record.name,
        userId: currentUserId,
      })
    ) {
      return currentUserName ? `${currentUserName} (You)` : "You";
    }
    return "—";
  }
  if (typeof cb === "string") return cb;
  if (cb.firstName || cb.lastName)
    return `${cb.firstName ?? ""} ${cb.lastName ?? ""}`.trim();
  if (cb.name) return cb.name;
  if (cb.fullName) return cb.fullName;
  if (cb.email) return cb.email;
  return "—";
};

// Status filter tabs under the "Policies" top-level tab
const STATUS_FILTERS = [
  { value: "all",      label: "All" },
  { value: "draft",    label: "Draft" },
  { value: "pending",  label: "Pending" },
  { value: "active",   label: "Active" },
  { value: "rejected", label: "Rejected" },
] as const;
type StatusFilter = typeof STATUS_FILTERS[number]["value"];

// ─── Component ──────────────────────────────────────────────────────────────

export function ProcurementPolicySection({
  canCreate,
  onCreateClick,
  onEdit,
  onSubmitDraft,
}: {
  canCreate: boolean;
  onCreateClick: () => void;
  onEdit?: (p: SpendProgramListItem) => void;
  onSubmitDraft?: (p: SpendProgramListItem) => void;
}) {
  const [search, setSearch] = useState("");
  const [detailPolicy, setDetailPolicy] = useState<{ id: string; isDraft?: boolean; isReviewMode?: boolean; initialData?: any } | null>(null);
  const [viewTab, setViewTab] = useState<"policies" | "archived">("policies");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [groupDropdownOpen, setGroupDropdownOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { query, ...tableProps } = useSummaryPage<SpendProgramListItem>(PROCUREMENT_KEYS.SPEND_PROGRAMS, QUERY_KEYS.procurement.spendPrograms, search, {
    collection: viewTab === "archived" ? "archived" : "current",
    status: statusFilter === "all" || viewTab === "archived" ? undefined : statusFilter === "pending" ? "pending_approval" : statusFilter,
    group: groupFilter === "all" ? undefined : groupFilter,
  }, true);
  const { data, isLoading, isError, refetch, isRefetching } = query;
  const deleteDraftMutation = useDeleteSpendProgramDraft();
  const approveMutation = useApproveSpendProgram();
  const rejectMutation = useRejectSpendProgram();
  const deleteProgramMutation = useDeleteSpendProgram();

  const { data: spendProgramSettingsResponse } = useGetSpendProgramSettings();
  const isSpendProgramEnabled = spendProgramSettingsResponse?.data?.enabled ?? true;

  const programs = useMemo<SpendProgramListItem[]>(() => data?.data ?? [], [data?.data]);

  const summary: PolicySummaryItem[] = [
    { label: "Active", value: isError ? "—" : data?.summary.active ?? 0, detail: "Currently enforced", icon: ShieldCheck, tone: "teal" },
    { label: "Pending", value: isError ? "—" : data?.summary.pending ?? 0, detail: "Waiting for approval", icon: Clock, tone: "amber" },
    { label: "Drafts", value: isError ? "—" : data?.summary.draft ?? 0, detail: "Still being configured", icon: FileText, tone: "slate" },
    { label: "Total", value: isError ? "—" : data?.summary.total ?? 0, detail: "Spend programs", icon: ShoppingCart, tone: "blue" },
  ];
  const filteredPrograms = programs;

  const user = useAuthStore((state) => state.user);
  const { can } = useAuthStore();
  const canUpdate     = can("policy", "update");
  const canDeactivate = can("policy", "deactivate");
  const canApprove    = can("policy", "approve");

  const checkIfReviewable = useCallback((program: SpendProgramListItem) => {
    const isPending = program.status === "pending" || program.status === "pending_approval";
    if (!isPending) return false;

    const progId = program.procurementSpendProgramId || (program as any).procurementPolicyId || (program as any).id;
    const fullProg = program;

    const currentUserId = user?.userId || (user as any)?.id || (user as any)?._id || "";
    const userFullName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim().toLowerCase();
    const userEmail = (user?.email || '').trim().toLowerCase();

    // Check 1: persistent client store
    if (isUserCreatorOfSpendProgram({
      id: progId,
      name: program.name,
      userId: currentUserId,
      userName: userFullName,
      userEmail: userEmail,
    })) {
      return false;
    }

    // Check 2: object & ID matching
    const cb = fullProg.createdBy || (fullProg as any).creator || (fullProg as any).user;
    const creatorId = typeof cb === "object" && cb !== null
      ? ((cb as any).userId ?? (cb as any).id ?? (cb as any)._id ?? "")
      : ((fullProg as any).createdById ?? (fullProg as any).creatorId ?? (fullProg as any).userId ?? "");
    let isCreator = Boolean(currentUserId) && Boolean(creatorId) && creatorId === currentUserId;

    // Check 3: name & email matching
    if (!isCreator && user) {
      let creatorName = "";
      if (typeof cb === 'string') {
        creatorName = cb.trim().toLowerCase();
      } else if (typeof cb === 'object' && cb !== null) {
        creatorName = `${(cb as any).firstName || ''} ${(cb as any).lastName || ''}`.trim().toLowerCase() ||
                      ((cb as any).name || (cb as any).fullName || '').trim().toLowerCase();
      } else if (typeof (fullProg as any).createdByName === 'string') {
        creatorName = (fullProg as any).createdByName.trim().toLowerCase();
      }
      if (userFullName && creatorName && userFullName === creatorName) {
        isCreator = true;
      }

      const creatorEmail = (typeof cb === 'object' && cb !== null ? (cb as any).email : '') ||
                           (fullProg as any).creatorEmail || '';
      if (userEmail && creatorEmail && userEmail === creatorEmail.trim().toLowerCase()) {
        isCreator = true;
      }
    }

    if (isCreator) return false;

    const currentUserRoleId = 
      user?.companyRole?.roleId || 
      (user as any)?.companyRole?.id || 
      (user as any)?.villetoRole?.roleId || 
      (user as any)?.villetoRole?.id || 
      (user as any)?.role?.roleId || 
      (user as any)?.role?.id || 
      "";
    const approvalSetting = spendProgramSettingsResponse?.data;
    
    if (approvalSetting?.allRolesCanApprove) return true;
    if (approvalSetting?.approverRoleIds?.length) return approvalSetting.approverRoleIds.includes(currentUserRoleId);
    return canApprove;
  }, [user, spendProgramSettingsResponse?.data, canApprove]);

  const handleRowClick = useCallback((row: SpendProgramListItem) => {
    const progId = row.procurementSpendProgramId || (row as any).procurementPolicyId || (row as any).id;
    const fullRow = row;
    setDetailPolicy({
      id: progId,
      isDraft: row.status === "draft",
      isReviewMode: checkIfReviewable(fullRow),
      initialData: fullRow,
    });
  }, [checkIfReviewable]);

  const handleOpenSpendReview = useCallback((program: SpendProgramListItem) => {
    handleRowClick(program);
  }, [handleRowClick]);

  const columns = useMemo<ColumnDef<SpendProgramListItem>[]>(
    () => [
      {
        accessorKey: "name",
        sortingFn: (rowA, rowB, columnId) => {
          const a = String(rowA.getValue(columnId) || "").toLowerCase();
          const b = String(rowB.getValue(columnId) || "").toLowerCase();
          return a.localeCompare(b);
        },
        header: "Policy Name",
        cell: ({ row }) => (
          <div>
            <p className="text-[13px] font-semibold text-[#0b100e]">{capitalizeName(row.original.name)}</p>
            {row.original.description && (
              <p className="text-[12px] text-[#84908a] truncate max-w-[220px] mt-0.5">{row.original.description}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "groups",
        enableSorting: false,
        header: "Stage",
        cell: ({ row }) => {
          const GROUP_SORT_ORDER = ["pr_submission", "pr_to_po", "po_submission"];
          const raw: string[] = row.original.groups ?? [];
          const grps = [...raw].sort(
            (a, b) => GROUP_SORT_ORDER.indexOf(a) - GROUP_SORT_ORDER.indexOf(b)
          );
          if (!grps.length) return <span className="text-[13px] text-[#68726d]">—</span>;
          return (
            <div className="flex flex-wrap gap-1">
              {grps.map(g => (
                <span key={g} className="text-[11px] bg-[#e7f6f2] text-[#087f70] px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap">
                  {groupLabel(g)}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "categories",
        enableSorting: false,
        header: "Categories",
        cell: ({ row }) => {
          const cats = row.original.categories ?? [];
          if (!cats.length) return <span className="text-[13px] text-[#68726d]">—</span>;
          const visible = cats.slice(0, 1);
          const rest = cats.slice(1);
          return (
            <div className="flex items-center gap-1.5 flex-wrap">
              {visible.map(c => (
                <span
                  key={c.categoryId}
                  className="text-[11px] bg-[#f5f7f6] text-[#68726d] px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap max-w-[140px] truncate"
                  title={c.name}
                >
                  {c.name}
                </span>
              ))}
              {rest.length > 0 && (
                <TooltipProvider delayDuration={100}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="text-[11px] bg-[#e7f6f2] text-[#087f70] px-2.5 py-0.5 rounded-full font-semibold cursor-default whitespace-nowrap">
                        +{rest.length} more
                      </span>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="bg-[#1a2e28] text-white border-0 text-[12px] max-w-[240px] px-3 py-2.5 rounded-xl shadow-xl"
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {rest.map(c => (
                          <span key={c.categoryId} className="bg-white/10 px-2 py-0.5 rounded-full text-[11px] font-medium">
                            {c.name}
                          </span>
                        ))}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "versionNumber",
        header: "Version",
        cell: ({ row }) => (
          <span className="text-[13px] font-normal text-[#68726d]">
            {row.original.versionNumber ? `v${row.original.versionNumber}` : "v1"}
          </span>
        ),
      },
      {
        id: "createdBy",
        enableSorting: false,
        header: "Created By",
        cell: ({ row }) => {
          const details = undefined;
          const currentUserId = user?.userId || (user as any)?.id || "";
          const currentUserName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
          return (
            <span className="text-[13px] font-normal text-[#68726d]">
              {createdByName(row.original, details, currentUserId, currentUserName)}
            </span>
          );
        },
      },
      {
        accessorKey: "createdAt",
        sortingFn: (rowA, rowB, columnId) => {
          const a = new Date(rowA.getValue(columnId) as string).getTime();
          const b = new Date(rowB.getValue(columnId) as string).getTime();
          return a - b;
        },
        header: "Date",
        cell: ({ row }) => (
          <span className="text-[13px] font-normal text-[#68726d] tabular-nums">
            {formatDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} className="border-transparent" />,
      },
      {
        id: "actions",
        header: () => <div className="text-right w-full">Action</div>,
        cell: ({ row }) => {
          const program = row.original;
          const isPending = program.status === "pending" || program.status === "pending_approval";
          const showReview = checkIfReviewable(program);

          return (
            <div className="flex items-center justify-end gap-2">
              {showReview ? (
                <button
                  onClick={(e) => { e.stopPropagation(); handleOpenSpendReview(program); }}
                  className="h-8 px-4 rounded-lg bg-[#087f70] text-white text-[12px] font-semibold hover:bg-[#076b5e] transition-colors whitespace-nowrap"
                >
                  Review
                </button>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-[#f9faf9]/60 transition-colors cursor-pointer">
                      <MoreHorizontal className="w-5 h-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[210px] bg-white rounded-[20px] border border-black/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.08)] py-1.5 overflow-hidden">
                    <DropdownMenuItem
                      onClick={() => setDetailPolicy({ id: program.procurementSpendProgramId || (program as any).procurementPolicyId || (program as any).id, isDraft: program.status === "draft", initialData: program })}
                      className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-[#0b100e] hover:bg-[#f9faf9]/40 transition-colors border-b border-black/[0.06]/50 cursor-pointer"
                    >
                      <Eye className="w-[17px] h-[17px] text-[#68726d] shrink-0" strokeWidth={1.5} />
                      View Details
                    </DropdownMenuItem>
                    {canUpdate && onEdit && !isPending && program.status !== "archived" && program.status !== "inactive" && (
                      <DropdownMenuItem
                        onClick={() => onEdit(program)}
                        className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-[#0b100e] hover:bg-[#f9faf9]/40 transition-colors border-b border-black/[0.06]/50 cursor-pointer"
                      >
                        <Pencil className="w-[17px] h-[17px] text-[#68726d] shrink-0" strokeWidth={1.5} />
                        Edit
                      </DropdownMenuItem>
                    )}
                    {canUpdate && program.status === "draft" && (
                      <DropdownMenuItem
                        onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(program.procurementSpendProgramId || (program as any).procurementPolicyId || (program as any).id); }}
                        className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-[17px] h-[17px] text-red-500 shrink-0" strokeWidth={1.5} />
                        Delete Draft
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        },
      },
    ],
    [canUpdate, canDeactivate, canApprove, handleOpenSpendReview, setDetailPolicy, onEdit, deleteDraftMutation, checkIfReviewable, user]
  );

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {/* Top Scope Switcher (Policies | Archived) */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
          <button
            type="button"
            onClick={() => { setViewTab("policies"); setStatusFilter("all"); }}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
              viewTab === "policies"
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Policies
          </button>
          <button
            type="button"
            onClick={() => { setViewTab("archived"); setStatusFilter("all"); }}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
              viewTab === "archived"
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Archived
          </button>
        </div>
      </div>

      {/* Main unified table card */}
      <div className="bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden flex flex-col flex-1 min-h-0">

        {/* Header bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between p-4 sm:p-5 shrink-0 gap-4 border-b border-black/[0.06]">
          {/* Left: status filter pill bar */}
          {viewTab === "policies" ? (
            <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
              {STATUS_FILTERS.map(f => {
                const isActive = statusFilter === f.value;
                const count =
                  f.value === "all"
                    ? data?.summary.total
                    : f.value === "draft"
                      ? data?.summary.draft
                      : f.value === "pending"
                        ? data?.summary.pending
                        : f.value === "active"
                          ? data?.summary.active
                          : undefined;
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setStatusFilter(f.value)}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-[13px] rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "bg-white text-[#0b100e] font-semibold shadow-xs"
                        : "text-[#68726d] font-medium hover:text-[#0b100e]"
                    }`}
                  >
                    <span>{f.label}</span>
                    {!isLoading && count != null && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                          isActive
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-black/[0.06] text-[#52605b]"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div />
          )}

          {/* Right: group filter + search + refresh */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            {/* Group filter dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setGroupDropdownOpen(o => !o)}
                className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] font-medium flex items-center gap-2 hover:bg-[#f9faf9] transition-colors whitespace-nowrap cursor-pointer"
              >
                {groupFilter === "all" ? "All Groups" : groupLabel(groupFilter)}
                <ChevronDown className="w-3.5 h-3.5 text-[#84908a]" />
              </button>
              {groupDropdownOpen && (
                <div className="absolute top-full mt-1 right-0 z-20 bg-white border border-black/[0.08] rounded-[10px] shadow-lg py-1 min-w-[170px]">
                  <button
                    type="button"
                    onClick={() => { setGroupFilter("all"); setGroupDropdownOpen(false); }}
                    className={`w-full text-left px-3.5 py-2 text-[12px] hover:bg-[#f9faf9] cursor-pointer ${groupFilter === "all" ? "font-semibold text-[#087f70] bg-[#f0faf8]" : "text-[#0b100e]"}`}
                  >
                    All Groups
                  </button>
                  {SPEND_PROGRAM_GROUPS.map(g => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => { setGroupFilter(g.value); setGroupDropdownOpen(false); }}
                      className={`w-full text-left px-3.5 py-2 text-[12px] hover:bg-[#f9faf9] cursor-pointer ${groupFilter === g.value ? "font-semibold text-[#087f70] bg-[#f0faf8]" : "text-[#0b100e]"}`}
                    >
                      {g.shortLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative flex-1 sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#84908a] pointer-events-none" />
              <input
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-black/[0.08] bg-white pl-9 pr-3 text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
              />
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isRefetching}
              className="flex items-center gap-2 h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer shrink-0"
            >
              {isRefetching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#087f70]" />
              ) : (
                <RefreshCcw className="w-3.5 h-3.5 text-[#087f70]" />
              )}
              <span>{isRefetching ? "Refreshing..." : "Refresh"}</span>
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-[#68726d]" />
          </div>
        ) : isError ? (<p role="alert" className="p-6">Could not load procurement policies. Use Refresh to retry.</p>) : data?.summary.total === 0 && viewTab === "policies" ? (
          <div className="flex-1 flex justify-center items-center py-16 px-6 overflow-y-auto">
            <div className="flex flex-col items-center text-center max-w-sm">
              <div className="flex size-12 rounded-[14px] bg-[#e8f8f5] items-center justify-center mb-5">
                <FileText className="w-5 h-5 text-[#087f70]" strokeWidth={1.5} />
              </div>
              <h2 className="text-[15px] font-semibold text-[#0b100e] mb-2">No procurement policies yet</h2>
              <p className="text-[13px] text-[#77837e] leading-5 mb-6">
                Create your first procurement policy to define how your organisation handles purchasing requests, vendor assignments, and purchase orders.
              </p>
              {canCreate && (
                !isSpendProgramEnabled ? (
                  <TooltipProvider delayDuration={100}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="cursor-not-allowed">
                          <button disabled className="h-10 px-4 rounded-[9px] bg-[#087f70]/50 text-white cursor-not-allowed text-[13px] font-semibold flex items-center gap-2">
                            <FileText className="w-4 h-4" strokeWidth={2} />
                            Create First Policy
                          </button>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent className="bg-slate-800 text-white border-0 text-[12px] px-3 py-1.5 rounded-md shadow-lg" sideOffset={8}>
                        Spend Programs are currently disabled in Governance.
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  <button onClick={onCreateClick} className="h-10 px-4 rounded-[9px] bg-[#087f70] text-white hover:bg-[#076b5e] transition-colors text-[13px] font-semibold flex items-center gap-2">
                    <FileText className="w-4 h-4" strokeWidth={2} />
                    Create First Policy
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden flex flex-col">
            <DataTable
              embedded
              manualPagination={true}
              data={filteredPrograms}
              columns={columns}
              initialSorting={tableProps.sorting}
              onSortingChange={tableProps.setSorting}
              manualSorting
              manualFiltering
              height="auto"
              emptyState={
                <div className="w-full flex justify-center flex-col items-center pb-10">
                  <EmptyState
                    icon={<Search className="w-6 h-6" />}
                    title="No policies found"
                    description="Try adjusting your search or filter."
                  />
                </div>
              }
              onRowClick={handleRowClick}
              paginationProps={tableProps.paginationProps}
            />
          </div>
        )}
      </div>

      <ProcurementPolicyDetailsModal
        policyId={detailPolicy?.id ?? null}
        isDraft={detailPolicy?.isDraft}
        isReviewMode={detailPolicy?.isReviewMode}
        initialData={detailPolicy?.initialData}
        onEdit={(p: any) => {
          if (onEdit) onEdit(p);
          setDetailPolicy(null);
        }}
        onSubmitDraft={(p: any) => {
          if (onSubmitDraft) onSubmitDraft(p);
          setDetailPolicy(null);
        }}
        onArchive={async (p: any) => {
          try {
            await deleteProgramMutation.mutateAsync(p.procurementSpendProgramId || p.procurementPolicyId || p.id);
            toast.success("Spend program archived successfully.");
          } catch (err) {
            toast.error("Failed to archive spend program.");
          }
          setDetailPolicy(null);
        }}
        onDeleteDraft={async (draftId) => {
          await deleteDraftMutation.mutateAsync(draftId);
          setDetailPolicy(null);
        }}
        onApprove={async (p: any) => {
          await approveMutation.mutateAsync(p.procurementSpendProgramId || p.procurementPolicyId || p.id);
          toast.success("Spend program approved successfully.");
          setDetailPolicy(null);
        }}
        onReject={async (p: any, reason?: string) => {
          const id = p.procurementSpendProgramId || p.procurementPolicyId || p.id;
          await rejectMutation.mutateAsync({ id, reason });
          if (user) {
            saveSpendProgramRejection({
              id,
              reason: reason || "",
              rejectedBy: {
                userId: user.userId,
                firstName: user.firstName,
                lastName: user.lastName,
                roleName: (user as any).roleName,
                jobTitle: (user as any).jobTitle,
              },
              rejectedAt: new Date().toISOString(),
            });
          }
          toast.success("Spend program rejected.");
          setDetailPolicy(null);
        }}
        onClose={() => setDetailPolicy(null)}
      />

      {/* Delete Draft Confirmation */}
      <AlertDialog open={!!confirmDeleteId} onOpenChange={(open) => !open && setConfirmDeleteId(null)}>
        <AlertDialogContent className="max-w-[420px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Draft?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the draft spend program. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmDeleteId(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!confirmDeleteId) return;
                try {
                  await deleteDraftMutation.mutateAsync(confirmDeleteId);
                  toast.success("Draft deleted successfully.");
                } catch {
                  toast.error("Failed to delete draft. Please try again.");
                } finally {
                  setConfirmDeleteId(null);
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleteDraftMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin mr-1" /> Deleting…</>
              ) : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
