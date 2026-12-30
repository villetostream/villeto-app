"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import NewExpenseHeaderAction from "@/components/expenses/NewExpenseHeaderAction";
import ExpenseTable from "@/components/expenses/table/ExpenseTable";
import {
  personalExpenseColumns,
  type PersonalExpenseRow,
} from "@/components/expenses/table/personalColumns";
import { useSearchParams, useRouter } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { usePersonalExpenses, useCompanyExpenses, useDraftExpenses, invalidateAllExpenseQueries, CompanyExpenseReport } from "@/lib/react-query/expenses";
import { PersonalExpensesSkeleton } from "@/components/expenses/PersonalExpensesSkeleton";
import { getCompanyColumns } from "@/components/expenses/table/companyColumns";
import { Search, Plus, RefreshCw } from "lucide-react";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import type { ColumnDef } from "@tanstack/react-table";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useGetExpenseCategoriesWithPoliciesApi, hasCategoryWithPolicy } from "@/queries/companies/get-expense-categories";
import { useAuthStore } from "@/stores/auth-stores";
import { useQueryClient } from "@tanstack/react-query";
import { useListStatistics, countStatistics } from "@/queries/list-summary";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import { cn } from "@/lib/utils";
import { logger } from "@/lib/logger";
import { toast } from "sonner";
import { STALE_TIMES, POLL_INTERVALS } from "@/lib/constants/stale-times";

type ExpenseTableRow = Record<string, unknown> & {
  status?: string;
  reportId?: string;
  reportName?: string;
  date?: string;
  category?: string;
  amount?: number | string;
};

