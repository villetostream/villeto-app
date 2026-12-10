"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Inbox,
  Network,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
  CardFundingMode,
  CardNetwork,
  DemoCardInstrument,
  ExternalIngestionMethod,
} from "./types";
import { useCardSubscriptionsDemoStore } from "./useCardSubscriptionsDemoStore";

export function ConnectExternalCardModal({
  open,
  onOpenChange,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected?: (card: DemoCardInstrument) => void;
}) {
  const connectExternalCard = useCardSubscriptionsDemoStore(
    (s) => s.connectExternalCard,
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [kind, setKind] = useState<"external_debit" | "external_credit">(
    "external_credit",
  );
  const [issuer, setIssuer] = useState("Standard Chartered Bank");
  const [alias, setAlias] = useState("SCB Corporate USD P-Card");
  const [network, setNetwork] = useState<CardNetwork>("Visa Commercial");
  const [last4, setLast4] = useState("6624");
  const [expiry, setExpiry] = useState("09/29");
  const [currency, setCurrency] = useState<"USD" | "NGN" | "GHS">("USD");
  const [custodianName, setCustodianName] = useState("Group Treasury");
  const [department, setDepartment] = useState("Finance & Treasury");
  const [monthlyLimit, setMonthlyLimit] = useState("15000");

  const [ingestionMethod, setIngestionMethod] =
    useState<ExternalIngestionMethod>("csv_statement");
  const [cutoffDay, setCutoffDay] = useState("28");
  const [dueDay, setDueDay] = useState("14");
  const [glAccount, setGlAccount] = useState(
    "2115 · Corporate Credit Card Payable",
  );

  function handleKindChange(next: "external_debit" | "external_credit") {
    setKind(next);
    setGlAccount(
      next === "external_credit"
        ? `2115 · ${issuer || "Corporate"} Credit Card Payable`
        : `1029 · ${issuer || "Corporate"} Domiciliary Bank Account`,
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!alias.trim() || !issuer.trim() || last4.trim().length < 4) {
      toast.error("Please enter the card alias, issuing bank, and last 4 digits.");
      return;
    }
    const created = connectExternalCard({
      alias: alias.trim(),
      issuer: issuer.trim(),
      network,
      last4: last4.trim(),
      expiry: expiry.trim() || "12/28",
      currency,
      kind,
      custodianName: custodianName.trim() || "Group Treasury",
      department: department.trim() || "Finance & Treasury",
      monthlyLimit: monthlyLimit.trim() ? Number(monthlyLimit) : null,
      ingestionMethod,
      statementCutoffDay: Number(cutoffDay) || 28,
      paymentDueDay: kind === "external_credit" ? Number(dueDay) || 14 : null,
      glAccount: glAccount.trim(),
    });
    toast.success(
      `Connected ${created.alias} (•••• ${created.last4}) via ${
        ingestionMethod === "csv_statement"
          ? "Statement Import"
          : ingestionMethod === "commercial_network_feed"
          ? "Commercial Network Feed"
          : "Inbox Receipt Staging"
      }`,
    );
    setStep(1);
    onOpenChange(false);
    onConnected?.(created);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        if (!val) setStep(1);
        onOpenChange(val);
      }}
    >
      <DialogContent className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#10231d]">
            Connect External Corporate Card
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68726d]">
            Onboard a bank-issued corporate debit, domiciliary, or credit/P-card for subscription tracking and statement reconciliation.
          </DialogDescription>
        </DialogHeader>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {[
            { n: 1, label: "1. Card Identity" },
            { n: 2, label: "2. Transaction Feed" },
            { n: 3, label: "3. Cycle & GL Mapping" },
          ].map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => setStep(s.n as 1 | 2 | 3)}
              className={`py-2 px-3 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer ${
                step === s.n
                  ? "border-[#087f70] bg-[#f0faf8] text-[#087f70]"
                  : step > s.n
                  ? "border-emerald-200 bg-emerald-50/40 text-emerald-800"
                  : "border-gray-200 bg-gray-50 text-gray-500"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {step === 1 && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleKindChange("external_credit")}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    kind === "external_credit"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <p className="text-xs font-bold text-[#10231d]">
                    Corporate Credit / P-Card
                  </p>
                  <p className="text-[11px] text-[#68726d] mt-0.5">
                    Posts to Credit Card Liability; settled monthly on statement due date.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleKindChange("external_debit")}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    kind === "external_debit"
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <p className="text-xs font-bold text-[#10231d]">
                    Corporate Debit / Domiciliary
                  </p>
                  <p className="text-[11px] text-[#68726d] mt-0.5">
                    Debits the corporate current or FX domiciliary bank account per swipe.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Issuing Bank *</label>
                  <input
                    type="text"
                    required
                    value={issuer}
                    onChange={(e) => setIssuer(e.target.value)}
                    placeholder="e.g. Zenith Bank, Citibank"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Card Label / Alias *</label>
                  <input
                    type="text"
                    required
                    value={alias}
                    onChange={(e) => setAlias(e.target.value)}
                    placeholder="e.g. Zenith USD Treasury Card"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                <div className="col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Card Network</label>
                  <Select value={network} onValueChange={(v) => setNetwork(v as CardNetwork)}>
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="Visa Commercial">Visa Commercial</SelectItem>
                      <SelectItem value="Mastercard Corporate">Mastercard Corporate</SelectItem>
                      <SelectItem value="Verve Corporate">Verve Corporate</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Last 4 *</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={last4}
                    onChange={(e) => setLast4(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Expiry</label>
                  <input
                    type="text"
                    maxLength={5}
                    placeholder="MM/YY"
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Currency</label>
                  <Select
                    value={currency}
                    onValueChange={(v) => setCurrency(v as "USD" | "NGN" | "GHS")}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="NGN">NGN</SelectItem>
                      <SelectItem value="GHS">GHS</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Custodian</label>
                  <input
                    type="text"
                    value={custodianName}
                    onChange={(e) => setCustodianName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">Bank Facility Cap</label>
                  <input
                    type="number"
                    value={monthlyLimit}
                    onChange={(e) => setMonthlyLimit(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 p-3 rounded-xl bg-[#f8fbfa] border border-black/[0.06] text-[11px] text-[#52605a]">
                <ShieldCheck className="w-4 h-4 text-[#087f70] shrink-0" />
                <span>
                  PCI-Safe Registration: Villeto never asks for or stores full 16-digit card numbers, PINs, or CVV codes for external bank cards.
                </span>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#10231d]">
                How should Villeto receive transactions for {alias} (•••• {last4})?
              </p>

              {[
                {
                  key: "csv_statement" as ExternalIngestionMethod,
                  icon: <FileSpreadsheet className="w-4 h-4 text-[#087f70]" />,
                  title: "Monthly / Weekly Statement Import (CSV / Excel / MT940)",
                  desc: "Works with any Nigerian or international bank immediately. Finance imports exported card statement lines into Card Transactions.",
                },
                {
                  key: "commercial_network_feed" as ExternalIngestionMethod,
                  icon: <Network className="w-4 h-4 text-blue-600" />,
                  title: "Commercial Card Network Feed (Visa VCF / Mastercard SmartData)",
                  desc: "Enterprise bank-authorized daily settlement feed pushed directly from the issuing bank's commercial card program.",
                },
                {
                  key: "mailbox_receipt_staging" as ExternalIngestionMethod,
                  icon: <Inbox className="w-4 h-4 text-amber-600" />,
                  title: "Connected Billing Inbox Receipt Staging",
                  desc: "Stages expected subscription charges from emailed receipts (e.g. AWS, Supabase) until cleared against the bank statement.",
                },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setIngestionMethod(opt.key)}
                  className={`w-full flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    ingestionMethod === opt.key
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  <div className="mt-0.5">{opt.icon}</div>
                  <div className="flex-1">
                    <p className="text-xs font-bold text-[#10231d]">{opt.title}</p>
                    <p className="text-[11px] text-[#68726d] mt-0.5 leading-relaxed">
                      {opt.desc}
                    </p>
                  </div>
                  {ingestionMethod === opt.key && (
                    <CheckCircle2 className="w-4 h-4 text-[#087f70] shrink-0 mt-0.5" />
                  )}
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Statement Closing / Cutoff Day
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={cutoffDay}
                    onChange={(e) => setCutoffDay(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                  <p className="text-[10px] text-gray-400">Day of month issuer closes statement</p>
                </div>

                {kind === "external_credit" && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700">
                      Statement Payment Due Day
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                    />
                    <p className="text-[10px] text-gray-400">Following month settlement due day</p>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700">
                  General Ledger Credit / Clearing Account *
                </label>
                <input
                  type="text"
                  required
                  value={glAccount}
                  onChange={(e) => setGlAccount(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
                <p className="text-[11px] text-[#68726d]">
                  {kind === "external_credit"
                    ? "Each card transaction credits this Liability account (Dr Expense / Cr Credit Card Payable). Bank cash clears when the statement is paid."
                    : "Each card transaction credits this Corporate Bank GL account directly upon capture."}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700">
                  Default Cost Center / Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="pt-2 flex justify-between">
            <div>
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                  className="rounded-xl text-xs"
                >
                  Back
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              {step < 3 ? (
                <Button
                  type="button"
                  onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  Continue
                </Button>
              ) : (
                <Button
                  type="submit"
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
                >
                  Connect External Card
                </Button>
              )}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function IssueNativeCardModal({
  open,
  onOpenChange,
  onIssued,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIssued?: (card: DemoCardInstrument) => void;
}) {
  const issueNativeCard = useCardSubscriptionsDemoStore((s) => s.issueNativeCard);

  const [kind, setKind] = useState<
    "native_virtual" | "single_use_virtual" | "employee_card"
  >("native_virtual");
  const [alias, setAlias] = useState("");
  const [fundingMode, setFundingMode] = useState<CardFundingMode>("allocated_balance");
  const [currency, setCurrency] = useState<"USD" | "NGN" | "GHS">("USD");
  const [initialLoad, setInitialLoad] = useState("500");
  const [monthlyLimit, setMonthlyLimit] = useState("1000");
  const [ownerUserName, setOwnerUserName] = useState("Tunde Bakare");
  const [department, setDepartment] = useState("Engineering");
  const [lockedVendor, setLockedVendor] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!alias.trim()) {
      toast.error("Enter a card name.");
      return;
    }
    const card = issueNativeCard({
      alias: alias.trim(),
      kind,
      fundingMode,
      initialLoad: Number(initialLoad) || 0,
      monthlyLimit: Number(monthlyLimit) || 500,
      currency,
      ownerUserName: ownerUserName.trim() || "Finance Admin",
      department: department.trim() || "Engineering",
      lockedVendorName:
        kind === "native_virtual" || kind === "single_use_virtual"
          ? lockedVendor.trim()
          : undefined,
    });
    toast.success(`Issued ${card.alias} (•••• ${card.last4})`);
    setAlias("");
    setLockedVendor("");
    onOpenChange(false);
    onIssued?.(card);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#10231d]">
            Issue Villeto Corporate Card
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68726d]">
            Create a merchant-locked company subscription card or an employee T&amp;E card with explicit funding rules.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setKind("native_virtual");
                setCurrency("USD");
              }}
              className={`p-3 rounded-xl border text-left cursor-pointer ${
                kind === "native_virtual"
                  ? "border-[#087f70] bg-[#f0faf8]"
                  : "border-gray-200 bg-white"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#087f70]" />
                <span className="text-xs font-bold text-[#10231d]">
                  Subscription Card
                </span>
              </div>
              <p className="text-[11px] text-[#68726d] mt-1">
                Recurring virtual card for SaaS, cloud, or ads.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setKind("single_use_virtual");
                setCurrency("USD");
              }}
              className={`p-3 rounded-xl border text-left cursor-pointer ${
                kind === "single_use_virtual"
                  ? "border-[#087f70] bg-[#f0faf8]"
                  : "border-gray-200 bg-white"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-teal-700" />
                <span className="text-xs font-bold text-[#10231d]">
                  Single-Use Card
                </span>
              </div>
              <p className="text-[11px] text-[#68726d] mt-1">
                One-off vendor purchase; auto-closes after 1 charge.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setKind("employee_card");
                setCurrency("NGN");
              }}
              className={`p-3 rounded-xl border text-left cursor-pointer ${
                kind === "employee_card"
                  ? "border-[#087f70] bg-[#f0faf8]"
                  : "border-gray-200 bg-white"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                <span className="text-xs font-bold text-[#10231d]">
                  Employee T&amp;E
                </span>
              </div>
              <p className="text-[11px] text-[#68726d] mt-1">
                Staff travel &amp; field card (subscriptions blocked).
              </p>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Card Name *</label>
              <input
                type="text"
                required
                placeholder={
                  kind === "native_virtual"
                    ? "e.g. Villeto Virtual · OpenAI"
                    : kind === "single_use_virtual"
                    ? "e.g. Single-Use · Domain Renewal"
                    : "e.g. Bolanle · Abuja Travel"
                }
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">
                {kind === "employee_card"
                  ? "Employee Cardholder *"
                  : "Merchant Lock (Optional)"}
              </label>
              {kind !== "employee_card" ? (
                <input
                  type="text"
                  placeholder="e.g. OpenAI LLC"
                  value={lockedVendor}
                  onChange={(e) => setLockedVendor(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              ) : (
                <input
                  type="text"
                  required
                  value={ownerUserName}
                  onChange={(e) => setOwnerUserName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">
                {kind !== "employee_card" ? "Budget Custodian" : "Department"}
              </label>
              <input
                type="text"
                value={kind !== "employee_card" ? ownerUserName : department}
                onChange={(e) =>
                  kind !== "employee_card"
                    ? setOwnerUserName(e.target.value)
                    : setDepartment(e.target.value)
                }
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Funding Mode</label>
              <Select
                value={fundingMode}
                onValueChange={(v) => setFundingMode(v as CardFundingMode)}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  <SelectItem value="allocated_balance">
                    Pre-Funded Card Balance (Dedicated Top-Up)
                  </SelectItem>
                  <SelectItem value="pooled_limit">
                    Pooled Wallet Draw (Spend Cap Only)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Currency</label>
              <Select
                value={currency}
                onValueChange={(v) => setCurrency(v as "USD" | "NGN" | "GHS")}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  <SelectItem value="USD">USD</SelectItem>
                  <SelectItem value="NGN">NGN</SelectItem>
                  <SelectItem value="GHS">GHS</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {fundingMode === "allocated_balance" && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700">
                  Initial Top-Up Load
                </label>
                <input
                  type="number"
                  value={initialLoad}
                  onChange={(e) => setInitialLoad(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Monthly Cap</label>
              <input
                type="number"
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Issue Card
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
