"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CreditCard,
  FileSignature,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatsCard } from "@/components/dashboard/landing/StatCard";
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
  useCardSubscriptionsDemoStore,
} from "@/features/cards/demo/useCardSubscriptionsDemoStore";
import type { DemoRoleId } from "@/features/cards/demo/types";
import { useVendorAgreementsDemoStore } from "./useVendorAgreementsDemoStore";
import { CreateAgreementWizardModal } from "./CreateAgreementWizardModal";
import {
  AgreementDetailView,
  renderAgreementStatusBadge,
} from "./AgreementDetailView";

function fmtMoney(amount: number, currency: "USD" | "NGN" | "GHS") {
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function VendorAgreementsDemoWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialAgreementId = searchParams.get("id");

  const authUser = useAuthStore((s) => s.user);
  const { legalEntityId, activeRoleId, setLegalEntityId, setActiveRoleId } =
    useCardSubscriptionsDemoStore();
  const { agreements, resetData } = useVendorAgreementsDemoStore();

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

  const [selectedId, setSelectedId] = useState<string | null>(initialAgreementId);
  const [showCreateWizard, setShowCreateWizard] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<
    "all" | "company_card" | "bank_transfer"
  >("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const entityAgreements = useMemo(
    () =>
      agreements.filter((a) => {
        if (a.legalEntityId !== legalEntityId) return false;
        if (role.cardVisibilityScope === "department") {
          return a.department === role.department || a.ownerName === role.userName;
        }
        if (role.cardVisibilityScope === "own") {
          return a.ownerName === role.userName;
        }
        return true;
      }),
    [agreements, legalEntityId, role],
  );

  const filteredAgreements = useMemo(
    () =>
      entityAgreements.filter((a) => {
        if (paymentFilter !== "all" && a.paymentMethod !== paymentFilter) return false;
        if (statusFilter !== "all" && a.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            a.agreementName.toLowerCase().includes(q) ||
            a.invoicingVendorName.toLowerCase().includes(q) ||
            a.serviceProviderName.toLowerCase().includes(q) ||
            a.agreementCode.toLowerCase().includes(q) ||
            a.ownerName.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [entityAgreements, paymentFilter, statusFilter, search],
  );

  const selectedAgreement =
    agreements.find((a) => a.id === selectedId) || null;

  const activeCount = entityAgreements.filter(
    (a) => a.status === "active" || a.status === "renewal_review",
  ).length;
  const renewalOrPendingCount = entityAgreements.filter(
    (a) => a.status === "renewal_review" || a.status === "pending_approval",
  ).length;
  const matchingExceptionsCount = entityAgreements.reduce(
    (sum, a) =>
      sum + a.occurrences.filter((o) => o.status === "matching_exception").length,
    0,
  );

  const canApprove =
    role.canApproveRequestsScope === "all" ||
    role.canApproveRequestsScope === "department";

  return (
    <div className="w-full min-w-0 space-y-5 pb-12">
      {selectedAgreement ? (
        <AgreementDetailView
          agreement={selectedAgreement}
          actorName={role.userName}
          canApprove={canApprove}
          onBack={() => {
            setSelectedId(null);
            if (initialAgreementId) router.replace("/vendors/demo/agreements");
          }}
        />
      ) : (
        <>
          {/* Page Header */}
          <div className="space-y-3 min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#10231d]">
                  Vendor Agreements
                </h1>
                <p className="mt-0.5 text-xs text-[#68726d] max-w-2xl">
                  Manage recurring commercial commitments, licence counts, amendments, and
                  renewal notice deadlines across both Card Autopay and Bill Pay schedules.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  onClick={() => setShowCreateWizard(true)}
                  className="h-9 rounded-[10px] bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold px-4"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  New Agreement
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    resetData();
                    toast.success("Sample agreements reset");
                  }}
                  title="Reset sample agreements"
                  className="h-9 w-9 shrink-0 rounded-[10px] border border-black/[0.08] bg-white text-gray-500 hover:text-[#087f70] hover:bg-[#f7fbfa] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Compact Role & Legal Entity Strip */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="flex items-center gap-1.5 px-3 h-9 rounded-[10px] border border-black/[0.08] bg-white text-xs text-[#10231d]">
                <Shield className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                <span className="text-[11px] text-[#68726d] shrink-0">View as:</span>
                <Select
                  value={activeRoleId}
                  onValueChange={(val) => {
                    setActiveRoleId(val as DemoRoleId);
                    const nextR = DEMO_ROLES.find((r) => r.id === val);
                    if (nextR) {
                      toast.info(
                        `Permission view: ${
                          nextR.id === "finance_controller"
                            ? loggedInFullName
                            : nextR.userName
                        } (${nextR.label})`,
                      );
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
                <Select value={legalEntityId} onValueChange={setLegalEntityId}>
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

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <StatsCard
              title="Total Agreements"
              value={String(entityAgreements.length)}
              subtitle={
                <span className="text-[11px] text-[#68726d]">
                  {
                    entityAgreements.filter((a) => a.paymentMethod === "company_card")
                      .length
                  }{" "}
                  Card Autopay ·{" "}
                  {
                    entityAgreements.filter((a) => a.paymentMethod === "bank_transfer")
                      .length
                  }{" "}
                  Bill Pay AP
                </span>
              }
              trend="none"
              icon={<FileSignature className="w-5 h-5 text-[#0ea894]" />}
              accentColor="#0ea894"
            />
            <StatsCard
              title="Active Commitments"
              value={String(activeCount)}
              subtitle={
                <span className="text-[11px] text-[#68726d]">
                  Governed by contracting entity
                </span>
              }
              trend="none"
              icon={<Building2 className="w-5 h-5 text-[#087f70]" />}
              accentColor="#087f70"
            />
            <StatsCard
              title="Renewals & Approvals"
              value={String(renewalOrPendingCount)}
              subtitle={
                <span className="text-[11px] text-purple-700 font-medium">
                  Notice deadlines &amp; exposure sign-off
                </span>
              }
              trend="none"
              icon={<CalendarClock className="w-5 h-5 text-purple-600" />}
              accentColor="#7c3aed"
            />
            <StatsCard
              title="Matching Exceptions"
              value={String(matchingExceptionsCount)}
              subtitle={
                <span className="text-[11px] text-red-600 font-medium">
                  Quantity / rate mismatches held
                </span>
              }
              trend="none"
              icon={<AlertTriangle className="w-5 h-5 text-red-500" />}
              accentColor="#ef4444"
            />
          </div>

          {/* Agreements Table Card */}
          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-4 min-w-0 overflow-hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap p-1 bg-[#f3f4f6] rounded-xl gap-1">
                  {[
                    { key: "all", label: `All (${entityAgreements.length})` },
                    {
                      key: "company_card",
                      label: `Card Autopay (${
                        entityAgreements.filter(
                          (a) => a.paymentMethod === "company_card",
                        ).length
                      })`,
                    },
                    {
                      key: "bank_transfer",
                      label: `Bill Pay / Invoice (${
                        entityAgreements.filter(
                          (a) => a.paymentMethod === "bank_transfer",
                        ).length
                      })`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() =>
                        setPaymentFilter(
                          tab.key as "all" | "company_card" | "bank_transfer",
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        paymentFilter === tab.key
                          ? "bg-white text-gray-900 font-semibold shadow-xs"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 w-40 rounded-xl border-gray-200 text-xs">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending_approval">Pending Approval</SelectItem>
                    <SelectItem value="renewal_review">Renewal Review</SelectItem>
                    <SelectItem value="cancellation_pending">
                      Cancellation Pending
                    </SelectItem>
                    <SelectItem value="terminated">Terminated</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search agreement, vendor, owner…"
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                />
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    <th className="py-3 px-3">Agreement &amp; Invoicing Vendor</th>
                    <th className="py-3 px-3">Commercial Terms</th>
                    <th className="py-3 px-3">Commitment vs. Billing</th>
                    <th className="py-3 px-3">Execution Path</th>
                    <th className="py-3 px-3">Notice Deadline</th>
                    <th className="py-3 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {filteredAgreements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-gray-400">
                        No vendor agreements match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAgreements.map((agr) => {
                      const item = agr.items[0];
                      const hasException = agr.occurrences.some(
                        (o) => o.status === "matching_exception",
                      );
                      return (
                        <tr
                          key={agr.id}
                          onClick={() => setSelectedId(agr.id)}
                          className="hover:bg-[#f7fbfa] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                                {agr.agreementCode}
                              </span>
                              <span className="font-semibold text-[#10231d]">
                                {agr.agreementName}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#68726d] mt-0.5">
                              {agr.invoicingVendorName}
                              {agr.serviceProviderName !== agr.invoicingVendorName
                                ? ` · Service: ${agr.serviceProviderName}`
                                : ""}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              Owner: {agr.ownerName} ({agr.department})
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-[#10231d]">
                              {item
                                ? `${item.quantity} ${item.unitLabel} × ${fmtMoney(
                                    item.unitPrice,
                                    agr.currency,
                                  )}`
                                : fmtMoney(agr.expectedPeriodAmount, agr.currency)}
                            </p>
                            <p className="text-[10px] text-[#68726d]">
                              Total Exposure:{" "}
                              <strong>
                                {fmtMoney(agr.totalCommittedExposure, agr.currency)}
                              </strong>
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-[#10231d]">
                              {agr.commitmentTermMonths}-month commit
                            </p>
                            <p className="text-[11px] text-[#68726d] capitalize">
                              Billed {agr.billingFrequency} ·{" "}
                              {agr.paymentTerms.replace("_", " ")}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            {agr.paymentMethod === "company_card" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                <CreditCard className="w-3 h-3" />
                                Cards → Subscriptions
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold">
                                <Landmark className="w-3 h-3" />
                                Bill Pay → Recurring
                              </span>
                            )}
                            <p className="text-[10px] text-gray-400 mt-0.5 truncate max-w-[200px]">
                              {agr.paymentSourceLabel}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-medium text-gray-800">
                              {agr.cancellationNoticeDeadline || "—"}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              {agr.autoRenew ? "Auto-renew" : "Non-renewing"} ·{" "}
                              {agr.cancellationNoticeDays}d notice
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="space-y-1">
                              {renderAgreementStatusBadge(agr.status)}
                              {hasException && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-semibold">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  Qty / Rate Exception
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <CreateAgreementWizardModal
        open={showCreateWizard}
        onOpenChange={setShowCreateWizard}
        defaultEntityId={legalEntityId}
        actorName={role.userName}
        canAutoActivate={canApprove}
        onCreated={(agr) => setSelectedId(agr.id)}
      />
    </div>
  );
}
