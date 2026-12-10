"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  MoreHorizontal,
  Network,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  StopCircle,
  Upload,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Cards, Shop } from "iconsax-reactjs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatsCard } from "@/components/dashboard/landing/StatCard";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth-stores";
import {
  DEMO_ENTITIES,
  DEMO_ROLES,
  DEMO_VENDORS,
  useCardSubscriptionsDemoStore,
} from "./useCardSubscriptionsDemoStore";
import { useVendorAgreementsDemoStore } from "@/features/vendors/demo/useVendorAgreementsDemoStore";
import {
  ConnectExternalCardModal,
  IssueNativeCardModal,
} from "./ConnectExternalCardModal";
import { NewCardSpendModal, RequestCardModal } from "./CardSpendModals";
import { CardDetailView } from "./CardDetailView";
import { FundingAndStatementsView } from "./FundingAndStatementsView";
import { StatementCsvImportModal } from "./StatementCsvImportModal";
import {
  DocumentVisualPreviewModal,
  UploadReceiptOrInvoiceModal,
} from "./DocumentPreviewAndUploadModal";
import type {
  CardInstrumentKind,
  CardRequestType,
  DemoCardInstrument,
  DemoCardSubscription,
  DemoCardTransaction,
  DemoIntakeDocument,
  DemoRoleId,
  DemoRoleProfile,
  DemoVendorProfile,
  DemoViewKey,
  SubscriptionStatus,
} from "./types";

function formatMoney(amount: number | null, currency: "USD" | "NGN" | "GHS" = "USD") {
  if (amount == null) return "Variable";
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function cardKindLabel(kind: CardInstrumentKind) {
  if (kind === "external_credit") return "External Credit / P-Card";
  if (kind === "external_debit") return "External Debit Card";
  if (kind === "employee_card") return "Employee T&E Card";
  if (kind === "single_use_virtual") return "Single-Use Virtual Card";
  return "Virtual Vendor Card";
}

function renderSubscriptionBadge(status: SubscriptionStatus) {
  switch (status) {
    case "active":
      return <StatusBadge status="active" label="Active" />;
    case "payment_declined":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
          <AlertTriangle className="w-3 h-3" />
          Payment Declined
        </span>
      );
    case "renewal_due":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Bell className="w-3 h-3" />
          Renewal Due
        </span>
      );
    case "paused":
      return <StatusBadge status="paused" label="Paused" />;
    case "draft":
      return <StatusBadge status="draft" label="Draft" />;
    case "cancelled":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600 border border-gray-200">
          Cancelled
        </span>
      );
  }
}

