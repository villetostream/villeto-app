"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bell,
  BookOpen,
  ChevronDown,
  Plus,
  RotateCcw,
  Trash2,
  History,
  ShieldCheck,
  Building2,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EXTERNAL_SUPPLIERS_STORAGE_KEY,
  useBillPayDemoStore,
} from "./useBillPayDemoStore";
import { DemoAddBillWizardModal } from "./DemoAddBillWizardModal";
import { DemoCentralAuditLogModal } from "./DemoCentralAuditLogModal";
import { DEMO_LEGAL_ENTITIES, DEMO_ROLES } from "./demo-data";
import { ensureBillPayAccountingBridge } from "@/features/accounting/demo/billpay-bridge";

export type DemoPageKey =
  | "bills"
  | "recurring"
  | "intake"
  | "payments"
  | "company_expenses"
  | "reconciliation"
  | "vendors"
  | "configuration";

interface DemoWorkspaceShellProps {
  activePage: DemoPageKey;
  isDetailView?: boolean;
  detailTitle?: string;
  onBackFromDetail?: () => void;
  onSelectBillTab?: (tab: "standard" | "recurring") => void;
  children: ReactNode;
}

export function DemoWorkspaceShell({
  activePage,
  isDetailView = false,
  detailTitle,
  onBackFromDetail: _onBackFromDetail,
  onSelectBillTab,
  children,
}: DemoWorkspaceShellProps) {
  const router = useRouter();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showAddBillModal, setShowAddBillModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showDemoToolsMenu, setShowDemoToolsMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);

  const {
    isEmptyMode,
    resetDemo,
    clearToZero,
    auditLogs = [],
    orgNotifications = [],
    markOrgNotificationRead,
    markAllOrgNotificationsRead,
    syncExternalSuppliersFromStorage,
    currentDemoRole = "FINANCE_CONTROLLER",
    setCurrentDemoRole,
    activeLegalEntityId = "le_ng",
    setActiveLegalEntityId,
  } = useBillPayDemoStore();

  const unreadNotifications = orgNotifications.filter((n) => !n.read);

  useEffect(() => {
    ensureBillPayAccountingBridge();
    syncExternalSuppliersFromStorage();

    function handleStorage(event: StorageEvent) {
      if (event.key === EXTERNAL_SUPPLIERS_STORAGE_KEY) {
        const prevUnread = useBillPayDemoStore
          .getState()
          .orgNotifications.filter((n) => !n.read).length;
        syncExternalSuppliersFromStorage();
        const nextUnreadList = useBillPayDemoStore
          .getState()
          .orgNotifications.filter((n) => !n.read);
        if (nextUnreadList.length > prevUnread && nextUnreadList[0]) {
          toast.info(nextUnreadList[0].title, {
            description: nextUnreadList[0].message,
          });
        }
      }
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [syncExternalSuppliersFromStorage]);

  const PAGE_LABELS: Record<DemoPageKey, string> = {
    bills: "Standard Bills (AP)",
    recurring: "Recurring & Contracts",
    company_expenses: "Company Expenses (Cards)",
    payments: "Payments Queue",
    reconciliation: "Bank Reconciliation",
    intake: "Intake & Supplier Portal",
    vendors: "Vendors & Governance",
    configuration: "Configuration & Policies",
  };

  function handleLoadSampleData() {
    resetDemo();
    toast.success("Sample bills, recurring schedules, and cards loaded");
  }

  function handleClearToZero() {
    clearToZero();
    toast.info("Cleared to empty state — create records from scratch anytime");
  }

  function handleNavigate(page: DemoPageKey) {
    if (page === "bills") {
      if (onSelectBillTab) onSelectBillTab("standard");
      router.push("/bill-pay/demo?tab=standard");
    } else if (page === "recurring") {
      if (onSelectBillTab) onSelectBillTab("recurring");
      router.push("/bill-pay/demo?tab=recurring");
    } else if (page === "intake") {
      router.push("/bill-pay/demo/intake");
    } else if (page === "reconciliation") {
      router.push("/bill-pay/demo/payments?tab=reconciliation");
    } else if (page === "payments") {
      router.push("/bill-pay/demo/payments");
    } else if (page === "company_expenses") {
      router.push("/bill-pay/demo/company-expenses");
    } else if (page === "vendors") {
      router.push("/bill-pay/demo/vendors");
    } else if (page === "configuration") {
      router.push("/bill-pay/demo/configuration");
    }
  }

  return (
    <div className="w-full pb-12 space-y-5">
      {/* ── Top Ribbon (Clean 2-zone header — never jam-packed) ── */}
      {!isDetailView && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-5 py-3 rounded-2xl border border-black/[0.06] shadow-2xs">
          {/* Left: Breadcrumb + Entity & Role Context */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-[#68726d] pr-2 border-r border-gray-200">
              <span className="font-semibold text-gray-900">Bill Pay</span>
              <span>&rsaquo;</span>
              <span className="text-[#087f70] font-semibold">
                {PAGE_LABELS[activePage] || "Workspace"}
              </span>
            </div>

            {/* Legal Entity Workspace Switcher */}
            <div className="flex items-center gap-1.5 px-2.5 h-8.5 rounded-xl border border-black/[0.08] bg-[#fbfcfb] text-xs font-semibold text-[#10231d]">
              <Building2 className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
              <Select
                value={activeLegalEntityId}
                onValueChange={(val) => {
                  setActiveLegalEntityId(val);
                  if (val === "all") {
                    toast.info("Switched to All Entities (Read-Only mode)");
                  } else {
                    const ent = DEMO_LEGAL_ENTITIES.find((e) => e.id === val);
                    if (ent) toast.info(`Workspace: ${ent.legalName} (${ent.baseCurrency})`);
                  }
                }}
              >
                <SelectTrigger className="h-auto p-0 border-none bg-transparent shadow-none text-xs font-bold text-[#10231d] focus:ring-0 gap-1 inline-flex items-center">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  {DEMO_LEGAL_ENTITIES.map((ent) => (
                    <SelectItem key={ent.id} value={ent.id} className="text-xs">
                      {ent.legalName} ({ent.baseCurrency})
                    </SelectItem>
                  ))}
                  <SelectItem value="all" className="text-xs font-semibold text-amber-800">
                    All Entities (Read-Only)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Persona Role Switcher */}
            <div className="flex items-center gap-1.5 px-2.5 h-8.5 rounded-xl border border-black/[0.08] bg-[#fbfcfb] text-xs font-semibold text-[#10231d]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
              <span className="text-[#68726d] font-normal text-xs">Acting as:</span>
              <Select
                value={currentDemoRole}
                onValueChange={(val) => {
                  setCurrentDemoRole(val);
                  const role = DEMO_ROLES.find((r) => r.roleKey === val);
                  if (role) {
                    toast.info(`Switched role to ${role.name}`, {
                      description: `${role.title} · ${role.description}`,
                    });
                  }
                }}
              >
                <SelectTrigger className="h-auto p-0 border-none bg-transparent shadow-none text-xs font-bold text-[#10231d] focus:ring-0 gap-1 inline-flex items-center">
                  <SelectValue>
                    {DEMO_ROLES.find((r) => r.roleKey === currentDemoRole)?.name || "Chidi Okafor"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs max-w-sm">
                  {DEMO_ROLES.map((role) => (
                    <SelectItem key={role.roleKey} value={role.roleKey} className="text-xs py-2">
                      <div className="flex flex-col gap-0.5 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#10231d]">{role.name}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-gray-100 text-gray-700 font-medium">
                            {role.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#68726d]">{role.description}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Right: Notifications + Configuration + Compact Demo Tools Dropdown */}
          <div className="flex items-center gap-2">
            {/* Organization Notifications Bell (External Supplier Submissions) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowDemoToolsMenu(false);
                  setShowNotificationsMenu((v) => !v);
                }}
                className="relative inline-flex items-center justify-center w-8.5 h-8.5 rounded-xl border border-black/[0.08] bg-white hover:bg-[#f0faf8] text-[#10231d] transition-all"
                title="Organization Notifications"
              >
                <Bell className="w-3.5 h-3.5 text-[#087f70]" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {showNotificationsMenu && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-xl border border-black/[0.08] bg-white shadow-lg p-2 z-50 text-xs space-y-2">
                  <div className="flex items-center justify-between px-2 py-1 border-b border-gray-100">
                    <span className="font-bold text-[#10231d]">Organization Notifications</span>
                    {unreadNotifications.length > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllOrgNotificationsRead()}
                        className="text-[10px] font-semibold text-[#087f70] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {orgNotifications.length === 0 ? (
                    <p className="px-2 py-6 text-center text-[#68726d]">
                      No notifications yet.
                    </p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto space-y-1.5">
                      {orgNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={`p-2.5 rounded-lg border space-y-1.5 ${
                            notif.read
                              ? "bg-white border-gray-100"
                              : "bg-amber-50/70 border-amber-200/80"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-[#10231d] leading-snug">{notif.title}</p>
                            <span className="text-[10px] text-[#68726d] shrink-0">
                              {notif.createdAt}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#68726d] leading-relaxed">
                            {notif.message}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              markOrgNotificationRead(notif.id);
                              setShowNotificationsMenu(false);
                              router.push(
                                `/bill-pay/demo/vendors?tab=external&review=${notif.vendorId}`,
                              );
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#087f70] hover:underline"
                          >
                            Review &amp; Approve Payment Details &rarr;
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNavigate("configuration")}
              className={`inline-flex items-center gap-1.5 px-3 h-8.5 rounded-xl border text-xs font-semibold transition-all ${
                activePage === "configuration"
                  ? "bg-[#f0faf8] text-[#087f70] border-[#c8ece4]"
                  : "border-black/[0.08] bg-white hover:bg-[#f0faf8] text-[#10231d]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#087f70]" /> Configuration
            </button>

            {/* Compact Demo Utilities Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowDemoToolsMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 h-8.5 rounded-xl border border-black/[0.08] bg-white hover:bg-gray-50 text-xs font-semibold text-[#10231d] transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#087f70]" />
                <span>Demo Tools</span>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
              </button>

              {showDemoToolsMenu && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-black/[0.08] bg-white shadow-lg p-1.5 z-50 text-xs space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDemoToolsMenu(false);
                      setShowAuditModal(true);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-50 text-[#10231d] font-medium"
                  >
                    <span className="inline-flex items-center gap-2">
                      <History className="w-3.5 h-3.5 text-[#087f70]" /> Audit Log
                    </span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#087f70]/10 text-[#087f70]">
                      {auditLogs.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDemoToolsMenu(false);
                      setShowGuideModal(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-50 text-[#10231d] font-medium"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#087f70]" /> Architecture Guide
                  </button>
                  <div className="my-1 border-t border-gray-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowDemoToolsMenu(false);
                      handleLoadSampleData();
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0faf8] font-medium ${
                      !isEmptyMode ? "text-[#087f70] font-semibold" : "text-gray-700"
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Preset Data
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDemoToolsMenu(false);
                      handleClearToZero();
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-red-50 font-medium ${
                      isEmptyMode ? "text-red-700 font-semibold" : "text-gray-600"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Start Empty (Zero State)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!isDetailView && activeLegalEntityId === "all" && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
          <span>
            <strong>All Legal Entities · Read-Only View:</strong> Creation, approval, and payment actions are disabled across entities. Switch to a single legal entity above to perform actions.
          </span>
          <button
            type="button"
            onClick={() => setActiveLegalEntityId("le_ng")}
            className="text-[11px] font-bold text-[#087f70] hover:underline shrink-0"
          >
            Switch to Villeto Nigeria Ltd →
          </button>
        </div>
      )}

      {/* ── Content Body (Full Width) ── */}
      <main className="w-full min-w-0 space-y-5">
        {children}
      </main>

      {/* ── 3-Step Add Bill Wizard Modal ── */}
      <DemoAddBillWizardModal
        open={showAddBillModal}
        onOpenChange={setShowAddBillModal}
        onCreated={() => handleNavigate("bills")}
      />

      {/* ── Architecture Guide Modal (Non-intrusive) ── */}
      <Dialog open={showGuideModal} onOpenChange={setShowGuideModal}>
        <DialogContent className="sm:max-w-3xl rounded-2xl p-0 overflow-hidden">
          <div className="p-6 max-h-[88vh] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Spend Management &amp; AP Architecture Guide
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              How top enterprise ERPs (Ramp, Brex, BILL, Oracle NetSuite) decouple business workflows.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3.5 rounded-xl bg-[#f0faf8] border border-[#c8ece4] text-[#065f55] space-y-1">
              <p className="font-bold">Core Architectural Principle:</p>
              <p className="leading-relaxed">
                <strong>Never treat every corporate payment as an unpaid bill.</strong> Forcing corporate
                card subscriptions and employee swipes into the accounts payable invoice queue creates
                phantom liability and breaks bank reconciliation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {/* Card 1 */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                  1. Recurring Schedule
                </p>
                <p className="font-bold text-[#10231d]">What do we expect regularly?</p>
                <p className="text-[11px] text-[#68726d] leading-relaxed">
                  Templates for repeating obligations (rent, internet, retainers). Evaluates variance
                  tolerances (&plusmn;10%) and generates individual bills without overwriting history.
                </p>
              </div>

              {/* Card 2 */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                  2. Accounts Payable Bill
                </p>
                <p className="font-bold text-[#10231d]">What do we owe a supplier?</p>
                <p className="text-[11px] text-[#68726d] leading-relaxed">
                  Legal obligation to pay. Undergoes 2-way or 3-way matching against Purchase Orders and
                  Warehouse Goods Receipt Notes (GRN) before dual approval.
                </p>
              </div>

              {/* Card 3 */}
              <div className="p-3.5 rounded-xl bg-[#f0faf8] border border-[#c8ece4] space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                  3. Corporate Card Swipes
                </p>
                <p className="font-bold text-[#10231d]">What hit a company card?</p>
                <p className="text-[11px] text-[#065f55] leading-relaxed">
                  Transactions appear directly in <strong>Company Expenses</strong> as Pending,
                  evaluated against expense policies (receipt rules, limits). They do NOT create fake AP bills.
                </p>
              </div>

              {/* Card 4 */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
                  4. Payment &amp; Reconciliation
                </p>
                <p className="font-bold text-[#10231d]">What cash actually moved?</p>
                <p className="text-[11px] text-[#68726d] leading-relaxed">
                  Decoupled payment batches with Dual Control, NIBSS central switch confirmation, and
                  2-stage GL entries (DR AP &rarr; CR Cash in Transit &rarr; CR Bank).
                </p>
              </div>
            </div>
          </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Central Audit Log Modal ── */}
      <DemoCentralAuditLogModal
        open={showAuditModal}
        onOpenChange={setShowAuditModal}
      />
    </div>
  );
}
