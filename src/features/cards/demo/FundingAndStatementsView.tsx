"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  Lock,
  PlusCircle,
  Send,
  User,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DemoCardFundingEvent,
  DemoCardInstrument,
  DemoCardStatement,
  DemoRoleProfile,
} from "./types";

function formatMoney(amount: number | null, currency: "USD" | "NGN" | "GHS" = "USD") {
  if (amount == null) return "—";
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function FundingAndStatementsView({
  role,
  walletBalanceUsd,
  walletBalanceNgn,
  visibleNativeCards,
  externalCards,
  statements,
  fundingEvents,
  controlledSubTab,
  onSubTabChange,
  canFundCard,
  onDepositPool,
  onFundSpecificCard,
  onRequestCardTopUp,
  onImportStatementForCard,
  onSettleStatement,
}: {
  role: DemoRoleProfile;
  walletBalanceUsd: number;
  walletBalanceNgn: number;
  visibleNativeCards: DemoCardInstrument[];
  externalCards: DemoCardInstrument[];
  statements: DemoCardStatement[];
  fundingEvents: DemoCardFundingEvent[];
  controlledSubTab?: "card_funding" | "external_statements";
  onSubTabChange?: (tab: "card_funding" | "external_statements") => void;
  canFundCard: (card: DemoCardInstrument) => boolean;
  onDepositPool: (currency: "USD" | "NGN", amount: number, sourceBank: string) => void;
  onFundSpecificCard: (cardId: string, amount: number, note: string) => { ok: boolean; message: string };
  onRequestCardTopUp: (card: DemoCardInstrument, amount: number, reason: string) => void;
  onImportStatementForCard: (cardId: string) => void;
  onSettleStatement: (statementId: string) => void;
}) {
  const [internalSubTab, setInternalSubTab] = useState<
    "card_funding" | "external_statements"
  >("card_funding");
  const subTab = controlledSubTab ?? internalSubTab;
  const setSubTab = (next: "card_funding" | "external_statements") => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };
  const [ownershipFilter, setOwnershipFilter] = useState<
    "all" | "company_sub" | "employee_te" | "mine"
  >("all");

  // Pool Deposit Modal
  const [poolModalCurrency, setPoolModalCurrency] = useState<"USD" | "NGN" | null>(
    null,
  );
  const [poolAmount, setPoolAmount] = useState("10000");
  const [poolSourceBank, setPoolSourceBank] = useState(
    "Zenith USD Domiciliary Corporate Account",
  );

  // Fund / Request Specific Card Modal
  const [fundTargetCardId, setFundTargetCardId] = useState<string | null>(null);
  const [fundMode, setFundMode] = useState<"direct_fund" | "request_topup">(
    "direct_fund",
  );
  const [fundAmount, setFundAmount] = useState("1000");
  const [fundNote, setFundNote] = useState("");

  const filteredNativeCards = useMemo(() => {
    return visibleNativeCards.filter((c) => {
      if (ownershipFilter === "company_sub") {
        return c.kind === "native_virtual" || c.kind === "single_use_virtual";
      }
      if (ownershipFilter === "employee_te") return c.kind === "employee_card";
      if (ownershipFilter === "mine") return c.ownerUserName === role.userName;
      return true;
    });
  }, [visibleNativeCards, ownershipFilter, role.userName]);

  const selectedFundCard =
    visibleNativeCards.find((c) => c.id === fundTargetCardId) || null;

  function openFundDialog(
    card: DemoCardInstrument,
    mode: "direct_fund" | "request_topup",
  ) {
    setFundTargetCardId(card.id);
    setFundMode(mode);
    setFundAmount(card.currency === "NGN" ? "150000" : "1000");
    setFundNote("");
  }

  return (
    <div className="space-y-5">
      {/* Top Mode Switcher: Native Card Funding vs External Bank Statements */}
      <div className="inline-flex p-1 bg-[#edeef0] rounded-xl border border-black/[0.04]">
        <button
          type="button"
          onClick={() => setSubTab("card_funding")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            subTab === "card_funding"
              ? "bg-white text-[#10231d] shadow-xs"
              : "text-gray-500 hover:text-gray-900"
          }`}
        >
          <Wallet className="w-3.5 h-3.5 text-[#087f70]" />
          Villeto Card Funding &amp; Allocations ({visibleNativeCards.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("external_statements")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            subTab === "external_statements"
              ? "bg-white text-[#10231d] shadow-xs"
              : "text-gray-500 hover:text-gray-900"
          }`}
        >
          <Landmark className="w-3.5 h-3.5 text-[#087f70]" />
          External Bank &amp; Credit Statements ({statements.length})
        </button>
      </div>

      {subTab === "card_funding" ? (
        <div className="space-y-5">
          {/* Layer 1: Company Central Issuing Pools (Treasury Admin Controlled) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-[#68726d]">
                    USD Central Issuing Pool
                  </p>
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-[10px] font-semibold text-gray-600">
                    GL 1040
                  </span>
                </div>
                <p className="text-2xl font-bold text-[#10231d] mt-1">
                  {role.cardVisibilityScope === "own"
                    ? "Restricted (Admin View)"
                    : formatMoney(walletBalanceUsd, "USD")}
                </p>
                <p className="text-[11px] text-[#68726d] mt-1">
                  Funds Villeto USD virtual subscription cards &amp; international cards
                </p>
              </div>
              {role.canFundPool ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPoolModalCurrency("USD");
                    setPoolAmount("10000");
                    setPoolSourceBank("Zenith USD Domiciliary Corporate Account");
                  }}
                  className="rounded-xl text-xs font-semibold"
                >
                  <Wallet className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
                  Deposit from Bank
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 font-medium">
                  <Lock className="w-3 h-3" /> Treasury Admin Only
                </span>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-[#68726d]">
                    NGN Central Issuing Pool
                  </p>
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-[10px] font-semibold text-gray-600">
                    GL 1042
                  </span>
                </div>
                <p className="text-2xl font-bold text-[#10231d] mt-1">
                  {role.cardVisibilityScope === "own"
                    ? "Restricted (Admin View)"
                    : formatMoney(walletBalanceNgn, "NGN")}
                </p>
                <p className="text-[11px] text-[#68726d] mt-1">
                  Funds NGN company vendor cards and individual Employee T&amp;E cards
                </p>
              </div>
              {role.canFundPool ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPoolModalCurrency("NGN");
                    setPoolAmount("5000000");
                    setPoolSourceBank("Access Corporate Current Account");
                  }}
                  className="rounded-xl text-xs font-semibold"
                >
                  <Wallet className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
                  Deposit from Bank
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 font-medium">
                  <Lock className="w-3 h-3" /> Treasury Admin Only
                </span>
              )}
            </div>
          </div>

          {/* Layer 2: Select Individual Card to Fund (Company Subscription vs Employee T&E vs Mine) */}
          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-4 min-w-0 overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#10231d]">
                  Card Balances &amp; Individual Card Funding
                </h2>
                <p className="text-xs text-[#68726d]">
                  Select a specific Company Subscription Card or Employee T&amp;E Card to allocate funds or request a top-up.
                </p>
              </div>

              <div className="inline-flex flex-wrap p-1 bg-[#f3f4f6] rounded-xl gap-1">
                {[
                  { key: "all", label: "All Visible Cards" },
                  { key: "company_sub", label: "Company Subscription Cards" },
                  { key: "employee_te", label: "Employee T&E Cards" },
                  { key: "mine", label: `My Cards (${role.userName.split(" ")[0]})` },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() =>
                      setOwnershipFilter(
                        f.key as "all" | "company_sub" | "employee_te" | "mine",
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      ownershipFilter === f.key
                        ? "bg-white text-gray-900 font-semibold shadow-xs"
                        : "text-gray-500 hover:text-gray-900"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    <th className="py-3 px-3">Card</th>
                    <th className="py-3 px-3">Ownership Type</th>
                    <th className="py-3 px-3">Assigned User / Dept</th>
                    <th className="py-3 px-3">Funding Model</th>
                    <th className="py-3 px-3">Available Balance / Cap</th>
                    <th className="py-3 px-3 text-right">Funding Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {filteredNativeCards.map((card) => {
                    const allowedToFund = canFundCard(card);
                    const isMine = card.ownerUserName === role.userName;
                    const isLow =
                      card.fundingMode === "allocated_balance" &&
                      (card.availableCardBalance || 0) < 400 &&
                      card.currency === "USD";
                    return (
                      <tr key={card.id} className="hover:bg-[#f7fbfa]">
                        <td className="py-3.5 px-3">
                          <p className="font-semibold text-[#10231d]">
                            {card.alias} · •••• {card.last4}
                          </p>
                          <p className="text-[11px] text-[#68726d]">
                            {card.lockedVendorName
                              ? `Locked to ${card.lockedVendorName}`
                              : "Travel & Field Expenses"}
                          </p>
                        </td>
                        <td className="py-3.5 px-3">
                          {card.kind === "native_virtual" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                              <Building2 className="w-3 h-3" />
                              Company Owned (Subscription)
                            </span>
                          ) : card.kind === "single_use_virtual" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-[11px] font-semibold">
                              <CreditCard className="w-3 h-3" />
                              Single-Use Vendor Card
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold">
                              <User className="w-3 h-3" />
                              Employee T&amp;E {isMine ? "(Yours)" : ""}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-medium text-gray-800">{card.ownerUserName}</p>
                          <p className="text-[11px] text-gray-400">{card.department}</p>
                        </td>
                        <td className="py-3.5 px-3 text-[11px] text-[#68726d]">
                          {card.fundingMode === "allocated_balance"
                            ? "Pre-Funded Card Balance"
                            : "Pooled Wallet Spend Cap"}
                        </td>
                        <td className="py-3.5 px-3">
                          <p
                            className={`font-bold ${
                              isLow ? "text-red-600" : "text-[#10231d]"
                            }`}
                          >
                            {card.fundingMode === "allocated_balance"
                              ? formatMoney(card.availableCardBalance, card.currency)
                              : `${formatMoney(card.monthlyLimit, card.currency)} cap`}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            Spent {formatMoney(card.monthlySpent, card.currency)} this month
                            {isLow ? " · Low balance!" : ""}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          {allowedToFund ? (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openFundDialog(card, "direct_fund")}
                              className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-[11px] font-semibold"
                            >
                              <PlusCircle className="w-3.5 h-3.5 mr-1" />
                              {card.fundingMode === "allocated_balance"
                                ? "Fund Card"
                                : "Adjust Cap"}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openFundDialog(card, "request_topup")}
                              className="h-8 rounded-xl border-gray-200 text-[11px] font-semibold"
                            >
                              <Send className="w-3 h-3 mr-1 text-[#087f70]" />
                              Request Top-Up
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Layer 3: Funding & Allocation Audit Trail */}
          {role.cardVisibilityScope !== "own" && (
            <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-semibold text-[#10231d]">
                Funding &amp; Allocation Audit Log
              </h3>
              <div className="divide-y divide-gray-100 text-xs">
                {fundingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-[#10231d]">
                          {ev.targetLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-[10px] font-semibold text-gray-600">
                          {ev.ownershipType}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#68726d] mt-0.5">
                        {ev.note} · By <strong>{ev.actorName}</strong> ({ev.actorRole})
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#087f70]">
                        +{formatMoney(ev.amount, ev.currency)}
                      </p>
                      <p className="text-[10px] text-gray-400">{ev.timestamp}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sub-Tab 2: External Bank & Credit Card Statements */
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#10231d]">
                External Bank &amp; Credit Card Statements
              </h2>
              <p className="text-xs text-[#68726d] mt-0.5">
                External bank cards ({externalCards.length} connected) are funded or credit-backed directly at their issuing bank—never from Villeto wallets. Use this workspace to import CSV statements and settle monthly Credit Card Payable liabilities.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {statements.map((st) => {
              const card = externalCards.find((c) => c.id === st.cardInstrumentId);
              return (
                <div
                  key={st.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-gray-100 bg-[#fbfcfb]"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[#10231d]">
                        {card ? `${card.alias} · •••• ${card.last4}` : "External Card"} —{" "}
                        {st.periodLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          st.settlementType === "credit_liability_payable"
                            ? "bg-purple-50 text-purple-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {st.settlementType === "credit_liability_payable"
                          ? "Credit Card Payable (GL 2110)"
                          : "Direct Domiciliary Debit (GL 1025)"}
                      </span>
                    </div>
                    <p className="text-xs text-[#68726d]">
                      {st.cutoffDayLabel} · Receipts Reconciled:{" "}
                      <strong>
                        {st.reconciledCount} of {st.transactionCount}
                      </strong>{" "}
                      · Settlement Bank: {st.settlementBankLabel}
                    </p>
                    {st.settledAt && (
                      <p className="text-[11px] text-[#087f70] font-medium">
                        {st.settledAt}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="text-base font-bold text-[#10231d] mr-1">
                      {formatMoney(st.totalCharged, st.currency)}
                    </p>
                    {card && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onImportStatementForCard(card.id)}
                        className="h-8 rounded-xl border-gray-200 text-xs font-semibold"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 mr-1 text-[#087f70]" />
                        Import CSV
                      </Button>
                    )}
                    {st.status === "open_payable" ? (
                      role.canSettleStatements ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => onSettleStatement(st.id)}
                          className="h-8 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                        >
                          <Landmark className="w-3.5 h-3.5 mr-1.5" />
                          Settle Statement Payable
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-gray-400">
                          <Lock className="w-3 h-3" /> Finance / Accountant Only
                        </span>
                      )
                    ) : (
                      <StatusBadge
                        status={st.status === "settled" ? "approved" : "pending"}
                        label={st.status === "settled" ? "Settled" : "Reconciling"}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Deposit to Central Issuing Pool Modal */}
      <Dialog
        open={Boolean(poolModalCurrency)}
        onOpenChange={(open) => !open && setPoolModalCurrency(null)}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Deposit to Villeto {poolModalCurrency} Central Issuing Pool
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Transfer corporate bank funds into Villeto&apos;s central card-issuing wallet so Finance can fund company subscription cards and employee T&amp;E cards.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Source Corporate Bank</label>
              <input
                type="text"
                value={poolSourceBank}
                onChange={(e) => setPoolSourceBank(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">
                Deposit Amount ({poolModalCurrency}) *
              </label>
              <input
                type="number"
                value={poolAmount}
                onChange={(e) => setPoolAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPoolModalCurrency(null)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!poolModalCurrency) return;
                onDepositPool(
                  poolModalCurrency,
                  Number(poolAmount) || 0,
                  poolSourceBank,
                );
                toast.success(
                  `Deposited ${poolModalCurrency} ${Number(poolAmount).toLocaleString()} into Central Issuing Pool`,
                );
                setPoolModalCurrency(null);
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Confirm Bank Deposit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Select & Fund / Request Top-Up Specific Card Modal */}
      <Dialog
        open={Boolean(selectedFundCard)}
        onOpenChange={(open) => !open && setFundTargetCardId(null)}
      >
        <DialogContent className="max-w-md rounded-2xl">
          {selectedFundCard && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  {fundMode === "direct_fund"
                    ? "Allocate Funds to Specific Card"
                    : "Request Card Top-Up"}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d]">
                  {fundMode === "direct_fund"
                    ? "Choose the exact Company Subscription Card or Employee T&E Card you are funding from the central pool."
                    : `Submitting top-up request as ${role.userName} (${role.label}) for Finance approval.`}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-1 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Target Card *</label>
                  <Select
                    value={selectedFundCard.id}
                    onValueChange={(id) => {
                      const next = visibleNativeCards.find((c) => c.id === id);
                      if (!next) return;
                      setFundTargetCardId(id);
                      setFundMode(canFundCard(next) ? "direct_fund" : "request_topup");
                    }}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      {visibleNativeCards.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.alias} (•••• {c.last4}) —{" "}
                          {c.kind === "employee_card"
                            ? `Employee T&E: ${c.ownerUserName}`
                            : c.kind === "single_use_virtual"
                            ? "Single-Use Vendor Card"
                            : "Company Subscription"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="p-3 rounded-xl bg-[#f8fbfa] border border-black/[0.06] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Card Ownership:</span>
                    <span className="font-semibold text-[#10231d]">
                      {selectedFundCard.kind === "employee_card"
                        ? `Employee T&E Card (${selectedFundCard.ownerUserName})`
                        : `Company Subscription Card (${selectedFundCard.department})`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Current Balance / Cap:</span>
                    <span className="font-semibold text-[#087f70]">
                      {selectedFundCard.fundingMode === "allocated_balance"
                        ? formatMoney(
                            selectedFundCard.availableCardBalance,
                            selectedFundCard.currency,
                          )
                        : `${formatMoney(
                            selectedFundCard.monthlyLimit,
                            selectedFundCard.currency,
                          )} cap`}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Amount ({selectedFundCard.currency}) *
                  </label>
                  <input
                    type="number"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    {fundMode === "direct_fund" ? "Audit Note" : "Business Reason *"}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      selectedFundCard.kind === "employee_card"
                        ? "e.g. Travel allowance for client visit"
                        : "e.g. Monthly SaaS / ad threshold funding"
                    }
                    value={fundNote}
                    onChange={(e) => setFundNote(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFundTargetCardId(null)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>
                {fundMode === "direct_fund" ? (
                  <Button
                    type="button"
                    onClick={() => {
                      const res = onFundSpecificCard(
                        selectedFundCard.id,
                        Number(fundAmount) || 0,
                        fundNote,
                      );
                      if (res.ok) {
                        toast.success(res.message);
                        setFundTargetCardId(null);
                      } else {
                        toast.error(res.message);
                      }
                    }}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                  >
                    <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                    Fund Card Now
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => {
                      onRequestCardTopUp(
                        selectedFundCard,
                        Number(fundAmount) || 100,
                        fundNote || "Additional card balance requested",
                      );
                      toast.success("Top-up request submitted to Card Requests");
                      setFundTargetCardId(null);
                    }}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                  >
                    <Send className="w-3.5 h-3.5 mr-1.5" />
                    Submit Top-Up Request
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
