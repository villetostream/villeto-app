"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  CreditCard,
  FileSpreadsheet,
  Lock,
  PlusCircle,
  Send,
  ShieldCheck,
  Unlock,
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
import type {
  DemoCardInstrument,
  DemoCardSubscription,
  DemoCardTransaction,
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

export function CardDetailView({
  card,
  role,
  canDirectlyFundThisCard,
  subscriptions,
  transactions,
  onBack,
  onToggleFreeze,
  onFundCard,
  onRequestTopUp,
  onImportStatement,
}: {
  card: DemoCardInstrument;
  role: DemoRoleProfile;
  canDirectlyFundThisCard: boolean;
  subscriptions: DemoCardSubscription[];
  transactions: DemoCardTransaction[];
  onBack: () => void;
  onToggleFreeze: () => void;
  onFundCard: (amount: number, note: string) => { ok: boolean; message: string };
  onRequestTopUp: (amount: number, justification: string) => void;
  onImportStatement: () => void;
}) {
  const [showFundModal, setShowFundModal] = useState(false);
  const [showRequestTopUpModal, setShowRequestTopUpModal] = useState(false);
  const [amount, setAmount] = useState(card.currency === "NGN" ? "150000" : "1000");
  const [note, setNote] = useState("");

  const isNative =
    card.kind === "native_virtual" ||
    card.kind === "single_use_virtual" ||
    card.kind === "employee_card";
  const isExternal = !isNative;
  const canControlCard =
    role.id === "finance_controller" ||
    (role.id === "dept_manager" && card.department === role.department) ||
    card.ownerUserName === role.userName;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087f70] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to All Cards
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isNative && canDirectlyFundThisCard && (
            <Button
              type="button"
              size="sm"
              onClick={() => setShowFundModal(true)}
              className="h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              <PlusCircle className="w-3.5 h-3.5 mr-1.5" />
              {card.fundingMode === "allocated_balance" ? "Fund This Card" : "Increase Spend Limit"}
            </Button>
          )}

          {isNative && !canDirectlyFundThisCard && (
            <Button
              type="button"
              size="sm"
              onClick={() => setShowRequestTopUpModal(true)}
              className="h-9 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5 mr-1.5" />
              Request Top-Up
            </Button>
          )}

          {isExternal && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onImportStatement}
              className="h-9 rounded-xl border-gray-200 text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
              Import Statement (CSV)
            </Button>
          )}

          {isNative && canControlCard && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleFreeze}
              className="h-9 rounded-xl border-gray-200 text-xs font-semibold"
            >
              {card.status === "active" ? (
                <>
                  <Lock className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                  Freeze Card
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
                  Unfreeze Card
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Card Visual + Core Metadata Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Visual Card Plate */}
        <div className="rounded-2xl p-6 text-white bg-gradient-to-br from-[#0b2922] via-[#0e3f35] to-[#087f70] shadow-sm flex flex-col justify-between min-h-[200px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-emerald-200/80 font-semibold">
                {card.issuer}
              </p>
              <p className="text-base font-bold mt-0.5">{card.alias}</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/15 backdrop-blur">
              {card.kind === "employee_card"
                ? "Employee T&E"
                : card.kind === "single_use_virtual"
                ? "Single-Use Virtual"
                : card.kind === "native_virtual"
                ? "Company Virtual"
                : card.kind === "external_credit"
                ? "External Credit"
                : "External Debit"}
            </span>
          </div>

          <div className="space-y-3 mt-6">
            <p className="font-mono text-lg tracking-widest">
              •••• •••• •••• {card.last4}
            </p>
            <div className="flex items-center justify-between text-xs text-emerald-100/90">
              <span>{card.cardholderName}</span>
              <span className="font-mono">
                EXP {card.expiry} · {card.network.split(" ")[0]}
              </span>
            </div>
          </div>
        </div>

        {/* Funding, Limits & Ingestion Metadata */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#68726d]">
                {card.fundingMode === "allocated_balance"
                  ? "Available Pre-Funded Card Balance"
                  : card.fundingMode === "pooled_limit"
                  ? "Monthly Pooled Spend Limit Remaining"
                  : "Current Period Statement Spend"}
              </p>
              <p className="text-2xl font-extrabold text-[#10231d] mt-0.5">
                {card.fundingMode === "allocated_balance"
                  ? formatMoney(card.availableCardBalance, card.currency)
                  : card.fundingMode === "pooled_limit"
                  ? formatMoney(
                      Math.max(0, (card.monthlyLimit || 0) - card.monthlySpent),
                      card.currency,
                    )
                  : formatMoney(card.monthlySpent, card.currency)}
              </p>
            </div>
            <StatusBadge
              status={card.status === "active" ? "active" : "paused"}
              label={card.status === "active" ? "Active" : "Frozen"}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-gray-100 text-xs">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Ownership &amp; Dept
              </p>
              <p className="mt-1 font-semibold text-gray-900">{card.cardholderName}</p>
              <p className="text-[11px] text-gray-500">{card.department}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Monthly Spend / Cap
              </p>
              <p className="mt-1 font-semibold text-gray-900">
                {formatMoney(card.monthlySpent, card.currency)} /{" "}
                {formatMoney(card.monthlyLimit, card.currency)}
              </p>
              <p className="text-[11px] text-gray-500">
                {card.lockedVendorName
                  ? `Locked: ${card.lockedVendorName}`
                  : card.kind === "employee_card"
                  ? "T&E MCCs Only"
                  : "Multi-vendor overhead"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                GL Accounting Offset
              </p>
              <p className="mt-1 font-semibold text-[#087f70]">{card.accountingAccount}</p>
              <p className="text-[11px] text-gray-500">{card.lastSyncedAt}</p>
            </div>
          </div>

          {isExternal && (
            <div className="p-3.5 rounded-xl bg-[#f8fbfa] border border-black/[0.06] text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase text-gray-400">
                  Transaction Source
                </p>
                <p className="font-semibold text-[#10231d] mt-0.5">
                  {card.ingestionMethod === "commercial_network_feed"
                    ? "Commercial Network Feed"
                    : card.ingestionMethod === "mailbox_receipt_staging"
                    ? "Inbox Receipt Staging"
                    : "Statement CSV Import"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-gray-400">
                  Statement Cutoff Day
                </p>
                <p className="font-semibold text-[#10231d] mt-0.5">
                  Day {card.statementCutoffDay || 28} of month
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-gray-400">
                  Funding Responsibility
                </p>
                <p className="font-semibold text-[#10231d] mt-0.5">
                  Settled at {card.issuer}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Linked Subscriptions (Only on Company/External Cards) */}
      {card.kind !== "employee_card" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-3">
          <h3 className="text-sm font-semibold text-[#10231d]">
            Linked Subscriptions on •••• {card.last4} ({subscriptions.length})
          </h3>
          {subscriptions.length === 0 ? (
            <p className="text-xs text-gray-400 py-4">
              No active subscriptions assigned to this card.
            </p>
          ) : (
            <div className="divide-y divide-gray-100 text-xs">
              {subscriptions.map((sub) => (
                <div key={sub.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-[#10231d]">{sub.merchantName}</p>
                    <p className="text-[11px] text-[#68726d]">
                      {sub.description} · Owner: {sub.ownerName}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold">
                      {formatMoney(sub.expectedAmount, sub.currency)} /{" "}
                      {sub.cadence.replace("ly", "")}
                    </span>
                    <StatusBadge status={sub.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recent Transactions on this Card */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-2xs space-y-3">
        <h3 className="text-sm font-semibold text-[#10231d]">
          Card Charges ({transactions.length})
        </h3>
        {transactions.length === 0 ? (
          <p className="text-xs text-gray-400 py-4">No transactions recorded yet.</p>
        ) : (
          <div className="divide-y divide-gray-100 text-xs">
            {transactions.map((tx) => (
              <div key={tx.id} className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-[#10231d]">{tx.merchantName}</p>
                  <p className="text-[11px] text-[#68726d]">
                    {tx.chargeDate} · {tx.description}
                  </p>
                </div>
                <span className="font-bold">{formatMoney(tx.amount, tx.currency)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Direct Fund Card Modal */}
      <Dialog open={showFundModal} onOpenChange={setShowFundModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              {card.fundingMode === "allocated_balance"
                ? `Fund ${card.alias} (•••• ${card.last4})`
                : `Adjust Limit · ${card.alias}`}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              {card.kind === "employee_card"
                ? `Allocating company funds from the Villeto ${card.currency} Issuing Pool to ${card.cardholderName}'s Employee T&E Card.`
                : `Allocating company funds from the Villeto ${card.currency} Issuing Pool to this Company Subscription Card.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <div className="p-3 rounded-xl bg-[#f8fbfa] border border-black/[0.06] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#087f70] shrink-0" />
              <span>
                Acting as <strong>{role.userName}</strong> ({role.label})
              </span>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">
                Amount ({card.currency}) *
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Audit Note</label>
              <input
                type="text"
                placeholder="e.g. Clear Meta Ads threshold or trip allowance"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowFundModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                const res = onFundCard(Number(amount) || 0, note);
                if (res.ok) {
                  toast.success(res.message);
                  setShowFundModal(false);
                } else {
                  toast.error(res.message);
                }
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              <CreditCard className="w-3.5 h-3.5 mr-1.5" />
              Confirm Allocation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Employee / Unauthorized Top-Up Request Modal */}
      <Dialog open={showRequestTopUpModal} onOpenChange={setShowRequestTopUpModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Request Top-Up · {card.alias} (•••• {card.last4})
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Your role ({role.label}) cannot directly transfer treasury funds to this card. Submit a top-up request for Finance approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">
                Requested Top-Up ({card.currency}) *
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Business Reason *</label>
              <input
                type="text"
                placeholder="Reason for additional card funds"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRequestTopUpModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                onRequestTopUp(
                  Number(amount) || 100,
                  note.trim() || "Additional card balance required",
                );
                setShowRequestTopUpModal(false);
                toast.success("Top-up request routed to Card Requests for approval");
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
