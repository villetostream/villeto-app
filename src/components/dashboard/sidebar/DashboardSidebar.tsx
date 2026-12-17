"use client";

import { useListStatistics, countStatistics } from "@/queries/list-summary";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import { workspaceQueryKey } from "@/features/entity-workspace/store";

import { cn } from "@/lib/utils";
import { ChevronDown, PanelLeftOpen, PanelLeftClose } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactElement, useEffect, useState } from "react";
import { useTourStore } from "@/stores/useTourStore";
import { useQuery } from "@tanstack/react-query";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../../ui/collapsible";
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
import { useAuthStore } from "@/stores/auth-stores";
import { Logout } from "iconsax-reactjs";
import { NavItem, navigationItems } from "./sidebar-constants";
import { useAxios } from "@/hooks/useAxios";
import { Skeleton } from "@/components/ui/skeleton";
import { logger } from "@/lib/logger";
import { STALE_TIMES, POLL_INTERVALS } from "@/lib/constants/stale-times";
import { useGetPurchaseRequests } from "@/queries/procurement/purchase-requests";
import { usePurchaseOrders, useConfirmationOrders } from "@/queries/procurement/purchase-orders";
import { usePoChangeRequests } from "@/queries/procurement/po-change-requests";
import {
  needsReceiptConfirmation,
  needsCompanyExceptionDecision,
} from "@/lib/types/purchase-request-helpers";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { logoutAndRedirect } from "@/lib/logout";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { EntityWorkspaceSwitcher } from "@/features/entity-workspace/EntityWorkspaceSwitcher";

