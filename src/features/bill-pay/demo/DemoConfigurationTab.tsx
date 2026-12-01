"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  ChevronsUpDown,
  CreditCard,
  Landmark,
  Layers,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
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
import { DEMO_LEDGER_ACCOUNTS, DEMO_ROLES, maskAccountNumber } from "./demo-data";
import { formatNgn } from "./demo-utils";
import { useBillPayDemoStore } from "./useBillPayDemoStore";

const VILLETO_APPROVER_ROLES = [
  ...DEMO_ROLES.map((r) => ({
    key: r.roleKey,
    label: r.title,
    person: r.name,
  })),
  { key: "PROCUREMENT_LEAD", label: "Procurement Manager", person: "Tunde Bakare" },
  { key: "ORG_OWNER", label: "Organization Owner", person: "Sodiq Atiku" },
];

export function DemoConfigurationTab() {
  const {
    activeLegalEntityId,
    approvalWorkflows,
    paymentAuthRules,
    fundingAccounts,
    companyApCards,
    payments,
    bankLines,
    companyCardExpenses,
    ipas,
    companyCardCapabilityEnabled,
    setCompanyCardCapabilityEnabled,
    toggleApprovalWorkflowRule,
    addApprovalWorkflowRule,
    addPaymentAuthRule,
    addFundingAccount,
    addCompanyApCard,
    createIpa,
  } = useBillPayDemoStore();

  const isReadOnlyAll = activeLegalEntityId === "all";
  const [subTab, setSubTab] = useState<"workflows" | "ipa" | "funding" | "capabilities">("workflows");
  const [showIpaModal, setShowIpaModal] = useState(false);
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const [showPayRuleModal, setShowPayRuleModal] = useState(false);
  const [showFundingModal, setShowFundingModal] = useState(false);
  const [showApCardModal, setShowApCardModal] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<
    | { type: "funding"; id: string; title: string; subtitle: string }
    | { type: "ap_card"; id: string; last4: string; title: string; subtitle: string }
    | null
  >(null);

  // Create Company AP Card state (Organization / Legal Entity owned — NOT employee T&E card)
  const [apCardLabel, setApCardLabel] = useState("");
  const [apCardNetwork, setApCardNetwork] = useState<"Mastercard" | "Visa">("Mastercard");
  const [apCardGl, setApCardGl] = useState("2100 · Corporate Card Payable");
  const [apCardLimit, setApCardLimit] = useState("5000000");
  const [apCardCurrency, setApCardCurrency] = useState<"NGN" | "GHS">("NGN");

  // Create External Purchase Approval (Internal PO) form state — supports multiple line items
  const [ipaVendor, setIpaVendor] = useState("");
  const [ipaDept, setIpaDept] = useState("Operations");
  const [ipaCategory, setIpaCategory] = useState("Marketing & Creative");
  const [ipaGl, setIpaGl] = useState<string>(DEMO_LEDGER_ACCOUNTS[6].label);
  const [ipaValidTo, setIpaValidTo] = useState("2027-03-31");
  const [ipaLines, setIpaLines] = useState<
    { id: string; description: string; qty: number; unitPrice: number }[]
  >([
    { id: "ln_1", description: "Brand Photography Package", qty: 1, unitPrice: 250000 },
    { id: "ln_2", description: "Post-Production & Retouching", qty: 1, unitPrice: 150000 },
  ]);

  const ipaTotalAmount = ipaLines.reduce(
    (sum, l) => sum + Math.max(0, Number(l.qty) || 0) * Math.max(0, Number(l.unitPrice) || 0),
    0,
  );

  // Create Approval Workflow state
  const [wfName, setWfName] = useState("");
  const [wfDept, setWfDept] = useState("All Departments");
  const [wfMin, setWfMin] = useState("500000");
  const [wfMax, setWfMax] = useState("5000000");
  const [wfSelectedSteps, setWfSelectedSteps] = useState<string[]>([
    "Department Manager (Admin & Ops)",
    "Financial Controller",
  ]);
  const [wfRolePickerOpen, setWfRolePickerOpen] = useState(false);
  const [wfRoleSearch, setWfRoleSearch] = useState("");
  const rolePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (rolePickerRef.current && !rolePickerRef.current.contains(e.target as Node)) {
        setWfRolePickerOpen(false);
      }
    }
    if (wfRolePickerOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [wfRolePickerOpen]);

  // Create Payment Authorization Rule state
  const [prName, setPrName] = useState("");
  const [prMin, setPrMin] = useState("1000000");
  const [prMax, setPrMax] = useState("");
  const [prAuthorizers, setPrAuthorizers] = useState("2");
  const [prDistinctMaker, setPrDistinctMaker] = useState(true);

  // Create Funding Account state
  const [faName, setFaName] = useState("");
  const [faBank, setFaBank] = useState("GTBank PLC");
  const [faAccountNum, setFaAccountNum] = useState("");
  const [faCurrency, setFaCurrency] = useState<"NGN" | "GHS">("NGN");
  const [faGl, setFaGl] = useState("1015 · GTBank Operating NGN");
  const [faBalance, setFaBalance] = useState("15000000");

  function handleCreateWorkflow() {
    if (!wfName.trim() || wfSelectedSteps.length === 0) {
      toast.error("Provide a workflow name and select at least one sequential approver role.");
      return;
    }
    addApprovalWorkflowRule({
      name: wfName.trim(),
      department: wfDept,
      minAmount: Number(wfMin) || 0,
      maxAmount: wfMax.trim() ? Number(wfMax) : null,
      steps: wfSelectedSteps,
      preventSelfApproval: true,
      isActive: true,
    });
    toast.success(`Bill approval workflow "${wfName.trim()}" created.`);
    setShowWorkflowModal(false);
    setWfName("");
    setWfRolePickerOpen(false);
  }

  function handleCreatePayRule() {
    if (!prName.trim()) {
      toast.error("Provide a payment authorization rule name.");
      return;
    }
    addPaymentAuthRule({
      name: prName.trim(),
      minAmount: Number(prMin) || 0,
      maxAmount: prMax.trim() ? Number(prMax) : null,
      requiredAuthorizers: Number(prAuthorizers) || 1,
      requireDistinctFromMaker: prDistinctMaker,
      isActive: true,
    });
    toast.success(`Payment authorization rule "${prName.trim()}" created.`);
    setShowPayRuleModal(false);
    setPrName("");
  }

  function handleCreateFundingAccount() {
    if (!faName.trim() || !faAccountNum.trim()) {
      toast.error("Enter account label and account number.");
      return;
    }
    addFundingAccount({
      name: faName.trim(),
      bankName: faBank.trim(),
      maskedAccount: maskAccountNumber(faAccountNum.trim()),
      currency: faCurrency,
      glAccount: faGl.trim(),
      availableBalance: Number(faBalance) || 0,
      isActive: true,
    });
    toast.success(`Funding account "${faName.trim()}" added.`);
    setShowFundingModal(false);
    setFaName("");
    setFaAccountNum("");
  }

  function handleCreateIpa() {
    const validLines = ipaLines.filter((l) => l.description.trim() && l.qty > 0 && l.unitPrice > 0);
    if (!ipaVendor.trim() || validLines.length === 0 || ipaTotalAmount <= 0) {
      toast.error("Enter an external supplier name and at least one valid line item.");
      return;
    }
    const combinedDesc =
      validLines.length === 1
        ? validLines[0].description.trim()
        : `${validLines[0].description.trim()} (+${validLines.length - 1} more item${validLines.length - 1 > 1 ? "s" : ""})`;
    const res = createIpa({
      vendorName: ipaVendor.trim(),
      department: ipaDept,
      category: ipaCategory,
      glAccount: ipaGl,
      description: combinedDesc,
      approvedAmount: ipaTotalAmount,
      validTo: ipaValidTo,
    });
    if (res.ok) {
      toast.success(
        `External Purchase Approval ${res.srpoNumber} submitted (${validLines.length} line items · ${formatNgn(ipaTotalAmount)}).`,
      );
      setShowIpaModal(false);
      setIpaVendor("");
      setIpaLines([{ id: `ln_${Date.now()}`, description: "", qty: 1, unitPrice: 0 }]);
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="inline-flex flex-wrap p-1 bg-[#f3f4f6] rounded-xl border border-black/[0.04]">
        {[
          { key: "workflows" as const, label: "Approval & Payment Rules" },
          { key: "ipa" as const, label: `External Purchase Approvals (${ipas.length})` },
          { key: "funding" as const, label: `Funding & AP Cards (${fundingAccounts.length + companyApCards.length})` },
          { key: "capabilities" as const, label: "Feature Capabilities" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              subTab === t.key
                ? "bg-white text-[#10231d] shadow-sm"
                : "text-gray-500 hover:text-[#10231d]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: BILL APPROVAL WORKFLOWS VS PAYMENT AUTHORIZATION RULES ── */}
      {subTab === "workflows" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#087f70] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[#10231d]">
                    Bill Approval Workflows (Sequential Routing)
                  </h3>
                  <p className="text-xs text-[#68726d]">
                    Replaces random approver assignment. Approving a bill recognizes AP liability — it never releases cash.
                  </p>
                </div>
              </div>
              {!isReadOnlyAll && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setShowWorkflowModal(true)}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-8 px-3 gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> New Workflow
                </Button>
              )}
            </div>

            <div className="space-y-2.5">
              {approvalWorkflows.map((wf) => (
                <div
                  key={wf.id}
                  className="p-3.5 rounded-xl border border-black/[0.07] bg-[#fbfcfb] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#10231d]">{wf.name}</p>
                    <button
                      type="button"
                      onClick={() => toggleApprovalWorkflowRule(wf.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        wf.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {wf.isActive ? "Active" : "Paused"}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {wf.steps.map((st, idx) => (
                      <span
                        key={st}
                        className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-[11px] font-medium text-[#10231d]"
                      >
                        {idx + 1}. {st}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#087f70] font-medium">
                    Self-approval blocked (server-enforced) · Scope: {wf.department}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#087f70] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[#10231d]">
                    Payment Authorization Rules (Treasury Maker-Checker)
                  </h3>
                  <p className="text-xs text-[#68726d]">
                    Separate from Bill Approval. Governs who can authorize a Payment Run before Bank File Export or Settlement.
                  </p>
                </div>
              </div>
              {!isReadOnlyAll && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setShowPayRuleModal(true)}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-8 px-3 gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> New Rule
                </Button>
              )}
            </div>

            <div className="space-y-2.5">
              {paymentAuthRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3.5 rounded-xl border border-black/[0.07] bg-[#fbfcfb] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-[#10231d]">{rule.name}</p>
                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                      {rule.requiredAuthorizers} Authorizer(s)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#68726d]">
                    Band: {formatNgn(rule.minAmount)} –{" "}
                    {rule.maxAmount ? formatNgn(rule.maxAmount) : "No Limit"} · Distinct from Maker:{" "}
                    <strong>{rule.requireDistinctFromMaker ? "Required" : "Optional"}</strong>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: EXTERNAL PURCHASE APPROVALS (INTERNAL PO / SRPO) ── */}
      {subTab === "ipa" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#10231d] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#087f70]" />
                External Purchase Approvals (Internal PO for Off-Platform Vendors)
              </h3>
              <p className="text-xs text-[#68726d] mt-0.5">
                Pre-spend commitments for vendors outside the Villeto Vendor Portal. In production, this lives under{" "}
                <strong>Procurement &rarr; Purchase Orders</strong> as an <em>External-Vendor PO</em> so buyers use one unified flow.
              </p>
            </div>
            {!isReadOnlyAll && (
              <Button
                type="button"
                onClick={() => setShowIpaModal(true)}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> New External Purchase Approval
              </Button>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#f0faf8] border border-[#c8ece4] text-xs text-[#065f55] space-y-1">
            <p>
              <strong>Lifecycle:</strong>{" "}
              <span className="font-mono text-[11px]">
                Draft &rarr; Pending Internal Approval &rarr; Approved (Open Commitment) &rarr; Partially Consumed &rarr; Fully Consumed / Closed / Expired
              </span>
            </p>
            <p className="text-[11px]">
              Unlike standard Villeto Vendor POs, an External Purchase Approval is <strong>never sent to a vendor portal</strong> and has <strong>no Goods Receipt (GRN)</strong>. When the external vendor emails an invoice, Finance links it in Add Bill to auto-populate coding and enforce the approved cap.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase text-gray-400">
                  <th className="py-3 px-4">APPROVAL #</th>
                  <th className="py-3 px-4">Vendor &amp; Description</th>
                  <th className="py-3 px-4 text-right">Approved</th>
                  <th className="py-3 px-4 text-right">Consumed</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ipas.map((ipa) => (
                  <tr key={ipa.id} className="hover:bg-gray-50/70">
                    <td className="py-3.5 px-4 font-bold text-[#10231d] font-mono">
                      {ipa.srpoNumber}
                      <span className="block font-sans text-[10px] font-normal text-[#68726d]">
                        Valid until {ipa.validTo}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#10231d]">{ipa.vendorName}</p>
                      <p className="text-[11px] text-[#68726d]">{ipa.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold">{formatNgn(ipa.approvedAmount)}</td>
                    <td className="py-3.5 px-4 text-right text-gray-600">{formatNgn(ipa.consumedAmount)}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-[#087f70]">
                      {formatNgn(ipa.remainingAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e7f6f2] text-[#087f70] uppercase">
                        {ipa.status.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 3: FUNDING ACCOUNTS ── */}
      {subTab === "funding" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <Landmark className="w-4 h-4 text-[#087f70] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[#10231d]">Legal Entity Funding Accounts</h3>
                <p className="text-xs text-[#68726d]">
                  Buyer-owned bank accounts mapped to Accounting GL cash accounts. Selected at Payment Run time, never on individual Bills.
                </p>
              </div>
            </div>
            {!isReadOnlyAll && (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowFundingModal(true)}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Funding Account
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fundingAccounts.map((fa) => (
              <div
                key={fa.id}
                onClick={() =>
                  setHistoryTarget({
                    type: "funding",
                    id: fa.id,
                    title: fa.name,
                    subtitle: `${fa.bankName} · ${fa.maskedAccount} · ${fa.glAccount}`,
                  })
                }
                className="p-4 rounded-xl border border-black/[0.08] bg-[#fbfcfb] hover:border-[#087f70]/50 hover:bg-white cursor-pointer transition-all space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#10231d]">{fa.name}</p>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {fa.currency} · Active
                  </span>
                </div>
                <p className="text-[#68726d]">
                  {fa.bankName} · <span className="font-mono">{fa.maskedAccount}</span>
                </p>
                <p className="text-[11px] text-[#087f70] font-medium">Linked GL: {fa.glAccount}</p>
                <div className="flex items-center justify-between pt-1">
                  <p className="text-sm font-bold text-[#10231d]">
                    Available Balance: {formatNgn(fa.availableBalance)}
                  </p>
                  <span className="text-[11px] font-semibold text-[#087f70]">
                    View History &rarr;
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Company AP Payment Cards (Legal Entity Owned — NOT Employee T&E Cards) */}
          <div className="pt-4 border-t border-gray-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <CreditCard className="w-4 h-4 text-[#087f70] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[#10231d]">
                    Company AP Payment Cards (Legal Entity Owned)
                  </h3>
                  <p className="text-xs text-[#68726d]">
                    Organization-level corporate cards used to settle AP vendor bills (separate from employee T&amp;E cards). Controlled by <strong>Feature Capabilities</strong>.
                  </p>
                </div>
              </div>
              {!isReadOnlyAll && companyCardCapabilityEnabled && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setShowApCardModal(true)}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-4 gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Company AP Card
                </Button>
              )}
            </div>

            {!companyCardCapabilityEnabled ? (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
                <span>
                  <strong>Company Card Capability is disabled:</strong> Enable it under{" "}
                  <em>Feature Capabilities</em> to issue Company AP Cards or pay vendor bills by card.
                </span>
                <button
                  type="button"
                  onClick={() => setSubTab("capabilities")}
                  className="text-[11px] font-bold text-[#087f70] hover:underline shrink-0"
                >
                  Open Feature Capabilities &rarr;
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {companyApCards.map((card) => (
                  <div
                    key={card.id}
                    onClick={() =>
                      setHistoryTarget({
                        type: "ap_card",
                        id: card.id,
                        last4: card.last4,
                        title: `${card.cardLabel} (••••${card.last4})`,
                        subtitle: `${card.legalEntityName} · ${card.network} · ${card.glLiabilityAccount}`,
                      })
                    }
                    className="p-4 rounded-xl border border-[#c8ece4] bg-[#f0faf8]/50 hover:border-[#087f70] hover:bg-[#f0faf8] cursor-pointer transition-all space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-[#10231d]">{card.cardLabel}</p>
                      <span className="px-2 py-0.5 rounded-full bg-[#e7f6f2] text-[#087f70] text-[10px] font-bold">
                        {card.network} · ••••{card.last4}
                      </span>
                    </div>
                    <p className="text-[#68726d]">
                      Owner: <strong>{card.legalEntityName}</strong> (Company Treasury — Not Employee Card)
                    </p>
                    <p className="text-[11px] text-[#087f70] font-medium">
                      Linked GL Liability: {card.glLiabilityAccount}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <p className="text-sm font-bold text-[#10231d]">
                        Monthly AP Limit: {formatNgn(card.monthlyLimit)}
                      </p>
                      <span className="text-[11px] font-semibold text-[#087f70]">
                        View History &rarr;
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: FEATURE CAPABILITIES ── */}
      {subTab === "capabilities" && (
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-sm space-y-4 text-xs">
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[#c8ece4] bg-[#f0faf8]">
            <div className="flex items-start gap-3">
              <CreditCard className="w-5 h-5 text-[#087f70] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#10231d] text-sm">
                  Company Card Capability
                </p>
                <p className="text-xs text-[#065f55] mt-0.5">
                  Controls whether Company Card Subscriptions and Card Bill Payment options are active for this legal entity. Driven by the server capability flags (`GET /bill-pay/capabilities`).
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => {
                setCompanyCardCapabilityEnabled(!companyCardCapabilityEnabled);
                toast.info(
                  !companyCardCapabilityEnabled
                    ? "Company Card capability enabled"
                    : "Company Card capability disabled — card options are now gated",
                );
              }}
              className={`rounded-xl text-xs font-semibold h-9 px-4 shrink-0 ${
                companyCardCapabilityEnabled
                  ? "bg-[#087f70] hover:bg-[#076a5e] text-white"
                  : "bg-gray-200 hover:bg-gray-300 text-gray-800"
              }`}
            >
              {companyCardCapabilityEnabled ? "Enabled (Click to Disable)" : "Disabled (Click to Enable)"}
            </Button>
          </div>
        </div>
      )}

      {/* Create External Purchase Approval (Internal PO) Modal */}
      <Dialog open={showIpaModal} onOpenChange={setShowIpaModal}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Create External Purchase Approval (Internal PO)
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Submit a pre-spend purchase request for an off-platform vendor with itemized lines. Never sent to a vendor portal.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">External Supplier Name *</label>
                <input
                  value={ipaVendor}
                  onChange={(e) => setIpaVendor(e.target.value)}
                  placeholder="e.g. Freelance Brand Photographer"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Valid Until</label>
                <DatePicker
                  date={ipaValidTo ? new Date(`${ipaValidTo}T00:00:00`) : undefined}
                  setDate={(d) => {
                    if (d) setIpaValidTo(d.toISOString().slice(0, 10));
                  }}
                  placeholder="Select expiry date"
                  className="h-9 rounded-xl border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Department</label>
                <Select value={ipaDept} onValueChange={setIpaDept}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Operations">Operations</SelectItem>
                    <SelectItem value="Administration">Administration</SelectItem>
                    <SelectItem value="Engineering">Engineering</SelectItem>
                    <SelectItem value="Finance">Finance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Expense GL Account</label>
                <Select value={ipaGl} onValueChange={setIpaGl}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {DEMO_LEDGER_ACCOUNTS.map((gl) => (
                      <SelectItem key={gl.id} value={gl.label} className="text-xs">
                        {gl.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Multiple PO Line Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-gray-700">
                  Purchase Line Items ({ipaLines.length}) *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setIpaLines((prev) => [
                      ...prev,
                      { id: `ln_${Date.now()}`, description: "", qty: 1, unitPrice: 0 },
                    ])
                  }
                  className="text-[11px] font-semibold text-[#087f70] hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Line Item
                </button>
              </div>
              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="grid grid-cols-[1fr_64px_100px_32px] gap-2 bg-gray-50 px-3 py-2 text-[10px] font-semibold uppercase text-gray-500 border-b border-gray-100">
                  <span>Item Description</span>
                  <span>Qty</span>
                  <span>Unit Price (₦)</span>
                  <span />
                </div>
                <div className="divide-y divide-gray-100 max-h-40 overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-track]:bg-transparent">
                  {ipaLines.map((line) => (
                    <div
                      key={line.id}
                      className="grid grid-cols-[1fr_64px_100px_32px] gap-2 items-center px-3 py-2 bg-white"
                    >
                      <input
                        value={line.description}
                        onChange={(e) =>
                          setIpaLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, description: e.target.value } : l,
                            ),
                          )
                        }
                        placeholder="e.g. Campaign Video Editing"
                        className="h-8 px-2.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                      />
                      <input
                        type="number"
                        min={1}
                        value={line.qty}
                        onChange={(e) =>
                          setIpaLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, qty: Number(e.target.value) || 0 } : l,
                            ),
                          )
                        }
                        className="h-8 px-2 rounded-lg border border-gray-200 text-xs text-center"
                      />
                      <input
                        type="number"
                        min={0}
                        value={line.unitPrice}
                        onChange={(e) =>
                          setIpaLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id
                                ? { ...l, unitPrice: Number(e.target.value) || 0 }
                                : l,
                            ),
                          )
                        }
                        className="h-8 px-2 rounded-lg border border-gray-200 text-xs font-mono text-right"
                      />
                      <button
                        type="button"
                        disabled={ipaLines.length === 1}
                        onClick={() =>
                          setIpaLines((prev) => prev.filter((l) => l.id !== line.id))
                        }
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between px-3 py-2 bg-[#f0faf8] border-t border-[#c8ece4]">
                  <span className="font-semibold text-[#065f55]">Total Pre-Spend Commitment</span>
                  <span className="text-sm font-bold text-[#087f70] font-mono">
                    {formatNgn(ipaTotalAmount)}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowIpaModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreateIpa}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Submit for Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Bill Approval Workflow Modal */}
      <Dialog open={showWorkflowModal} onOpenChange={setShowWorkflowModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Create Bill Approval Workflow
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Define sequential approval routing by amount band and department. Self-approval is blocked on the server.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Workflow Name *</label>
              <input
                value={wfName}
                onChange={(e) => setWfName(e.target.value)}
                placeholder="e.g. Executive Spend (₦5M+)"
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Department Scope</label>
              <Select value={wfDept} onValueChange={setWfDept}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="All Departments">All Departments</SelectItem>
                  <SelectItem value="Operations">Operations</SelectItem>
                  <SelectItem value="Engineering">Engineering</SelectItem>
                  <SelectItem value="Administration">Administration</SelectItem>
                  <SelectItem value="Finance">Finance</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Min Amount (₦)</label>
                <input
                  type="number"
                  value={wfMin}
                  onChange={(e) => setWfMin(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Max Amount (optional)</label>
                <input
                  type="number"
                  value={wfMax}
                  onChange={(e) => setWfMax(e.target.value)}
                  placeholder="No upper limit"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="font-semibold text-gray-700">
                Sequential Approver Roles (In Order) *
              </label>
              {wfSelectedSteps.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {wfSelectedSteps.map((stepLabel, idx) => (
                    <span
                      key={stepLabel}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f0faf8] border border-[#c8ece4] text-[11px] font-semibold text-[#065f55]"
                    >
                      <span className="w-4 h-4 rounded-full bg-[#087f70] text-white text-[10px] inline-flex items-center justify-center font-bold">
                        {idx + 1}
                      </span>
                      {stepLabel}
                      <button
                        type="button"
                        onClick={() =>
                          setWfSelectedSteps((prev) => prev.filter((s) => s !== stepLabel))
                        }
                        className="text-[#065f55]/70 hover:text-red-600 ml-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div ref={rolePickerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setWfRolePickerOpen((o) => !o)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-white flex items-center justify-between text-xs text-gray-600 hover:border-[#087f70]/50 transition-colors"
                >
                  <span>
                    {wfSelectedSteps.length === 0
                      ? "Select Villeto roles in approval order…"
                      : `Add another sequential approver (${wfSelectedSteps.length} selected)`}
                  </span>
                  <ChevronsUpDown className="w-3.5 h-3.5 text-gray-400" />
                </button>
                {wfRolePickerOpen && (
                  <div className="absolute z-50 left-0 right-0 bottom-full mb-1.5 rounded-xl border border-gray-200 bg-white shadow-xl overflow-hidden">
                    <div className="p-2 border-b border-gray-100">
                      <input
                        value={wfRoleSearch}
                        onChange={(e) => setWfRoleSearch(e.target.value)}
                        placeholder="Search Villeto roles or users…"
                        className="w-full h-8 px-2.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:border-[#087f70]"
                      />
                    </div>
                    <div className="max-h-44 overflow-y-auto p-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-track]:bg-transparent">
                      {VILLETO_APPROVER_ROLES.filter(
                        (r) =>
                          r.label.toLowerCase().includes(wfRoleSearch.toLowerCase()) ||
                          r.person.toLowerCase().includes(wfRoleSearch.toLowerCase()),
                      ).map((r) => {
                        const isSelected = wfSelectedSteps.includes(r.label);
                        const orderIndex = wfSelectedSteps.indexOf(r.label);
                        return (
                          <button
                            key={r.key}
                            type="button"
                            onClick={() => {
                              setWfSelectedSteps((prev) =>
                                prev.includes(r.label)
                                  ? prev.filter((s) => s !== r.label)
                                  : [...prev, r.label],
                              );
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#f0faf8] text-left text-xs transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center ${
                                  isSelected
                                    ? "bg-[#087f70] border-[#087f70] text-white"
                                    : "border-gray-300 bg-white"
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3" />}
                              </span>
                              <div>
                                <p className="font-semibold text-[#10231d]">{r.label}</p>
                                <p className="text-[10px] text-[#68726d]">{r.person}</p>
                              </div>
                            </div>
                            {isSelected && (
                              <span className="text-[10px] font-bold text-[#087f70] bg-[#e7f6f2] px-1.5 py-0.5 rounded">
                                Step {orderIndex + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowWorkflowModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreateWorkflow}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Save Workflow
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Payment Authorization Rule Modal */}
      <Dialog open={showPayRuleModal} onOpenChange={setShowPayRuleModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Create Payment Authorization Rule
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Configure treasury maker-checker controls required before a Payment Run can be released.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Rule Name *</label>
              <input
                value={prName}
                onChange={(e) => setPrName(e.target.value)}
                placeholder="e.g. High-Value Treasury Dual Sign-off"
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Min Batch Amount (₦)</label>
                <input
                  type="number"
                  value={prMin}
                  onChange={(e) => setPrMin(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Max Batch Amount</label>
                <input
                  type="number"
                  value={prMax}
                  onChange={(e) => setPrMax(e.target.value)}
                  placeholder="No limit"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Required Authorizers</label>
              <Select value={prAuthorizers} onValueChange={setPrAuthorizers}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="1">1 Treasury Authorizer</SelectItem>
                  <SelectItem value="2">2 Treasury Authorizers (Dual Control)</SelectItem>
                  <SelectItem value="3">3 Executive Authorizers</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#f0faf8] border border-[#c8ece4] cursor-pointer">
              <Checkbox
                checked={prDistinctMaker}
                onCheckedChange={(checked) => setPrDistinctMaker(Boolean(checked))}
                className="border-[#087f70] data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
              />
              <span className="text-[11px] font-medium text-[#065f55]">
                Require authorizer to be distinct from payment run creator (Maker-Checker SoD)
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowPayRuleModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreatePayRule}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Save Payment Rule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Funding Account Modal */}
      <Dialog open={showFundingModal} onOpenChange={setShowFundingModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Add Legal Entity Funding Account
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Link a buyer-owned settlement bank account to a GL cash ledger account. Account numbers are masked in responses.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Account Display Name *</label>
              <input
                value={faName}
                onChange={(e) => setFaName(e.target.value)}
                placeholder="e.g. GTBank Operating NGN"
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Bank Name *</label>
                <input
                  value={faBank}
                  onChange={(e) => setFaBank(e.target.value)}
                  placeholder="e.g. GTBank PLC"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Currency</label>
                <Select value={faCurrency} onValueChange={(v) => setFaCurrency(v as "NGN" | "GHS")}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="NGN">NGN</SelectItem>
                    <SelectItem value="GHS">GHS</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Account Number *</label>
                <input
                  value={faAccountNum}
                  onChange={(e) => setFaAccountNum(e.target.value)}
                  placeholder="10-digit NUBAN"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Available Balance</label>
                <input
                  type="number"
                  value={faBalance}
                  onChange={(e) => setFaBalance(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Mapped GL Cash Account</label>
              <input
                value={faGl}
                onChange={(e) => setFaGl(e.target.value)}
                placeholder="e.g. 1015 · GTBank Operating NGN"
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowFundingModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreateFundingAccount}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Add Funding Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Company AP Payment Card Modal (Organization / Legal Entity Owned) */}
      <Dialog open={showApCardModal} onOpenChange={setShowApCardModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#087f70]" />
              Add Company AP Payment Card
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Issue an organization-owned corporate card for settling AP vendor bills (never tied to an individual employee).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-gray-700">Company Card Label *</label>
              <input
                value={apCardLabel}
                onChange={(e) => setApCardLabel(e.target.value)}
                placeholder="e.g. Villeto Nigeria AP Settlement Card"
                className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Card Network</label>
                <Select
                  value={apCardNetwork}
                  onValueChange={(v) => setApCardNetwork(v as "Mastercard" | "Visa")}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Mastercard">Mastercard</SelectItem>
                    <SelectItem value="Visa">Visa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Currency</label>
                <Select
                  value={apCardCurrency}
                  onValueChange={(v) => setApCardCurrency(v as "NGN" | "GHS")}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="NGN">NGN</SelectItem>
                    <SelectItem value="GHS">GHS</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Monthly AP Limit *</label>
                <input
                  type="number"
                  value={apCardLimit}
                  onChange={(e) => setApCardLimit(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs font-semibold"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Mapped GL Liability</label>
                <input
                  value={apCardGl}
                  onChange={(e) => setApCardGl(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowApCardModal(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                const lim = Number(apCardLimit);
                if (!apCardLabel.trim() || lim <= 0) {
                  toast.error("Enter a company card label and positive monthly AP limit.");
                  return;
                }
                const last4 = String(Math.floor(1000 + Math.random() * 8999));
                addCompanyApCard({
                  cardLabel: apCardLabel.trim(),
                  network: apCardNetwork,
                  last4,
                  legalEntityName: "Villeto Nigeria Ltd",
                  glLiabilityAccount: apCardGl.trim() || "2100 · Corporate Card Payable",
                  monthlyLimit: lim,
                  currency: apCardCurrency,
                  isActive: true,
                });
                toast.success(`Company AP Card "${apCardLabel.trim()}" (••••${last4}) added to Legal Entity.`);
                setShowApCardModal(false);
                setApCardLabel("");
              }}
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              Add Company AP Card
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Funding Account / Company AP Card Transaction History Modal */}
      <Dialog open={Boolean(historyTarget)} onOpenChange={(o) => !o && setHistoryTarget(null)}>
        <DialogContent className="sm:max-w-2xl rounded-2xl p-0 overflow-hidden">
          {historyTarget && (() => {
            const rows =
              historyTarget.type === "funding"
                ? [
                    ...payments
                      .filter((p) => p.fundingAccount === historyTarget.title)
                      .map((p) => ({
                        id: p.id,
                        date: p.scheduledDate,
                        ref: p.paymentRef,
                        party: p.vendorName,
                        amount: p.amount,
                        status: p.status.replace(/_/g, " "),
                      })),
                    ...bankLines
                      .filter((b) => b.channel === "NIP Bank Transfer")
                      .map((b) => ({
                        id: b.id,
                        date: b.date,
                        ref: b.reference,
                        party: b.description,
                        amount: b.amount,
                        status: b.status === "MATCHED" ? "RECONCILED" : "STATEMENT UNMATCHED",
                      })),
                  ]
                : [
                    ...companyCardExpenses
                      .filter((e) => e.cardLast4 === historyTarget.last4)
                      .map((e) => ({
                        id: e.id,
                        date: e.transactionDate,
                        ref: e.providerTxId,
                        party: `${e.merchant} · ${e.description}`,
                        amount: e.amount,
                        status: e.reconciliationStatus,
                      })),
                    ...bankLines
                      .filter(
                        (b) =>
                          b.channel === "Card Settlement Feed" &&
                          b.description.includes(historyTarget.last4),
                      )
                      .map((b) => ({
                        id: b.id,
                        date: b.date,
                        ref: b.reference,
                        party: b.description,
                        amount: b.amount,
                        status: b.status === "MATCHED" ? "RECONCILED" : "STATEMENT PENDING",
                      })),
                  ];

            return (
              <div className="p-6 max-h-[85vh] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent space-y-4">
                <DialogHeader>
                  <DialogTitle className="text-base font-bold text-[#10231d]">
                    Transaction History &middot; {historyTarget.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#68726d]">
                    {historyTarget.subtitle}
                  </DialogDescription>
                </DialogHeader>

                {rows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#68726d] rounded-xl bg-gray-50 border border-gray-100">
                    No disbursements or settlement lines recorded on this instrument yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-gray-100 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-gray-100 bg-gray-50/70 text-[10px] font-semibold uppercase text-gray-500">
                          <th className="py-2.5 px-3">Date &amp; Ref</th>
                          <th className="py-2.5 px-3">Counterparty / Narration</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                          <th className="py-2.5 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {rows.map((r) => (
                          <tr key={r.id} className="hover:bg-gray-50/60">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <p className="font-semibold text-[#10231d]">{r.date}</p>
                              <p className="text-[10px] font-mono text-[#68726d]">{r.ref}</p>
                            </td>
                            <td className="py-2.5 px-3 text-gray-700">{r.party}</td>
                            <td className="py-2.5 px-3 text-right font-bold font-mono text-[#10231d] whitespace-nowrap">
                              {formatNgn(r.amount)}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f0faf8] text-[#087f70] uppercase">
                                {r.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setHistoryTarget(null)}
                    className="rounded-xl text-xs"
                  >
                    Close
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