function Reimbursements() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const policies = useAuthorizationPolicies();
  const authReady = policies.ready;

  // ── Scope derivation (safe: false until auth is ready) ───────────────────
  const hasTeamScope    = authReady && policies.expenses.canReadDepartment && policies.expenses.teamReportScope !== null;
  const hasCompanyScope = authReady && policies.expenses.canReadCompany;
  // ── Outer tab list (recalculated once auth is ready) ─────────────────────
  const outerTabs = useMemo(() => [
    ...(hasCompanyScope ? [{ key: "company-expenses", label: "Company Expenses" }] : []),
    ...(hasTeamScope    ? [{ key: "team-expenses",    label: "Team Expenses"    }] : []),
    { key: "personal-expenses", label: "My Expenses" },
  ], [hasCompanyScope, hasTeamScope]);

  const _defaultOuterTab = outerTabs[0]?.key ?? "personal-expenses";

  const tabFromUrl = searchParams.get("tab");
  const outerTab = useMemo(() => {
    if (!authReady) {
      return tabFromUrl ?? "personal-expenses";
    }
    if (tabFromUrl && outerTabs.some(t => t.key === tabFromUrl)) {
      return tabFromUrl;
    }
    return outerTabs[0]?.key ?? "personal-expenses";
  }, [authReady, tabFromUrl, outerTabs]);

  const categoriesApi = useGetExpenseCategoriesWithPoliciesApi({
    enabled: authReady && outerTab === "personal-expenses",
  });
  const hasApplicablePolicy = hasCategoryWithPolicy(categoriesApi.data?.data);
  const canCreatePolicy = useAuthStore((s) => s.can)("policy", "create");

  useEffect(() => {
    if (!authReady) return;
    const valid = !tabFromUrl || outerTabs.some(t => t.key === tabFromUrl);
    if (!valid && outerTabs[0]) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", outerTabs[0].key);
      router.replace(`/expenses?${params.toString()}`, { scroll: false });
    }
  }, [authReady, tabFromUrl, outerTabs, searchParams, router]);

  // ── Separate status-filter state per scope tab ───────────────────────────
  const [companyActiveTab, setCompanyActiveTab] = useState("all");
  const [teamActiveTab,    setTeamActiveTab]    = useState("all");
  const [personalActiveTab, setPersonalActiveTab] = useState("all");
  const [clientFilterActive, setClientFilterActive] = useState(false);
  
  const noopFilterChange = useCallback((_d: unknown) => {}, []);

  // ── Pagination (driven by Backend meta: page + limit default 20, max 100) ─
  const pageParam = searchParams.get("page");
  const urlPage = useMemo(() => {
    if (pageParam && /^\d+$/.test(pageParam)) {
      return Math.max(1, parseInt(pageParam, 10));
    }
    return 1;
  }, [pageParam]);

  const [companyPage, setCompanyPage] = useState(1);
  const [teamPage, setTeamPage] = useState(1);
  const [personalPage, setPersonalPage] = useState(urlPage);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    setPersonalPage(urlPage);
  }, [urlPage]);

  const updatePersonalPage = useCallback(
    (nextPage: number) => {
      const safeNext = Math.max(1, nextPage);
      setPersonalPage(safeNext);
      const params = new URLSearchParams(searchParams.toString());
      if (safeNext > 1) {
        params.set("page", String(safeNext));
      } else {
        params.delete("page");
      }
      router.replace(`/expenses?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  // Persist current tab + page for back-navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const activePage =
      outerTab === "company-expenses"
        ? companyPage
        : outerTab === "team-expenses"
          ? teamPage
          : personalPage;
    sessionStorage.setItem("expensesReturnTab", outerTab);
    sessionStorage.setItem("expensesReturnPage", String(activePage));
  }, [outerTab, companyPage, teamPage, personalPage]);

  const handleTabChange = (value: string) => {
    setClientFilterActive(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", value);
    if (value === "personal-expenses" && personalPage > 1) {
      params.set("page", String(personalPage));
    } else {
      params.delete("page");
    }
    router.replace(`/expenses?${params.toString()}`, { scroll: false });
  };

  // ── Data ──────────────────────────────────────────────────────────────────
  const formatDate = (dateString: string): string => {
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric", month: "short", day: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  const queryClient = useQueryClient();

  const queryOptions = {
    refetchInterval: POLL_INTERVALS.ACTIVE_LIST,
    staleTime: STALE_TIMES.LIVE,
  };

  const statusParamForTab = (tabKey: string): string | undefined => {
    switch (tabKey) {
      case "pending":
        return "submitted";
      case "approved":
        return "approved";
      case "rejected":
        return "rejected";
      case "paid":
        return "paid";
      default:
        return undefined;
    }
  };

  const effectiveLimit = clientFilterActive ? 100 : pageSize;
  const isPersonalTab = outerTab === "personal-expenses";
  const isPersonalDraftOnly = personalActiveTab === "draft";
  const personalStatusParam = statusParamForTab(personalActiveTab);
  const companyStatusParam = statusParamForTab(companyActiveTab);
  const teamStatusParam = statusParamForTab(teamActiveTab);

  const {
    data: personalExpensesData,
    isLoading: isLoadingPersonalExpenses,
    isFetching: isFetchingPersonalExpenses,
    error: personalExpensesError,
    refetch: refetchPersonalExpenses,
  } = usePersonalExpenses(
    clientFilterActive ? 1 : personalPage,
    effectiveLimit,
    personalStatusParam,
    undefined,
    undefined,
    isPersonalTab && !isPersonalDraftOnly,
    queryOptions,
  );

  // When viewing the Draft tab (or All tab page 1), fetch a full page of drafts;
  // on other status tabs, fetch limit=1 strictly for `meta.totalCount` on the Draft KPI card.
  const shouldFetchFullDraftPage =
    isPersonalTab &&
    (isPersonalDraftOnly ||
      (personalActiveTab === "all" && (clientFilterActive || personalPage === 1)));
  const {
    data: draftExpensesData,
    isLoading: isLoadingDrafts,
    isFetching: isFetchingDrafts,
  } = useDraftExpenses(
    isPersonalDraftOnly && !clientFilterActive ? personalPage : 1,
    shouldFetchFullDraftPage ? effectiveLimit : 1,
    undefined,
    undefined,
    { ...queryOptions, enabled: authReady && isPersonalTab },
  );

  const {
    data: companyExpensesData,
    isLoading: isLoadingCompanyExpenses,
    isFetching: isFetchingCompanyExpenses,
    error: companyExpensesError,
    refetch: refetchCompanyExpenses,
  } = useCompanyExpenses(
    clientFilterActive ? 1 : companyPage,
    effectiveLimit,
    "company",
    undefined,
    undefined,
    hasCompanyScope && outerTab === "company-expenses",
    queryOptions,
    companyStatusParam,
  );

  const {
    data: teamExpensesData,
    isLoading: isLoadingTeamExpenses,
    isFetching: isFetchingTeamExpenses,
    error: teamExpensesError,
    refetch: refetchTeamExpenses,
  } = useCompanyExpenses(
    clientFilterActive ? 1 : teamPage,
    effectiveLimit,
    policies.expenses.teamReportScope ?? "team",
    undefined,
    undefined,
    hasTeamScope && outerTab === "team-expenses",
    queryOptions,
    teamStatusParam,
  );

  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const isRefreshing =
    isManualRefreshing ||
    isFetchingCompanyExpenses ||
    isFetchingTeamExpenses ||
    isFetchingPersonalExpenses ||
    isFetchingDrafts;

  const handleRefresh = async () => {
    setIsManualRefreshing(true);
    try {
      // Refresh enabled observers once; leave inactive views stale for next use.
      await invalidateAllExpenseQueries(queryClient, {
        cancelRefetch: false,
        throwOnError: true,
      });
      toast.success("Expenses refreshed successfully");
    } catch (err) {
      logger.error("Failed to refresh expenses:", err);
      toast.error("Failed to refresh expenses");
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const RefreshButton = ({ className }: { className?: string }) => (
    <button
      type="button"
      onClick={handleRefresh}
      disabled={isRefreshing}
      title="Refresh expenses"
      aria-label="Refresh expenses"
      className={cn(
        "h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
        className,
      )}
    >
      <RefreshCw className={cn("w-3.5 h-3.5 text-[#087f70]", isRefreshing && "animate-spin")} />
      <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
    </button>
  );

  const isLoadingCompany = isLoadingCompanyExpenses && hasCompanyScope;
  const isLoadingTeam    = isLoadingTeamExpenses    && hasTeamScope;

  const personalExpenses = useMemo<PersonalExpenseRow[]>(() => {
    const regularReports = isPersonalDraftOnly
      ? []
      : personalExpensesData?.reports || [];
    const draftReports =
      isPersonalDraftOnly ||
      (personalActiveTab === "all" && (clientFilterActive || personalPage === 1))
        ? draftExpensesData?.reports || []
        : [];
    
    // Merge drafts and regular expenses for the active tab
    const combined = [...regularReports, ...draftReports];

    const sorted = combined.sort((a, b) =>
      Math.max(new Date(b.createdAt).getTime(), new Date(b.updatedAt).getTime()) -
      Math.max(new Date(a.createdAt).getTime(), new Date(a.updatedAt).getTime()),
    );
    return sorted.map(r => ({
      date: formatDate(r.createdAt),
      reportName: r.reportTitle,
      category: r.costCenter?.trim() || "Uncategorized",
      amount: r.totalAmount,
      status: r.status,
      // For draft records, fall back to draftId if reportId is undefined
      reportId: r.reportId || (r as any).draftId || "",
    }));
  }, [
    isPersonalDraftOnly,
    personalActiveTab,
    clientFilterActive,
    personalPage,
    personalExpensesData,
    draftExpensesData,
  ]);

  const personalServerPagination = useMemo(() => {
    if (isPersonalDraftOnly) {
      const meta = draftExpensesData?.meta;
      return {
        page: personalPage,
        currentPage: meta?.currentPage ?? personalPage,
        pageSize,
        totalCount: meta?.totalCount ?? personalExpenses.length,
        totalPages: meta?.totalPages,
        onPageChange: updatePersonalPage,
        onPageSizeChange: setPageSize,
      };
    }
    const meta = personalExpensesData?.meta;
    const draftCount =
      personalActiveTab === "all" ? (draftExpensesData?.meta?.totalCount ?? 0) : 0;
    const totalCount = (meta?.totalCount ?? personalExpenses.length) + draftCount;
    const totalPages =
      personalActiveTab === "all" && draftCount > 0
        ? Math.max(meta?.totalPages ?? 1, Math.ceil(totalCount / pageSize))
        : meta?.totalPages;
    return {
      page: personalPage,
      currentPage: meta?.currentPage ?? personalPage,
      pageSize,
      totalCount,
      totalPages,
      onPageChange: updatePersonalPage,
      onPageSizeChange: setPageSize,
    };
  }, [
    isPersonalDraftOnly,
    personalActiveTab,
    personalPage,
    pageSize,
    personalExpenses.length,
    personalExpensesData?.meta,
    draftExpensesData?.meta,
    updatePersonalPage,
  ]);

  const companyExpenses = useMemo<CompanyExpenseReport[]>(() => {
    if (!companyExpensesData?.reports) return [];
    return [...companyExpensesData.reports].sort((a, b) =>
      Math.max(new Date(b.createdAt).getTime(), new Date(b.updatedAt).getTime()) -
      Math.max(new Date(a.createdAt).getTime(), new Date(a.updatedAt).getTime()),
    );
  }, [companyExpensesData]);

  const teamExpenses = useMemo<CompanyExpenseReport[]>(() => {
    if (!teamExpensesData?.reports) return [];
    return [...teamExpensesData.reports].sort((a, b) =>
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }, [teamExpensesData]);

  const companyStats = useListStatistics(
    "reports",
    QUERY_KEYS.expenses.reports("company"),
    { scope: "company" },
    hasCompanyScope && outerTab === "company-expenses",
  );
  const teamScope = policies.expenses.teamReportScope ?? "team";
  const teamStats = useListStatistics(
    "reports",
    QUERY_KEYS.expenses.reports(teamScope),
    { scope: teamScope },
    hasTeamScope && outerTab === "team-expenses",
  );
  const ownStats = useListStatistics("reports", QUERY_KEYS.expenses.reports("own"), { scope: "own" }, authReady && outerTab === "personal-expenses");
  const calculateStats = (scope: "team" | "company") => {
    const buckets = scope === "company" ? companyStats.data : teamStats.data;
    return {
      totalExpenses: countStatistics(buckets),
      pendingApprovals: countStatistics(buckets, ["submitted"]),
      approvedExpenses: countStatistics(buckets, ["approved", "paid"]),
      rejectedExpenses: countStatistics(buckets, ["rejected", "declined"]),
      paidExpenses: countStatistics(buckets, ["paid"]),
    };
  };
  const personalStats = {
    all: countStatistics(ownStats.data) + (draftExpensesData?.meta?.totalCount ?? 0),
    pending: countStatistics(ownStats.data, ["submitted", "pending", "pending_policy_check"]),
    draft: draftExpensesData?.meta?.totalCount ?? 0,
    approved: countStatistics(ownStats.data, ["approved"]),
    paid: countStatistics(ownStats.data, ["paid"]),
    rejected: countStatistics(ownStats.data, ["rejected", "declined"]),
  };

  // ── Status filter tabs (shared definition) ────────────────────────────────
  const personalStatusTabs = [
    { key: "all",      label: "All",            filter: null as string | null },
    { key: "pending",  label: "Pending Review", filter: "submitted" },
    { key: "approved", label: "Approved",       filter: "approved" },
    { key: "rejected", label: "Rejected",       filter: "rejected" },
    { key: "paid",     label: "Paid",           filter: "paid" },
    { key: "draft",    label: "Draft",          filter: "draft" },
  ];

  // Status tabs for company/team views — excludes Draft (drafts are personal-only)
  const companyStatusTabs = [
    { key: "all",      label: "All",               filter: null as string | null },
    { key: "pending",  label: "Awaiting Approval", filter: "submitted" },
    { key: "approved", label: "Approved",          filter: "approved" },
    { key: "rejected", label: "Rejected",          filter: "rejected" },
    { key: "paid",     label: "Paid",              filter: "paid" },
  ];

  /** Counts cover all authorized reports, independent of the loaded page. */
  const companyPendingCount = countStatistics(companyStats.data, ["submitted"]);
  const teamPendingCount = countStatistics(teamStats.data, ["submitted"]);


  // ── Render helpers ────────────────────────────────────────────────────────
  const renderCompanyExpenseTab = ({
    data,
    isLoading,
    isLoadingExpenses,
    error,
    refetch,
    onFilterChange,
    scope,
    activeTab,
    setActiveTab,
    pendingCount,
    meta,
    currentPage,
    onPageChange,
  }: {
    data: CompanyExpenseReport[];
    isLoading: boolean;
    isLoadingExpenses: boolean;
    error: unknown;
    refetch: () => void;
    onFilterChange: (d: unknown) => void;
    scope: "team" | "company";
    activeTab: string;
    setActiveTab: (v: string) => void;
    pendingCount: number;
    meta?: {
      totalCount: number;
      totalPages: number;
      currentPage: number;
      limit: number;
    };
    currentPage: number;
    onPageChange: (nextPage: number) => void;
  }) => {
    const localStats = calculateStats(scope);
    const activeStatusFilter =
      companyStatusTabs.find((t) => t.key === activeTab)?.filter ?? null;

    const handleStatusTabChange = (nextTab: string) => {
      setActiveTab(nextTab);
      onPageChange(1);
    };

    const countByKey: Record<string, number> = {
      all: localStats.totalExpenses,
      pending: localStats.pendingApprovals,
      approved: localStats.approvedExpenses,
      rejected: localStats.rejectedExpenses,
      paid: localStats.paidExpenses,
    };

    const statusTabsBar = (
      <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
        {companyStatusTabs.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = countByKey[tab.key] ?? 0;
          const showUrgentBadge =
            tab.key === "pending" && scope === "team" && pendingCount > 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleStatusTabChange(tab.key)}
              className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                  : "text-[#68726d] hover:text-[#0b100e]"
              }`}
            >
              <span>{tab.label}</span>
              {!isLoadingExpenses && (
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none ${
                    showUrgentBadge
                      ? "bg-[#d33d44] text-white"
                      : isActive
                        ? "bg-[#e7f6f2] text-[#087f70]"
                        : "bg-black/[0.06] text-[#52605b]"
                  }`}
                >
                  {showUrgentBadge
                    ? pendingCount > 99
                      ? "99+"
                      : pendingCount
                    : count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );

    return (
      <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden">
        {!authReady ? (
          <PersonalExpensesSkeleton showStats={false} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : (
          <ExpenseTable
            toolbarLeft={statusTabsBar}
            isLoading={isLoading}
            actionButton={<RefreshButton />}
            statusFilter={activeStatusFilter}
            serverStatusFiltered={true}
            onClientFilterActiveChange={setClientFilterActive}
            serverPagination={{
              page: currentPage,
              currentPage: meta?.currentPage ?? currentPage,
              pageSize,
              totalCount: meta?.totalCount ?? data.length,
              totalPages: meta?.totalPages,
              onPageChange,
              onPageSizeChange: setPageSize,
            }}
            data={data as unknown as ExpenseTableRow[]}
            columnsOverride={getCompanyColumns(scope) as ColumnDef<ExpenseTableRow>[]}
            onFilteredDataChange={onFilterChange}
            emptyState={
              <div className="w-full flex justify-center flex-col items-center pb-4">
                <EmptyState
                  icon={<Search className="w-6 h-6" />}
                  title="No expenses found"
                  description="Try switching to a different status tab or adjusting your filters."
                />
              </div>
            }
            scope={scope}
          />
        )}
      </div>
    );
  };

  const renderPersonalExpenseTab = () => {
    const activeStatusFilter =
      personalStatusTabs.find((t) => t.key === personalActiveTab)?.filter ?? null;

    const personalCountByKey: Record<string, number> = {
      all: personalStats.all,
      pending: personalStats.pending,
      approved: personalStats.approved,
      rejected: personalStats.rejected,
      paid: personalStats.paid,
      draft: personalStats.draft,
    };

    const statusTabsBar = (
      <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
        {personalStatusTabs.map((tab) => {
          const isActive = personalActiveTab === tab.key;
          const count = personalCountByKey[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setPersonalActiveTab(tab.key);
                updatePersonalPage(1);
              }}
              className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                  : "text-[#68726d] hover:text-[#0b100e]"
              }`}
            >
              <span>{tab.label}</span>
              {!isLoadingPersonalExpenses && (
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
    );

    return (
      <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden w-full h-full">
        {!authReady ? (
          <PersonalExpensesSkeleton showStats={false} />
        ) : personalExpensesError ? (
          <ErrorState error={personalExpensesError} onRetry={refetchPersonalExpenses} />
        ) : (
          <ExpenseTable
            toolbarLeft={statusTabsBar}
            isLoading={
              isPersonalDraftOnly
                ? isLoadingDrafts
                : isLoadingPersonalExpenses ||
                  (personalActiveTab === "all" && personalPage === 1 && isLoadingDrafts)
            }
            actionButton={<RefreshButton />}
            statusFilter={activeStatusFilter}
            serverStatusFiltered={true}
            onClientFilterActiveChange={setClientFilterActive}
            serverPagination={personalServerPagination}
            data={personalExpenses as ExpenseTableRow[]}
            columnsOverride={personalExpenseColumns as ColumnDef<ExpenseTableRow>[]}
            emptyState={
              <div className="w-full flex justify-center flex-col items-center pb-4">
                <EmptyState
                  icon={<Search className="w-6 h-6" />}
                  title="No expenses found"
                  description="Try switching to a different status tab or adjusting your filters."
                />
                {policies.expenses.canCreate && (
                  <button
                    onClick={() => {
                      if (!hasApplicablePolicy) {
                        toast.error(
                          canCreatePolicy
                            ? "No expense policy has been attached to any category yet. Please set up a policy before creating a report."
                            : "You cannot create an expense report because no expense policy has been set up yet. Please contact your administrator."
                        );
                        return;
                      }
                      const params = new URLSearchParams(searchParams.toString());
                      params.set("openAddReport", "true");
                      router.push(`/expenses?${params.toString()}`);
                    }}
                    className="flex items-center gap-2 h-9 px-4 rounded-[8px] bg-[#087f70] text-white text-[13px] font-semibold hover:bg-[#076b5e] transition-colors mt-4 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Create your first expense
                  </button>
                )}
              </div>
            }
            page={personalPage}
          />
        )}
      </div>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const isPersonalOnly = !hasCompanyScope && !hasTeamScope;

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {isPersonalOnly ? (
        <>
          <NewExpenseHeaderAction />
          {renderPersonalExpenseTab()}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="inline-flex rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
              {outerTabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleTabChange(t.key)}
                  className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                    outerTab === t.key
                      ? "bg-[#087f70] text-white shadow-xs"
                      : "text-[#68726d] hover:text-[#10231d]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <NewExpenseHeaderAction />
          </div>

          {hasCompanyScope && outerTab === "company-expenses" &&
            renderCompanyExpenseTab({
              data: companyExpenses,
              isLoading: isLoadingCompany,
              isLoadingExpenses: isLoadingCompanyExpenses,
              error: companyExpensesError,
              refetch: refetchCompanyExpenses,
              onFilterChange: noopFilterChange,
              scope: "company",
              activeTab: companyActiveTab,
              setActiveTab: setCompanyActiveTab,
              pendingCount: companyPendingCount,
              meta: companyExpensesData?.meta,
              currentPage: companyPage,
              onPageChange: setCompanyPage,
            })}

          {hasTeamScope && outerTab === "team-expenses" &&
            renderCompanyExpenseTab({
              data: teamExpenses,
              isLoading: isLoadingTeam,
              isLoadingExpenses: isLoadingTeamExpenses,
              error: teamExpensesError,
              refetch: refetchTeamExpenses,
              onFilterChange: noopFilterChange,
              scope: "team",
              activeTab: teamActiveTab,
              setActiveTab: setTeamActiveTab,
              pendingCount: teamPendingCount,
              meta: teamExpensesData?.meta,
              currentPage: teamPage,
              onPageChange: setTeamPage,
            })}

          {outerTab === "personal-expenses" && renderPersonalExpenseTab()}
        </>
      )}
    </div>
  );
}

export default withPermissions(Reimbursements, [
  { resource: "expense.report", action: "read_own" },
  { resource: "expense.report", action: "read_department" },
  { resource: "expense.report", action: "read_company" },
]);
