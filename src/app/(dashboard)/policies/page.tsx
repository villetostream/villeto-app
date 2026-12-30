"use client";
import { useSummaryPage } from "@/queries/efficiency/use-summary-page";
import { workspaceQueryKey } from "@/features/entity-workspace/store";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  PlusCircle,
  ShieldCheck,
  MoreHorizontal,
  Pencil,
  Shield,
  Trash2,
  Search,
  RefreshCcw,
  Eye,
  Archive,
  X,
  UserCircle,
  FileText,
  Clock,
  Tag,
  Loader2,
  XCircle,
} from "lucide-react";
import { RejectPolicyReasonModal } from "@/components/policies/RejectPolicyReasonModal";
import { useApprovePolicy } from "@/queries/companies/approve-policy";
import { useRejectPolicy } from "@/queries/companies/reject-policy";
import {
  getPolicyRejection,
  savePolicyRejection,
} from "@/lib/policies/rejection-store";
import PolicyCreationModal, {
  type CreatedPolicyData,
} from "@/components/policies/PolicyCreationModal";
import SimpleAddExpenseCategoryDialog from "@/components/policies/SimpleAddExpenseCategoryDialog";
import { ProcurementPolicySection } from "@/components/policies/procurement/ProcurementPolicySection";
import { ProcurementPolicyWizard } from "@/components/policies/procurement/ProcurementPolicyWizard";
import {
  PolicySummaryStrip,
  PolicyWorkspaceHeader,
  type PolicySummaryItem,
} from "@/components/policies/PolicyWorkspace";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { DataTable } from "@/components/datatable";
import { ColumnDef } from "@tanstack/react-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
import { Button } from "@/components/ui/button";
import { useHeaderActionStore } from "@/stores/useHeaderActionStore";
import {
  useGetExpenseCategoriesApi,
} from "@/queries/companies/get-expense-categories";
import { useDeleteCategoryApi } from "@/queries/companies/delete-category";
import { usePolicyListPage } from "@/queries/companies/use-policy-list-page";
import { useGetPolicyDetailsApi } from "@/queries/companies/get-policy-details";
import {
  useDeleteExpensePolicyDraft,
  useGetExpensePolicyDraft,
} from "@/queries/companies/expense-policy-drafts";
import { useGetAllDepartmentsApi } from "@/queries/departments/get-all-departments";
import { useGetEligibleRoles } from "@/queries/policies/governance";
import { useGetSpendProgramSettings } from "@/queries/procurement/policies";
import { useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";
import { toast } from "sonner";
import { EmptyState } from "@/components/ui/empty-state";
import { notifySetupGuide } from "@/lib/setupGuideEvents";
import { useAuthStore } from "@/stores/auth-stores";
import {
  asArray,
  asRecord,
  getApiErrorMessage,
  getOptionalString,
  getString,
  isRecord,
  pickString,
} from "@/lib/types/api-error";
import { StatusBadge } from "@/components/ui/status-badge";

/* ─── Types ─────────────────────────────────────────────────────────────────── */

type PolicyStatus =
  | "active"
  | "pending"
  | "draft"
  | "inactive"
  | "pending_approval";

interface Policy {
  id: string;
  policyId?: string;
  name: string;
  version: number;
  category: string;
  appliedTo: string;
  createdBy: string;
  createdById?: string;
  date: string;
  status: PolicyStatus;
  approvers: string[];
  approversRaw: unknown[];
  approverIds?: string[];
  dailyLimit: string;
  receiptRequired: boolean;
  archivedOn?: string;
  approvalSetting?: any;
  approvedBy?: unknown;
  approvedAt?: string | null;
  rejectedBy?: unknown;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  reason?: string | null;
  autoApproved?: boolean;
  rules?: any[];
}

type ExpenseCategory = {
  id: string;
  category: string;
  description: string;
  createdBy: string;
  date: string;
  isPolicyAttached: boolean;
  policyCount: number;
  policies: Array<{ policyId: string; name: string; status: string }>;
};

type ExpenseCategoryDetails = {
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  categoryId: string;
  name: string;
  description: string | null;
  isPolicyAttached: boolean;
  policyCount: number;
  policies: unknown[];
  createdBy: string | null;
};

// Live data logic below

// Live data logic below

function _todayStr() {
  const d = new Date();
  return [
    String(d.getDate()).padStart(2, "0"),
    String(d.getMonth() + 1).padStart(2, "0"),
    d.getFullYear(),
  ].join("-");
}

/* ─── Helpers ───────────────────────────────────────────────────────────────── */

function formatUser(userObj: unknown, fallbackStr?: string) {
  if (!userObj) return fallbackStr || "—";
  if (typeof userObj === "string") return userObj || fallbackStr || "—";
  const user = asRecord(userObj);
  const fullName =
    `${pickString(user, "firstName")} ${pickString(user, "lastName")}`.trim();
  return fullName || pickString(user, "email") || fallbackStr || "Unknown User";
}

/* ─── Expense Category Action Menu ───────────────────────────────────────────── */

function ActionMenu({
  onView,
  onCreatePolicy,
  onEdit,
  onDelete,
  onArchive,
  onDeleteDraft,
}: {
  onView?: () => void;
  onCreatePolicy?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onArchive?: () => void;
  onDeleteDraft?: () => void;
}) {
  const canDelete = useAuthStore((s) => s.can)("expense.category", "manage");
  const canCreatePolicy = useAuthStore((s) => s.can)("policy", "create");
  const canArchivePolicy = useAuthStore((s) => s.can)("policy", "deactivate");

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 hover:bg-[#f9faf9]/60 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-[210px] bg-white rounded-[20px] border border-black/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.08)] py-1.5 overflow-hidden"
        >
          {onView && (
            <DropdownMenuItem
              onClick={onView}
              className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-foreground hover:bg-[#f9faf9]/40 transition-colors border-b border-black/[0.06]/50 cursor-pointer"
            >
              <Eye
                className="w-[17px] h-[17px] text-[#68726d] shrink-0"
                strokeWidth={1.5}
              />{" "}
              View Details
            </DropdownMenuItem>
          )}
          {onCreatePolicy && canCreatePolicy && (
            <DropdownMenuItem
              onClick={onCreatePolicy}
              className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-foreground hover:bg-[#f9faf9]/40 transition-colors border-b border-black/[0.06]/50 cursor-pointer"
            >
              <Shield
                className="w-[17px] h-[17px] text-[#68726d] shrink-0"
                strokeWidth={1.5}
              />{" "}
              Create policy
            </DropdownMenuItem>
          )}
          {onEdit && (
            <DropdownMenuItem
              onClick={onEdit}
              className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-foreground hover:bg-[#f9faf9]/40 transition-colors border-b border-black/[0.06]/50 cursor-pointer"
            >
              <Pencil
                className="w-[17px] h-[17px] text-[#68726d] shrink-0"
                strokeWidth={1.5}
              />{" "}
              Edit
            </DropdownMenuItem>
          )}
          {onArchive && canArchivePolicy && (
            <DropdownMenuItem
              onClick={onArchive}
              className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-foreground hover:bg-[#f9faf9]/40 transition-colors border-b border-black/[0.06]/50 cursor-pointer"
            >
              <Archive
                className="w-[17px] h-[17px] text-[#68726d] shrink-0"
                strokeWidth={1.5}
              />{" "}
              Archive Policy
            </DropdownMenuItem>
          )}
          {onDeleteDraft && (
            <DropdownMenuItem
              onClick={onDeleteDraft}
              className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-destructive"
            >
              <Trash2
                className="w-[17px] h-[17px] text-destructive shrink-0"
                strokeWidth={1.5}
              />{" "}
              Delete Draft
            </DropdownMenuItem>
          )}
          {onDelete && canDelete && (
            <DropdownMenuItem
              onClick={onDelete}
              className="flex items-center gap-4 px-5 py-3.5 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-destructive"
            >
              <Trash2
                className="w-[17px] h-[17px] text-destructive shrink-0"
                strokeWidth={1.5}
              />{" "}
              Delete Category
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ExpenseCategoryDetailsModal({
  category,
  isLoading,
  onClose,
}: {
  category: ExpenseCategoryDetails | null;
  isLoading: boolean;
  onClose: () => void;
}) {
  const [showAllPolicies, setShowAllPolicies] = useState(false);

  if (!category && !isLoading) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-[500px] flex flex-col"
        style={{ maxHeight: "92vh" }}
      >
        {/* Header */}
        <div className="px-6 pt-6 shrink-0 flex justify-between items-start">
          <div>
            <h2 className="text-lg font-bold text-[#0b100e] leading-tight">
              Category Details
            </h2>
            <p className="text-xs text-[#68726d] mt-1">
              Review the details and configuration of this category.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#f9faf9]/40 hover:bg-[#f9faf9]/70 flex items-center justify-center transition-colors shrink-0 mt-0.5"
          >
            <X className="w-4 h-4 text-[#68726d]" />
          </button>
        </div>

        {/* Content */}
        <div className="px-6 py-6 overflow-y-auto min-h-[200px] flex flex-col gap-6">
          {isLoading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="h-3 w-20 animate-pulse bg-[#f0f2f1] rounded" />
                  <div className="h-5 w-32 animate-pulse bg-[#f0f2f1] rounded" />
                </div>
                <div className="space-y-2 items-end flex flex-col">
                  <div className="h-3 w-24 animate-pulse bg-[#f0f2f1] rounded" />
                  <div className="h-6 w-28 animate-pulse bg-[#f0f2f1] rounded-full" />
                </div>
              </div>
              <div className="h-px bg-black/[0.04]" />
              <div className="space-y-2">
                <div className="h-3 w-20 animate-pulse bg-[#f0f2f1] rounded" />
                <div className="h-4 w-full animate-pulse bg-[#f0f2f1] rounded" />
              </div>
            </div>
          ) : category ? (
            <>
              <div className="grid grid-cols-[1fr_auto] gap-6">
                <div>
                  <p className="text-[11px] font-bold text-[#68726d] uppercase tracking-wider mb-1.5">
                    Category Name
                  </p>
                  <p className="text-[14px] font-semibold text-[#0b100e]">
                    {category.name}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold text-[#68726d] uppercase tracking-wider mb-1.5">
                    Policy Status
                  </p>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      category.isPolicyAttached
                        ? "bg-[#eaf5ef] text-[#087f70]"
                        : "bg-[#f4f7f5] text-[#68726d]"
                    }`}
                  >
                    {category.isPolicyAttached
                      ? "Policy Attached"
                      : "No Policy"}
                  </span>
                </div>
              </div>

              <div className="h-px bg-black/[0.04]" />

              <div>
                <p className="text-[11px] font-bold text-[#68726d] uppercase tracking-wider mb-1.5">
                  Description
                </p>
                <p className="text-[13px] text-[#53615c] leading-relaxed">
                  {category.description ?? (
                    <span className="italic text-[#a3aaa6]">
                      No description provided
                    </span>
                  )}
                </p>
              </div>

              {category.policies && category.policies.length > 0 && (
                <>
                  <div className="h-px bg-black/[0.04]" />
                  <div>
                    <div className="flex justify-between items-center mb-3">
                      <p className="text-[11px] font-bold text-[#68726d] uppercase tracking-wider">
                        Attached Policies ({category.policies.length})
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {category.policies
                        .slice(0, showAllPolicies ? undefined : 5)
                        .map((pol, i: number) => {
                          const policy = asRecord(pol);
                          const name =
                            pickString(policy, "name") || `Policy ${i + 1}`;
                          return (
                            <TooltipProvider key={i} delayDuration={300}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div className="flex items-center gap-2.5 px-3 py-2.5 bg-white border border-black/[0.06] shadow-sm rounded-xl">
                                    <div className="w-6 h-6 rounded-full bg-[#087f70]/10 flex items-center justify-center shrink-0">
                                      <Shield className="w-3.5 h-3.5 text-[#087f70]" />
                                    </div>
                                    <p className="text-[13px] font-semibold text-[#0b100e] truncate flex-1 text-left">
                                      {name}
                                    </p>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[#eaf5ef] text-[#087f70] shrink-0 uppercase tracking-widest">
                                      Active
                                    </span>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent
                                  side="top"
                                  className="max-w-[300px] break-words"
                                >
                                  <p>{name}</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          );
                        })}

                      {category.policies.length > 5 && (
                        <button
                          type="button"
                          onClick={() => setShowAllPolicies(!showAllPolicies)}
                          className="mt-1 text-[12px] font-semibold text-[#087f70] hover:text-[#066357] transition-colors text-left inline-flex w-max"
                        >
                          {showAllPolicies
                            ? "Show less"
                            : `Show all ${category.policies.length} policies`}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}

              <div className="h-px bg-black/[0.04]" />

              <div className="grid grid-cols-2 gap-6 bg-[#f9faf9] rounded-2xl p-4 border border-black/[0.03]">
                <div>
                  <p className="text-[10px] font-bold text-[#84908a] uppercase tracking-wider mb-1">
                    Created By
                  </p>
                  <p className="text-[12px] font-semibold text-[#0b100e]">
                    {formatUser(category.createdBy)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-[#84908a] uppercase tracking-wider mb-1">
                    Created On
                  </p>
                  <p className="text-[12px] font-semibold text-[#0b100e]">
                    {category.createdAt
                      ? new Date(category.createdAt).toLocaleDateString(
                          "en-US",
                          { year: "numeric", month: "long", day: "numeric" },
                        )
                      : "—"}
                  </p>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ─── Policy Details Modal ───────────────────────────────────────────────────── */

function PolicyDetailsModal({
  policy,
  onClose,
  onEdit,
  onArchive,
  onDeleteDraft,
  onSubmitDraft,
  reviewMode = false,
  canReview = false,
}: {
  policy: Policy | null;
  onClose: () => void;
  onEdit: (p: Policy) => void;
  onArchive: (p: Policy) => void;
  onDeleteDraft: (draftId: string) => void;
  onSubmitDraft?: (p: Policy) => void;
  /** Same details UI, with Approve / Reject actions in the footer. */
  reviewMode?: boolean;
  canReview?: boolean;
}) {
  const canDeactivate = useAuthStore((s) => s.can)("policy", "deactivate");
  const canUpdate = useAuthStore((s) => s.can)("policy", "update");
  const currentUser = useAuthStore((s) => s.user);
  const approveMutation = useApprovePolicy();
  const rejectMutation = useRejectPolicy();
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const isReviewPending = approveMutation.isPending || rejectMutation.isPending;
  const isDraft = policy?.status === "draft";
  const targetPolicyId = policy?.id || (policy as any)?.policyId || null;
  const { data: activeDetailData, isLoading: isActiveLoading } =
    useGetPolicyDetailsApi(isDraft ? null : targetPolicyId);
  const { data: draftDetailData, isLoading: isDraftLoading } =
    useGetExpensePolicyDraft(isDraft ? targetPolicyId : null);

  const detailData = isDraft ? draftDetailData : activeDetailData;
  const isLoading = isDraft ? isDraftLoading : isActiveLoading;
  const fullPolicy = detailData?.data;
  const needsDepartmentLookup = Boolean(
    policy &&
      fullPolicy &&
      getString(asRecord(fullPolicy).scopeType) !== "all" &&
      getString(asRecord(fullPolicy).scopeType) !== "all_employees" &&
      fullPolicy.scope?.type !== "all" &&
      fullPolicy.scope?.type !== "all_employees" &&
      !(fullPolicy as any)?.isApplicableToAllRoles,
  );

  const departmentsApi = useGetAllDepartmentsApi({
    enabled: needsDepartmentLookup,
  });

  if (!policy) return null;

  const capitalizeName = (n: string) =>
    n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : "";

  const formatUserRole = (userObj: unknown) => {
    if (!userObj || typeof userObj === "string") return "";
    const user = asRecord(userObj);
    const villetoRole = asRecord(user.villetoRole);
    const role = asRecord(user.role);
    const roleName =
      pickString(villetoRole, "name") ||
      pickString(role, "name") ||
      pickString(user, "jobTitle", "position");
    return roleName
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c: string) => c.toUpperCase());
  };

  const mapTimeframe = (tf?: string) => {
    if (!tf) return "transaction";
    const str = tf.toLowerCase();
    if (str === "daily" || str === "day") return "day";
    if (str === "weekly" || str === "week") return "week";
    if (str === "monthly" || str === "month") return "month";
    if (str === "yearly" || str === "year") return "year";
    return str;
  };

  const renderScopeDetails = () => {
    const sType =
      getString(asRecord(fullPolicy).scopeType) || fullPolicy?.scope?.type;
    if (
      sType === "all" ||
      sType === "all_employees" ||
      (fullPolicy as any)?.isApplicableToAllRoles
    ) {
      return <span className="capitalize">All Employees</span>;
    }

    if (!fullPolicy)
      return <span className="capitalize">{policy.appliedTo}</span>;

    // Use arrays from the response
    const fp = fullPolicy as any;
    const depts = (fp.applicableDepartments || []).map(
      (d: any) => d.departmentName || d.name,
    );
    const jobGrades = (fp.applicableJobGrades || []).map(
      (j: any) => j.name || j.code,
    );
    const mgmtLevels = (fp.applicableManagementLevels || []).map(
      (m: any) => m.name || m.code,
    );

    if (
      depts.length === 0 &&
      jobGrades.length === 0 &&
      mgmtLevels.length === 0
    ) {
      return <span className="capitalize">Specific Employees</span>;
    }

    return (
      <div
        className="flex flex-col gap-1.5 max-h-32 overflow-y-auto pr-1"
        style={{ scrollbarWidth: "thin" }}
      >
        {depts.length > 0 && (
          <p className="text-[13px] leading-snug">
            <span className="text-[#84908a] font-normal mr-1">Department:</span>
            {depts.join(", ")}
          </p>
        )}
        {mgmtLevels.length > 0 && (
          <p className="text-[13px] leading-snug">
            <span className="text-[#84908a] font-normal mr-1">
              Management Level:
            </span>
            {mgmtLevels.join(", ")}
          </p>
        )}
        {jobGrades.length > 0 && (
          <p className="text-[13px] leading-snug">
            <span className="text-[#84908a] font-normal mr-1">Job Grade:</span>
            {jobGrades.join(", ")}
          </p>
        )}
      </div>
    );
  };

  const formatDate = (dateStr?: string, fallback?: string) => {
    if (!dateStr) return fallback || "—";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return fallback || "—";
      return d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return fallback || "—";
    }
  };

  const policyName = fullPolicy?.name || policy.name;
  const policyStatus = fullPolicy?.status || policy.status;
  const policyVersion = (fullPolicy as any)?.versionNumber ?? (fullPolicy as any)?.version ?? policy.version;
  const approvers = (fullPolicy as any)?.approvers || policy.approvers || [];
  const createdAt = (fullPolicy as any)?.createdAt;
  const approvedBy =
    (fullPolicy as any)?.approvedBy || (policy as any)?.approvedBy;
  const approvedAt =
    (fullPolicy as any)?.approvedAt || (policy as any)?.approvedAt;
  const isAutoApproved = Boolean(
    (fullPolicy as any)?.autoApproved ??
    (policy as any)?.autoApproved ??
    (fullPolicy as any)?.isAutoApproved ??
    (policy as any)?.isAutoApproved ??
    (fullPolicy as any)?.autoApprove ??
    (policy as any)?.autoApprove ??
    (((fullPolicy as any)?.approvalSetting || (policy as any)?.approvalSetting)?.approvalRequired === false && policyStatus === "active")
  );

  const policyId = policy.id || (policy as any).policyId || (fullPolicy as any)?.policyId;
  const storedRejection = getPolicyRejection(policyId);
  const isRejected =
    policyStatus?.toLowerCase() === "rejected" ||
    policyStatus?.toLowerCase() === "declined" ||
    !!storedRejection;
  const rejectionReason =
    (fullPolicy as any)?.rejectionReason ||
    (fullPolicy as any)?.reason ||
    (policy as any)?.rejectionReason ||
    (policy as any)?.reason ||
    storedRejection?.reason;
  const rejectedBy =
    (fullPolicy as any)?.rejectedBy ||
    (policy as any)?.rejectedBy ||
    storedRejection?.rejectedBy;
  const rejectedAt =
    (fullPolicy as any)?.rejectedAt ||
    (policy as any)?.rejectedAt ||
    storedRejection?.rejectedAt;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-[500px] flex flex-col"
        style={{ maxHeight: "92vh" }}
      >
        {/* ── Header ── */}
        <div className="px-6 pt-6 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-[#0b100e] leading-tight">
                  {capitalizeName(policyName)}
                </h2>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={policyStatus} />
                  {policyStatus === "draft" && canUpdate && (
                    <button
                      onClick={() => onDeleteDraft(policy.id)}
                      className="ml-1 p-1 rounded hover:bg-red-50 text-red-500 hover:text-red-600 transition-colors"
                      title="Delete Draft"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#68726d] mt-0.5">v{policyVersion}</p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[#f9faf9]/40 hover:bg-[#f9faf9]/70 flex items-center justify-center transition-colors shrink-0 mt-0.5"
            >
              <X className="w-4 h-4 text-[#68726d]" />
            </button>
          </div>
          <div className="h-px bg-border w-full mt-5 mb-4 opacity-60" />
        </div>

        {/* ── Scrollable body ── */}
        <div
          className="flex-1 overflow-y-auto px-6 pb-2 space-y-3"
          style={{ scrollbarWidth: "none" }}
        >
          <style>{`div::-webkit-scrollbar{display:none}`}</style>

          {isLoading ? (
            <>
              {/* SKELETON APPLIES TO */}
              <div className="rounded-[24px] border border-black/[0.06]/70 p-4">
                <div className="h-3 w-20 animate-pulse rounded-[4px] bg-[#f0f2f1] mb-3" />
                <div className="h-4 w-48 animate-pulse rounded-[4px] bg-[#f0f2f1]" />
              </div>

              {/* SKELETON EXPENSE CATEGORY */}
              <div className="rounded-[24px] border border-black/[0.06]/70 p-4">
                <div className="h-3 w-32 animate-pulse rounded-[4px] bg-[#f0f2f1] mb-3" />
                <div className="flex gap-2">
                  <div className="h-6 w-24 animate-pulse rounded-full bg-[#f0f2f1]" />
                  <div className="h-6 w-32 animate-pulse rounded-full bg-[#f0f2f1]" />
                </div>
              </div>

              {/* SKELETON ENFORCEMENT RULES */}
              <div className="rounded-[24px] border border-black/[0.06]/70 p-4">
                <div className="h-3 w-36 animate-pulse rounded-[4px] bg-[#f0f2f1] mb-3" />
                <div className="space-y-2">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="rounded-[14px] border border-black/[0.06] p-3.5"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <div className="h-4 w-24 animate-pulse rounded-[4px] bg-[#f0f2f1]" />
                        <div className="h-5 w-20 animate-pulse rounded-full bg-[#f0f2f1]" />
                      </div>
                      <div className="h-3 w-48 animate-pulse rounded-[4px] bg-[#f0f2f1]" />
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* REJECTION REASON CARD */}
              {isRejected && (
                <div className="rounded-[20px] border border-red-200 bg-[#fff8f8] p-4">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 text-[#d33d44]">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em]">Rejection Reason</p>
                    </div>
                    {rejectedAt && (
                      <span className="text-[10px] text-[#84908a]">
                        {formatDate(rejectedAt, storedRejection?.rejectedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#521c20] leading-relaxed pl-6">
                    {rejectionReason || "No specific reason provided."}
                  </p>
                  {(rejectedBy || storedRejection?.rejectedBy) && (
                    <p className="text-[11px] text-[#84908a] pl-6 mt-1.5">
                      Rejected by{" "}
                      <span className="font-semibold text-[#0b100e]">
                        {formatUser(rejectedBy || storedRejection?.rejectedBy)}
                      </span>
                      {formatUserRole(rejectedBy || storedRejection?.rejectedBy) && (
                        <span> ({formatUserRole(rejectedBy || storedRejection?.rejectedBy)})</span>
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* APPLIES TO */}
              <div className="rounded-[24px] border border-black/[0.06]/70 p-4">
                <p className="text-[10px] font-bold text-[#68726d] uppercase tracking-[0.12em] mb-2.5">
                  Applies To
                </p>
                <div className="text-sm text-[#0b100e]/80 leading-relaxed">
                  {renderScopeDetails()}
                </div>
              </div>

              {/* EXPENSE CATEGORY */}
              <div className="rounded-[24px] border border-black/[0.06]/70 p-4">
                <p className="text-[10px] font-bold text-[#68726d] uppercase tracking-[0.12em] mb-2.5">
                  Expense Category
                </p>
                <div className="flex flex-wrap gap-2">
                  {(fullPolicy?.expenseCategories || []).length > 0 ? (
                    (fullPolicy?.expenseCategories || []).map(
                      (cat, i: number) => {
                        const category = isRecord(cat)
                          ? cat
                          : asRecord({ value: cat });
                        const label =
                          typeof cat === "string"
                            ? cat
                            : pickString(category, "name", "category") ||
                              String(cat);
                        return (
                          <span
                            key={i}
                            className="px-3 py-1 rounded-full border border-black/[0.06]/60 bg-[#f9faf9]/30 text-foreground/70 text-xs font-medium"
                          >
                            {label}
                          </span>
                        );
                      },
                    )
                  ) : (
                    <p className="text-sm text-[#68726d] italic">
                      No specific categories attached.
                    </p>
                  )}
                </div>
              </div>

              {/* ENFORCEMENT RULES */}
              <div className="rounded-[24px] border border-black/[0.06]/70 p-4">
                <p className="text-[10px] font-bold text-[#68726d] uppercase tracking-[0.12em] mb-2.5">
                  Enforcement Rules
                </p>
                <div className="space-y-2">
                  {(fullPolicy?.rules ?? []).length > 0 ? (
                    (fullPolicy?.rules ?? []).map((rawRule, i: number) => {
                      const r = asRecord(rawRule);
                      const isLimit = getString(r.type) === "spend_limit";
                      const isBlock =
                        getString(r.enforcementAction) === "block";
                      const enforcement = isBlock
                        ? "Hard Block"
                        : "Soft Warning";
                      const currencyCode = pickString(r, "currency") || "NGN";
                      const currencySymbol =
                        currencyCode === "NGN" ? "₦" : currencyCode;
                      const description = isLimit
                        ? `Must not exceed ${currencySymbol}${Number(r.amount || 0).toLocaleString()}/${mapTimeframe(getOptionalString(r.timeUnit) || getOptionalString(r.time_unit) || getOptionalString(r.timeframe) || (fullPolicy as any)?.spendLimitPeriod)}`
                        : r.receiptAmountThreshold || r.threshold
                          ? `For transactions above ${currencySymbol}${Number(r.receiptAmountThreshold || r.threshold).toLocaleString()}`
                          : "Required for all transactions";
                      return (
                        <div
                          key={i}
                          className="rounded-[14px] border border-black/[0.06] p-3.5"
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-semibold text-[#0b100e]">
                              {isLimit ? "Spend Limit" : "Receipts requirement"}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                isBlock
                                  ? "bg-red-50 text-red-500 border border-red-100"
                                  : "bg-amber-50 text-amber-600 border border-amber-100"
                              }`}
                            >
                              {enforcement}
                            </span>
                          </div>
                          <p className="text-xs text-[#68726d]">
                            {description}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-sm text-[#68726d] italic text-center py-3">
                      No enforcement rules configured.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── Created / Approved by ── */}
        {!isLoading && (
          <div className="px-6 pt-3 pb-4 shrink-0">
            <div className="flex justify-between items-start gap-4">
              <div>
                <p className="text-[11px] text-[#68726d] mb-1.5">Created by</p>
                <p className="text-sm font-semibold text-[#0b100e] leading-tight">
                  {formatUser((fullPolicy as any)?.createdBy, policy.createdBy)}
                  {formatUserRole((fullPolicy as any)?.createdBy) && (
                    <span className="text-[#68726d] font-normal">
                      {" "}
                      ({formatUserRole((fullPolicy as any)?.createdBy)})
                    </span>
                  )}
                </p>
                <p className="text-xs text-[#68726d] mt-0.5">
                  {formatDate(createdAt, policy.date)}
                </p>
              </div>
              {/* Approved / Rejected by */}
              {isRejected ? (
                <div className="text-right">
                  <p className="text-[11px] text-[#d33d44] font-medium mb-1.5">Rejected by</p>
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-semibold text-[#0b100e] leading-tight">
                        {formatUser(rejectedBy || storedRejection?.rejectedBy, "Reviewer")}
                        {formatUserRole(rejectedBy || storedRejection?.rejectedBy) && (
                          <span className="text-[#68726d] font-normal"> ({formatUserRole(rejectedBy || storedRejection?.rejectedBy)})</span>
                        )}
                      </p>
                      <p className="text-xs text-[#68726d] mt-0.5">{formatDate(rejectedAt, storedRejection?.rejectedAt)}</p>
                    </div>
                  </div>
                </div>
              ) : isAutoApproved ? (
                <div className="text-right">
                  <p className="text-[11px] text-[#087f70] mb-1.5 font-medium">
                    Approval
                  </p>
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-semibold text-[#087f70] leading-tight">
                        Auto-approved
                      </p>
                      <p className="text-xs text-[#68726d] mt-0.5">
                        {formatDate(approvedAt || (fullPolicy as any)?.updatedAt || createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : approvedBy ? (
                <div className="text-right">
                  <p className="text-[11px] text-[#68726d] mb-1.5">
                    Approved by
                  </p>
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-semibold text-[#0b100e] leading-tight">
                        {formatUser(approvedBy)}
                        {formatUserRole(approvedBy) && (
                          <span className="text-[#68726d] font-normal">
                            {" "}
                            ({formatUserRole(approvedBy)})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#68726d] mt-0.5">
                        {formatDate(approvedAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : approvers.length > 0 ? (
                <div className="text-right">
                  <p className="text-[11px] text-[#68726d] mb-1.5">Approvers</p>
                  <div className="space-y-2">
                    {approvers.map((a: unknown, i: number) => {
                      const roleLabel = formatUserRole(a);
                      return (
                        <div key={i}>
                          <p className="text-sm font-semibold text-[#0b100e] leading-tight">
                            {formatUser(a)}
                            {roleLabel && (
                              <span className="text-[#68726d] font-normal">
                                {" "}
                                ({roleLabel})
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#68726d] mt-0.5">
                            Pending
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {reviewError && (
          <div className="mx-6 mb-2 p-3 rounded-xl bg-red-50 border border-red-100 text-xs text-red-700">
            {reviewError}
          </div>
        )}

        {/* ── Footer buttons ── */}
        <div className="px-6 pb-6 pt-1 shrink-0 flex gap-3">
          {isLoading ? (
            <div className="w-full flex gap-3">
              <div className="flex-1 h-11 rounded-full bg-black/[0.04] animate-pulse" />
              <div className="flex-1 h-11 rounded-full bg-black/[0.04] animate-pulse" />
            </div>
          ) : reviewMode ? (
            canReview &&
            (policyStatus === "pending" || policyStatus === "pending_approval") ? (
              <>
                <button
                  onClick={() => setIsRejectOpen(true)}
                  disabled={isReviewPending}
                  className="flex-1 h-11 rounded-full border border-red-400 text-red-500 text-sm font-semibold hover:bg-red-50 transition-colors disabled:opacity-50 flex items-center justify-center"
                >
                  {rejectMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    "Reject"
                  )}
                </button>
                <button
                  onClick={async () => {
                    setReviewError(null);
                    try {
                      await approveMutation.mutateAsync({
                        policyId: targetPolicyId as string,
                      });
                      toast.success("Policy approved successfully");
                      onClose();
                    } catch (err) {
                      setReviewError(
                        getApiErrorMessage(
                          err,
                          "Failed to approve policy. It may have already been reviewed.",
                        ),
                      );
                    }
                  }}
                  disabled={isReviewPending}
                  className="flex-1 h-11 rounded-full bg-[#087f70] text-white text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center"
                >
                  {approveMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    "Approve"
                  )}
                </button>
              </>
            ) : (
              <button
                onClick={onClose}
                className="flex-1 h-11 rounded-full border border-black/[0.1] text-[#52605b] text-sm font-semibold hover:bg-black/[0.03] transition-colors"
              >
                Close
              </button>
            )
          ) : policyStatus === "draft" ? (
            <>
              {canUpdate && (
                <button
                  onClick={() => {
                    onEdit(policy);
                    onClose();
                  }}
                  className="flex-1 h-11 rounded-full border border-[#087f70] text-[#087f70] text-sm font-semibold hover:bg-[#087f70]/5 transition-colors"
                >
                  Edit
                </button>
              )}
              {canUpdate && onSubmitDraft && (
                <button
                  onClick={() => {
                    onSubmitDraft(policy);
                    onClose();
                  }}
                  className="flex-1 h-11 rounded-full bg-[#087f70] text-white text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  Submit
                </button>
              )}
            </>
          ) : (
            <>
              {canDeactivate && (
                <button
                  onClick={() => {
                    onArchive(policy);
                    onClose();
                  }}
                  className="flex-1 h-11 rounded-full border border-[#087f70] text-[#087f70] text-sm font-semibold hover:bg-[#087f70]/5 transition-colors"
                >
                  Move to Archive
                </button>
              )}
              {canUpdate &&
                policyStatus !== "pending" &&
                policyStatus !== "pending_approval" && (
                  <button
                    onClick={() => {
                      onEdit(policy);
                      onClose();
                    }}
                    className="flex-1 h-11 rounded-full bg-[#087f70] text-white text-sm font-semibold hover:opacity-90 transition-opacity"
                  >
                    Edit
                  </button>
                )}
            </>
          )}
        </div>
      </div>
    </div>

    {reviewMode && (
      <RejectPolicyReasonModal
        open={isRejectOpen}
        onClose={() => setIsRejectOpen(false)}
        onConfirm={async (reason: string) => {
          setReviewError(null);
          try {
            await rejectMutation.mutateAsync({
              policyId: targetPolicyId as string,
              reason,
            });
            savePolicyRejection({
              id: targetPolicyId as string,
              reason,
              rejectedBy: currentUser
                ? {
                    userId: currentUser.userId,
                    firstName: currentUser.firstName,
                    lastName: currentUser.lastName,
                    jobTitle:
                      (currentUser as any).jobTitle ||
                      (currentUser as any).roleName,
                  }
                : undefined,
              rejectedAt: new Date().toISOString(),
            });
            setIsRejectOpen(false);
            toast.success("Policy rejected successfully");
            onClose();
          } catch (err) {
            setReviewError(
              getApiErrorMessage(
                err,
                "Failed to reject policy. It may have already been reviewed.",
              ),
            );
            setIsRejectOpen(false);
          }
        }}
        isLoading={rejectMutation.isPending}
        title="Reject Expense Policy"
        entityName={policyName}
      />
    )}
  </>
  );
}

/* ─── Page ───────────────────────────────────────────────────────────────────── */

function PoliciesPage() {
  const axios = useAxios();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuthStore();
  const tabFromUrl = searchParams.get("tab");
  const activeTab: "policies" | "expense" | "archived" =
    tabFromUrl === "expense" ||
    tabFromUrl === "policies" ||
    tabFromUrl === "archived"
      ? tabFromUrl
      : "policies";

  const switchTab = useCallback(
    (tab: "policies" | "expense" | "archived") => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", tab);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, searchParams, pathname],
  );

  // Top-level policy type toggle (Expenses Policy vs Procurement Policy).
  // Procurement policies are UI-only for now — no backend/endpoints exist
  // for them yet, so their data lives in local state below.
  const policyType: "expense" | "procurement" = pathname.includes("procurement")
    ? "procurement"
    : "expense";

  const procurementView =
    searchParams.get("action") === "create" ? "create" : "list";
  const editingProcurementPolicyId = searchParams.get("policyId");
  const editingProcurementDraftId = searchParams.get("draftId");
  const procurementWizardStep = parseInt(searchParams.get("step") || "1", 10);

  const setProcurementView = useCallback(
    (
      view: "list" | "create",
      options?: {
        policyId?: string | null;
        draftId?: string | null;
        step?: number;
      },
    ) => {
      const params = new URLSearchParams(searchParams.toString());
      if (view === "create") {
        params.set("action", "create");
        if (options?.policyId) params.set("policyId", options.policyId);
        else params.delete("policyId");
        if (options?.draftId) params.set("draftId", options.draftId);
        else params.delete("draftId");
        if (options?.step) params.set("step", options.step.toString());
        else params.delete("step");
      } else {
        params.delete("action");
        params.delete("policyId");
        params.delete("draftId");
        params.delete("step");
      }
      router.push(`${pathname}?${params.toString()}`);
    },
    [searchParams, pathname, router],
  );

  const [isCreatePolicyOpen, setIsCreatePolicyOpen] = useState(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [detailPolicy, setDetailPolicy] = useState<Policy | null>(null);
  const [reviewPolicy, setReviewPolicy] = useState<Policy | null>(null);
  const [selectedCategoryDetails, setSelectedCategoryDetails] =
    useState<ExpenseCategoryDetails | null>(null);
  const [isCategoryDetailsLoading, setIsCategoryDetailsLoading] =
    useState(false);
  const [search, setSearch] = useState("");
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editingStep, setEditingStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftToDelete, setDraftToDelete] = useState<string | null>(null);

  // (procurement state is now derived from URL)

  const can = useAuthStore((s) => s.can);
  const canReadProcurementPolicies = can("procurement_spend_program", "read");

  const canAccessExpense =
    can("policy.domain", "all") ||
    can("policy.domain", "expense") ||
    can("policy", "manage");
  const canAccessProcurement =
    can("policy.domain", "all") ||
    can("policy.domain", "procurement") ||
    can("policy", "manage");

  useEffect(() => {
    if (pathname === "/policies") {
      if (canAccessExpense) {
        router.replace("/policies/expense-policy");
      } else if (canAccessProcurement) {
        router.replace("/policies/procurement-policy");
      } else {
        router.replace("/dashboard");
      }
      return;
    }

    if (policyType === "expense" && !canAccessExpense) {
      router.replace(
        canAccessProcurement ? "/policies/procurement-policy" : "/dashboard",
      );
    } else if (policyType === "procurement" && !canAccessProcurement) {
      router.replace(
        canAccessExpense ? "/policies/expense-policy" : "/dashboard",
      );
    }
  }, [pathname, router, policyType, canAccessExpense, canAccessProcurement]);

  const canReadExpenseCategories =
    can("expense.category", "read") || can("expense.category", "manage");
  const canReadPolicies =
    can("policy", "read") ||
    can("policy", "manage") ||
    can("policy", "create") ||
    can("policy", "read_company") ||
    can("policy.domain", "expense") ||
    can("policy.domain", "procurement");

  const isRedirectingRoot = pathname === "/policies";
  const { query: expCatApi, ...expenseTableProps } = useSummaryPage<Record<string, unknown>>(
    "companies/categories/policy-coverage", [...QUERY_KEYS.expenses.categories, "coverage-admin"], activeTab === "expense" ? search : "",
    { module: "expense", scope: "all", status: "all", includeCategoriesWithoutPolicies: true, view: activeTab === "expense" ? "summary" : "statistics" },
    !isRedirectingRoot && policyType === "expense" && canReadExpenseCategories, "name",
  );
  const canManageCategories = can("expense.category", "manage");
  const canCreatePolicy = can("policy", "create");

  const liveExpenseCategories = useMemo<ExpenseCategory[]>(() => {
    return asArray(expCatApi.data?.data)
      .filter(isRecord)
      .map((c) => ({
        id: pickString(c, "categoryId", "id"),
        category: getString(c.name),
        description: getString(c.description),
        createdBy: formatUser(c.createdBy),
        date: c.createdAt
          ? new Date(getString(c.createdAt)).toLocaleDateString()
          : "—",
        isPolicyAttached: Array.isArray(c.policies)
          ? (c.policies as unknown[]).length > 0
          : Boolean(c.isPolicyAttached),
        policyCount:
          typeof c.policyCount === "number"
            ? c.policyCount
            : Array.isArray(c.policies)
              ? (c.policies as unknown[]).length
              : 0,
        policies: Array.isArray(c.policies)
          ? (c.policies as unknown[]).map((p) => {
              const pol = p as Record<string, unknown>;
              return {
                policyId: String(pol.policyId || pol.id || ""),
                name: String(pol.name || pol.policyName || "Unnamed Policy"),
                status: String(pol.status || "active"),
              };
            })
          : [],
      }));
  }, [expCatApi.data?.data]);

  const queryClient = useQueryClient();

  const { query: policiesApi, ...policyTableProps } = usePolicyListPage(
    search, activeTab, !isRedirectingRoot && policyType === "expense" && canReadPolicies,
  );

  const capitalizeName = (n: string) =>
    n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : "";

  const policies = useMemo<Policy[]>(() => {
    const rawPolicies = policiesApi.data?.data || [];
    const sortedPolicies = asArray(rawPolicies).filter(isRecord);

    return sortedPolicies.map((p) => {
      const getCatNames = (cats: unknown[]) => {
        if (!cats || !cats.length) return "General";
        const names = cats.map((rawCat) => {
          if (typeof rawCat === "string") {
            return (
              liveExpenseCategories.find((lc) => lc.id === rawCat)?.category ||
              rawCat
            );
          }
          const c = asRecord(rawCat);
          return pickString(c, "name", "category") || "Category";
        });
        return names.join(", ");
      };

      const createdByObj = p.createdBy;
      const createdByName = isRecord(createdByObj)
        ? `${pickString(createdByObj, "firstName")} ${pickString(createdByObj, "lastName")}`.trim() ||
          pickString(createdByObj, "email") ||
          "Admin"
        : typeof createdByObj === "string"
          ? createdByObj
          : "Admin";
      const scope = asRecord(p.scope);
      const rules = asArray(p.rules).filter(isRecord);

      return {
        id:
          pickString(p, "procurementPolicyId", "policyId", "id") ||
          Math.random().toString(),
        policyId: pickString(p, "policyId", "procurementPolicyId", "id"),
        name: getString(p.name),
        version: Number(p.versionNumber ?? p.version) || 1,
        category: getCatNames(asArray(p.expenseCategories)),
        appliedTo:
          getString(p.scopeType) === "all" ||
          getString(p.scopeType) === "all_employees" ||
          getString(scope.type) === "all" ||
          getString(scope.type) === "all_employees"
            ? "All Employees"
            : "Specific Employees",
        createdBy: createdByName,
        createdById: isRecord(createdByObj)
          ? pickString(createdByObj, "id", "userId")
          : pickString(p, "createdById"),
        date: p.createdAt
          ? new Date(getString(p.createdAt)).toLocaleDateString()
          : "—",
        status:
          (getString(p.status).toLowerCase() as PolicyStatus) || "inactive",
        approvedBy: p.approvedBy,
        approvedAt: (p.approvedAt as string | null | undefined) ?? null,
        rejectedBy: p.rejectedBy,
        rejectedAt: (p.rejectedAt as string | null | undefined) ?? null,
        rejectionReason: (p.rejectionReason as string | null | undefined) ?? null,
        reason: (p.reason as string | null | undefined) ?? null,
        autoApproved: Boolean((p as any).autoApproved),
        approvers: asArray(p.approvers).map((rawApprover) => {
          if (typeof rawApprover === "string") return rawApprover;
          const a = asRecord(rawApprover);
          return pickString(a, "firstName")
            ? `${pickString(a, "firstName")} ${pickString(a, "lastName")}`.trim()
            : pickString(a, "email") || "User";
        }),
        approversRaw: asArray(p.approvers),
        approverIds: asArray(p.approverIds).map(String),
        dailyLimit:
          getString(
            rules.find((r) => getString(r.type) === "spend_limit")?.amount,
          ) || "0",
        receiptRequired: !!rules.find(
          (r) => getString(r.type) === "receipt_requirement",
        )?.amount,
        archivedOn: p.archivedAt
          ? new Date(getString(p.archivedAt)).toLocaleDateString()
          : undefined,
        approvalSetting: policiesApi.data?.approvalSetting ?? p.approvalSetting,
        rules: rules,
      };
    });
  }, [policiesApi.data, liveExpenseCategories]);

  const { data: eligibleRolesData } = useGetEligibleRoles(
    "expense_policy",
    policyType === "expense" && activeTab === "policies" && canReadPolicies &&
      policies.some((policy) => ["pending", "pending_approval"].includes(policy.status)),
  );
  const eligibleRoles = eligibleRolesData?.data || [];

  const { data: spendProgramSettingsResponse, isLoading: isSettingsLoading } =
    useGetSpendProgramSettings({ enabled: policyType === "procurement" && canReadProcurementPolicies });
  const isSpendProgramEnabled =
    spendProgramSettingsResponse?.data?.enabled ?? true;

  // Protect against URL bypass when Governance is off
  useEffect(() => {
    if (
      policyType === "procurement" &&
      procurementView === "create" &&
      !isSettingsLoading &&
      !isSpendProgramEnabled
    ) {
      toast.error("Spend Programs are disabled in Governance.");
      setProcurementView("list");
    }
  }, [
    policyType,
    procurementView,
    isSettingsLoading,
    isSpendProgramEnabled,
    setProcurementView,
  ]);

  // Register dynamic header CTA button
  const { setAction, clearAction } = useHeaderActionStore();

  useEffect(() => {
    if (procurementView === "create" || (policyType === "procurement" && !canReadProcurementPolicies)) {
      clearAction();
      return;
    }
    if (policyType === "procurement") {
      if (canCreatePolicy) {
        setAction({
          label: "New Procurement Policy",
          dataTourId: "new-procurement-policy-button",
          onClick: () => setProcurementView("create"),
          disabled: isSettingsLoading || !isSpendProgramEnabled,
          tooltip:
            !isSpendProgramEnabled && !isSettingsLoading
              ? "Spend Programs are currently disabled in Governance."
              : undefined,
        });
      } else {
        clearAction();
      }
    } else {
      // policyType === "expense"
      if (activeTab === "policies") {
        if (canCreatePolicy) {
          setAction({
            label: "New Expense Policy",
            dataTourId: "new-policy-button",
            onClick: () => setIsCreatePolicyOpen(true),
          });
        } else {
          clearAction();
        }
      } else if (activeTab === "expense") {
        if (canManageCategories) {
          setAction({
            label: "New Expense Category",
            dataTourId: "new-expense-category-button",
            onClick: () => setIsAddCategoryOpen(true),
          });
        } else {
          clearAction();
        }
      } else {
        // Archived tab — no button
        clearAction();
      }
    }
    // Cleanup on unmount
    return () => clearAction();
  }, [
    activeTab,
    policyType,
    procurementView,
    setAction,
    clearAction,
    canCreatePolicy,
    canReadProcurementPolicies,
    canManageCategories,
    isSettingsLoading,
    isSpendProgramEnabled,
  ]);

  /* derived */
  const activePolicies = activeTab === "policies" ? policies : [];
  const archivedPolicies = activeTab === "archived" ? policies : [];
  const approvedCount = policiesApi.data?.summary?.active ?? 0;
  const draftedCount = policiesApi.data?.summary?.draft ?? 0;
  const pendingCount = policiesApi.data?.summary?.pending ?? 0;

  const filteredCategories = liveExpenseCategories;

  const handleViewCategory = useCallback(
    async (categoryId: string) => {
      setIsCategoryDetailsLoading(true);
      setSelectedCategoryDetails(null);
      try {
        const response = await axios.get(
          API_KEYS.EXPENSE.CATEGORY_DETAIL(categoryId),
        );
        const payload = response?.data?.data ?? response?.data;
        setSelectedCategoryDetails(payload as ExpenseCategoryDetails);
      } catch {
        toast.error("Failed to load expense category details");
      } finally {
        setIsCategoryDetailsLoading(false);
      }
    },
    [axios],
  );

  const deleteCategoryMutation = useDeleteCategoryApi();
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null);

  const executeDeleteCategory = async () => {
    if (!categoryToDelete) return;
    try {
      await deleteCategoryMutation.mutateAsync({
        categoryId: categoryToDelete,
      });
      toast.success("Expense category deleted successfully");
    } catch (error: unknown) {
      toast.error(
        getApiErrorMessage(error, "Failed to delete expense category"),
      );
    } finally {
      setCategoryToDelete(null);
    }
  };

  const deleteDraftMutation = useDeleteExpensePolicyDraft();

  const executeDeleteDraft = async () => {
    if (!draftToDelete) return;
    try {
      await deleteDraftMutation.mutateAsync(draftToDelete);
      toast.success("Draft deleted successfully");
      if (detailPolicy?.id === draftToDelete) {
        setDetailPolicy(null);
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to delete draft"));
    } finally {
      setDraftToDelete(null);
    }
  };

  /* handlers */
  const handleCreated = (_data: CreatedPolicyData) => {
    queryClient.invalidateQueries({
      queryKey: workspaceQueryKey(QUERY_KEYS.expenses.policies),
    });
    notifySetupGuide("policy");
    switchTab("policies");
  };

  const handleEdit = useCallback((policy: Policy) => {
    if (policy.status === "draft") {
      setEditingDraftId(policy.id);
      setEditingPolicyId(null);
    } else {
      setEditingPolicyId(policy.id);
      setEditingDraftId(null);
    }
    setIsCreatePolicyOpen(true);
  }, []);
  const handleArchive = useCallback(
    (_policy: Policy) => toast.info("Archive policy API not integrated yet."),
    [],
  );

  const handleReviewAction = async (
    policy: Policy,
    action: "approve" | "reject",
  ) => {
    try {
      await axios.patch(API_KEYS.EXPENSE.POLICY_ACTION(policy.id, action));
      toast.success(
        `Policy ${action === "approve" ? "approved" : "rejected"} successfully`,
      );
      queryClient.invalidateQueries({
        queryKey: workspaceQueryKey(QUERY_KEYS.expenses.policies),
      });
      setReviewPolicy(null);
    } catch (error: unknown) {
      toast.error(
        getApiErrorMessage(
          error,
          `Failed to ${action === "approve" ? "approve" : "reject"} policy`,
        ),
      );
    }
  };

  const handleApprove = (policy: Policy) =>
    handleReviewAction(policy, "approve");
  const handleReject = (policy: Policy) => handleReviewAction(policy, "reject");

  /**
   * Re-validates approver status against fresh server data before opening
   * the Review modal. `approversRaw` on the row may be stale (loaded when
   * the table was fetched) — if the user was removed as an approver since
   * then, the button should not have appeared, but as a defense-in-depth
   * check we re-fetch and confirm before allowing the action to surface.
   */
  const handleOpenReview = useCallback(
    async (policy: Policy) => {
      // ── Open the modal immediately with the row data so the UI feels instant ──
      setReviewPolicy(policy as any);

      // ── Verify in the background that this user is still an approver ──────────
      // If verification fails we quietly close the modal and notify the user.
      try {
        const detailRes = await queryClient.fetchQuery({
          queryKey: workspaceQueryKey([
            ...QUERY_KEYS.expenses.policy(policy.id),
          ]),
          queryFn: async () => (await axios.get(API_KEYS.EXPENSE.POLICY_BY_ID(policy.id))).data,
          staleTime: 30_000,
        });
        const freshPolicy = asRecord(detailRes?.data ?? detailRes);
        const currentUserRoleId =
          user?.companyRole?.roleId ||
          (user as any)?.villetoRole?.roleId ||
          (user as any)?.role?.roleId ||
          "";

        const { can } = useAuthStore.getState();
        const hasGodModeApprove = can("policy", "approve");

        let stillApprover = false;
        const approvalSetting = (freshPolicy as any).approvalSetting;
        if (approvalSetting?.allRolesCanApprove) {
          stillApprover = true;
        } else if (approvalSetting?.approverRoleIds?.length) {
          stillApprover =
            approvalSetting.approverRoleIds.includes(currentUserRoleId);
        } else {
          const freshApprovers = asArray(
            freshPolicy.approversRaw ?? freshPolicy.approvers,
          );
          stillApprover = freshApprovers.some((rawApprover) => {
            const a = asRecord(rawApprover);
            return pickString(a, "userId", "id") === user?.userId;
          });
        }

        // Evaluate if the user is the creator
        const createdByObj = (freshPolicy as any).createdBy;
        const creatorId = isRecord(createdByObj)
          ? pickString(createdByObj, "id", "userId")
          : (freshPolicy as any).createdById;

        let isCreator =
          Boolean(user?.userId) &&
          Boolean(creatorId) &&
          creatorId === user?.userId;

        if (!isCreator && user) {
          const userFullName = `${user.firstName || ""} ${user.lastName || ""}`
            .trim()
            .toLowerCase();
          let creatorName = "";
          if (typeof createdByObj === "string") {
            creatorName = createdByObj.trim().toLowerCase();
          } else if (isRecord(createdByObj)) {
            creatorName =
              `${pickString(createdByObj, "firstName") || ""} ${pickString(createdByObj, "lastName") || ""}`
                .trim()
                .toLowerCase();
          } else if (typeof (freshPolicy as any).createdByName === "string") {
            creatorName = (freshPolicy as any).createdByName
              .trim()
              .toLowerCase();
          }
          if (userFullName && creatorName && userFullName === creatorName) {
            isCreator = true;
          }
        }

        if (isCreator) {
          // Creator cannot approve their own policy — seamlessly route to details view without error
          setReviewPolicy(null);
          setDetailPolicy((freshPolicy as any) || policy);
          return;
        }

        if (!stillApprover) {
          // Close the modal we just opened — user is no longer an approver
          setReviewPolicy(null);
          toast.error("You are no longer an approver for this policy.");
          queryClient.invalidateQueries({
            queryKey: workspaceQueryKey(QUERY_KEYS.expenses.policies),
          });
          return;
        }

        // Merge fresher data into the already-open modal (e.g. latest approvers list)
        setReviewPolicy((prev) =>
          prev ? ({ ...prev, ...freshPolicy } as any) : prev,
        );
      } catch (error: unknown) {
        setReviewPolicy(null);
        toast.error(
          getApiErrorMessage(
            error,
            "Failed to load policy details. Please try again.",
          ),
        );
      }
    },
    [axios, queryClient, user?.userId],
  );

  const policySummary: PolicySummaryItem[] = [
    {
      label: "Active",
      value: policiesApi.isError ? "—" : approvedCount,
      detail: "Policies currently enforced",
      icon: ShieldCheck,
      tone: "teal",
    },
    {
      label: "Pending",
      value: policiesApi.isError ? "—" : pendingCount,
      detail: "Waiting for an approver",
      icon: Clock,
      tone: "amber",
    },
    {
      label: "Drafts",
      value: policiesApi.isError ? "—" : draftedCount,
      detail: "Still being configured",
      icon: FileText,
      tone: "slate",
    },
    {
      label: "Categories",
      value: expCatApi.isError ? "—" : expCatApi.data?.summary.categories ?? 0,
      detail: "Expense classifications",
      icon: Tag,
      tone: "blue",
    },
  ];

  const checkIfReviewable = useCallback(
    (policy: Policy) => {
      let isApprover = false;
      const currentUserRoleId =
        user?.companyRole?.roleId ||
        (user as any)?.companyRole?.id ||
        (user as any)?.villetoRole?.roleId ||
        (user as any)?.villetoRole?.id ||
        (user as any)?.role?.roleId ||
        (user as any)?.role?.id ||
        "";

      const { can } = useAuthStore.getState();
      const canApprovePolicy = can("policy", "approve");

      if (policy.approvalSetting?.allRolesCanApprove) {
        isApprover = eligibleRoles.some((r) => r.roleId === currentUserRoleId);
      } else if (policy.approvalSetting?.approverRoleIds?.length) {
        isApprover =
          policy.approvalSetting.approverRoleIds.includes(currentUserRoleId);
      } else {
        const hasDirectApprovers =
          (policy.approversRaw && policy.approversRaw.length > 0) ||
          (policy.approverIds && policy.approverIds.length > 0);
        if (hasDirectApprovers) {
          isApprover =
            (policy.approversRaw || []).some((rawApprover) => {
              const a = asRecord(rawApprover);
              return pickString(a, "userId") === user?.userId;
            }) ||
            (user?.userId
              ? (policy.approverIds?.includes(user.userId) ?? false)
              : false);
        } else {
          isApprover = canApprovePolicy || can("policy", "manage");
        }
      }

      // Evaluate if the user is the creator
      const createdByObj = (policy as any).createdBy;
      const creatorId = isRecord(createdByObj)
        ? pickString(createdByObj, "id", "userId")
        : (policy as any).createdById;

      let isCreator =
        Boolean(user?.userId) &&
        Boolean(creatorId) &&
        creatorId === user?.userId;

      // Fallback: If ID matching failed (e.g. ID not returned by API), try matching by name
      if (!isCreator && user) {
        const userFullName = `${user.firstName || ""} ${user.lastName || ""}`
          .trim()
          .toLowerCase();

        let creatorName = "";
        if (typeof createdByObj === "string") {
          creatorName = createdByObj.trim().toLowerCase();
        } else if (isRecord(createdByObj)) {
          creatorName =
            `${pickString(createdByObj, "firstName") || ""} ${pickString(createdByObj, "lastName") || ""}`
              .trim()
              .toLowerCase();
        } else if (typeof (policy as any).createdByName === "string") {
          creatorName = (policy as any).createdByName.trim().toLowerCase();
        }

        if (userFullName && creatorName && userFullName === creatorName) {
          isCreator = true;
        }
      }

      if (isCreator) {
        return false;
      }

      const isPending =
        policy.status?.toLowerCase() === "pending_approval" ||
        policy.status?.toLowerCase() === "pending";
      return isPending && isApprover;
    },
    [user, eligibleRoles],
  );

  // Separate check: can this user actually approve/reject (i.e. not just view)
  const checkIfCanApprove = useCallback(
    (policy: Policy) => {
      let isApprover = false;
      const currentUserRoleId =
        user?.companyRole?.roleId ||
        (user as any)?.companyRole?.id ||
        (user as any)?.villetoRole?.roleId ||
        (user as any)?.villetoRole?.id ||
        (user as any)?.role?.roleId ||
        (user as any)?.role?.id ||
        "";

      if (policy.approvalSetting?.allRolesCanApprove) {
        isApprover = eligibleRoles.some((r) => r.roleId === currentUserRoleId);
      } else if (policy.approvalSetting?.approverRoleIds?.length) {
        isApprover =
          policy.approvalSetting.approverRoleIds.includes(currentUserRoleId);
      } else {
        const hasDirectApprovers =
          (policy.approversRaw && policy.approversRaw.length > 0) ||
          (policy.approverIds && policy.approverIds.length > 0);
        if (hasDirectApprovers) {
          isApprover =
            (policy.approversRaw || []).some((rawApprover) => {
              const a = asRecord(rawApprover);
              return pickString(a, "userId") === user?.userId;
            }) ||
            (user?.userId
              ? (policy.approverIds?.includes(user.userId) ?? false)
              : false);
        } else {
          isApprover = can("policy", "approve") || can("policy", "manage");
        }
      }

      const createdByObj = (policy as any).createdBy;
      const creatorId = isRecord(createdByObj) 
        ? pickString(createdByObj, "id", "userId") 
        : (policy as any).createdById;
      let isCreator = Boolean(user?.userId) && Boolean(creatorId) && creatorId === user?.userId;
      if (!isCreator && user) {
        const userFullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
        let creatorName = "";
        if (typeof createdByObj === 'string') {
          creatorName = createdByObj.trim().toLowerCase();
        } else if (isRecord(createdByObj)) {
          creatorName = `${pickString(createdByObj, "firstName") || ''} ${pickString(createdByObj, "lastName") || ''}`.trim().toLowerCase();
        } else if (typeof (policy as any).createdByName === 'string') {
          creatorName = (policy as any).createdByName.trim().toLowerCase();
        }
        if (userFullName && creatorName && userFullName === creatorName) {
          isCreator = true;
        }
      }

      // If creator, cannot approve their own policy
      if (isCreator) return false;

      const isPending =
        policy.status?.toLowerCase() === "pending_approval" ||
        policy.status?.toLowerCase() === "pending";
      return isPending && isApprover;
    },
    [user, eligibleRoles],
  );

  const handleRowClick = useCallback(
    (policy: Policy) => {
      if (checkIfReviewable(policy)) {
        handleOpenReview(policy);
      } else {
        setDetailPolicy(policy);
      }
    },
    [checkIfReviewable, handleOpenReview],
  );

  /* DataTable columns for Policy tab */
  const policyColumns = useMemo<ColumnDef<Policy>[]>(() => [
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
          <p className="text-sm font-bold text-foreground">{capitalizeName(row.original.name)}</p>
          <p className="text-xs text-[#68726d]">v{row.original.version}</p>
        </div>
      ),
    },
    { accessorKey: "appliedTo", header: "Applied To" },
    {
      accessorKey: "createdBy",
      header: "Created By",
      cell: ({ row }) => (
        <span className="text-sm text-[#3a4a44]">
          {row.original.createdBy || "—"}
        </span>
      ),
    },
    {
      accessorKey: "date",
      sortingFn: (rowA, rowB, columnId) => {
        const parseDate = (val: string) => {
          if (!val || val === "—") return 0;
          // Assumes format like DD/MM/YYYY or MM/DD/YYYY
          const parts = val.split("/");
          if (parts.length === 3) {
            // Convert DD/MM/YYYY to YYYY-MM-DD for reliable Date parsing
            return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`).getTime();
          }
          return new Date(val).getTime() || 0;
        };
        return parseDate(rowA.getValue(columnId) as string) - parseDate(rowB.getValue(columnId) as string);
      },
      header: "Date",
      cell: ({ row }) => (
        <span className="text-sm text-[#68726d] tabular-nums">
          {row.original.date}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: () => <div className="text-right w-full">Action</div>,
      cell: ({ row }) => {
        const policy = row.original;
        
        const { can } = useAuthStore.getState();
        const canUpdate = can('policy', 'update');
        const canDeactivate = can('policy', 'deactivate');
        
        const showReviewOnly = checkIfReviewable(policy);

        return (
          <div className="flex items-center justify-end gap-2">
            {showReviewOnly ? (
              <button
                onClick={() => handleOpenReview(policy)}
                className="h-8 px-4 rounded-[12px] bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Review
              </button>
            ) : (
              <ActionMenu
                onView={() => setDetailPolicy(policy)}
                onEdit={canUpdate && policy.status !== "pending" && policy.status !== "pending_approval" ? () => handleEdit(policy) : undefined}
                onArchive={policy.status !== "draft" && policy.status !== "pending" && policy.status !== "pending_approval" && canDeactivate ? () => handleArchive(policy) : undefined}
                onDeleteDraft={policy.status === "draft" && canUpdate ? () => setDraftToDelete(policy.id) : undefined}
              />
            )}
          </div>
        );
      },
    },
  ], [
    handleOpenReview,
    handleEdit,
    handleArchive,
    checkIfReviewable,
    checkIfCanApprove,
  ]);

  /* DataTable columns for Archived tab */
  const archivedColumns = useMemo<ColumnDef<Policy>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Policy Name",
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-bold text-foreground">
              {capitalizeName(row.original.name)}
            </p>
            <p className="text-xs text-[#68726d]">v{row.original.version}</p>
          </div>
        ),
      },
      {
        accessorKey: "category",
        enableSorting: false,
        header: "Category",
        cell: ({ row }) => (
          <span className="capitalize">{row.original.category}</span>
        ),
      },
      { accessorKey: "appliedTo", header: "Applied To" },
      {
        accessorKey: "createdBy",
        header: "Created By",
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-semibold text-foreground">
              {row.original.createdBy}
            </p>
            <p className="text-xs text-[#68726d] tabular-nums">
              {row.original.date}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "archivedOn",
        header: "Archived On",
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.archivedOn}</span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right w-full">Action</div>,
        cell: ({ row }) => (
          <div className="text-right">
            <button
              onClick={() => setDetailPolicy(row.original)}
              className="w-8 h-8 flex items-center justify-center rounded-[8px] text-[#68726d] hover:text-foreground hover:bg-[#f9faf9]/60 transition-colors ml-auto cursor-pointer"
            >
              <Eye className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  /* DataTable columns for Expense Category tab */
  const columns = useMemo<ColumnDef<ExpenseCategory>[]>(
    () => [
      {
        accessorKey: "category",
        id: "name",
        header: "Category",
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: "description",
        enableSorting: false,
        header: "Description",
        cell: ({ row }) => (
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="max-w-[280px] cursor-default">
                  <span className="text-[#68726d] block truncate">
                    {row.original.description || "—"}
                  </span>
                </div>
              </TooltipTrigger>
              {row.original.description && (
                <TooltipContent
                  align="start"
                  className="max-w-[300px] break-words"
                >
                  <p>{row.original.description}</p>
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        ),
      },
      {
        accessorKey: "createdBy",
        enableSorting: false,
        header: "Created By",
        cell: ({ row }) => (
          <span className="text-foreground/75">{row.original.createdBy}</span>
        ),
      },
      {
        accessorKey: "date",
        id: "createdAt",
        header: "Date",
        cell: ({ row }) => (
          <span className="text-foreground/75 tabular-nums">
            {row.original.date}
          </span>
        ),
      },
      {
        accessorKey: "isPolicyAttached",
        enableSorting: false,
        header: "Attached Policies",
        cell: ({ row }) => {
          const cat = row.original;
          if (!cat.isPolicyAttached || cat.policies.length === 0) {
            return (
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-[#f9faf9] text-[#68726d]">
                No Policy
              </span>
            );
          }

          const count = cat.policyCount;
          const visibleNames = cat.policies.slice(0, 5).map((p) => p.name);
          const overflow = count - visibleNames.length;

          if (count === 1) {
            const name = visibleNames[0];
            return (
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => handleViewCategory(cat.id)}
                      className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-[#087f70]/10 text-[#087f70] hover:bg-[#087f70]/20 transition-colors text-[12px] font-semibold max-w-[160px]"
                    >
                      <Shield className="w-3 h-3 shrink-0" />
                      <span className="truncate">{name}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p>{name}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            );
          }

          return (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => handleViewCategory(cat.id)}
                    className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-[#087f70]/10 text-[#087f70] hover:bg-[#087f70]/20 transition-colors text-[12px] font-semibold"
                  >
                    <Shield className="w-3 h-3" />
                    <span>{count} policies</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="p-2 max-w-[280px]">
                  <div className="flex flex-col gap-1.5">
                    <p className="text-[10px] font-semibold text-white/70 uppercase tracking-wider mb-1">
                      Attached Policies
                    </p>
                    <ul className="space-y-1">
                      {visibleNames.map((name, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-white/70 shrink-0" />
                          <span className="text-xs truncate">{name}</span>
                        </li>
                      ))}
                    </ul>
                    {overflow > 0 && (
                      <p className="text-[11px] text-white/70 mt-1 italic font-medium">
                        + {overflow} more. Click to view all.
                      </p>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right w-full">Action</div>,
        cell: ({ row }) => (
          <div className="text-right">
            <ActionMenu
              onView={() => handleViewCategory(row.original.id)}
              onCreatePolicy={() => setIsCreatePolicyOpen(true)}
              onDelete={() => setCategoryToDelete(row.original.id)}
            />
          </div>
        ),
      },
    ],
    [handleViewCategory],
  );

  if (policyType === "procurement" && !canReadProcurementPolicies) {
    return (
      <EmptyState
        title="Procurement policy access required"
        description="Your current roles do not allow you to view procurement policies. Ask an administrator to review your access."
      />
    );
  }

  if (policyType === "procurement" && procurementView === "create") {
    return (
      <div className="h-full flex flex-col">
        <div className="bg-white rounded-[1.25rem] flex-1 flex flex-col min-h-0 overflow-hidden">
          <ProcurementPolicyWizard
            key={
              editingProcurementPolicyId ?? editingProcurementDraftId ?? "new"
            }
            programId={editingProcurementPolicyId}
            initialDraftId={editingProcurementDraftId}
            initialStep={procurementWizardStep}
            onCancel={() => setProcurementView("list")}
            onComplete={() => setProcurementView("list")}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full pb-2">
      <>
        {policyType === "procurement" ? (
          <ProcurementPolicySection
            canCreate={canCreatePolicy}
            onCreateClick={() => {
              setProcurementView("create", {
                policyId: null,
                draftId: null,
                step: 1,
              });
            }}
            onEdit={(p: any) => {
              const id =
                (p as any).procurementSpendProgramId ??
                (p as any).procurementPolicyId;
              setProcurementView("create", {
                policyId: p.status !== "draft" ? id : null,
                draftId: p.status === "draft" ? id : null,
                step: 1,
              });
            }}
            onSubmitDraft={(p: any) => {
              const id =
                (p as any).procurementSpendProgramId ??
                (p as any).procurementPolicyId;
              setProcurementView("create", {
                policyId: null,
                draftId: id,
                step: 5, // Used for review/submit mode
              });
            }}
          />
        ) : (
          <>
            {/* ── Main card ── */}
            <div className="bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden flex flex-col flex-1 min-h-0">
              {/* Tab row */}
              <div className="flex items-center justify-between p-4 sm:p-5 shrink-0 flex-wrap gap-4 border-b border-black/[0.06]">
                {/* Pill tabs */}
                <div className="inline-flex max-w-full overflow-x-auto bg-[#f5f7f6] rounded-[10px] p-1">
                  <button
                    data-tour="policies-tab"
                    onClick={() => {
                      switchTab("policies");
                      setSearch("");
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-[13px] rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
                      activeTab === "policies"
                        ? "bg-white text-[#0b100e] font-semibold shadow-xs"
                        : "text-[#68726d] font-medium hover:text-[#0b100e]"
                    }`}
                  >
                    <span>Policies</span>
                    {!policiesApi.isLoading && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                          activeTab === "policies"
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-black/[0.06] text-[#52605b]"
                        }`}
                      >
                        {policiesApi.data?.summary?.active ?? activePolicies.length}
                      </span>
                    )}
                  </button>
                  {canManageCategories && (
                    <button
                      data-tour="expense-category-tab"
                      onClick={() => {
                        switchTab("expense");
                        setSearch("");
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-[13px] rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
                        activeTab === "expense"
                          ? "bg-white text-[#0b100e] font-semibold shadow-xs"
                          : "text-[#68726d] font-medium hover:text-[#0b100e]"
                      }`}
                    >
                      <span>Expense Category</span>
                      {!expCatApi.isLoading && (
                        <span
                          className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                            activeTab === "expense"
                              ? "bg-[#e7f6f2] text-[#087f70]"
                              : "bg-black/[0.06] text-[#52605b]"
                          }`}
                        >
                          {expCatApi.data?.summary?.categories ?? filteredCategories.length}
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      switchTab("archived");
                      setSearch("");
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-[13px] rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
                      activeTab === "archived"
                        ? "bg-white text-[#0b100e] font-semibold shadow-xs"
                        : "text-[#68726d] font-medium hover:text-[#0b100e]"
                    }`}
                  >
                    <span>Archived</span>
                    {!policiesApi.isLoading && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                          activeTab === "archived"
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-black/[0.06] text-[#52605b]"
                        }`}
                      >
                        {policiesApi.data?.summary?.archived ?? archivedPolicies.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Search + Refresh */}
                <div className="flex w-full items-center gap-2.5 sm:w-auto">
                  <div className="relative flex-1 sm:flex-none">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#84908a] pointer-events-none" />
                    <input
                      placeholder={
                        activeTab === "expense"
                          ? "Search categories..."
                          : "Search..."
                      }
                      value={search}
                      maxLength={100}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-black/[0.08] bg-white pl-9 pr-3 text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors sm:w-64"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      activeTab === "expense"
                        ? expCatApi.refetch()
                        : policiesApi.refetch()
                    }
                    disabled={
                      activeTab === "expense"
                        ? expCatApi.isRefetching
                        : policiesApi.isRefetching
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-black/[0.08] bg-white text-[#68726d] hover:bg-[#f9faf9] hover:text-[#087f70] transition-colors cursor-pointer"
                  >
                    <RefreshCcw
                      className={`w-3.5 h-3.5 ${(activeTab === "expense" ? expCatApi.isRefetching : policiesApi.isRefetching) ? "animate-spin" : ""}`}
                    />
                    <span className="sr-only">Refresh policy data</span>
                  </button>
                </div>
              </div>

              {/* ════ POLICIES TAB ════ */}
              {activeTab === "policies" && (
                <>
                  {policiesApi.isLoading ? (
                    <div className="border-t border-black/[0.06] flex justify-center items-center py-20 px-6">
                      <div className="flex flex-col items-center gap-4 text-[#68726d]">
                        <Loader2 className="w-8 h-8 animate-spin text-primary/60" />
                        <p className="text-sm font-medium">
                          Fetching policies...
                        </p>
                      </div>
                    </div>
                  ) : policiesApi.isError ? (
                    <EmptyState title="Could not load policies" description="Refresh to try again." />
                  ) : activePolicies.length === 0 && !search.trim() ? (
                    <div className="flex-1 flex justify-center items-center py-16 px-6 bg-white overflow-y-auto">
                      <div className="flex flex-col items-center text-center max-w-sm">
                        <div className="flex size-12 rounded-[14px] bg-[#e8f8f5] items-center justify-center mb-5">
                          <ShieldCheck
                            className="w-5 h-5 text-[#087f70]"
                            strokeWidth={1.5}
                          />
                        </div>
                        <h2 className="text-[15px] font-semibold text-[#0b100e] mb-2">
                          No policies created yet
                        </h2>
                        <p className="text-[13px] text-[#77837e] leading-5 mb-6">
                          Policies help you automate expense approvals and
                          enforce spending limits. Create your first expense
                          policy to get started.
                        </p>
                        {canCreatePolicy && (
                          <button
                            onClick={() => setIsCreatePolicyOpen(true)}
                            className="h-10 px-4 rounded-[9px] bg-[#087f70] text-white hover:bg-[#076b5e] transition-colors text-[13px] font-semibold flex items-center gap-2"
                          >
                            <PlusCircle className="w-4 h-4" strokeWidth={2} />
                            Create First Policy
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-hidden flex flex-col">
                      <DataTable
                        embedded
                        data={activePolicies}
                        columns={policyColumns}
                        initialSorting={policyTableProps.sorting}
                        onSortingChange={policyTableProps.setSorting}
                        height="auto"
                        manualPagination
                        manualSorting
                        manualFiltering
                        emptyState={
                          <EmptyState
                            icon={<Search className="w-6 h-6" />}
                            title="No policies found"
                            description="Try adjusting your search query to find what you're looking for."
                          />
                        }
                        onRowClick={handleRowClick}
                        paginationProps={policyTableProps.paginationProps}
                      />
                    </div>
                  )}
                </>
              )}

              {/* ════ EXPENSE CATEGORY TAB ════ */}
              {activeTab === "expense" && (
                <>
                  {expCatApi.isLoading ? (
                    <div className="border-t border-black/[0.06] flex justify-center items-center py-20 px-6">
                      <div className="flex flex-col items-center gap-4 text-[#68726d]">
                        <Loader2 className="w-8 h-8 animate-spin text-primary/60" />
                        <p className="text-sm font-medium">
                          Fetching categories...
                        </p>
                      </div>
                    </div>
                  ) : expCatApi.isError ? (<p role="alert" className="p-6">Could not load categories. Use Refresh to retry.</p>) : expCatApi.data?.summary.categories === 0 ? (
                    <div className="flex-1 flex justify-center items-center py-16 px-6 bg-white overflow-y-auto">
                      <div className="flex flex-col items-center text-center max-w-sm">
                        <div className="flex size-12 rounded-[14px] bg-[#e8f8f5] items-center justify-center mb-5">
                          <Tag
                            className="w-5 h-5 text-[#087f70]"
                            strokeWidth={1.5}
                          />
                        </div>
                        <h2 className="text-[15px] font-semibold text-[#0b100e] mb-2">
                          No expense categories
                        </h2>
                        <p className="text-[13px] text-[#77837e] leading-5 mb-6">
                          Expense categories help you organize and control
                          spending across your company. Create your first
                          category to get started.
                        </p>
                        {canManageCategories && (
                          <button
                            onClick={() => setIsAddCategoryOpen(true)}
                            className="h-10 px-4 rounded-[9px] bg-[#087f70] text-white hover:bg-[#076b5e] transition-colors text-[13px] font-semibold flex items-center gap-2"
                          >
                            <PlusCircle className="w-4 h-4" strokeWidth={2} />
                            Create First Category
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-hidden flex flex-col">
                      <DataTable
                        embedded
                        data={filteredCategories}
                        columns={columns}
                        height="auto"
                        emptyState={
                          <EmptyState
                            icon={<Search className="w-6 h-6" />}
                            title="No expense categories found"
                            description="Try adjusting your search query to find what you're looking for."
                          />
                        }
                        onRowClick={(row) => handleViewCategory(row.id)}
                        manualPagination
                        manualFiltering
                        manualSorting
                        initialSorting={expenseTableProps.sorting}
                        onSortingChange={expenseTableProps.setSorting}
                        paginationProps={expenseTableProps.paginationProps}
                      />
                    </div>
                  )}
                </>
              )}

              {/* ════ ARCHIVED TAB ════ */}
              {activeTab === "archived" && (
                <>
                  {policiesApi.isLoading ? (
                    <div className="p-10 text-center">Fetching archived policies…</div>
                  ) : policiesApi.isError ? (
                    <EmptyState title="Could not load archived policies" description="Refresh to try again." />
                  ) : archivedPolicies.length === 0 ? (
                    <div className="flex-1 flex justify-center items-center py-16 px-6 bg-white overflow-y-auto">
                      <div className="flex flex-col items-center text-center max-w-sm">
                        <div className="flex size-12 rounded-[14px] bg-[#e8f8f5] items-center justify-center mb-5">
                          <Archive
                            className="w-5 h-5 text-[#087f70]"
                            strokeWidth={1.5}
                          />
                        </div>
                        <h2 className="text-[15px] font-semibold text-[#0b100e] mb-2">
                          No archived policies
                        </h2>
                        <p className="text-[13px] text-[#77837e] leading-5">
                          Policies that you archive will appear here for future
                          reference.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-hidden flex flex-col">
                      <DataTable
                        embedded
                        data={archivedPolicies}
                        columns={archivedColumns}
                        manualPagination
                        manualSorting
                        manualFiltering
                        initialSorting={policyTableProps.sorting}
                        onSortingChange={policyTableProps.setSorting}
                        height="auto"
                        emptyState={
                          <EmptyState
                            icon={<Search className="w-6 h-6" />}
                            title="No archived policies found"
                            description="Try adjusting your search query to find what you're looking for."
                          />
                        }
                        onRowClick={handleRowClick}
                        paginationProps={policyTableProps.paginationProps}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </>

      {/* ── Modals ── */}
      {policyType === "expense" && (
        <PolicyCreationModal
          open={isCreatePolicyOpen}
          onOpenChange={(open) => {
            setIsCreatePolicyOpen(open);
            if (!open) {
              setEditingPolicyId(null);
              setEditingDraftId(null);
            }
          }}
          onSuccess={handleCreated}
          policyId={editingPolicyId}
          initialDraftId={editingDraftId}
          initialStep={editingStep}
        />
      )}

      <AlertDialog
        open={categoryToDelete !== null}
        onOpenChange={(open) => !open && setCategoryToDelete(null)}
      >
        <AlertDialogContent className="rounded-[14px] border-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Expense Category?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this category. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeDeleteCategory}
              className="bg-red-500 hover:bg-red-600 text-white"
            >
              {deleteCategoryMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={draftToDelete !== null}
        onOpenChange={(open) => !open && setDraftToDelete(null)}
      >
        <AlertDialogContent className="rounded-[14px] border-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Draft Policy?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this drafted policy. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeDeleteDraft}
              className="bg-red-500 hover:bg-red-600 text-white"
            >
              {deleteDraftMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SimpleAddExpenseCategoryDialog
        open={isAddCategoryOpen}
        onOpenChange={setIsAddCategoryOpen}
        onSuccess={() => {
          notifySetupGuide("expense-category");
        }}
      />
      <ExpenseCategoryDetailsModal
        category={selectedCategoryDetails}
        isLoading={isCategoryDetailsLoading}
        onClose={() => {
          setSelectedCategoryDetails(null);
        }}
      />
      <PolicyDetailsModal
        policy={detailPolicy}
        onClose={() => setDetailPolicy(null)}
        onEdit={(p) => {
          handleEdit(p);
          setEditingStep(1);
          setDetailPolicy(null);
        }}
        onSubmitDraft={(p) => {
          handleEdit(p);
          setEditingStep(4);
          setDetailPolicy(null);
        }}
        onArchive={(p) => {
          handleArchive(p);
          setDetailPolicy(null);
        }}
        onDeleteDraft={(draftId) => setDraftToDelete(draftId)}
      />
      {reviewPolicy && (
        <PolicyDetailsModal
          policy={reviewPolicy}
          reviewMode
          canReview={checkIfCanApprove(reviewPolicy)}
          onClose={() => setReviewPolicy(null)}
          onEdit={() => {}}
          onArchive={() => {}}
          onDeleteDraft={() => {}}
        />
      )}
    </div>
  );
}

export default withPermissions(PoliciesPage, [
  { resource: "policy", action: "read_company" },
  { resource: "policy", action: "manage" },
  { resource: "policy", action: "read" },
  { resource: "policy.domain", action: "expense" },
  { resource: "policy.domain", action: "procurement" },
  { resource: "policy.domain", action: "all" },
]);