function CollapsedNavTooltip({
  label,
  show,
  children,
}: {
  label: string;
  show: boolean;
  children: ReactElement;
}) {
  if (!show) return children;

  return (
    <Tooltip delayDuration={120}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={8}
        className="rounded-[6px] border border-white/[0.08] bg-[#0b1f1a] px-2.5 py-1 text-[11px] font-medium text-white shadow-[0_5px_15px_rgba(0,0,0,0.3)] [&>svg]:hidden"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function DashboardSidebar({
  isProfileLoading = false,
}: {
  isProfileLoading?: boolean;
}) {
  const location = usePathname();
  const searchParams = useSearchParams();
  const policies = useAuthorizationPolicies();
  const [expandedMenus, setExpandedMenus] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      const p = window.location.pathname;
      if (p.startsWith("/expenses") || p === "/cards/demo/transactions") return ["Expenses"];
      if (p.startsWith("/cards") && p !== "/cards/demo/transactions" && p !== "/cards/demo/inbox")
        return ["Cards"];
      if (p.startsWith("/procurement")) return ["Procurement"];
      if (p.startsWith("/settings")) return ["Settings"];
      if (p.startsWith("/policies")) return ["Policies"];
      if (p.startsWith("/bill-pay")) return ["Bill Pay"];
      if (p.startsWith("/vendors")) return ["Vendors"];
    }
    return [];
  });

  const can = useAuthStore((state) => state.can);
  const user = useAuthStore((state) => state.user);
  const isAuthLoading =
    useAuthStore((state) => state.isLoading) || isProfileLoading;
  const axios = useAxios();
  const { state, setOpen, isMobile, toggleSidebar } = useSidebar();
  const isTourActive = useTourStore((s) => s.isTourActive);

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const isExpanded = isMobile || state === "expanded";

  // ── Force sidebar open for the entire duration of the tour ──
  useEffect(() => {
    if (isTourActive) setOpen(true);
  }, [isTourActive, state, setOpen]);

  const [syncedLocation, setSyncedLocation] = useState(location);
  const [expandedNestedMenus, setExpandedNestedMenus] = useState<string[]>([
    "Architecture Demo",
  ]);

  if (location !== syncedLocation) {
    setSyncedLocation(location);
    if (location.startsWith("/expenses") || location === "/cards/demo/transactions")
      setExpandedMenus(["Expenses"]);
    else if (
      location.startsWith("/cards") &&
      location !== "/cards/demo/transactions" &&
      location !== "/cards/demo/inbox"
    )
      setExpandedMenus(["Cards"]);
    else if (location.startsWith("/procurement"))
      setExpandedMenus(["Procurement"]);
    else if (location.startsWith("/settings")) setExpandedMenus(["Settings"]);
    else if (location.startsWith("/policies")) setExpandedMenus(["Policies"]);
<<<<<<< Updated upstream
    else if (location.startsWith("/vendors")) setExpandedMenus(["Vendors"]);
=======
>>>>>>> Stashed changes
    else if (location.startsWith("/bill-pay")) {
      setExpandedMenus(["Bill Pay"]);
      if (location.startsWith("/bill-pay/demo")) {
        setExpandedNestedMenus((prev) =>
          prev.includes("Architecture Demo") ? prev : [...prev, "Architecture Demo"],
        );
      }
    }
  }

  const { data: companyData, isLoading: isQueryLoading } = useQuery({
    queryKey: workspaceQueryKey(["company", user?.companyId, user?.userId]),
    queryFn: async () => {
      if (!user?.userId) return null;
      if (user.companyId) {
        try {
          const res = await axios.get(`/companies/${user.companyId}`);
          const data = res?.data?.data || res?.data;
          if (data) return data;
        } catch (error) {
          logger.error("Primary company fetch failed:", error);
        }
      }
      try {
        const fall = await axios.get("/users/me", { params: { view: "bootstrap" } });
        return fall?.data?.data?.company || fall?.data?.company || null;
      } catch (err) {
        logger.error("Fallback /users/me fetch failed:", err);
        return null;
      }
    },
    enabled: !!user?.userId && !user?.company,
    staleTime: STALE_TIMES.SESSION,
  });

  const businessLogo = user?.company?.logoUrl ?? companyData?.logoUrl ?? null;
  const businessName =
    user?.company?.companyName ??
    user?.company?.businessName ??
    companyData?.companyName ??
    companyData?.businessName ??
    null;
  const loading = isQueryLoading && !businessLogo && !businessName;

  const toggleMenu = (label: string) => {
    setExpandedMenus((prev) => (prev.includes(label) ? [] : [label]));
  };

  const isActive = (href: string) => {
    const basePath = href.split("?")[0];
    if (basePath === "/dashboard") return location === basePath;
    if (basePath === "/procurement") return location === basePath;

    if (location === "/settings/personal-settings") {
      const activeTab = searchParams.get("tab");
      if (basePath === "/settings/company-settings")
        return activeTab === "company-profile";
      if (basePath === "/settings/personal-settings")
        return activeTab === "my-profile" || !activeTab;
    }

    if (basePath === "/expenses") {
      if (
        location.startsWith("/expenses/reimbursements") ||
        location.startsWith("/expenses/card-transactions") ||
        location.startsWith("/expenses/travel")
      )
        return false;
      return location.startsWith(basePath);
    }

    if (basePath === "/vendors") {
      if (location.startsWith("/vendors/master")) return false;
      if (location.startsWith("/vendors/") && searchParams.get("from") === "master")
        return false;
      return location === "/vendors" || location.startsWith("/vendors/");
    }

    if (basePath === "/vendors/master") {
      if (location.startsWith("/vendors/") && searchParams.get("from") === "master")
        return true;
      return location === "/vendors/master" || location.startsWith("/vendors/master");
    }

    if (basePath === "/bill-pay") {
      if (
        location.startsWith("/bill-pay/payments") ||
        location.startsWith("/bill-pay/mailbox") ||
        location.startsWith("/bill-pay/settings") ||
        location.startsWith("/bill-pay/demo")
      )
        return false;
      return location.startsWith(basePath);
    }

<<<<<<< Updated upstream
    if (basePath.startsWith("/cards/demo")) {
      return location === basePath;
    }

=======
>>>>>>> Stashed changes
    if (basePath.startsWith("/bill-pay/demo")) {
      if (href.includes("?")) {
        const currentTab = searchParams.get("tab");
        const targetTab = href.split("?tab=")[1]?.split("&")[0];
        if (basePath === location) {
          if (!targetTab && !currentTab) return true;
          return currentTab === targetTab;
        }
        return false;
      }
      if (href === "/bill-pay/demo") {
        const currentTab = searchParams.get("tab");
        return location === "/bill-pay/demo" && (!currentTab || currentTab === "standard");
      }
      return location === basePath;
    }

    if (href.includes("?")) {
      const currentTab = searchParams.get("tab");
      const targetTab = href.split("?tab=")[1]?.split("&")[0];
      if (basePath === location) {
        if (!targetTab && !currentTab) return true;
        return currentTab === targetTab;
      }
      return false;
    }

    if (href === "/bill-pay/demo") {
      const currentTab = searchParams.get("tab");
      return location === "/bill-pay/demo" && (!currentTab || currentTab === "standard");
    }

    return location.startsWith(basePath);
  };

  const hasNavPermission = (permissions: NavItem["permissions"]): boolean => {
    if (!permissions || permissions.length === 0) return true;
    return permissions.some((p) => can(p.resource, p.action));
  };

  const canViewCompanyExpenses =
    policies.expenses.reportScope === "company" ||
    policies.expenses.reportScope === "team";

  // ── Badge Counts ──
  // Badges are secondary UI — defer them by 3 s after mount so the
  // primary page content (dashboard / whatever the user navigated to)
  // gets the concurrency slots first.
  const [badgesReady, setBadgesReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setBadgesReady(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  const canApprovePR = policies.purchaseRequests.canApprove;
  const canConvertPR = policies.purchaseRequests.canConvertToPurchaseOrder;
  const isExplicitPRManager = policies.purchaseRequests.canReadDepartment;
  const prListScope = policies.purchaseRequests.listScope || "own";

  const showPRApprovalCount = canApprovePR && isExplicitPRManager;
  const { data: prApprovalData } = useGetPurchaseRequests(
    { scope: "team", view: "count", status: "submitted", requiresMyApproval: true },
    { enabled: showPRApprovalCount && badgesReady, select: (d) => d.meta?.totalCount ?? 0 },
  );
  const prAwaitingCount = showPRApprovalCount
    ? ((prApprovalData as unknown as number) ?? 0)
    : 0;

  const { data: prConversionData } = useGetPurchaseRequests(
    { scope: prListScope, view: "count", status: "approved", requiresMyConversion: true },
    { enabled: canConvertPR && badgesReady, select: (d) => d.meta?.totalCount ?? 0 },
  );
  const prReadyForPOCount = canConvertPR
    ? ((prConversionData as unknown as number) ?? 0)
    : 0;

  const { data: prPartialConversionData } = useGetPurchaseRequests(
    {
      scope: prListScope,
      view: "count",
      status: "partially_converted",
      requiresMyConversion: true,
    },
    { enabled: canConvertPR && badgesReady, select: (d) => d.meta?.totalCount ?? 0 },
  );
  const prPartialPOCount = canConvertPR
    ? ((prPartialConversionData as unknown as number) ?? 0)
    : 0;
  const totalPRActionCount =
    prAwaitingCount + prReadyForPOCount + prPartialPOCount;

  const canApprovePO = policies.purchaseOrders.canApprove;
  const isExplicitPOManager = policies.purchaseOrders.canReadDepartment;
  const showPOApprovalCount = canApprovePO && isExplicitPOManager;

  const { data: poApprovalData } = usePurchaseOrders(
    1,
    1,
    "pending_approval",
    undefined,
    undefined,
    "team",
    { view: "count", enabled: showPOApprovalCount && badgesReady, select: (d) => d.meta?.totalCount ?? 0 },
  );
  const totalPOActionCount = showPOApprovalCount
    ? ((poApprovalData as unknown as number) ?? 0)
    : 0;

  const canReceivePO = policies.purchaseOrders.canReceive;

  // Fetch the confirmation queue (shared query key with confirmation/page.tsx)
  // and count only POs that actually need receipt confirmation or a company
  // exception decision (excluding phantom quantityAwaitingReceipt after resolved disputes).
  const { data: confirmationData } = useConfirmationOrders(
    { limit: 100 },
    { enabled: canReceivePO && badgesReady, refetchInterval: POLL_INTERVALS.BADGE, staleTime: STALE_TIMES.LIVE },
  );
  const totalConfirmationCount = canReceivePO
    ? (confirmationData?.data ?? []).filter(
        (po) => needsReceiptConfirmation(po) || needsCompanyExceptionDecision(po),
      ).length
    : 0;

  const canReviewPoChanges =
    policies.purchaseOrders.canApprove ||
    policies.purchaseOrders.canReadCompany;

  const { data: poChangeData } = usePoChangeRequests(
    { status: "pending_review", limit: 1 },
    { enabled: canReviewPoChanges && badgesReady, refetchInterval: POLL_INTERVALS.BADGE, staleTime: STALE_TIMES.LIVE }
  );
  const totalPoChangeCount = poChangeData?.meta?.totalCount ?? 0;

  const expenseScope = policies.expenses.reportScope;
  const isExpenseManager = expenseScope !== "own";
  const expenseCounts = useListStatistics("reports", QUERY_KEYS.expenses.reports(expenseScope || "own"),
    { scope: expenseScope }, isExpenseManager && badgesReady, POLL_INTERVALS.BADGE);
  const totalExpenseActionCount = countStatistics(expenseCounts.data, ["submitted"]);


  const filterItems = (items: NavItem[]): NavItem[] => {
    return items
      .map((item) => {
        const currentItem = { ...item };
        if (currentItem.href === "/expenses") {
          currentItem.href = canViewCompanyExpenses
            ? "/expenses?tab=company-expenses"
            : "/expenses?tab=personal-expenses";
          if (totalExpenseActionCount > 0)
            currentItem.badge = totalExpenseActionCount.toString();
        }
        if (currentItem.href === "/procurement") {
          const totalProcurement =
            totalPRActionCount + totalPOActionCount + totalConfirmationCount + totalPoChangeCount;
          if (totalProcurement > 0)
            currentItem.badge = totalProcurement.toString();
        }
        if (currentItem.subItems) {
          const filteredSubs = currentItem.subItems
            .map((sub) => {
              const currentSub = { ...sub };
              if (currentSub.subItems && currentSub.subItems.length > 0) {
                currentSub.subItems = currentSub.subItems.filter((n) =>
                  hasNavPermission(n.permissions),
                );
              }
              if (currentSub.label === "All Expenses") {
                if (!canViewCompanyExpenses) currentSub.label = "My Expenses";
                currentSub.href = canViewCompanyExpenses
                  ? "/expenses?tab=company-expenses"
                  : "/expenses?tab=personal-expenses";
                if (totalExpenseActionCount > 0)
                  currentSub.badge = totalExpenseActionCount.toString();
              }
              if (
                currentSub.label === "Purchase Requests" &&
                totalPRActionCount > 0
              )
                currentSub.badge = totalPRActionCount.toString();
              if (
                currentSub.label === "Purchase Orders" &&
                totalPOActionCount > 0
              )
                currentSub.badge = totalPOActionCount.toString();
              if (
                currentSub.label === "PO Change Requests" &&
                totalPoChangeCount > 0
              )
                currentSub.badge = totalPoChangeCount.toString();
              if (
                currentSub.label === "Confirmation" &&
                totalConfirmationCount > 0
              )
                currentSub.badge = totalConfirmationCount.toString();
              return currentSub;
            })
            .filter((sub) => {
              if (
                sub.href === "/settings/entities" ||
                sub.label === "Entities" ||
                sub.label === "Legal Entities"
              ) {
                return policies.legalEntities.canManage;
              }
              return hasNavPermission(sub.permissions);
            });
          if (
            !hasNavPermission(currentItem.permissions) &&
            filteredSubs.length === 0
          )
            return null;
          if (currentItem.label === "Vendors" && filteredSubs.length <= 1) {
            currentItem.href = filteredSubs[0]?.href || "/vendors";
            delete currentItem.subItems;
          } else {
            currentItem.subItems = filteredSubs;
          }
          return currentItem;
        } else {
          if (!hasNavPermission(currentItem.permissions)) return null;
          return currentItem;
        }
      })
      .filter(Boolean) as NavItem[];
  };

  const filteredNavigationItems = filterItems(navigationItems);

  // Render the logo in expanded mode
  const renderLogo = () => {
    if (loading) return <Skeleton className="w-full h-full rounded-[6px]" />;
    if (businessLogo)
      return (
        <Image
          src={businessLogo}
          alt="Business Logo"
          width={32}
          height={32}
          className="w-full h-full object-contain rounded-[6px]"
          unoptimized={
            businessLogo.startsWith("data:") || businessLogo.startsWith("http")
          }
        />
      );
    return (
      <div className="w-full h-full rounded-[6px] bg-[#e7f6f2] flex items-center justify-center shrink-0">
        <span className="text-[13px] font-bold text-[#087f70]">
          {businessName?.charAt(0).toUpperCase() || "B"}
        </span>
      </div>
    );
  };

  const renderCollapsedLogo = () => {
    if (loading) return <Skeleton className="w-8 h-8 rounded-[6px]" />;
    if (businessLogo)
      return (
        <Image
          src={businessLogo}
          alt={businessName || "Business Logo"}
          width={32}
          height={32}
          className="w-8 h-8 object-contain rounded-[6px]"
          unoptimized={
            businessLogo.startsWith("data:") || businessLogo.startsWith("http")
          }
        />
      );
    return (
      <div className="w-8 h-8 rounded-[6px] bg-[#e7f6f2] flex items-center justify-center shrink-0">
        <span className="text-[13px] font-bold text-[#087f70]">
          {businessName?.charAt(0).toUpperCase() || "B"}
        </span>
      </div>
    );
  };

  const renderBadge = (badge: string | undefined, collapsed = false) => {
    if (!badge) return null;
    return (
      <span
        className={cn(
          "flex items-center justify-center rounded-full bg-[#ff7b6b] text-white font-bold leading-none shadow-[0_2px_8px_rgba(255,123,107,0.25)]",
          collapsed
            ? "absolute -top-1 -right-1 min-w-[14px] h-[14px] px-[3px] text-[8px]"
            : "ml-auto min-w-[18px] h-[18px] px-1.5 text-[10px] group-data-[collapsible=icon]:hidden",
        )}
      >
        {Number(badge) > 99 ? "99+" : badge}
      </span>
    );
  };

  const renderMenuItem = (item: NavItem) => {
    const hasExpandable = item.subItems && item.subItems.length > 0;

    if (hasExpandable) {
      const isOpen = expandedMenus.includes(item.label);
      const isGroupActive =
        item.subItems?.some((sub) => sub.href && isActive(sub.href)) ||
        isActive(item.href);

      return (
        <SidebarMenuItem key={item.label}>
          <Collapsible
            open={isOpen}
            onOpenChange={() => toggleMenu(item.label)}
          >
            <CollapsedNavTooltip label={item.label} show={!isExpanded}>
              <CollapsibleTrigger asChild>
                <button
                  className={cn(
                    "group/nav relative flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] transition-all duration-150",
                    isGroupActive
                      ? "bg-white/[0.11] text-white font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                      : "text-white/65 hover:bg-white/[0.07] hover:text-white",
                    !isExpanded && "justify-center px-2.5",
                  )}
                >
                  {isGroupActive && isExpanded && (
                    <span className="absolute left-0 h-5 w-[3px] rounded-r-full bg-[#38d5bc]" />
                  )}
                  <span
                    className={cn(
                      "relative shrink-0 flex size-8 items-center justify-center rounded-[8px] transition-colors [&>svg]:size-[18px] [&>svg]:shrink-0",
                      isGroupActive
                        ? "bg-[#24bda7]/20 [&>svg]:text-[#55e2cc]"
                        : "bg-white/[0.04] [&>svg]:text-white/55 group-hover/nav:[&>svg]:text-white/85",
                    )}
                  >
                    {item.icon}
                    {!isExpanded && renderBadge(item.badge, true)}
                  </span>
                  <span className="flex-1 text-left group-data-[collapsible=icon]:hidden">
                    {item.label}
                  </span>
                  {isExpanded && renderBadge(item.badge)}
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 transition-transform duration-200 group-data-[collapsible=icon]:hidden",
                      isOpen && "rotate-180",
                    )}
                  />
                </button>
              </CollapsibleTrigger>
            </CollapsedNavTooltip>

            <CollapsibleContent className="group-data-[collapsible=icon]:hidden">
              <div className="ml-[31px] mt-1 space-y-0.5 border-l border-white/10 pl-3">
                {item.subItems?.map((sub) => {
                  if (sub.comingSoon) {
                    return (
                      <span
                        key={sub.label}
                        className="flex items-center justify-between w-full px-2.5 py-2 rounded-[7px] text-[12px] text-white/35 cursor-not-allowed"
                      >
                        <span>{sub.label}</span>
                        <span className="ml-auto border border-amber-300/20 bg-amber-300/10 px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-amber-200/70 whitespace-nowrap">
                          Soon
                        </span>
                      </span>
                    );
                  }

                  const hasNested = !!(sub.subItems && sub.subItems.length > 0);
                  if (hasNested) {
                    const isNestedOpen = expandedNestedMenus.includes(sub.label);
                    const isNestedGroupActive =
                      sub.subItems?.some((n) => n.href && isActive(n.href)) ||
                      (sub.href ? isActive(sub.href) : false);

                    return (
                      <div key={sub.label} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedNestedMenus((prev) =>
                              prev.includes(sub.label)
                                ? prev.filter((l) => l !== sub.label)
                                : [...prev, sub.label],
                            );
                          }}
                          className={cn(
                            "flex items-center justify-between w-full px-2.5 py-2 rounded-[7px] text-[12px] transition-colors text-left",
                            isNestedGroupActive
                              ? "bg-[#38d5bc]/10 text-[#70ead7] font-semibold"
                              : "text-white/60 hover:bg-white/[0.06] hover:text-white/85",
                          )}
                        >
                          <span className="truncate">{sub.label}</span>
                          <div className="flex items-center gap-1.5 shrink-0 ml-1">
                            {renderBadge(sub.badge)}
                            <ChevronDown
                              className={cn(
                                "size-3 shrink-0 text-white/45 transition-transform duration-200",
                                isNestedOpen && "rotate-180",
                              )}
                            />
                          </div>
                        </button>

                        {isNestedOpen && (
                          <div className="ml-2.5 space-y-0.5 border-l border-white/10 pl-2.5 py-0.5">
                            {sub.subItems?.map((nested) => {
                              const nestedActive = nested.href ? isActive(nested.href) : false;
                              return (
                                <Link
                                  key={nested.label}
                                  href={nested.href || "#"}
                                  className={cn(
                                    "flex items-center justify-between w-full px-2 py-1.5 rounded-[6px] text-[11px] transition-colors",
                                    nestedActive
                                      ? "bg-[#38d5bc]/15 text-[#55e2cc] font-semibold"
                                      : "text-white/50 hover:bg-white/[0.06] hover:text-white/85",
                                  )}
                                >
                                  <span className="truncate">{nested.label}</span>
                                  {renderBadge(nested.badge)}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const subActive = sub.href ? isActive(sub.href) : false;
                  return (
                    <Link
                      key={sub.label}
                      href={sub.href!}
                      className={cn(
                        "flex items-center justify-between w-full px-2.5 py-2 rounded-[7px] text-[12px] transition-colors",
                        subActive
                          ? "bg-[#38d5bc]/10 text-[#70ead7] font-semibold"
                          : "text-white/50 hover:bg-white/[0.06] hover:text-white/85",
                      )}
                    >
                      <span>{sub.label}</span>
                      {renderBadge(sub.badge)}
                      {sub.imageUrl === "user-avatar" &&
                        ((user as unknown as { profilePicture?: string })
                          ?.profilePicture ? (
                          <Image
                            src={
                              (user as unknown as { profilePicture: string })
                                .profilePicture
                            }
                            alt="Avatar"
                            width={18}
                            height={18}
                            className="ml-auto w-[18px] h-[18px] rounded-full object-cover"
                          />
                        ) : (
                          <div className="ml-auto w-[18px] h-[18px] rounded-full bg-[#38d5bc]/15 flex items-center justify-center text-[9px] font-semibold text-[#70ead7] capitalize">
                            {user?.firstName?.[0] || user?.email?.[0] || "U"}
                          </div>
                        ))}
                    </Link>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </SidebarMenuItem>
      );
    }

    if (!item.href) return null;

    if (item.comingSoon) {
      return (
        <SidebarMenuItem key={item.label}>
          <CollapsedNavTooltip
            label={`${item.label} · Coming soon`}
            show={!isExpanded}
          >
            <span
              className={cn(
                "flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] text-white/30 cursor-not-allowed",
                !isExpanded && "justify-center px-2.5",
              )}
            >
              <span className="shrink-0 flex size-8 items-center justify-center rounded-[8px] bg-white/[0.03] [&>svg]:size-[18px] [&>svg]:text-white/30">
                {item.icon}
              </span>
              <span className="flex-1 group-data-[collapsible=icon]:hidden">
                {item.label}
              </span>
              <span className="ml-auto border border-amber-300/20 bg-amber-300/10 px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-amber-200/70 group-data-[collapsible=icon]:hidden whitespace-nowrap">
                Soon
              </span>
            </span>
          </CollapsedNavTooltip>
        </SidebarMenuItem>
      );
    }

    const active = isActive(item.href);
    return (
      <SidebarMenuItem key={item.label}>
        <CollapsedNavTooltip label={item.label} show={!isExpanded}>
          <Link
            href={item.href}
            className={cn(
              "group/nav relative flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] transition-all duration-150",
              active
                ? "bg-white/[0.11] text-white font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                : "text-white/65 hover:bg-white/[0.07] hover:text-white",
              !isExpanded && "justify-center px-2.5",
            )}
          >
            {active && isExpanded && (
              <span className="absolute left-0 h-5 w-[3px] rounded-r-full bg-[#38d5bc]" />
            )}
            <span
              className={cn(
                "relative shrink-0 flex size-8 items-center justify-center rounded-[8px] transition-colors [&>svg]:size-[18px] [&>svg]:shrink-0",
                active
                  ? "bg-[#24bda7]/20 [&>svg]:text-[#55e2cc]"
                  : "bg-white/[0.04] [&>svg]:text-white/55 group-hover/nav:[&>svg]:text-white/85",
              )}
            >
              {item.icon}
              {!isExpanded && renderBadge(item.badge, true)}
            </span>
            <span className="flex-1 group-data-[collapsible=icon]:hidden">
              {item.label}
            </span>
            {isExpanded && renderBadge(item.badge)}
          </Link>
        </CollapsedNavTooltip>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar
      collapsible="icon"
      className="z-20 border-r border-white/[0.06] !bg-[#0b1f1a] text-white [&_[data-slot=sidebar-inner]]:!bg-[#0b1f1a]"
    >
      {/* ── Header: Logo + Toggle ── */}
      <SidebarHeader className="relative w-full border-b border-white/[0.07] !p-0 space-y-0 bg-[#0b1f1a]">
        {/* Floating border-line toggle button (centered on the vertical divider line in both states) */}
        {!isTourActive && (
          <Tooltip delayDuration={120}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => toggleSidebar()}
                aria-label={isExpanded ? "Collapse navigation" : "Expand navigation"}
                className="absolute -right-3 top-5 z-30 size-6 rounded-full bg-white border border-dashboard-border shadow-xs hover:bg-dashboard-hover flex items-center justify-center cursor-pointer transition-colors"
              >
                {isExpanded ? (
                  <PanelLeftClose className="size-3.5 text-[#087f70]" />
                ) : (
                  <PanelLeftOpen className="size-3.5 text-[#087f70]" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent
              side="right"
              sideOffset={8}
              className="rounded-[6px] border border-white/[0.08] bg-[#0b1f1a] px-2.5 py-1 text-[11px] font-medium text-white shadow-[0_5px_15px_rgba(0,0,0,0.3)] [&>svg]:hidden"
            >
              {isExpanded ? "Collapse navigation" : "Expand navigation"}
            </TooltipContent>
          </Tooltip>
        )}

        <div className={cn("flex flex-col w-full", isExpanded ? "pl-4 pr-6" : "px-2")}>
          <div
            className={cn(
              "flex items-center h-[72px] w-full transition-all duration-300",
              isExpanded ? "justify-start" : "justify-center",
            )}
          >
            {isExpanded ? (
              <Link
                href="/dashboard"
                className="flex items-center gap-2.5 px-3 hover:opacity-90 transition-opacity"
              >
                <div className="flex w-8 items-center justify-center shrink-0">
                  <Image
                    src="/images/villeto-logo-v.png"
                    alt="Villeto"
                    width={27}
                    height={24}
                    className="object-contain"
                    priority
                  />
                </div>
                <span className="text-[20px] font-semibold tracking-[-0.04em] text-white">
                  Villeto
                </span>
              </Link>
            ) : (
              <Link
                href="/dashboard"
                className="flex items-center justify-center hover:opacity-90 transition-opacity"
              >
                <Image
                  src="/images/villeto-logo-v.png"
                  alt="Villeto"
                  width={27}
                  height={24}
                  className="object-contain"
                  priority
                />
              </Link>
            )}
          </div>

          {/* ── Organization (doubles as legal entity switcher) ── */}
          <div className="pb-4 flex justify-center">
            <EntityWorkspaceSwitcher
              collapsed={!isExpanded}
              logo={renderLogo()}
              collapsedLogo={renderCollapsedLogo()}
              organizationName={
                loading ? (
                  <Skeleton className="h-4 w-28 bg-white/10" />
                ) : (
                  businessName || "Business Name"
                )
              }
            />
          </div>
        </div>
      </SidebarHeader>

      {/* ── Nav Content ── */}
      <SidebarContent
        className={cn(
          "py-3 overflow-y-auto bg-[#0b1f1a]",
          isExpanded ? "px-4" : "px-2",
          "scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent",
          "group-data-[state=collapsed]:[scrollbar-width:none] group-data-[state=collapsed]:[&::-webkit-scrollbar]:hidden",
        )}
      >
        {isAuthLoading ? (
          <div className="space-y-1 px-1">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-[8px]"
              >
                <Skeleton className="w-[18px] h-[18px] rounded-[5px] shrink-0" />
                <Skeleton className="h-3.5 w-24 rounded-md group-data-[collapsible=icon]:hidden" />
              </div>
            ))}
          </div>
        ) : (
          <SidebarMenu className="space-y-0.5">
            {filteredNavigationItems.map((item) => renderMenuItem(item))}
          </SidebarMenu>
        )}
      </SidebarContent>

      {/* ── Footer: Logout ── */}
      <SidebarFooter
        className={cn(
          "border-t border-white/[0.07] bg-[#0b1f1a] py-3",
          isExpanded ? "pl-4 pr-6" : "px-2",
        )}
      >
        <CollapsedNavTooltip label="Log out" show={!isExpanded}>
          <button
            onClick={() => setShowLogoutModal(true)}
            className={cn(
              "flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-[12px] text-white/45 transition-colors hover:bg-red-400/10 hover:text-red-200",
              !isExpanded && "justify-center px-2",
            )}
          >
            <Logout className="size-[18px] shrink-0" />
            <span className="group-data-[collapsible=icon]:hidden">
              Log Out
            </span>
          </button>
        </CollapsedNavTooltip>
      </SidebarFooter>

      {/* ── Logout Confirmation ── */}
      <AlertDialog open={showLogoutModal} onOpenChange={setShowLogoutModal}>
        <AlertDialogContent className="z-[9999] rounded-[14px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[16px] font-semibold text-[#0b100e]">
              Are you sure you want to log out?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13px] text-[#68726d]">
              Any unsaved changes may be lost. You will need to log in again to
              access the dashboard.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[8px] border border-black/[0.08] text-[13px] text-[#0b100e]">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-[8px] bg-red-500 hover:bg-red-600 text-white text-[13px]"
              onClick={() => {
                logoutAndRedirect();
              }}
            >
              Log Out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sidebar>
  );
}
