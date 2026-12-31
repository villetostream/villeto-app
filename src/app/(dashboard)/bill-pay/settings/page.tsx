"use client";

import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Download,
  Search,
  Plus,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { MailboxConnectionsSettings } from "@/components/bill-pay/MailboxConnectionsSettings";
import { toast } from "sonner";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import exportCSV from "@/lib/exportCSV";

import {
  useGetFundingAccounts,
  useCreateFundingAccount,
  useGetApprovalRules,
  useCreateApprovalRule,
  FundingAccount,
  ApprovalRule,
} from "@/queries/bill-pay";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

type FundingSortKey = "name" | "accountType" | "maskedIdentifier" | "currency" | "isActive";
type RuleSortKey = "minimumAmount" | "maximumAmount" | "requiredApprovals" | "requireDistinctFromCreator" | "isActive";

function SortableHeader<K extends string>({
  title,
  sortKey,
  currentSort,
  onSort,
}: {
  title: string;
  sortKey: K;
  currentSort: { key: K; direction: "asc" | "desc" } | null;
  onSort: (key: K) => void;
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

function BillPaySettingsPage() {
  const searchParams = useSearchParams();
  const policies = useAuthorizationPolicies();

  const [activeTab, setActiveTab] = useState<"funding" | "rules" | "mailboxes">(() => {
    const tabQuery = searchParams.get("tab");
    if (tabQuery === "mailboxes" && policies.billPay.canViewMailboxConnections)
      return "mailboxes";
    if (tabQuery === "rules") return "rules";
    return "funding";
  });

  const { data: legalEntitiesData } = useTransactionLegalEntities("finance");
  const legalEntityId = legalEntitiesData?.data?.[0]?.legalEntityId || "";

  // Modals state
  const [showAddFunding, setShowAddFunding] = useState(false);
  const [showAddRule, setShowAddRule] = useState(false);

  // Form states for Funding Account
  const [fundingName, setFundingName] = useState("");
  const [accountType, setAccountType] = useState("Current");
  const [maskedIdentifier, setMaskedIdentifier] = useState("");
  const [externalReference, setExternalReference] = useState("");

  // Form states for Approval Rule
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [reqApprovals, setReqApprovals] = useState("1");
  const [reqDistinct, setReqDistinct] = useState(true);

  // Table states (keyed by legalEntityId so switching entity resets to page 1 cleanly)
  const [fundingSearch, setFundingSearch] = useState("");
  const [fundingPageByEntity, setFundingPageByEntity] = useState<Record<string, number>>({});
  const [fundingPageSize, setFundingPageSize] = useState(20);
  const [fundingSort, setFundingSort] = useState<{
    key: FundingSortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const [rulePageByEntity, setRulePageByEntity] = useState<Record<string, number>>({});
  const [rulePageSize, setRulePageSize] = useState(20);
  const [ruleSort, setRuleSort] = useState<{
    key: RuleSortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const fundingPage = fundingPageByEntity[legalEntityId] ?? 1;
  const setFundingPage = (nextPage: number) =>
    setFundingPageByEntity((prev) => ({ ...prev, [legalEntityId]: nextPage }));

  const rulePage = rulePageByEntity[legalEntityId] ?? 1;
  const setRulePage = (nextPage: number) =>
    setRulePageByEntity((prev) => ({ ...prev, [legalEntityId]: nextPage }));

  const hasClientFundingSearch = Boolean(fundingSearch.trim());

  const { data: fundingData, isLoading: fundingLoading } =
    useGetFundingAccounts(
      legalEntityId,
      hasClientFundingSearch ? 1 : fundingPage,
      hasClientFundingSearch ? 100 : fundingPageSize,
      { enabled: activeTab === "funding" },
    );

  const { data: rulesData, isLoading: rulesLoading } = useGetApprovalRules(
    legalEntityId,
    rulePage,
    rulePageSize,
    { enabled: activeTab === "rules" },
  );

  const createFundingMutation = useCreateFundingAccount();
  const createRuleMutation = useCreateApprovalRule();

  const handleCreateFunding = async () => {
    try {
      await createFundingMutation.mutateAsync({
        legalEntityId,
        name: fundingName,
        accountType,
        maskedIdentifier,
        externalReference,
        currency: "NGN",
      });
      toast.success("Funding account created successfully");
      setShowAddFunding(false);
      setFundingName("");
      setMaskedIdentifier("");
      setExternalReference("");
    } catch {
      toast.error("Failed to create funding account");
    }
  };

  const handleCreateRule = async () => {
    try {
      await createRuleMutation.mutateAsync({
        legalEntityId,
        minimumAmount: minAmount || "0",
        maximumAmount: maxAmount || null,
        requiredApprovals: parseInt(reqApprovals) || 1,
        requireDistinctFromCreator: reqDistinct,
      });
      toast.success("Approval rule created successfully");
      setShowAddRule(false);
      setMinAmount("");
      setMaxAmount("");
    } catch {
      toast.error("Failed to create approval rule");
    }
  };

  const displayFunding = useMemo(() => {
    let list: FundingAccount[] =
      (fundingData as { data?: FundingAccount[] } | undefined)?.data || [];
    if (fundingSearch.trim()) {
      const q = fundingSearch.toLowerCase().trim();
      list = list.filter((p) => p.name?.toLowerCase().includes(q));
    }
    if (fundingSort) {
      list = [...list].sort((a, b) => {
        let valA: string | number = "";
        let valB: string | number = "";
        if (fundingSort.key === "name") {
          valA = (a.name || "").toLowerCase();
          valB = (b.name || "").toLowerCase();
        } else if (fundingSort.key === "accountType") {
          valA = (a.accountType || "").toLowerCase();
          valB = (b.accountType || "").toLowerCase();
        } else if (fundingSort.key === "maskedIdentifier") {
          valA = a.maskedIdentifier || "";
          valB = b.maskedIdentifier || "";
        } else if (fundingSort.key === "currency") {
          valA = a.currency || "";
          valB = b.currency || "";
        } else if (fundingSort.key === "isActive") {
          valA = a.isActive ? 1 : 0;
          valB = b.isActive ? 1 : 0;
        }
        if (valA < valB) return fundingSort.direction === "asc" ? -1 : 1;
        if (valA > valB) return fundingSort.direction === "asc" ? 1 : -1;
        return 0;
      });
    }
    return list;
  }, [fundingData, fundingSearch, fundingSort]);

  const displayRules = useMemo(() => {
    const list: ApprovalRule[] =
      (rulesData as { data?: ApprovalRule[] } | undefined)?.data || [];
    if (!ruleSort) return list;
    return [...list].sort((a, b) => {
      let valA: number = 0;
      let valB: number = 0;
      if (ruleSort.key === "minimumAmount") {
        valA = parseFloat(a.minimumAmount || "0");
        valB = parseFloat(b.minimumAmount || "0");
      } else if (ruleSort.key === "maximumAmount") {
        valA = a.maximumAmount ? parseFloat(a.maximumAmount) : Number.MAX_SAFE_INTEGER;
        valB = b.maximumAmount ? parseFloat(b.maximumAmount) : Number.MAX_SAFE_INTEGER;
      } else if (ruleSort.key === "requiredApprovals") {
        valA = Number(a.requiredApprovals || 0);
        valB = Number(b.requiredApprovals || 0);
      } else if (ruleSort.key === "requireDistinctFromCreator") {
        valA = a.requireDistinctFromCreator ? 1 : 0;
        valB = b.requireDistinctFromCreator ? 1 : 0;
      } else if (ruleSort.key === "isActive") {
        valA = a.isActive ? 1 : 0;
        valB = b.isActive ? 1 : 0;
      }
      if (valA < valB) return ruleSort.direction === "asc" ? -1 : 1;
      if (valA > valB) return ruleSort.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [rulesData, ruleSort]);

  const fundingMeta = (fundingData as { meta?: { totalCount?: number; totalPages?: number } } | undefined)?.meta;
  const fundingTotal = hasClientFundingSearch
    ? displayFunding.length
    : (fundingMeta?.totalCount ?? displayFunding.length);
  const fundingTotalPages = Math.max(
    1,
    hasClientFundingSearch
      ? Math.ceil(fundingTotal / fundingPageSize)
      : (fundingMeta?.totalPages ?? Math.ceil(fundingTotal / fundingPageSize)),
  );
  const pagedFunding = hasClientFundingSearch
    ? displayFunding.slice(
        (fundingPage - 1) * fundingPageSize,
        fundingPage * fundingPageSize,
      )
    : displayFunding;

  const ruleMeta = (rulesData as { meta?: { totalCount?: number; totalPages?: number } } | undefined)?.meta;
  const ruleTotal = ruleMeta?.totalCount ?? displayRules.length;
  const ruleTotalPages = Math.max(
    1,
    ruleMeta?.totalPages ?? Math.ceil(ruleTotal / rulePageSize),
  );

  const handleFundingSort = (key: FundingSortKey) => {
    setFundingSort((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const handleRuleSort = (key: RuleSortKey) => {
    setRuleSort((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {/* Top Switcher & Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)] overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab("funding")}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "funding"
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Funding Accounts
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("rules")}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "rules"
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Approval Rules
          </button>
          {policies.billPay.canViewMailboxConnections && (
            <button
              type="button"
              onClick={() => setActiveTab("mailboxes")}
              className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === "mailboxes"
                  ? "bg-[#087f70] text-white shadow-xs"
                  : "text-[#68726d] hover:text-[#10231d]"
              }`}
            >
              Mailbox Connections
            </button>
          )}
        </div>

        {activeTab === "funding" && (
          <Button
            onClick={() => setShowAddFunding(true)}
            className="bg-[#087f70] hover:bg-[#076b5e] text-white rounded-[8px] h-9 px-4 font-semibold text-[13px] flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Account
          </Button>
        )}

        {activeTab === "rules" && (
          <Button
            onClick={() => setShowAddRule(true)}
            className="bg-[#087f70] hover:bg-[#076b5e] text-white rounded-[8px] h-9 px-4 font-semibold text-[13px] flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Rule
          </Button>
        )}
      </div>

      {/* Funding Accounts Tab */}
      {activeTab === "funding" && (
        <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-end gap-3 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#84908a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={fundingSearch}
                onChange={(e) => {
                  setFundingSearch(e.target.value);
                  setFundingPage(1);
                }}
                placeholder="Search..."
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={() => exportCSV(displayFunding, "funding-accounts")}
              className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#68726d]" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="flex-1 overflow-auto">
            {fundingLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((row) => (
                  <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
                ))}
              </div>
            ) : pagedFunding.length === 0 ? (
              <div className="py-20 px-6 text-center">
                <p className="text-[15px] font-semibold text-[#0b100e]">
                  No funding accounts found
                </p>
                <p className="text-[13px] text-[#68726d] mt-1">
                  Add a bank account to fund your bill payments.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                    <SortableHeader
                      title="ACCOUNT NAME"
                      sortKey="name"
                      currentSort={fundingSort}
                      onSort={handleFundingSort}
                    />
                    <SortableHeader
                      title="TYPE"
                      sortKey="accountType"
                      currentSort={fundingSort}
                      onSort={handleFundingSort}
                    />
                    <SortableHeader
                      title="ACCOUNT NUMBER"
                      sortKey="maskedIdentifier"
                      currentSort={fundingSort}
                      onSort={handleFundingSort}
                    />
                    <SortableHeader
                      title="CURRENCY"
                      sortKey="currency"
                      currentSort={fundingSort}
                      onSort={handleFundingSort}
                    />
                    <SortableHeader
                      title="STATUS"
                      sortKey="isActive"
                      currentSort={fundingSort}
                      onSort={handleFundingSort}
                    />
                    <th className="py-3.5 px-5 bg-white sticky top-0 z-10 text-right whitespace-nowrap">
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04]">
                  {pagedFunding.map((acc) => (
                    <tr
                      key={acc.fundingAccountId}
                      className="hover:bg-[#f9faf9] transition-colors text-[13px]"
                    >
                      <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                        {acc.name}
                      </td>
                      <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                        {acc.accountType}
                      </td>
                      <td className="py-3.5 px-5 font-normal text-[#68726d] tracking-wide whitespace-nowrap">
                        ***{acc.maskedIdentifier?.slice(-4)}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#68726d] whitespace-nowrap">
                        {acc.currency}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <StatusBadge
                          status={acc.isActive ? "active" : "inactive"}
                          label={acc.isActive ? "Active" : "Inactive"}
                          className="border-transparent"
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#68726d] hover:bg-[#f2f5f4] hover:text-[#0b100e] cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {fundingTotal > 0 && (
            <Pagination
              total={fundingTotal}
              page={fundingPage}
              perPage={fundingPageSize}
              totalPages={fundingTotalPages}
              onPage={setFundingPage}
              onPerPage={setFundingPageSize}
            />
          )}
        </div>
      )}

      {/* Approval Rules Tab */}
      {activeTab === "rules" && (
        <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
          <div className="flex-1 overflow-auto">
            {rulesLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((row) => (
                  <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
                ))}
              </div>
            ) : displayRules.length === 0 ? (
              <div className="py-20 px-6 text-center">
                <p className="text-[15px] font-semibold text-[#0b100e]">
                  No approval rules configured
                </p>
                <p className="text-[13px] text-[#68726d] mt-1">
                  Add an approval rule to define payment authorization thresholds.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                    <SortableHeader
                      title="MIN AMOUNT"
                      sortKey="minimumAmount"
                      currentSort={ruleSort}
                      onSort={handleRuleSort}
                    />
                    <SortableHeader
                      title="MAX AMOUNT"
                      sortKey="maximumAmount"
                      currentSort={ruleSort}
                      onSort={handleRuleSort}
                    />
                    <SortableHeader
                      title="REQUIRED APPROVALS"
                      sortKey="requiredApprovals"
                      currentSort={ruleSort}
                      onSort={handleRuleSort}
                    />
                    <SortableHeader
                      title="DISTINCT CREATOR"
                      sortKey="requireDistinctFromCreator"
                      currentSort={ruleSort}
                      onSort={handleRuleSort}
                    />
                    <SortableHeader
                      title="STATUS"
                      sortKey="isActive"
                      currentSort={ruleSort}
                      onSort={handleRuleSort}
                    />
                    <th className="py-3.5 px-5 bg-white sticky top-0 z-10 text-right whitespace-nowrap">
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04]">
                  {displayRules.map((rule) => (
                    <tr
                      key={rule.paymentApprovalRuleId}
                      className="hover:bg-[#f9faf9] transition-colors text-[13px]"
                    >
                      <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                        ₦
                        {parseFloat(rule.minimumAmount || "0").toLocaleString(
                          undefined,
                          { minimumFractionDigits: 2 },
                        )}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                        {rule.maximumAmount
                          ? `₦${parseFloat(rule.maximumAmount).toLocaleString(
                              undefined,
                              { minimumFractionDigits: 2 },
                            )}`
                          : "No Limit"}
                      </td>
                      <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                        {rule.requiredApprovals} Approver(s)
                      </td>
                      <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                        {rule.requireDistinctFromCreator ? "Yes" : "No"}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <StatusBadge
                          status={rule.isActive ? "active" : "inactive"}
                          label={rule.isActive ? "Active" : "Inactive"}
                          className="border-transparent"
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#68726d] hover:bg-[#f2f5f4] hover:text-[#0b100e] cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {ruleTotal > 0 && (
            <Pagination
              total={ruleTotal}
              page={rulePage}
              perPage={rulePageSize}
              totalPages={ruleTotalPages}
              onPage={setRulePage}
              onPerPage={setRulePageSize}
            />
          )}
        </div>
      )}

      {/* Mailbox Connections Tab */}
      {activeTab === "mailboxes" && policies.billPay.canViewMailboxConnections && (
        <div className="flex-1 flex flex-col min-h-0 overflow-auto">
          <MailboxConnectionsSettings legalEntityId={legalEntityId} />
        </div>
      )}

      {/* Add Funding Account Modal */}
      <Dialog open={showAddFunding} onOpenChange={setShowAddFunding}>
        <DialogContent className="sm:max-w-[425px] rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#10231d]">
              Add Funding Account
            </DialogTitle>
            <DialogDescription className="text-sm text-[#68726d]">
              Connect a new bank account to fund your bill payments.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <Label>Account Name</Label>
              <Input
                value={fundingName}
                onChange={(e) => setFundingName(e.target.value)}
                placeholder="e.g. Main Operating Account"
                className="rounded-[8px]"
              />
            </div>
            <div className="space-y-2">
              <Label>Account Type</Label>
              <Select value={accountType} onValueChange={setAccountType}>
                <SelectTrigger className="w-full rounded-[8px]">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Current">Current</SelectItem>
                  <SelectItem value="Savings">Savings</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Account Number</Label>
              <Input
                value={maskedIdentifier}
                onChange={(e) => setMaskedIdentifier(e.target.value)}
                placeholder="e.g. 1234567890"
                className="rounded-[8px]"
              />
            </div>
            <div className="space-y-2">
              <Label>External Reference (Optional)</Label>
              <Input
                value={externalReference}
                onChange={(e) => setExternalReference(e.target.value)}
                placeholder="Bank or internal ref code"
                className="rounded-[8px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAddFunding(false)}
              className="rounded-[8px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateFunding}
              disabled={
                createFundingMutation.isPending ||
                !fundingName ||
                !maskedIdentifier
              }
              className="bg-[#087f70] text-white hover:bg-[#076b5e] rounded-[8px]"
            >
              Add Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Approval Rule Modal */}
      <Dialog open={showAddRule} onOpenChange={setShowAddRule}>
        <DialogContent className="sm:max-w-[425px] rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#10231d]">
              Add Approval Rule
            </DialogTitle>
            <DialogDescription className="text-sm text-[#68726d]">
              Define conditions for payment approvals.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <Label>Minimum Amount (NGN)</Label>
              <Input
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="0.00"
                type="number"
                className="rounded-[8px]"
              />
            </div>
            <div className="space-y-2">
              <Label>Maximum Amount (NGN) - Optional</Label>
              <Input
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="No limit if left blank"
                type="number"
                className="rounded-[8px]"
              />
            </div>
            <div className="space-y-2">
              <Label>Required Approvals</Label>
              <Input
                value={reqApprovals}
                onChange={(e) => setReqApprovals(e.target.value)}
                type="number"
                min="1"
                className="rounded-[8px]"
              />
            </div>
            <div className="flex items-center space-x-2 pt-2">
              <Checkbox
                id="distinct"
                checked={reqDistinct}
                onCheckedChange={(c) => setReqDistinct(!!c)}
              />
              <label
                htmlFor="distinct"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Approver must be distinct from creator
              </label>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAddRule(false)}
              className="rounded-[8px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateRule}
              disabled={createRuleMutation.isPending}
              className="bg-[#087f70] text-white hover:bg-[#076b5e] rounded-[8px]"
            >
              Create Rule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default withPermissions(BillPaySettingsPage, [
  { resource: "bill_pay.configuration", action: "manage" },
]);