export function CardSubscriptionsDemoWorkspace({
  view,
}: {
  view: DemoViewKey;
}) {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const {
    legalEntityId,
    activeRoleId,
    walletBalanceUsd,
    walletBalanceNgn,
    instruments,
    subscriptions,
    subscriptionTasks,
    requests,
    fundingEvents,
    statements,
    transactions,
    intakeDocs,
    csvImportCount,
    setLegalEntityId,
    setActiveRoleId,
    resetData,
    reassignSubscriptionOwner,
    completeSubscriptionTask,
    updateSubscriptionStatus,
    linkSubscriptionToAgreement,
    toggleCardStatus,
    fundSpecificCard,
    submitCardRequest,
    approveCardRequest,
    rejectCardRequest,
    depositToCentralPool,
    settleCreditStatement,
    migrateShadowItToSubscription,
    importStatementBatch,
    uploadAndCreateDocument,
    linkDocumentToCard,
    moveDocumentToBillPay,
    recordDuplicateCopy,
    approveTransactionVariance,
  } = useCardSubscriptionsDemoStore();

  const agreements = useVendorAgreementsDemoStore((s) => s.agreements);
  const linkExternalRecordToAgreement = useVendorAgreementsDemoStore(
    (s) => s.linkExternalRecordToAgreement,
  );
  const entityAgreements = useMemo(
    () =>
      agreements.filter(
        (a) =>
          a.legalEntityId === legalEntityId &&
          a.status !== "terminated" &&
          a.status !== "expired",
      ),
    [agreements, legalEntityId],
  );
  const [linkSubModalOpen, setLinkSubModalOpen] = useState(false);
  const [pickAgreementForSubId, setPickAgreementForSubId] = useState("");

  const loggedInFullName = useMemo(() => {
    const fn = [authUser?.firstName, authUser?.lastName].filter(Boolean).join(" ").trim();
    return fn || "Sodiq Stars";
  }, [authUser?.firstName, authUser?.lastName]);

  const role = useMemo(() => {
    const base = DEMO_ROLES.find((r) => r.id === activeRoleId) || DEMO_ROLES[0];
    if (base.id === "finance_controller") {
      return { ...base, userName: loggedInFullName };
    }
    return base;
  }, [activeRoleId, loggedInFullName]);

  const [selectedCardIdForDetail, setSelectedCardIdForDetail] = useState<string | null>(
    null,
  );
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [inspectTxId, setInspectTxId] = useState<string | null>(null);
  const [inspectVendor, setInspectVendor] = useState<DemoVendorProfile | null>(null);
  const [multiLinkDocId, setMultiLinkDocId] = useState<string | null>(null);
  const [multiSelectedTxIds, setMultiSelectedTxIds] = useState<string[]>([]);

  // CSV Import & Document Preview Modals
  const [showCsvImportModal, setShowCsvImportModal] = useState(false);
  const [csvDefaultCardId, setCsvDefaultCardId] = useState<string | null>(null);
  const [statementsSubTab, setStatementsSubTab] = useState<
    "card_funding" | "external_statements"
  >("card_funding");

  const [previewDoc, setPreviewDoc] = useState<DemoIntakeDocument | null>(null);
  const [showUploadDocModal, setShowUploadDocModal] = useState(false);
  const [attachTargetTx, setAttachTargetTx] = useState<DemoCardTransaction | null>(
    null,
  );

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [subViewMode, setSubViewMode] = useState<"all_accessible" | "my_responsibilities">(
    "all_accessible",
  );
  const [cardTypeFilter, setCardTypeFilter] = useState<
    "all" | "company" | "external" | "employee" | "mine"
  >("all");

  // Outer permission scope tab on Card Transactions (matches real Expenses module!)
  const availableTxScopeTabs = useMemo(() => {
    const tabs: Array<{ key: "company" | "department" | "own"; label: string }> = [];
    if (role.cardVisibilityScope === "company") {
      tabs.push({ key: "company", label: "Company Transactions" });
      tabs.push({
        key: "department",
        label: `Team Transactions (${role.department})`,
      });
    } else if (role.cardVisibilityScope === "department") {
      tabs.push({
        key: "department",
        label: `Team Transactions (${role.department})`,
      });
    }
    tabs.push({ key: "own", label: "My Transactions" });
    return tabs;
  }, [role.cardVisibilityScope, role.department]);

  const [txScopeTab, setTxScopeTab] = useState<"company" | "department" | "own">(
    "company",
  );
  const effectiveTxScope = availableTxScopeTabs.some((t) => t.key === txScopeTab)
    ? txScopeTab
    : availableTxScopeTabs[0].key;

  const [txFilter, setTxFilter] = useState("all");
  const [txSourceFilter, setTxSourceFilter] = useState<
    "all" | "subscription" | "one_off_vendor" | "employee_card"
  >("all");

  // Card, Spend & Request Modals
  const [showIssueNativeModal, setShowIssueNativeModal] = useState(false);
  const [showConnectExternalModal, setShowConnectExternalModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [spendDefaultKind, setSpendDefaultKind] = useState<"recurring" | "one_off">(
    "recurring",
  );
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestDefaultType, setRequestDefaultType] = useState<CardRequestType>(
    "subscription_virtual_card",
  );

  const isCardOwnedByCurrentUser = (card: DemoCardInstrument) =>
    card.ownerUserName === role.userName ||
    (role.id === "finance_controller" && card.ownerUserName === "Sodiq Stars");

  const canSeeCard = (card: DemoCardInstrument) => {
    if (role.cardVisibilityScope === "company") return true;
    if (role.cardVisibilityScope === "department") {
      return card.department === role.department || isCardOwnedByCurrentUser(card);
    }
    return isCardOwnedByCurrentUser(card);
  };

  const canFundCard = (card: DemoCardInstrument) => {
    if (card.fundingMode === "external_issuer") return false;
    if (role.canFundCardsScope === "all") return true;
    if (role.canFundCardsScope === "department") {
      return card.department === role.department;
    }
    return false;
  };

  const canApproveRequest = (dept: string) => {
    if (role.canApproveRequestsScope === "all") return true;
    if (role.canApproveRequestsScope === "department") {
      return dept === role.department;
    }
    return false;
  };

  const allEntityInstrumentsUnscoped = useMemo(
    () => instruments.filter((c) => c.legalEntityId === legalEntityId),
    [instruments, legalEntityId],
  );

  const entityInstruments = useMemo(
    () => allEntityInstrumentsUnscoped.filter(canSeeCard),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEntityInstrumentsUnscoped, role],
  );

  const companyInstruments = useMemo(
    () => entityInstruments.filter((c) => c.kind !== "employee_card"),
    [entityInstruments],
  );

  const visibleNativeCards = useMemo(
    () =>
      entityInstruments.filter(
        (c) =>
          c.kind === "native_virtual" ||
          c.kind === "single_use_virtual" ||
          c.kind === "employee_card",
      ),
    [entityInstruments],
  );

  const externalCards = useMemo(
    () =>
      entityInstruments.filter(
        (c) => c.kind === "external_credit" || c.kind === "external_debit",
      ),
    [entityInstruments],
  );

  const employeeInstruments = useMemo(
    () => entityInstruments.filter((c) => c.kind === "employee_card"),
    [entityInstruments],
  );

  const filteredCards = useMemo(() => {
    return entityInstruments.filter((c) => {
      if (
        cardTypeFilter === "company" &&
        c.kind !== "native_virtual" &&
        c.kind !== "single_use_virtual"
      )
        return false;
      if (
        cardTypeFilter === "external" &&
        c.kind !== "external_credit" &&
        c.kind !== "external_debit"
      )
        return false;
      if (cardTypeFilter === "employee" && c.kind !== "employee_card") return false;
      if (cardTypeFilter === "mine" && !isCardOwnedByCurrentUser(c)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.alias.toLowerCase().includes(q) ||
          c.issuer.toLowerCase().includes(q) ||
          c.cardholderName.toLowerCase().includes(q) ||
          c.last4.includes(q)
        );
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityInstruments, cardTypeFilter, search, role]);

  const allEntitySubscriptionsUnscoped = useMemo(
    () => subscriptions.filter((s) => s.legalEntityId === legalEntityId),
    [subscriptions, legalEntityId],
  );

  // Subscription visibility is governed strictly by subscription RBAC scope (NOT ownerName!)
  const entitySubscriptions = useMemo(
    () =>
      allEntitySubscriptionsUnscoped.filter((s) => {
        if (role.subscriptionPermissions.viewScope === "entity") return true;
        if (role.subscriptionPermissions.viewScope === "department") {
          return s.department === role.department;
        }
        return false;
      }),
    [allEntitySubscriptionsUnscoped, role],
  );

  // Task-based My Responsibilities (tasks assigned to current user OR unassigned in their department)
  const myResponsibilityTasks = useMemo(
    () =>
      subscriptionTasks.filter((t) => {
        if (t.legalEntityId !== legalEntityId) return false;
        const isAssignedToMe =
          t.assigneeUserName === role.userName ||
          (role.id === "finance_controller" && t.assigneeUserName === "Sodiq Stars");
        const isMyDeptQueue =
          t.assigneeUserName === null &&
          (role.subscriptionPermissions.viewScope === "entity" ||
            t.department === role.department);
        return isAssignedToMe || isMyDeptQueue;
      }),
    [subscriptionTasks, legalEntityId, role],
  );

  const entityRequests = useMemo(
    () =>
      requests
        .filter((r) => r.legalEntityId === legalEntityId)
        .filter((r) => {
          if (role.cardVisibilityScope === "company") return true;
          if (role.cardVisibilityScope === "department") {
            return (
              r.department === role.department || r.requesterName === role.userName
            );
          }
          return r.requesterName === role.userName;
        }),
    [requests, legalEntityId, role],
  );

  const entityStatements = useMemo(
    () => statements.filter((st) => st.legalEntityId === legalEntityId),
    [statements, legalEntityId],
  );

  const findInstrument = (id: string | null): DemoCardInstrument | undefined =>
    allEntityInstrumentsUnscoped.find((c) => c.id === id) ||
    instruments.find((c) => c.id === id);

  const findVendor = (vendorId: string | null): DemoVendorProfile | undefined =>
    DEMO_VENDORS.find((v) => v.id === vendorId);

  // Scoped Transactions according to outer permission tab (Company vs Team vs My Transactions)
  const allEntityTransactionsUnscoped = useMemo(
    () => transactions.filter((t) => t.legalEntityId === legalEntityId),
    [transactions, legalEntityId],
  );

  // Transaction visibility is governed strictly by Card/Transaction RBAC scope — NEVER inherited from Subscription Manager!
  const canSeeCardTransaction = (tx: DemoCardTransaction) => {
    const card = findInstrument(tx.cardInstrumentId);
    if (role.cardVisibilityScope === "company") return true;
    if (role.cardVisibilityScope === "department") {
      return card?.department === role.department;
    }
    return Boolean(card && isCardOwnedByCurrentUser(card));
  };

  const scopedEntityTransactions = useMemo(() => {
    return allEntityTransactionsUnscoped.filter((tx) => {
      if (!canSeeCardTransaction(tx)) return false;
      const card = findInstrument(tx.cardInstrumentId);
      if (effectiveTxScope === "company") return true;
      if (effectiveTxScope === "department") {
        return card?.department === role.department;
      }
      // "own" -> My Transactions: strictly cards owned by the current user
      return Boolean(card && isCardOwnedByCurrentUser(card));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allEntityTransactionsUnscoped, effectiveTxScope, role]);

  const entityIntakeDocs = useMemo(
    () => intakeDocs.filter((d) => d.legalEntityId === legalEntityId),
    [intakeDocs, legalEntityId],
  );

  const filteredSubscriptions = useMemo(() => {
    return entitySubscriptions.filter((sub) => {
      if (statusFilter !== "all" && sub.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          sub.merchantName.toLowerCase().includes(q) ||
          sub.description.toLowerCase().includes(q) ||
          (sub.ownerName || "Department Queue").toLowerCase().includes(q) ||
          sub.department.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entitySubscriptions, statusFilter, search]);

  const filteredTransactions = useMemo(() => {
    return scopedEntityTransactions.filter((tx) => {
      if (txFilter !== "all" && tx.receiptStatus !== txFilter) return false;
      if (txSourceFilter !== "all" && tx.spendType !== txSourceFilter) return false;
      return true;
    });
  }, [scopedEntityTransactions, txFilter, txSourceFilter]);

  const selectedCardForDetail: DemoCardInstrument | null =
    entityInstruments.find((c) => c.id === selectedCardIdForDetail) || null;

  const selectedSub: DemoCardSubscription | null =
    entitySubscriptions.find((s) => s.id === selectedSubId) || null;

  const inspectTx: DemoCardTransaction | null =
    allEntityTransactionsUnscoped.find((t) => t.id === inspectTxId) || null;

  const activeOrRenewalSubs = entitySubscriptions.filter(
    (s) => s.status === "active" || s.status === "renewal_due",
  );
  const declinedOrRenewalSubs = entitySubscriptions.filter(
    (s) => s.status === "payment_declined" || s.status === "renewal_due",
  );
  const monthlyUsdTotal = activeOrRenewalSubs
    .filter((s) => s.cadence === "monthly" && s.currency === "USD" && s.expectedAmount)
    .reduce((sum, s) => sum + (s.expectedAmount || 0), 0);
  const ytdUsdTotal = entitySubscriptions
    .filter((s) => s.currency === "USD")
    .reduce((sum, s) => sum + s.ytdSpend, 0);

  function openCsvImporter(forCardId?: string | null) {
    setCsvDefaultCardId(forCardId || null);
    setShowCsvImportModal(true);
  }

  const headerMeta: Record<DemoViewKey, { title: string; subtitle: string }> = {
    cards: {
      title: "Corporate Cards",
      subtitle:
        "Overview and management of company subscription cards, employee T&E cards, and connected external bank cards.",
    },
    requests: {
      title: "Card Requests",
      subtitle:
        "Approve or submit requests for dedicated vendor subscription cards, one-off spend, employee T&E cards, and top-ups.",
    },
    subscriptions: {
      title: "Card Subscriptions",
      subtitle:
        "Track recurring company card commitments, renewal windows, declined charges, and billing cycles.",
    },
    statements: {
      title: "Statements & Funding",
      subtitle:
        "Fund specific company or employee cards from Villeto pools, and reconcile external bank & credit card statements.",
    },
    transactions: {
      title: "Card Transactions",
      subtitle:
        "Reconcile subscription charges, one-off vendor purchases, and employee T&E swipes with GL coding and receipts.",
    },
    inbox: {
      title: "Inbox",
      subtitle:
        "Preview and classify incoming receipts, invoices, and credit notes before linking to card transactions or Bill Pay.",
    },
  };

  return (
    <div className="w-full min-w-0 space-y-5 pb-12">
      {/* ── Page Header (Non-wrapping Title + CTA row, plus clean Role & Entity strip) ── */}
      {!selectedSub && !selectedCardForDetail && (
        <div className="space-y-3 min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#10231d]">
                {headerMeta[view].title}
              </h1>
              <p className="mt-0.5 text-xs text-[#68726d] max-w-2xl">
                {headerMeta[view].subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Role-Aware Primary Actions */}
              {view === "cards" && (
                <>
                  {role.canIssueNativeCard || role.canConnectExternalCard ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1.5" />
                          Add Card
                          <ChevronDown className="w-3.5 h-3.5 ml-1.5 opacity-80" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-68 rounded-xl p-1.5">
                        {role.canIssueNativeCard && (
                          <DropdownMenuItem
                            onClick={() => setShowIssueNativeModal(true)}
                            className="rounded-lg p-2.5 cursor-pointer flex flex-col items-start gap-0.5"
                          >
                            <span className="text-xs font-semibold text-[#10231d]">
                              Issue Villeto Card
                            </span>
                            <span className="text-[11px] text-gray-500">
                              Subscription card, single-use purchase card, or staff T&amp;E card
                            </span>
                          </DropdownMenuItem>
                        )}
                        {role.canConnectExternalCard && (
                          <DropdownMenuItem
                            onClick={() => setShowConnectExternalModal(true)}
                            className="rounded-lg p-2.5 cursor-pointer flex flex-col items-start gap-0.5"
                          >
                            <span className="text-xs font-semibold text-[#10231d]">
                              Connect External Bank Card
                            </span>
                            <span className="text-[11px] text-gray-500">
                              Domiciliary debit, P-card, or corporate credit card
                            </span>
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <Button
                      type="button"
                      onClick={() => {
                        setRequestDefaultType("subscription_virtual_card");
                        setShowRequestModal(true);
                      }}
                      className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Request Card
                    </Button>
                  )}
                </>
              )}

              {view === "requests" && (
                <Button
                  type="button"
                  onClick={() => {
                    setRequestDefaultType("subscription_virtual_card");
                    setShowRequestModal(true);
                  }}
                  className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Request Card
                </Button>
              )}

              {view === "subscriptions" && (
                <>
                  {role.subscriptionPermissions.canCreate ? (
                    <Button
                      type="button"
                      onClick={() => {
                        setSpendDefaultKind("recurring");
                        setShowCreateModal(true);
                      }}
                      className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1.5" />
                      New Subscription
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={() => {
                        setRequestDefaultType("subscription_virtual_card");
                        setShowRequestModal(true);
                      }}
                      className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Request Subscription Card
                    </Button>
                  )}
                </>
              )}

              {view === "statements" && role.cardVisibilityScope !== "own" && (
                <Button
                  type="button"
                  onClick={() => openCsvImporter(null)}
                  className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                  Import Statement (CSV)
                </Button>
              )}

              {view === "transactions" && (
                <>
                  {role.cardVisibilityScope !== "own" ? (
                    <Button
                      type="button"
                      onClick={() => openCsvImporter(null)}
                      className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                      Import Statement (CSV)
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={() => {
                        setRequestDefaultType("one_off_vendor_spend");
                        setShowRequestModal(true);
                      }}
                      className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Request One-Off Spend
                    </Button>
                  )}
                </>
              )}

              {view === "inbox" && (
                <Button
                  type="button"
                  onClick={() => {
                    setAttachTargetTx(null);
                    setShowUploadDocModal(true);
                  }}
                  className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                >
                  <Upload className="w-3.5 h-3.5 mr-1.5" />
                  Upload Receipt / Invoice
                </Button>
              )}

              <button
                type="button"
                onClick={() => {
                  resetData();
                  setSelectedSubId(null);
                  setSelectedCardIdForDetail(null);
                  toast.success("Sample data reset");
                }}
                title="Reset sample data"
                className="h-9 w-9 shrink-0 rounded-[10px] border border-black/[0.08] bg-white text-gray-500 hover:text-[#087f70] hover:bg-[#f7fbfa] flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Compact Context Bar: Role Permission View & Legal Entity Switcher */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 px-3 h-9 rounded-[10px] border border-black/[0.08] bg-white text-xs text-[#10231d] max-w-full">
              <Shield className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
              <span className="text-[11px] text-[#68726d] shrink-0">View as:</span>
              <Select
                value={activeRoleId}
                onValueChange={(val) => {
                  setActiveRoleId(val as DemoRoleId);
                  setSelectedSubId(null);
                  setSelectedCardIdForDetail(null);
                  setCardTypeFilter("all");
                  const nextR = DEMO_ROLES.find((r) => r.id === val);
                  if (nextR) {
                    const displayUser =
                      nextR.id === "finance_controller"
                        ? loggedInFullName
                        : nextR.userName;
                    toast.info(`Permission view: ${displayUser} (${nextR.label})`);
                  }
                }}
              >
                <SelectTrigger className="h-auto p-0 border-none bg-transparent shadow-none text-xs font-semibold text-[#10231d] focus:ring-0 gap-1 truncate max-w-[260px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  {DEMO_ROLES.map((r) => (
                    <SelectItem key={r.id} value={r.id} className="text-xs">
                      {r.id === "finance_controller" ? loggedInFullName : r.userName} ·{" "}
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5 px-3 h-9 rounded-[10px] border border-black/[0.08] bg-white text-xs font-medium text-[#10231d]">
              <Building2 className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
              <span className="text-[11px] text-[#68726d] shrink-0">Entity:</span>
              <Select
                value={legalEntityId}
                onValueChange={(val) => {
                  setLegalEntityId(val);
                  setSelectedSubId(null);
                  setSelectedCardIdForDetail(null);
                }}
              >
                <SelectTrigger className="h-auto p-0 border-none bg-transparent shadow-none text-xs font-semibold text-[#10231d] focus:ring-0 gap-1 truncate max-w-[230px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  {DEMO_ENTITIES.map((ent) => (
                    <SelectItem key={ent.id} value={ent.id} className="text-xs">
                      {ent.legalName} ({ent.baseCurrency})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )}

      {/* ── SCREEN 1: Cards → All Cards ── */}
      {view === "cards" &&
        (selectedCardForDetail ? (
          <CardDetailView
            card={selectedCardForDetail}
            role={role}
            canDirectlyFundThisCard={canFundCard(selectedCardForDetail)}
            subscriptions={entitySubscriptions.filter(
              (s) => s.cardInstrumentId === selectedCardForDetail.id,
            )}
            transactions={allEntityTransactionsUnscoped.filter(
              (t) => t.cardInstrumentId === selectedCardForDetail.id,
            )}
            onBack={() => setSelectedCardIdForDetail(null)}
            onToggleFreeze={() => {
              toggleCardStatus(selectedCardForDetail.id);
              toast.info(
                selectedCardForDetail.status === "active"
                  ? `Frozen card •••• ${selectedCardForDetail.last4}`
                  : `Unfrozen card •••• ${selectedCardForDetail.last4}`,
              );
            }}
            onFundCard={(amt, nt) =>
              fundSpecificCard({
                cardId: selectedCardForDetail.id,
                amount: amt,
                note: nt,
              })
            }
            onRequestTopUp={(amt, reason) =>
              submitCardRequest({
                requestType: "card_top_up",
                targetCardId: selectedCardForDetail.id,
                requesterName: role.userName,
                department: role.department,
                vendorOrPurpose: `Top-Up · ${selectedCardForDetail.alias} (•••• ${selectedCardForDetail.last4})`,
                justification: reason,
                currency: selectedCardForDetail.currency,
                requestedLimit: amt,
                cadence: "one_off",
              })
            }
            onImportStatement={() => openCsvImporter(selectedCardForDetail.id)}
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <StatsCard
                title={
                  role.cardVisibilityScope === "own" ? "My Active Cards" : "Visible Cards"
                }
                value={String(entityInstruments.length)}
                subtitle={
                  <span className="text-[11px] text-[#68726d]">
                    Scope: {role.cardVisibilityScope.toUpperCase()} ·{" "}
                    {companyInstruments.length} company, {employeeInstruments.length} T&amp;E
                  </span>
                }
                trend="none"
                icon={<CreditCard className="w-5 h-5 text-[#0ea894]" />}
                accentColor="#0ea894"
              />
              <StatsCard
                title="External Bank Cards"
                value={String(externalCards.length)}
                subtitle={
                  <span className="text-[11px] text-[#68726d]">
                    CSV statement &amp; network feeds
                  </span>
                }
                trend="none"
                icon={<Network className="w-5 h-5 text-[#087f70]" />}
                accentColor="#087f70"
              />
              <StatsCard
                title="Declined / Renewal Alerts"
                value={String(declinedOrRenewalSubs.length)}
                subtitle={
                  <button
                    type="button"
                    onClick={() => router.push("/cards/demo/subscriptions")}
                    className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                  >
                    Inspect Subscriptions &rarr;
                  </button>
                }
                trend="none"
                icon={<AlertTriangle className="w-5 h-5 text-red-500" />}
                accentColor="#ef4444"
              />
              <StatsCard
                title="Open Card Requests"
                value={String(entityRequests.filter((r) => r.status === "pending").length)}
                subtitle={
                  <button
                    type="button"
                    onClick={() => router.push("/cards/demo/requests")}
                    className="text-[11px] font-semibold text-[#087f70] hover:underline cursor-pointer"
                  >
                    Open Requests Queue &rarr;
                  </button>
                }
                trend="none"
                icon={<Cards variant="Bulk" className="w-5 h-5 text-amber-600" />}
                accentColor="#d97706"
              />
            </div>

            {declinedOrRenewalSubs.some((s) => s.status === "payment_declined") && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-red-200 bg-red-50/70 text-xs text-red-900">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    <strong>Card Funding Alert:</strong> Villeto Virtual · Growth Ads (•••• 8842) has{" "}
                    <strong>$320.00</strong> remaining balance and declined a{" "}
                    <strong>$950.00</strong> Meta Ads threshold auto-debit.
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/cards/demo/statements")}
                  className="h-8 rounded-xl border-red-300 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold"
                >
                  Fund Card •••• 8842 &rarr;
                </Button>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-4 min-w-0 overflow-hidden">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="inline-flex flex-wrap p-1 bg-[#f3f4f6] rounded-xl gap-1">
                  {(role.cardVisibilityScope === "own"
                    ? [
                        { key: "all", label: `All (${entityInstruments.length})` },
                        {
                          key: "mine",
                          label: `My Cards (${
                            entityInstruments.filter(isCardOwnedByCurrentUser).length
                          })`,
                        },
                      ]
                    : [
                        { key: "all", label: `All (${entityInstruments.length})` },
                        {
                          key: "company",
                          label: `Company Virtual (${
                            entityInstruments.filter(
                              (c) =>
                                c.kind === "native_virtual" ||
                                c.kind === "single_use_virtual",
                            ).length
                          })`,
                        },
                        {
                          key: "external",
                          label: `External Bank (${externalCards.length})`,
                        },
                        {
                          key: "employee",
                          label: `Employee T&E (${employeeInstruments.length})`,
                        },
                        {
                          key: "mine",
                          label: `My Cards (${
                            entityInstruments.filter(isCardOwnedByCurrentUser).length
                          })`,
                        },
                      ]
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() =>
                        setCardTypeFilter(
                          tab.key as "all" | "company" | "external" | "employee" | "mine",
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        cardTypeFilter === tab.key
                          ? "bg-white text-gray-900 font-semibold shadow-xs"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-60">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search card, bank, holder…"
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                  />
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                      <th className="py-3 px-3">Card &amp; Network</th>
                      <th className="py-3 px-3">Category &amp; Source</th>
                      <th className="py-3 px-3">Custodian / Holder</th>
                      <th className="py-3 px-3">Balance / Monthly Spend</th>
                      <th className="py-3 px-3">GL Account</th>
                      <th className="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {filteredCards.map((card) => {
                      const linkedSubsCount = subscriptions.filter(
                        (s) => s.cardInstrumentId === card.id && s.status !== "cancelled",
                      ).length;
                      return (
                        <tr
                          key={card.id}
                          onClick={() => setSelectedCardIdForDetail(card.id)}
                          className="hover:bg-[#f7fbfa] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-[#10231d]">
                              {card.alias} · •••• {card.last4}
                            </p>
                            <p className="text-[11px] text-[#68726d]">
                              {card.issuer} · {card.network} · Exp {card.expiry}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                card.kind === "employee_card"
                                  ? "bg-blue-50 text-blue-700"
                                  : card.kind === "external_credit"
                                  ? "bg-purple-50 text-purple-700"
                                  : card.kind === "external_debit"
                                  ? "bg-amber-50 text-amber-800"
                                  : card.kind === "single_use_virtual"
                                  ? "bg-teal-50 text-teal-800"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {cardKindLabel(card.kind)}
                            </span>
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              {card.fundingMode === "allocated_balance"
                                ? "Pre-funded balance"
                                : card.fundingMode === "pooled_limit"
                                ? "Pooled wallet limit"
                                : card.ingestionMethod === "commercial_network_feed"
                                ? "Network feed"
                                : `CSV statement (cutoff day ${card.statementCutoffDay || 28})`}
                              {linkedSubsCount > 0 ? ` · ${linkedSubsCount} sub(s)` : ""}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-medium text-gray-800">{card.cardholderName}</p>
                            <p className="text-[11px] text-gray-400">{card.department}</p>
                          </td>
                          <td className="py-3.5 px-3">
                            {card.fundingMode === "allocated_balance" ? (
                              <>
                                <p className="font-bold text-[#087f70]">
                                  {formatMoney(card.availableCardBalance, card.currency)} avail
                                </p>
                                <p className="text-[10px] text-gray-400">
                                  Spent {formatMoney(card.monthlySpent, card.currency)}
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="font-semibold text-[#10231d]">
                                  {formatMoney(card.monthlySpent, card.currency)} spent
                                </p>
                                {card.monthlyLimit && (
                                  <p className="text-[10px] text-gray-400">
                                    of {formatMoney(card.monthlyLimit, card.currency)} cap
                                  </p>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-[11px] text-[#68726d]">
                            {card.accountingAccount}
                          </td>
                          <td className="py-3.5 px-3">
                            <StatusBadge
                              status={card.status === "active" ? "active" : "paused"}
                              label={card.status === "active" ? "Active" : "Frozen"}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))}

      {/* ── SCREEN 2: Cards → Card Requests ── */}
      {view === "requests" &&
        (() => {
          const selectedReq = selectedRequestId
            ? entityRequests.find((r) => r.id === selectedRequestId) ?? null
            : null;

          if (selectedReq) {
            const allowedToApprove = canApproveRequest(selectedReq.department);
            const targetCard = selectedReq.targetCardId
              ? findInstrument(selectedReq.targetCardId)
              : null;
            const typeLabel =
              selectedReq.requestType === "subscription_virtual_card"
                ? "Subscription Card"
                : selectedReq.requestType === "one_off_vendor_spend"
                  ? "Single-Use Card"
                  : selectedReq.requestType === "card_top_up"
                    ? "Card Balance Top-Up"
                    : "Employee T&E Card";
            const typeBadgeClass =
              selectedReq.requestType === "subscription_virtual_card"
                ? "bg-emerald-50 text-emerald-700"
                : selectedReq.requestType === "one_off_vendor_spend"
                  ? "bg-teal-50 text-teal-800"
                  : selectedReq.requestType === "card_top_up"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-blue-50 text-blue-700";

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedRequestId(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Card Requests
                  </button>

                  {selectedReq.status === "pending" ? (
                    allowedToApprove ? (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            rejectCardRequest(selectedReq.id);
                            toast.info("Request rejected");
                          }}
                          className="h-9 rounded-xl border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1.5" />
                          Reject Request
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            const res = approveCardRequest(selectedReq.id);
                            toast.success(res.message);
                          }}
                          className="h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                          Approve Request
                        </Button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-medium text-gray-500">
                        <Lock className="w-3.5 h-3.5" /> Awaiting Finance Approver
                      </span>
                    )
                  ) : (
                    <StatusBadge status={selectedReq.status} />
                  )}
                </div>

                {/* Request Summary Card */}
                <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-[#10231d]">
                          {selectedReq.vendorOrPurpose}
                        </h2>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${typeBadgeClass}`}
                        >
                          {typeLabel}
                        </span>
                        <StatusBadge status={selectedReq.status} />
                      </div>
                      <p className="text-xs text-[#68726d]">
                        Submitted by <strong className="text-[#10231d]">{selectedReq.requesterName}</strong> ({selectedReq.department}) · {selectedReq.requestedAt}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        {selectedReq.requestType === "card_top_up"
                          ? "Requested Top-Up"
                          : "Requested Spend Limit"}
                      </p>
                      <p className="text-2xl font-extrabold text-[#087f70] mt-0.5">
                        {formatMoney(selectedReq.requestedLimit, selectedReq.currency)}
                      </p>
                      <p className="text-[11px] text-gray-500 capitalize">
                        {selectedReq.cadence === "one_off"
                          ? "One-off load"
                          : `${selectedReq.cadence} cap`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Requester &amp; Department
                      </p>
                      <p className="font-semibold text-[#10231d] mt-1">
                        {selectedReq.requesterName}
                      </p>
                      <p className="text-[11px] text-[#68726d]">{selectedReq.department}</p>
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Fulfillment Action
                      </p>
                      <p className="font-semibold text-[#10231d] mt-1">
                        {selectedReq.requestType === "card_top_up"
                          ? "Load funds onto existing card"
                          : selectedReq.requestType === "one_off_vendor_spend"
                            ? "Issue single-use virtual card"
                            : selectedReq.requestType === "employee_te_card"
                              ? "Issue employee T&E card"
                              : "Issue dedicated virtual card"}
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        Auto-executed upon Finance approval
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Target Payment Instrument
                      </p>
                      {targetCard ? (
                        <>
                          <p className="font-semibold text-[#10231d] mt-1">
                            {targetCard.alias} · •••• {targetCard.last4}
                          </p>
                          <p className="text-[11px] text-[#68726d]">
                            Current balance:{" "}
                            {formatMoney(targetCard.availableCardBalance ?? 0, targetCard.currency)}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold text-[#10231d] mt-1">
                            New Villeto Card ({selectedReq.currency})
                          </p>
                          <p className="text-[11px] text-[#68726d]">
                            Merchant-controlled corporate card
                          </p>
                        </>
                      )}
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Approval Scope
                      </p>
                      <p className="font-semibold text-[#10231d] mt-1">
                        {allowedToApprove ? "Authorized Approver" : "View Only"}
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        {selectedReq.status === "pending"
                          ? "Pending Finance review"
                          : `Marked ${selectedReq.status}`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Justification & Approval Impact */}
                <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    Business Justification
                  </h3>
                  <p className="text-sm text-[#10231d] leading-relaxed">
                    {selectedReq.justification}
                  </p>
                  <div className="p-3.5 rounded-xl bg-[#f8fbfa] border border-black/[0.06] text-xs text-[#52605a]">
                    <strong className="text-[#10231d]">Approval impact: </strong>
                    {selectedReq.requestType === "card_top_up" && targetCard
                      ? `Approving this request immediately loads ${formatMoney(selectedReq.requestedLimit, selectedReq.currency)} from the corporate wallet onto ${targetCard.alias} (•••• ${targetCard.last4}).`
                      : `Approving this request issues a new ${selectedReq.currency} Villeto card for ${selectedReq.vendorOrPurpose} capped at ${formatMoney(selectedReq.requestedLimit, selectedReq.currency)}${selectedReq.cadence === "one_off" ? " (one-off)" : ` / ${selectedReq.cadence}`}.`}
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-3">
              {entityRequests.length === 0 ? (
                <p className="text-xs text-gray-400 py-8 text-center">
                  No card or top-up requests in your scope.
                </p>
              ) : (
                entityRequests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setSelectedRequestId(req.id)}
                    className="w-full text-left flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-gray-100 hover:border-[#087f70]/30 hover:bg-[#f8fbfa] transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#10231d]">
                          {req.vendorOrPurpose}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            req.requestType === "subscription_virtual_card"
                              ? "bg-emerald-50 text-emerald-700"
                              : req.requestType === "one_off_vendor_spend"
                                ? "bg-teal-50 text-teal-800"
                                : req.requestType === "card_top_up"
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {req.requestType === "subscription_virtual_card"
                            ? "Subscription Card"
                            : req.requestType === "one_off_vendor_spend"
                              ? "Single-Use Card"
                              : req.requestType === "card_top_up"
                                ? "Card Balance Top-Up"
                                : "Employee T&E Card"}
                        </span>
                        <StatusBadge status={req.status} />
                      </div>
                      <p className="text-xs text-gray-600">
                        Requested by <strong>{req.requesterName}</strong> ({req.department}) ·{" "}
                        {req.requestedAt}
                      </p>
                      <p className="text-[11px] text-[#68726d] truncate">{req.justification}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-bold text-[#10231d]">
                          {formatMoney(req.requestedLimit, req.currency)}
                        </p>
                        <p className="text-[10px] text-gray-400 capitalize">
                          {req.cadence === "one_off" ? "One-off load" : `${req.cadence} cap`}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                  </button>
                ))
              )}
            </div>
          );
        })()}

      {/* ── SCREEN 3: Cards → Subscriptions ── */}
      {view === "subscriptions" &&
        (selectedSub ? (
          <SubscriptionDetailView
            sub={selectedSub}
            vendor={findVendor(selectedSub.vendorId)}
            instrument={findInstrument(selectedSub.cardInstrumentId)}
            transactions={allEntityTransactionsUnscoped.filter(
              (t) => t.subscriptionId === selectedSub.id && canSeeCardTransaction(t),
            )}
            hasCardTransactionAccess={Boolean(
              selectedSub.cardInstrumentId &&
                (() => {
                  const card = findInstrument(selectedSub.cardInstrumentId);
                  if (!card) return false;
                  if (role.cardVisibilityScope === "company") return true;
                  if (role.cardVisibilityScope === "department") {
                    return card.department === role.department;
                  }
                  return isCardOwnedByCurrentUser(card);
                })(),
            )}
            intakeDocs={entityIntakeDocs.filter(
              (d) => d.linkedSubscriptionId === selectedSub.id,
            )}
            assignedTasks={myResponsibilityTasks.filter(
              (t) => t.subscriptionId === selectedSub.id && t.status === "open",
            )}
            role={role}
            onBack={() => setSelectedSubId(null)}
            onOpenVendor={(v) => setInspectVendor(v)}
            onPreviewDoc={(d) => setPreviewDoc(d)}
            onCompleteTask={(taskId, title) => {
              completeSubscriptionTask(taskId);
              toast.success(`Completed task: ${title}`);
            }}
            onUploadDoc={() => {
              setAttachTargetTx(null);
              setShowUploadDocModal(true);
            }}
            onReassignManager={(newManager, backup) => {
              reassignSubscriptionOwner(selectedSub.id, newManager, backup);
              toast.success(
                newManager
                  ? `Reassigned Subscription Manager to ${newManager} (company card unchanged)`
                  : `Returned to ${selectedSub.department} Department Queue (company card unchanged)`,
              );
            }}
            onStatusChange={(nextStatus) => {
              updateSubscriptionStatus(selectedSub.id, nextStatus);
              toast.success(`Subscription marked as ${nextStatus}`);
            }}
            onJumpToTransactions={() => router.push("/cards/demo/transactions")}
            onJumpToFunding={() => router.push("/cards/demo/statements")}
            onOpenAgreement={(agreementId) =>
              router.push(`/vendors/demo/agreements?id=${agreementId}`)
            }
            onRequestLinkAgreement={() => {
              setPickAgreementForSubId(entityAgreements[0]?.id ?? "");
              setLinkSubModalOpen(true);
            }}
            onApproveVariance={(txId) => {
              approveTransactionVariance(txId);
              toast.success("Variance approved");
            }}
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <StatsCard
                title="Active Commitments"
                value={String(activeOrRenewalSubs.length)}
                subtitle={
                  <span className="text-[11px] text-[#68726d]">
                    {entitySubscriptions.length} visible in {role.cardVisibilityScope} scope
                  </span>
                }
                trend="none"
                icon={<Cards variant="Bulk" className="w-5 h-5 text-[#0ea894]" />}
                accentColor="#0ea894"
              />
              <StatsCard
                title="Expected Monthly (USD)"
                value={formatMoney(monthlyUsdTotal, "USD")}
                subtitle={
                  <span className="text-[11px] text-[#68726d]">
                    YTD USD Billed: {formatMoney(ytdUsdTotal, "USD")}
                  </span>
                }
                trend="none"
                icon={<CreditCard className="w-5 h-5 text-[#087f70]" />}
                accentColor="#087f70"
              />
              <StatsCard
                title="Declined / Renewal Due"
                value={String(declinedOrRenewalSubs.length)}
                subtitle={
                  <span className="text-[11px] text-red-600 font-medium">
                    {
                      entitySubscriptions.filter((s) => s.status === "payment_declined")
                        .length
                    }{" "}
                    declined ·{" "}
                    {
                      entitySubscriptions.filter((s) => s.status === "renewal_due")
                        .length
                    }{" "}
                    renewal due
                  </span>
                }
                trend="none"
                icon={<Bell className="w-5 h-5 text-red-500" />}
                accentColor="#ef4444"
              />
              <StatsCard
                title="Receipt & Variance Alerts"
                value={String(
                  scopedEntityTransactions.filter(
                    (t) => t.receiptStatus !== "matched" || t.shadowItRecurringFlag,
                  ).length,
                )}
                subtitle={
                  <button
                    type="button"
                    onClick={() => router.push("/cards/demo/transactions")}
                    className="text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    Reconcile in Card Transactions &rarr;
                  </button>
                }
                trend="none"
                icon={<FileCheck2 className="w-5 h-5 text-amber-600" />}
                accentColor="#d97706"
              />
            </div>

            {/* Outer View Switcher: All Accessible (RBAC) vs My Responsibilities (Task-based) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 bg-[#edeef0] rounded-xl border border-black/[0.04]">
                <button
                  type="button"
                  onClick={() => setSubViewMode("all_accessible")}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    subViewMode === "all_accessible"
                      ? "bg-white text-[#10231d] shadow-xs"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  All Accessible ({entitySubscriptions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubViewMode("my_responsibilities")}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                    subViewMode === "my_responsibilities"
                      ? "bg-white text-[#10231d] shadow-xs"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  My Responsibilities
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#087f70]/10 text-[#087f70]">
                    {myResponsibilityTasks.filter((t) => t.status === "open").length}
                  </span>
                </button>
              </div>
              <span className="text-[11px] text-[#68726d]">
                Subscription RBAC Scope:{" "}
                <strong className="text-[#10231d] capitalize">
                  {role.subscriptionPermissions.viewScope}
                </strong>{" "}
                · Card Transaction Scope:{" "}
                <strong className="text-[#10231d] capitalize">
                  {role.cardVisibilityScope}
                </strong>
              </span>
            </div>

            {subViewMode === "my_responsibilities" ? (
              <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#10231d]">
                    My Assigned Tasks &amp; Department Queue
                  </h3>
                  <p className="text-xs text-[#68726d]">
                    Lifecycle tasks assigned to {role.userName} (renewals, variance
                    investigations, invoice collection) plus unassigned {role.department}{" "}
                    departmental queue items.
                  </p>
                </div>
                {myResponsibilityTasks.length === 0 ? (
                  <p className="text-xs text-gray-400 py-8 text-center">
                    No open subscription tasks assigned to you or your department queue.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {myResponsibilityTasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => setSelectedSubId(task.subscriptionId)}
                        className="p-4 rounded-xl border border-gray-200/80 bg-[#fbfcfb] hover:bg-[#f0faf8]/60 hover:border-[#087f70]/30 transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#10231d]">
                              {task.subscriptionName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                                task.kind === "variance_investigation"
                                  ? "bg-amber-50 text-amber-800"
                                  : task.kind === "invoice_collection"
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-purple-50 text-purple-800"
                              }`}
                            >
                              {task.kind.replace("_", " ")}
                            </span>
                            {task.assigneeUserName === null && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 text-gray-700">
                                {task.department} Dept Queue
                              </span>
                            )}
                            {task.status === "completed" && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                                Completed
                              </span>
                            )}
                          </div>
                          <p className="font-medium text-gray-800">{task.title}</p>
                          <p className="text-[11px] text-[#68726d]">
                            {task.detail} · Due {task.dueDate}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#087f70] shrink-0">
                          View details &rarr;
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-4 min-w-0 overflow-hidden">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="inline-flex flex-wrap p-1 bg-[#f3f4f6] rounded-xl gap-1">
                  {[
                    { key: "all", label: "All" },
                    { key: "active", label: "Active" },
                    { key: "payment_declined", label: "Declined" },
                    { key: "renewal_due", label: "Renewal Due" },
                    { key: "paused", label: "Paused" },
                    { key: "draft", label: "Draft" },
                    { key: "cancelled", label: "Cancelled" },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        statusFilter === tab.key
                          ? "bg-white text-gray-900 font-semibold shadow-xs"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-60">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search vendor, plan, owner…"
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                  />
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                      <th className="py-3 px-3">Vendor, Plan &amp; Seats</th>
                      <th className="py-3 px-3">Subscription Manager</th>
                      <th className="py-3 px-3">Company Card &amp; GL</th>
                      <th className="py-3 px-3">Expected vs. Last Charge</th>
                      <th className="py-3 px-3">YTD &amp; Receipts</th>
                      <th className="py-3 px-3">Next / Renewal</th>
                      <th className="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {filteredSubscriptions.map((sub) => {
                      const card = findInstrument(sub.cardInstrumentId);
                      const vendor = findVendor(sub.vendorId);
                      return (
                        <tr
                          key={sub.id}
                          onClick={() => setSelectedSubId(sub.id)}
                          className="hover:bg-[#f7fbfa] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-[#10231d]">
                                {sub.merchantName}
                              </span>
                              {sub.agreementId && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(
                                      `/vendors/demo/agreements?id=${sub.agreementId}`,
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-semibold hover:bg-purple-100 cursor-pointer"
                                >
                                  {sub.agreementCode || "Agreement"} &rarr;
                                </button>
                              )}
                              {vendor && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInspectVendor(vendor);
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f0faf8] text-[#087f70] text-[10px] font-semibold hover:bg-[#e1f5f0] cursor-pointer"
                                >
                                  <Shop className="w-2.5 h-2.5" />
                                  Vendor Profile
                                </button>
                              )}
                            </div>
                            <p className="text-[11px] text-[#68726d]">{sub.description}</p>
                            <p className="text-[10px] text-gray-400">
                              {sub.commitmentSummary || sub.seatOrUnitInfo}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            {sub.ownerName ? (
                              <p className="font-medium text-gray-800">{sub.ownerName}</p>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 rounded bg-gray-100 text-[10px] font-semibold text-gray-700">
                                {sub.department} Dept Queue
                              </span>
                            )}
                            <p className="text-[11px] text-gray-500">
                              {sub.department}
                              {sub.backupManagerName
                                ? ` · Backup: ${sub.backupManagerName}`
                                : ""}
                            </p>
                            <p className="text-[10px] text-gray-400 font-mono">
                              {sub.billingEmail}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            {card ? (
                              <div>
                                <p className="font-medium text-gray-800">
                                  {card.alias} · •••• {card.last4}
                                </p>
                                <p className="text-[10px] text-[#68726d]">{sub.glAccount}</p>
                              </div>
                            ) : (
                              <span className="text-gray-400">Unassigned</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-[#10231d]">
                              {formatMoney(sub.expectedAmount, sub.currency)}
                              <span className="text-[10px] text-gray-400 font-normal">
                                {" "}
                                / {sub.cadence.replace("ly", "")}
                              </span>
                            </p>
                            <p className="text-[10px] text-[#68726d]">
                              {sub.lastChargeAmount != null
                                ? `Last: ${formatMoney(
                                    sub.lastChargeAmount,
                                    sub.currency,
                                  )} (${sub.lastChargeDate})`
                                : "No charges yet"}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-gray-800">
                              {formatMoney(sub.ytdSpend, sub.currency)} YTD
                            </p>
                            <p className="text-[10px] text-[#087f70] font-medium">
                              {sub.matchedReceiptsCount}/{sub.chargeCount} receipts matched
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-medium text-gray-800">
                              {sub.nextExpectedChargeDate}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              {sub.autoRenew ? "Auto-renews" : "Non-renewing"} ·{" "}
                              {sub.renewalNoticeDays}d notice
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="space-y-1">
                              {renderSubscriptionBadge(sub.status)}
                              {sub.statusReason && (
                                <p className="text-[10px] text-gray-500 max-w-[180px] leading-tight">
                                  {sub.statusReason}
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        ))}

      {/* ── SCREEN 4: Cards → Statements & Funding ── */}
      {view === "statements" && (
        <FundingAndStatementsView
          role={role}
          walletBalanceUsd={walletBalanceUsd}
          walletBalanceNgn={walletBalanceNgn}
          visibleNativeCards={visibleNativeCards}
          externalCards={externalCards}
          statements={entityStatements}
          fundingEvents={fundingEvents.filter((f) => f.legalEntityId === legalEntityId)}
          controlledSubTab={statementsSubTab}
          onSubTabChange={setStatementsSubTab}
          canFundCard={canFundCard}
          onDepositPool={(cur, amt, bank) => depositToCentralPool(cur, amt, bank)}
          onFundSpecificCard={(cardId, amt, note) =>
            fundSpecificCard({ cardId, amount: amt, note })
          }
          onRequestCardTopUp={(card, amt, reason) =>
            submitCardRequest({
              requestType: "card_top_up",
              targetCardId: card.id,
              requesterName: role.userName,
              department: role.department,
              vendorOrPurpose: `Top-Up · ${card.alias} (•••• ${card.last4})`,
              justification: reason,
              currency: card.currency,
              requestedLimit: amt,
              cadence: "one_off",
            })
          }
          onImportStatementForCard={(cardId) => openCsvImporter(cardId)}
          onSettleStatement={(stId) => {
            settleCreditStatement(stId);
            toast.success(
              "Statement settled: Dr 2110 Credit Card Payable / Cr Corporate Bank",
            );
          }}
        />
      )}

      {/* ── SCREEN 5: Expenses → Card Transactions (With Outer RBAC Scope Tabs!) ── */}
      {view === "transactions" && (
        <div className="space-y-4">
          {/* Outer Permission Scope Switcher (Matches Villeto Expenses Module: Company | Team | My) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 bg-[#edeef0] rounded-xl border border-black/[0.04]">
              {availableTxScopeTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTxScopeTab(tab.key)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveTxScope === tab.key
                      ? "bg-white text-[#10231d] shadow-xs"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="text-xs text-[#68726d]">
              Logged-in permission scope:{" "}
              <strong className="text-[#10231d]">{role.label}</strong> (
              {availableTxScopeTabs.map((t) => t.label.split(" ")[0]).join(" + ")})
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-4 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap items-center gap-1 bg-[#f3f4f6] p-1 rounded-xl">
                  {[
                    { key: "all", label: `All Charges (${scopedEntityTransactions.length})` },
                    { key: "subscription", label: "Subscriptions" },
                    { key: "one_off_vendor", label: "One-Off Purchases" },
                    { key: "employee_card", label: "Employee T&E Cards" },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() =>
                        setTxSourceFilter(
                          tab.key as
                            | "all"
                            | "subscription"
                            | "one_off_vendor"
                            | "employee_card",
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        txSourceFilter === tab.key
                          ? "bg-white text-gray-900 font-semibold shadow-xs"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <Select value={txFilter} onValueChange={setTxFilter}>
                  <SelectTrigger className="h-9 w-40 rounded-xl border-gray-200 text-xs">
                    <SelectValue placeholder="Receipt status" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="missing_receipt">Missing Receipt</SelectItem>
                    <SelectItem value="variance_review">Variance Review</SelectItem>
                    <SelectItem value="matched">Matched</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <p className="text-[11px] text-[#68726d]">
                Click any transaction row to inspect double-entry GL accounting &amp; attached documents.
              </p>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    <th className="py-3 px-3">Date &amp; Merchant</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Card &amp; Accounting Offset</th>
                    <th className="py-3 px-3">Amount</th>
                    <th className="py-3 px-3">Receipt / Policy Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-gray-400">
                        No card transactions match this scope and filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => {
                      const card = findInstrument(tx.cardInstrumentId);
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setInspectTxId(tx.id)}
                          className={`cursor-pointer transition-colors ${
                            tx.isNewlyAdded
                              ? "bg-emerald-50/40 hover:bg-emerald-50/70"
                              : "hover:bg-[#f7fbfa]"
                          }`}
                        >
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-[#10231d]">
                                {tx.merchantName}
                              </p>
                              {tx.isNewlyAdded && (
                                <span className="px-1.5 py-0.5 rounded bg-[#087f70] text-white text-[9px] font-bold uppercase">
                                  Imported
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#68726d]">
                              {tx.chargeDate} · {tx.description} · Ref{" "}
                              {tx.statementReference}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                tx.spendType === "subscription"
                                  ? "bg-[#f0faf8] text-[#087f70]"
                                  : tx.spendType === "one_off_vendor"
                                  ? "bg-teal-50 text-teal-800"
                                  : "bg-blue-50 text-blue-700"
                              }`}
                            >
                              {tx.spendType === "subscription"
                                ? "Subscription"
                                : tx.spendType === "one_off_vendor"
                                ? "One-Off Purchase"
                                : "Employee T&E"}
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-medium text-gray-800">
                              {card ? `${card.alias} · •••• ${card.last4}` : "Card"}
                            </p>
                            <p className="text-[10px] text-[#68726d]">
                              Cr {card?.accountingAccount}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-[#10231d]">
                            {formatMoney(tx.amount, tx.currency)}
                          </td>
                          <td className="py-3.5 px-3 space-y-1">
                            {tx.shadowItRecurringFlag && (
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-800 border border-purple-200 mr-1">
                                <ShieldAlert className="w-3 h-3" />
                                Recurring SaaS on T&amp;E Card
                              </div>
                            )}
                            {tx.receiptStatus === "matched" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                Matched ({tx.attachedDocumentIds.length} doc
                                {tx.attachedDocumentIds.length > 1 ? "s" : ""})
                              </span>
                            ) : tx.receiptStatus === "variance_review" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <AlertTriangle className="w-3 h-3" />
                                Variance Review
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                Missing Receipt
                              </span>
                            )}
                          </td>
                          <td
                            className="py-3.5 px-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {tx.shadowItRecurringFlag &&
                            role.cardVisibilityScope !== "own" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const res = migrateShadowItToSubscription(tx.id);
                                  toast.success(res.message);
                                }}
                                className="h-7.5 rounded-lg text-[11px] border-purple-300 text-purple-800 hover:bg-purple-50"
                              >
                                Move to Subscription Card
                              </Button>
                            ) : tx.receiptStatus === "variance_review" &&
                              role.cardVisibilityScope !== "own" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  approveTransactionVariance(tx.id);
                                  toast.success("Variance approved");
                                }}
                                className="h-7.5 rounded-lg text-[11px] border-amber-300 text-amber-800 hover:bg-amber-50"
                              >
                                Approve Variance
                              </Button>
                            ) : tx.receiptStatus === "missing_receipt" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setAttachTargetTx(tx);
                                  setShowUploadDocModal(true);
                                }}
                                className="h-7.5 rounded-lg text-[11px]"
                              >
                                Attach Receipt
                              </Button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setInspectTxId(tx.id)}
                                className="text-[11px] font-semibold text-[#087f70] hover:underline cursor-pointer"
                              >
                                Accounting &rarr;
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── SCREEN 6: Inbox (With Visual Document Preview & Upload!) ── */}
      {view === "inbox" && (
        <div className="space-y-3">
          {entityIntakeDocs.map((doc) => (
            <div
              key={doc.id}
              className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#10231d]">
                      {doc.vendorName}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-gray-100 text-[10px] font-semibold uppercase text-gray-600">
                      {doc.docKind.replace("_", " ")}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-gray-100 text-[11px] font-mono text-gray-700">
                      {doc.invoiceNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-gray-100 text-[11px] text-gray-600">
                      {doc.billingCycle}
                    </span>
                    {doc.status === "needs_review" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        Needs Review
                      </span>
                    )}
                    {doc.status === "linked_to_card" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Linked to {doc.linkedTransactionIds.length} Card Charge(s)
                      </span>
                    )}
                    {doc.status === "sent_to_bill_pay" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        Moved to Bill Pay
                      </span>
                    )}
                    {doc.status === "duplicate" && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                        Duplicate Blocked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600">
                    {doc.senderEmail} · {doc.subject}
                  </p>
                  <p className="text-[11px] text-[#68726d]">{doc.summaryNote}</p>
                  <p className="text-[11px] text-[#087f70] font-medium">{doc.matchHint}</p>
                </div>

                <div className="text-right">
                  <p className="text-base font-bold text-[#10231d]">
                    {doc.docKind === "credit_note" ? "-" : ""}
                    {formatMoney(doc.amount, doc.currency)}
                  </p>
                  <p className="text-[11px] text-gray-400">{doc.receivedAt}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewDoc(doc)}
                    className="h-8 rounded-xl border-gray-200 text-xs font-semibold"
                  >
                    <Eye className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
                    Preview Document
                  </Button>

                  {doc.status === "needs_review" && (
                    <>
                      {doc.linkedTransactionIds.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            const res = linkDocumentToCard(doc.id);
                            if (res.ok) toast.success(res.message);
                          }}
                          className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                          Link to Suggested Charge
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setMultiLinkDocId(doc.id);
                          setMultiSelectedTxIds(doc.linkedTransactionIds);
                        }}
                        className="h-8 rounded-xl border-gray-200 text-xs font-semibold"
                      >
                        Link to Charge(s)…
                      </Button>
                      {role.cardVisibilityScope !== "own" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const res = moveDocumentToBillPay(doc.id);
                            if (res.ok) toast.info(res.message);
                          }}
                          className="h-8 rounded-xl border-gray-200 text-xs font-semibold"
                        >
                          Move to Bill Pay
                        </Button>
                      )}
                    </>
                  )}
                </div>

                {doc.status !== "duplicate" && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg text-gray-400 hover:text-gray-700"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="rounded-xl text-xs">
                      <DropdownMenuItem
                        onClick={() => {
                          const res = recordDuplicateCopy(doc.id);
                          if (res.ok) toast.warning(res.message);
                        }}
                        className="text-xs cursor-pointer"
                      >
                        Check duplicate resend
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Statement CSV Importer & Data Preview Modal ── */}
      <StatementCsvImportModal
        open={showCsvImportModal}
        onOpenChange={setShowCsvImportModal}
        cards={
          externalCards.length > 0
            ? externalCards
            : companyInstruments.length > 0
            ? companyInstruments
            : allEntityInstrumentsUnscoped
        }
        defaultCardId={csvDefaultCardId}
        existingTransactions={allEntityTransactionsUnscoped}
        subscriptions={allEntitySubscriptionsUnscoped}
        importCountSeed={csvImportCount}
        onConfirmImport={(cardId, selectedRows) => {
          const { added, skippedDuplicates } = importStatementBatch(
            cardId,
            selectedRows,
          );
          // Reset filters so imported rows are guaranteed visible immediately!
          setTxSourceFilter("all");
          setTxFilter("all");
          if (role.cardVisibilityScope === "company") {
            setTxScopeTab("company");
          }
          if (view === "statements") {
            setStatementsSubTab("external_statements");
          }
          toast.success(
            `Imported ${added} transaction(s) into Card Transactions & updated Statement total${
              skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicate skipped)` : ""
            }`,
          );
        }}
      />

      {/* ── Document Visual Preview Modal ── */}
      <DocumentVisualPreviewModal
        doc={previewDoc}
        open={Boolean(previewDoc)}
        onOpenChange={(open) => !open && setPreviewDoc(null)}
      />

      {/* ── Upload / Attach Receipt & Invoice Modal ── */}
      <UploadReceiptOrInvoiceModal
        open={showUploadDocModal}
        onOpenChange={(open) => {
          setShowUploadDocModal(open);
          if (!open) setAttachTargetTx(null);
        }}
        targetTransaction={attachTargetTx}
        existingUnlinkedDocs={entityIntakeDocs.filter(
          (d) => d.status === "needs_review",
        )}
        onLinkExistingDoc={(docId, txId) => {
          const res = linkDocumentToCard(docId, [txId]);
          if (res.ok) toast.success(res.message);
        }}
        onUploadNewDoc={(input) => {
          const created = uploadAndCreateDocument(input);
          toast.success(
            input.linkDirectlyToTxId
              ? `Attached ${created.filename} and marked transaction as Matched`
              : `Uploaded ${created.filename} to Inbox`,
          );
        }}
      />

      {/* ── External & Native Card Modals ── */}
      <IssueNativeCardModal
        open={showIssueNativeModal}
        onOpenChange={setShowIssueNativeModal}
        onIssued={() => {
          setCardTypeFilter("all");
          setSearch("");
        }}
      />

      <ConnectExternalCardModal
        open={showConnectExternalModal}
        onOpenChange={setShowConnectExternalModal}
        onConnected={() => {
          setCardTypeFilter("all");
          setSearch("");
        }}
      />

      {/* ── Vendor 360 Cross-Reference Modal ── */}
      <Dialog open={Boolean(inspectVendor)} onOpenChange={() => setInspectVendor(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          {inspectVendor && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  {inspectVendor.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d]">
                  Shared Vendor Directory Profile · {inspectVendor.category}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-1 text-xs">
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Verified Billing Domains
                  </p>
                  <p className="font-mono text-gray-800">
                    {inspectVendor.domains.join(", ")}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl border border-[#087f70]/20 bg-[#f7fbfa]">
                    <p className="text-[10px] font-semibold uppercase text-[#087f70]">
                      Card Subscriptions
                    </p>
                    <p className="text-base font-bold text-[#10231d] mt-1">
                      {
                        subscriptions.filter((s) => s.vendorId === inspectVendor.id)
                          .length
                      }{" "}
                      tracked
                    </p>
                    <p className="text-[11px] text-[#68726d]">
                      Reconciled in Card Transactions
                    </p>
                  </div>

                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-[10px] font-semibold uppercase text-gray-500">
                      Open Bill Pay (AP)
                    </p>
                    <p className="text-base font-bold text-[#10231d] mt-1">
                      {inspectVendor.hasPostpaidBills
                        ? formatMoney(inspectVendor.openBillPayBalanceNgn, "NGN")
                        : "₦0.00"}
                    </p>
                    <p className="text-[11px] text-[#68726d]">
                      {inspectVendor.hasPostpaidBills
                        ? "Mixed vendor (Card + AP)"
                        : "Card-only vendor"}
                    </p>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setInspectVendor(null);
                    router.push("/vendors");
                  }}
                  className="rounded-xl text-xs"
                >
                  Open Vendors Module <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Transaction Double-Entry Accounting & Document Inspector ── */}
      <Dialog open={Boolean(inspectTx)} onOpenChange={() => setInspectTxId(null)}>
        <DialogContent className="max-w-lg rounded-2xl">
          {inspectTx && (() => {
            const card = findInstrument(inspectTx.cardInstrumentId);
            const isCredit = card?.kind === "external_credit";
            const attachedDocs = entityIntakeDocs.filter((d) =>
              inspectTx.attachedDocumentIds.includes(d.id),
            );
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-base font-bold text-[#10231d]">
                    {inspectTx.merchantName} ·{" "}
                    {formatMoney(inspectTx.amount, inspectTx.currency)}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#68726d]">
                    {inspectTx.chargeDate} · Statement Ref {inspectTx.statementReference}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-3.5 py-1 text-xs">
                  <div className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f8fbfa] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#10231d]">
                        Accounting Treatment (
                        {isCredit ? "Credit / Charge Card" : "Debit / Prepaid Card"})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border text-[10px] font-semibold text-[#087f70]">
                        {inspectTx.taxLabel}
                      </span>
                    </div>
                    <div className="divide-y divide-gray-200/60 bg-white rounded-lg border border-gray-200/80 p-2.5 font-mono text-[11px]">
                      <div className="flex justify-between pb-1.5">
                        <span>Dr {inspectTx.glAccount}</span>
                        <span className="font-semibold">
                          {formatMoney(inspectTx.amount, inspectTx.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1.5 text-[#087f70]">
                        <span>Cr {card?.accountingAccount || "Card Clearing"}</span>
                        <span className="font-semibold">
                          {formatMoney(inspectTx.amount, inspectTx.currency)}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#68726d]">
                      {isCredit
                        ? "Recorded against Credit Card Payable liability. Cash leaves the corporate bank later when the monthly card statement is settled."
                        : "Direct debit/prepaid capture reduces the company bank or card wallet balance directly."}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                        Attached Supporting Documents ({attachedDocs.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachTargetTx(inspectTx);
                          setInspectTxId(null);
                          setShowUploadDocModal(true);
                        }}
                        className="text-[11px] font-semibold text-[#087f70] hover:underline cursor-pointer"
                      >
                        + Attach document
                      </button>
                    </div>
                    {attachedDocs.length === 0 ? (
                      <p className="text-xs text-gray-500">
                        No receipt or invoice attached yet.
                      </p>
                    ) : (
                      attachedDocs.map((d) => (
                        <div
                          key={d.id}
                          onClick={() => setPreviewDoc(d)}
                          className="flex items-center justify-between p-2.5 rounded-xl border border-gray-200 bg-white hover:bg-[#f7fbfa] cursor-pointer"
                        >
                          <div>
                            <p className="font-semibold text-[#10231d]">{d.filename}</p>
                            <p className="text-[10px] text-gray-500">
                              {d.docKind.toUpperCase()} · {d.invoiceNumber} · Click to
                              preview
                            </p>
                          </div>
                          <span className="font-semibold">
                            {d.docKind === "credit_note" ? "-" : ""}
                            {formatMoney(d.amount, d.currency)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setInspectTxId(null);
                      router.push("/accounting");
                    }}
                    className="rounded-xl text-xs"
                  >
                    Open Accounting Module <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ── Many-to-Many Link Document Across Multiple Cycle Charges ── */}
      <Dialog open={Boolean(multiLinkDocId)} onOpenChange={() => setMultiLinkDocId(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Link Document to One or Multiple Charges
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              A consolidated invoice or credit note can support multiple threshold charges in the same billing cycle.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-64 overflow-y-auto modal-scrollbar pr-1 py-1">
            {allEntityTransactionsUnscoped.map((tx) => {
              const checked = multiSelectedTxIds.includes(tx.id);
              return (
                <label
                  key={tx.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-gray-200 hover:bg-gray-50 cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(val) => {
                        setMultiSelectedTxIds((prev) =>
                          val === true
                            ? [...prev, tx.id]
                            : prev.filter((id) => id !== tx.id),
                        );
                      }}
                    />
                    <div>
                      <p className="font-semibold text-[#10231d]">{tx.merchantName}</p>
                      <p className="text-[11px] text-gray-500">
                        {tx.chargeDate} · {tx.description}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold">{formatMoney(tx.amount, tx.currency)}</span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMultiLinkDocId(null)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={multiSelectedTxIds.length === 0}
              onClick={() => {
                if (!multiLinkDocId) return;
                const res = linkDocumentToCard(multiLinkDocId, multiSelectedTxIds);
                if (res.ok) toast.success(res.message);
                setMultiLinkDocId(null);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Link to {multiSelectedTxIds.length} Charge(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── New Card Spend (recurring or one-off, existing or new card) ── */}
      <NewCardSpendModal
        key={`spend-${showCreateModal}-${spendDefaultKind}`}
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        role={role}
        eligibleCards={companyInstruments.filter((c) => c.status === "active")}
        defaultKind={spendDefaultKind}
        onConnectExternalCard={() => setShowConnectExternalModal(true)}
        onCreated={(kind) => {
          setStatusFilter("all");
          setSearch("");
          setTxSourceFilter("all");
          setTxFilter("all");
          router.push(kind === "recurring" ? "/cards/demo/subscriptions" : "/cards/demo/transactions");
        }}
      />

      {/* ── Link Existing Standalone Subscription to a Vendor Agreement (Reverse Link) ── */}
      <Dialog open={linkSubModalOpen} onOpenChange={setLinkSubModalOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Link Subscription to a Vendor Agreement
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Attach this existing card subscription to an approved commercial agreement
              without recreating it or duplicating contract terms.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <Select
              value={pickAgreementForSubId}
              onValueChange={setPickAgreementForSubId}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue placeholder="Choose a vendor agreement…" />
              </SelectTrigger>
              <SelectContent className="rounded-xl text-xs">
                {entityAgreements.map((a) => (
                  <SelectItem key={a.id} value={a.id} className="text-xs">
                    {a.agreementCode} · {a.agreementName} ({a.commitmentTermMonths}m
                    commit)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLinkSubModalOpen(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!pickAgreementForSubId || !selectedSub}
              onClick={() => {
                const agr = entityAgreements.find(
                  (a) => a.id === pickAgreementForSubId,
                );
                if (!agr || !selectedSub) return;
                linkSubscriptionToAgreement({
                  subscriptionId: selectedSub.id,
                  agreementId: agr.id,
                  agreementCode: agr.agreementCode,
                  commitmentSummary: `${agr.commitmentTermMonths}-mo commit (${agr.currency} ${agr.totalCommittedExposure.toLocaleString()})`,
                });
                linkExternalRecordToAgreement({
                  agreementId: agr.id,
                  kind: "card_subscription",
                  recordId: selectedSub.id,
                  label: `${selectedSub.merchantName} (${selectedSub.description})`,
                  actorName: role.userName,
                });
                toast.success(
                  `Linked ${selectedSub.merchantName} to ${agr.agreementCode}`,
                );
                setLinkSubModalOpen(false);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Link Agreement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── New Card Request (New Card or Card Top-Up) ── */}
      <RequestCardModal
        key={`req-${showRequestModal}-${requestDefaultType}`}
        open={showRequestModal}
        onOpenChange={setShowRequestModal}
        role={role}
        displayUserName={role.userName}
        topUpCards={allEntityInstrumentsUnscoped.filter(
          (c) => c.fundingMode !== "external_issuer" && c.status !== "expired",
        )}
        defaultType={requestDefaultType}
        onSubmitted={() => {
          toast.success("Request added to Card Requests queue");
          if (view !== "requests") router.push("/cards/demo/requests");
        }}
      />
    </div>
  );
}

function SubscriptionDetailView({
  sub,
  vendor,
  instrument,
  transactions,
  hasCardTransactionAccess,
  intakeDocs,
  assignedTasks,
  role,
  onBack,
  onOpenVendor,
  onPreviewDoc,
  onCompleteTask,
  onUploadDoc,
  onReassignManager,
  onStatusChange,
  onJumpToTransactions,
  onJumpToFunding,
  onOpenAgreement,
  onRequestLinkAgreement,
  onApproveVariance,
}: {
  sub: DemoCardSubscription;
  vendor?: DemoVendorProfile;
  instrument?: DemoCardInstrument;
  transactions: ReturnType<typeof useCardSubscriptionsDemoStore.getState>["transactions"];
  hasCardTransactionAccess: boolean;
  intakeDocs: ReturnType<typeof useCardSubscriptionsDemoStore.getState>["intakeDocs"];
  assignedTasks: ReturnType<
    typeof useCardSubscriptionsDemoStore.getState
  >["subscriptionTasks"];
  role: DemoRoleProfile;
  onBack: () => void;
  onOpenVendor: (vendor: DemoVendorProfile) => void;
  onPreviewDoc: (doc: DemoIntakeDocument) => void;
  onCompleteTask: (taskId: string, title: string) => void;
  onUploadDoc: () => void;
  onReassignManager: (newManager: string | null, backupManager?: string | null) => void;
  onStatusChange: (status: DemoCardSubscription["status"]) => void;
  onJumpToTransactions: () => void;
  onJumpToFunding: () => void;
  onOpenAgreement: (agreementId: string) => void;
  onRequestLinkAgreement: () => void;
  onApproveVariance: (txId: string) => void;
}) {
  const [editingManager, setEditingManager] = useState(false);
  const [nextManager, setNextManager] = useState(sub.ownerName || "");
  const [nextBackup, setNextBackup] = useState(sub.backupManagerName || "");

  const perms = role.subscriptionPermissions;
  const decCharges = transactions.filter((t) => t.cycleKey === "2026-12");
  const decTotal = decCharges.reduce((sum, t) => sum + t.amount, 0);
  const exceedsVariance =
    sub.expectedAmount != null &&
    sub.variancePercent != null &&
    decTotal > sub.expectedAmount * (1 + sub.variancePercent / 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Subscriptions
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {sub.status === "payment_declined" && role.canFundCardsScope !== "none" ? (
            <Button
              type="button"
              size="sm"
              onClick={onJumpToFunding}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9"
            >
              Fund Card to Retry &rarr;
            </Button>
          ) : (
            perms.canManageDocuments && (
              <Button
                type="button"
                size="sm"
                onClick={onUploadDoc}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9"
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                Upload Invoice
              </Button>
            )
          )}

          {hasCardTransactionAccess && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onJumpToTransactions}
              className="rounded-xl border-gray-200 bg-white text-xs font-semibold h-9"
            >
              <CreditCard className="w-3.5 h-3.5 mr-1.5 text-gray-500" />
              Card Transactions
            </Button>
          )}

          {(sub.agreementId ||
            perms.canCreate ||
            vendor ||
            perms.canManageManager ||
            perms.canManageRenewal ||
            perms.canRequestCancellation) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl border-gray-200 bg-white text-xs font-semibold h-9 px-3"
                >
                  Actions
                  <ChevronDown className="w-3.5 h-3.5 ml-1.5 text-gray-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5 text-xs">
                {sub.agreementId ? (
                  <DropdownMenuItem
                    onClick={() => onOpenAgreement(sub.agreementId!)}
                    className="rounded-lg py-2 cursor-pointer text-purple-800 font-medium"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 mr-2 text-purple-600" />
                    Commercial Agreement ({sub.agreementCode || "View"})
                  </DropdownMenuItem>
                ) : (
                  perms.canCreate && (
                    <DropdownMenuItem
                      onClick={onRequestLinkAgreement}
                      className="rounded-lg py-2 cursor-pointer text-purple-800 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5 mr-2 text-purple-600" />
                      Link to Vendor Agreement
                    </DropdownMenuItem>
                  )
                )}

                {vendor && (
                  <DropdownMenuItem
                    onClick={() => onOpenVendor(vendor)}
                    className="rounded-lg py-2 cursor-pointer"
                  >
                    <Shop className="w-3.5 h-3.5 mr-2 text-[#087f70]" />
                    Vendor Profile
                  </DropdownMenuItem>
                )}

                {perms.canManageManager && (
                  <DropdownMenuItem
                    onClick={() => {
                      setNextManager(sub.ownerName || "");
                      setNextBackup(sub.backupManagerName || "");
                      setEditingManager(true);
                    }}
                    className="rounded-lg py-2 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 mr-2 text-gray-500" />
                    Reassign Manager
                  </DropdownMenuItem>
                )}

                {perms.canManageRenewal &&
                  (sub.status === "active" || sub.status === "renewal_due") && (
                    <DropdownMenuItem
                      onClick={() => onStatusChange("paused")}
                      className="rounded-lg py-2 cursor-pointer text-amber-700"
                    >
                      <PauseCircle className="w-3.5 h-3.5 mr-2" />
                      Pause Subscription
                    </DropdownMenuItem>
                  )}

                {perms.canManageRenewal && sub.status === "paused" && (
                  <DropdownMenuItem
                    onClick={() => onStatusChange("active")}
                    className="rounded-lg py-2 cursor-pointer text-emerald-700"
                  >
                    <PlayCircle className="w-3.5 h-3.5 mr-2" />
                    Resume Subscription
                  </DropdownMenuItem>
                )}

                {perms.canRequestCancellation && sub.status !== "cancelled" && (
                  <DropdownMenuItem
                    onClick={() => onStatusChange("cancelled")}
                    className="rounded-lg py-2 cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50"
                  >
                    <StopCircle className="w-3.5 h-3.5 mr-2" />
                    Request Cancellation
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {assignedTasks.length > 0 && (
        <div className="space-y-2">
          {assignedTasks.map((task) => (
            <div
              key={task.id}
              className="p-4 rounded-2xl bg-[#f0faf8] border border-[#087f70]/25 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-white border border-[#087f70]/20 text-[10px] font-bold uppercase text-[#087f70]">
                    {task.kind.replace("_", " ")}
                  </span>
                  <span className="font-bold text-[#10231d]">{task.title}</span>
                </div>
                <p className="text-[11px] text-[#52605a]">
                  {task.detail} · Due {task.dueDate}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => onCompleteTask(task.id, task.title)}
                className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                Mark Task Done
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-[#10231d]">{sub.merchantName}</h2>
              {renderSubscriptionBadge(sub.status)}
            </div>
            <p className="mt-1 text-xs text-[#68726d]">
              {sub.description} · {sub.seatOrUnitInfo}
            </p>
            {sub.statusReason && (
              <p className="mt-1.5 text-xs font-medium text-amber-800">
                {sub.statusReason}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-[11px] uppercase font-semibold tracking-wider text-gray-400">
              Expected Recurring Charge
            </p>
            <p className="text-2xl font-extrabold text-[#087f70]">
              {formatMoney(sub.expectedAmount, sub.currency)}
              <span className="text-xs font-medium text-[#68726d] ml-1">
                / {sub.cadence.replace("ly", "")}
              </span>
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              YTD Billed: <strong>{formatMoney(sub.ytdSpend, sub.currency)}</strong> (
              {sub.matchedReceiptsCount}/{sub.chargeCount} receipts matched)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-gray-100 text-xs">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Subscription Manager &amp; Dept
            </p>
            <p className="mt-1 font-semibold text-gray-900">
              {sub.ownerName || `${sub.department} Department Queue`}
            </p>
            <p className="text-[11px] text-gray-500">
              {sub.department}
              {sub.backupManagerName ? ` · Backup: ${sub.backupManagerName}` : ""} ·{" "}
              {sub.billingEmail}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              GL &amp; Tax Coding
            </p>
            <p className="mt-1 font-semibold text-gray-900">{sub.glAccount}</p>
            <p className="text-[11px] text-gray-500">{sub.taxCode}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Next Charge &amp; Renewal
            </p>
            <p className="mt-1 font-semibold text-gray-900">{sub.nextExpectedChargeDate}</p>
            <p className="text-[11px] text-gray-500">
              {sub.renewalNoticeDays}-day renewal alert ·{" "}
              {sub.autoRenew ? "Auto-renews" : "Manual"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Company Card (Entity-Owned)
            </p>
            <p className="mt-1 font-semibold text-gray-900">
              {instrument ? `${instrument.alias} · •••• ${instrument.last4}` : "—"}
            </p>
            {!role.canManagePaymentInstrument ? (
              <p className="text-[10px] text-gray-400 flex items-center gap-1 mt-0.5">
                <Lock className="w-2.5 h-2.5 shrink-0" />
                Card controls require Finance card permissions
              </p>
            ) : (
              instrument && (
                <p className="text-[11px] text-gray-500">{instrument.accountingAccount}</p>
              )
            )}
          </div>
        </div>
      </div>

      {/* Billing Cycle Activity */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#10231d]">
              December 2026 Billing Cycle
            </h3>
            <p className="text-xs text-[#68726d]">
              Supports multiple charges and multiple invoices, receipts, or credit notes in a single billing period.
            </p>
          </div>
          {hasCardTransactionAccess && (
            <div className="text-right">
              <p className="text-[11px] text-gray-500">
                Cycle Total ({decCharges.length} charges)
              </p>
              <p
                className={`text-lg font-bold ${
                  exceedsVariance ? "text-amber-700" : "text-[#10231d]"
                }`}
              >
                {formatMoney(decTotal, sub.currency)}
                {exceedsVariance && (
                  <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                    Above ±{sub.variancePercent}% threshold
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        {!hasCardTransactionAccess ? (
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex items-start gap-2.5 text-xs text-gray-600">
            <Lock className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-gray-800">
                Card Transaction Details Restricted by Card RBAC
              </p>
              <p className="text-[11px] mt-0.5">
                Your role ({role.label}) has permission to view this subscription and
                upload supporting invoices, but does not have access to the underlying{" "}
                <strong>{instrument?.alias || "Company Card"}</strong> transaction feed.
              </p>
            </div>
          </div>
        ) : decCharges.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">
            No card charges recorded for December 2026 yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {decCharges.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-gray-200/80 bg-[#fbfcfb] text-xs"
              >
                <div>
                  <p className="font-semibold text-[#10231d]">
                    {tx.description} · {formatMoney(tx.amount, tx.currency)}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {tx.chargeDate} · Ref {tx.statementReference} ·{" "}
                    {tx.attachedDocumentIds.length} supporting document(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {tx.receiptStatus === "variance_review" && perms.canReviewVariance ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onApproveVariance(tx.id)}
                      className="h-8 rounded-lg text-[11px] border-amber-300 text-amber-800 hover:bg-amber-50"
                    >
                      Approve Variance
                    </Button>
                  ) : (
                    <StatusBadge
                      status={tx.receiptStatus === "matched" ? "approved" : "pending"}
                      label={
                        tx.receiptStatus === "matched"
                          ? "Receipt Attached"
                          : "Missing Receipt"
                      }
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {intakeDocs.length > 0 && (
          <div className="pt-3 border-t border-gray-100 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Cycle Supporting Documents ({intakeDocs.length}) · Click to Preview
            </p>
            <div className="flex flex-wrap gap-2">
              {intakeDocs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onPreviewDoc(d)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-[#f7fbfa] text-xs text-gray-700 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#087f70]" />
                  <span className="font-medium">{d.filename}</span>
                  <span className="text-[10px] uppercase font-semibold text-gray-400">
                    ({d.docKind.replace("_", " ")})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <Dialog open={editingManager} onOpenChange={setEditingManager}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Reassign Subscription Manager
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Transfer lifecycle accountability or return to the {sub.department}{" "}
              department queue — without changing the company card or other users&apos;
              RBAC access.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">
                Subscription Manager (leave blank for Dept Queue)
              </label>
              <input
                type="text"
                placeholder={`Leave blank for ${sub.department} Dept Queue`}
                value={nextManager}
                onChange={(e) => setNextManager(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">
                Backup Manager (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Chidi Okafor"
                value={nextBackup}
                onChange={(e) => setNextBackup(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingManager(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                onReassignManager(
                  nextManager.trim() || null,
                  nextBackup.trim() || null,
                );
                setEditingManager(false);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Save Manager
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
