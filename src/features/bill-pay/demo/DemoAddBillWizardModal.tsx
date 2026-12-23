"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Landmark,
  Layers,
  Plus,
  ScanLine,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEMO_LEDGER_ACCOUNTS,
  DEMO_PAYMENT_TERMS,
  DEMO_PURCHASE_ORDERS,
  DEMO_TAX_CODES,
  DEMO_WHT_CODES,
  maskAccountNumber,
  type DemoBillLineItem,
} from "./demo-data";
import { formatNgn } from "./demo-utils";
import { useBillPayDemoStore } from "./useBillPayDemoStore";
import { DemoAddExternalSupplierModal } from "./DemoAddExternalSupplierModal";
import { useSyncedAccountingGlOptions } from "@/features/accounting/demo/billpay-bridge";

interface DemoAddBillWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (billId: string) => void;
}

export function DemoAddBillWizardModal({
  open,
  onOpenChange,
  onCreated,
}: DemoAddBillWizardModalProps) {
  const {
    vendors,
    ipas,
    companyApCards,
    companyCardCapabilityEnabled,
    createStandardBillWizard,
    resendExternalSupplierLink,
  } = useBillPayDemoStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Billing Information
  const [vendorMode, setVendorMode] = useState<"existing" | "new_external">("existing");
  const [vendorId, setVendorId] = useState<string>(vendors[0]?.id || "");
  const [vendorQuery, setVendorQuery] = useState<string>(vendors[0]?.name || "");
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const [showAddExternalModal, setShowAddExternalModal] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorCategory, setNewVendorCategory] = useState("External Services");
  const [newVendorEmail, setNewVendorEmail] = useState("");

  const [billType, setBillType] = useState<"invoice" | "non_invoice_voucher">("invoice");
  const [supportType, setSupportType] = useState<
    "non_po" | "po_backed" | "no_invoice_voucher" | "internal_purchase_approval"
  >("non_po");
  const [ipaId, setIpaId] = useState<string>("");
  const [poNumber, setPoNumber] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [voucherType, setVoucherType] = useState<
    "contract_lease" | "advance_deposit" | "statutory_fee" | "payment_voucher"
  >("statutory_fee");
  const [voucherReference, setVoucherReference] = useState("");
  const [department, setDepartment] = useState("Administration");
  const [paymentTermCode, setPaymentTermCode] = useState("NET30");
  const [dueDate, setDueDate] = useState("2026-12-31");
  const [invoiceAttached, setInvoiceAttached] = useState(false);

  // Step 2: Line Items + 2-pane Staged Items Modal
  const [lines, setLines] = useState<DemoBillLineItem[]>([]);
  const [showStageModal, setShowStageModal] = useState(false);
  const [stagedLines, setStagedLines] = useState<DemoBillLineItem[]>([]);
  const [itemDesc, setItemDesc] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemUnitPrice, setItemUnitPrice] = useState("");
  const [itemUom, setItemUom] = useState("unit");
  const activeLegalEntityId = useBillPayDemoStore((s) => s.activeLegalEntityId);
  const { options: ledgerAccountOptions, isSyncedFromAccounting } =
    useSyncedAccountingGlOptions(activeLegalEntityId, DEMO_LEDGER_ACCOUNTS);
  const [itemGlId, setItemGlId] = useState<string>(
    ledgerAccountOptions[0]?.id || DEMO_LEDGER_ACCOUNTS[2].id
  );
  const [itemVatCode, setItemVatCode] = useState<string>("VAT_7_5");
  const [itemWhtCode, setItemWhtCode] = useState<string>("WHT_5");

  // Step 3: Payment Details
  const [paymentMethod, setPaymentMethod] = useState<"bank_transfer" | "company_card">("bank_transfer");
  const [selectedCardId, setSelectedCardId] = useState<string>(
    companyApCards[0]?.id || "ap_card_ng_4821",
  );
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [beneficiaryBank, setBeneficiaryBank] = useState("Access Bank PLC");
  const [accountNumber, setAccountNumber] = useState("");
  const [sortCode, setSortCode] = useState("");

  const selectedVendor = vendors.find((v) => v.id === vendorId);
  const isSelectedVendorPending = Boolean(
    selectedVendor &&
      (selectedVendor.externalOnboardingStatus === "pending_payment_details" ||
        selectedVendor.externalOnboardingStatus === "pending_org_approval" ||
        selectedVendor.externalOnboardingStatus === "correction_requested") &&
      !selectedVendor.verifiedAccountNumber,
  );
  const isSelectedVendorLinkExpired = Boolean(
    selectedVendor &&
      selectedVendor.externalOnboardingStatus === "pending_payment_details" &&
      selectedVendor.secureLinkExpiresAtMs &&
      selectedVendor.secureLinkExpiresAtMs <= Date.now(),
  );
  const selectedIpa = ipas.find((i) => i.id === ipaId);
  const selectedPo = DEMO_PURCHASE_ORDERS.find((p) => p.poNumber === poNumber);
  const filteredVendors = useMemo(() => {
    const q = vendorQuery.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (v) => v.name.toLowerCase().includes(q) || v.category.toLowerCase().includes(q),
    );
  }, [vendors, vendorQuery]);

  function handleSelectPo(nextPoNumber: string) {
    setPoNumber(nextPoNumber);
    const po = DEMO_PURCHASE_ORDERS.find((p) => p.poNumber === nextPoNumber);
    if (!po) return;
    setVendorMode("existing");
    setVendorId(po.vendorId);
    const v = vendors.find((x) => x.id === po.vendorId);
    if (v) setVendorQuery(v.name);
    setDepartment(po.department);
    setPaymentTermCode(po.paymentTermCode);

    // Auto-fill ONLY unbilled buyer-accepted GRN quantities (supports partial delivery & multi-invoice POs)
    const prefilled: DemoBillLineItem[] = po.lines.map((l, idx) => {
      const unbilledAcceptedQty = Math.max(0, l.acceptedGrnQty - l.alreadyBilledQty);
      const qty = unbilledAcceptedQty > 0 ? unbilledAcceptedQty : 1;
      const subtotal = qty * l.unitPrice;
      const vatAmount = Math.round(subtotal * 0.075);
      const whtAmount = Math.round(subtotal * 0.05);
      return {
        id: `ln_po_${Date.now()}_${idx}`,
        description: `${l.description} (${po.poNumber})`,
        quantity: qty,
        unitOfMeasure: l.unitOfMeasure,
        unitPrice: l.unitPrice,
        ledgerAccountId: l.ledgerAccountId,
        glAccount: l.glAccount,
        category: po.department,
        vatRate: 7.5,
        whtRate: 5,
        subtotal,
        vatAmount,
        whtAmount,
        lineTotal: subtotal + vatAmount,
      };
    });
    setLines(prefilled);
    toast.success(
      `Auto-filled ${prefilled[0]?.quantity} unbilled accepted unit(s) from ${po.poNumber} (Terms: ${po.paymentTermCode}).`,
    );
  }

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + l.subtotal, 0);
    const vat = lines.reduce((s, l) => s + l.vatAmount, 0);
    const wht = lines.reduce((s, l) => s + l.whtAmount, 0);
    const gross = subtotal + vat;
    const netPayable = Math.max(0, gross - wht);
    return { subtotal, vat, wht, gross, netPayable };
  }, [lines]);

  function resetWizard() {
    setStep(1);
    setVendorMode("existing");
    setNewVendorName("");
    setInvoiceNumber("");
    setVoucherReference("");
    setInvoiceAttached(false);
    setLines([]);
    setStagedLines([]);
    setIpaId("");
    setSupportType("non_po");
    setBillType("invoice");
    setPaymentMethod("bank_transfer");
    setBeneficiaryName("");
    setAccountNumber("");
    setSortCode("");
  }

  function handleScanInvoice() {
    setInvoiceAttached(true);
    if (!invoiceNumber) setInvoiceNumber(`INV-OCR-${Math.floor(1000 + Math.random() * 8999)}`);
    if (lines.length === 0) {
      const subtotal = 400000;
      const vatAmount = Math.round(subtotal * 0.075);
      const whtAmount = Math.round(subtotal * 0.05);
      setLines([
        {
          id: `ln_${Date.now()}`,
          description: "Scanned Supplier Line Item (OCR Extracted)",
          quantity: 1,
          unitOfMeasure: "service",
          unitPrice: 400000,
          ledgerAccountId: DEMO_LEDGER_ACCOUNTS[2].id,
          glAccount: DEMO_LEDGER_ACCOUNTS[2].label,
          category: "Operations",
          vatRate: 7.5,
          whtRate: 5,
          subtotal,
          vatAmount,
          whtAmount,
          lineTotal: subtotal + vatAmount,
        },
      ]);
    }
    toast.success("Invoice scanned via OCR — review extracted fields & line items");
  }

  function handleSelectIpa(nextIpaId: string) {
    setIpaId(nextIpaId);
    const found = ipas.find((i) => i.id === nextIpaId);
    if (!found) return;
    setDepartment(found.department);
    if (found.lines.length > 0) {
      const prefilled: DemoBillLineItem[] = found.lines.map((l, idx) => {
        const subtotal = l.quantity * l.unitPrice;
        const vatAmount = Math.round(subtotal * 0.075);
        const whtAmount = Math.round(subtotal * 0.05);
        return {
          id: `ln_ipa_${Date.now()}_${idx}`,
          description: l.description,
          quantity: l.quantity,
          unitOfMeasure: l.unitOfMeasure,
          unitPrice: l.unitPrice,
          ledgerAccountId: DEMO_LEDGER_ACCOUNTS.find((g) => g.label === l.glAccount)?.id || DEMO_LEDGER_ACCOUNTS[6].id,
          glAccount: l.glAccount,
          category: found.category,
          vatRate: 7.5,
          whtRate: 5,
          subtotal,
          vatAmount,
          whtAmount,
          lineTotal: subtotal + vatAmount,
        };
      });
      setLines(prefilled);
      toast.info(`Prefilled lines from ${found.srpoNumber} (Remaining: ${formatNgn(found.remainingAmount)})`);
    }
  }

  function handleStageItem() {
    const qty = Number(itemQty);
    const price = Number(itemUnitPrice);
    if (!itemDesc.trim() || qty <= 0 || price <= 0) {
      toast.error("Enter item description, quantity > 0, and unit price > 0.");
      return;
    }
    const gl =
      ledgerAccountOptions.find((g) => g.id === itemGlId) ||
      DEMO_LEDGER_ACCOUNTS.find((g) => g.id === itemGlId) ||
      ledgerAccountOptions[0] ||
      DEMO_LEDGER_ACCOUNTS[0];
    const vatObj = DEMO_TAX_CODES.find((t) => t.code === itemVatCode) || DEMO_TAX_CODES[0];
    const whtObj = DEMO_WHT_CODES.find((w) => w.code === itemWhtCode) || DEMO_WHT_CODES[0];
    const subtotal = qty * price;
    const vatAmount = Math.round((subtotal * vatObj.rate) / 100);
    const whtAmount = Math.round((subtotal * whtObj.rate) / 100);

    const newItem: DemoBillLineItem = {
      id: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      description: itemDesc.trim(),
      quantity: qty,
      unitOfMeasure: itemUom.trim() || "unit",
      unitPrice: price,
      ledgerAccountId: gl.id,
      glAccount: gl.label,
      category: gl.name,
      vatRate: vatObj.rate,
      whtRate: whtObj.rate,
      subtotal,
      vatAmount,
      whtAmount,
      lineTotal: subtotal + vatAmount,
    };

    setStagedLines((prev) => [...prev, newItem]);
    setItemDesc("");
    setItemQty("1");
    setItemUnitPrice("");
  }

  function handleCommitStagedItems() {
    if (stagedLines.length === 0) return;
    setLines((prev) => [...prev, ...stagedLines]);
    setStagedLines([]);
    setShowStageModal(false);
    toast.success(`Added ${stagedLines.length} line item(s) to bill`);
  }

  function handleSave(submitImmediately: boolean) {
    if (vendorMode === "new_external" && paymentMethod === "bank_transfer" && !accountNumber.trim()) {
      toast.error("Enter an account number for the new external vendor (saved as pending verification).");
      return;
    }
    const res = createStandardBillWizard({
      vendorMode,
      vendorId: vendorMode === "existing" ? vendorId : undefined,
      newVendorName: vendorMode === "new_external" ? newVendorName : undefined,
      newVendorCategory,
      newVendorEmail,
      billType,
      supportType: billType === "non_invoice_voucher" ? "no_invoice_voucher" : supportType,
      invoiceNumber: invoiceNumber || undefined,
      voucherType,
      voucherReference,
      poNumber: supportType === "po_backed" ? poNumber : undefined,
      ipaId: supportType === "internal_purchase_approval" ? ipaId : undefined,
      department,
      paymentTermCode,
      dueDate,
      invoiceAttached,
      lines,
      paymentMethod,
      beneficiaryName: beneficiaryName || newVendorName || selectedVendor?.name,
      beneficiaryBank:
        vendorMode === "new_external" ? beneficiaryBank : selectedVendor?.verifiedBankName,
      accountNumber:
        vendorMode === "new_external" ? accountNumber : selectedVendor?.verifiedAccountNumber,
      sortCode,
      submitImmediately,
    });

    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    toast.success(res.message);
    onOpenChange(false);
    resetWizard();
    if (res.billId && onCreated) onCreated(res.billId);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl w-[95vw] rounded-2xl p-0 overflow-hidden">
          <div className="p-6 max-h-[90vh] overflow-y-auto overflow-x-hidden [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
          <DialogHeader className="pb-3 border-b border-black/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <DialogTitle className="text-base font-bold text-[#10231d]">
                  Add Bill
                </DialogTitle>
                <DialogDescription className="text-xs text-[#68726d]">
                  Upload an invoice or enter bill details manually. Supports approved Villeto vendors and external suppliers.
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleScanInvoice}
                className="rounded-xl border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold h-8.5 gap-1.5"
              >
                <ScanLine className="w-3.5 h-3.5" />
                {invoiceAttached ? "Invoice Attached ✓" : "Scan an Invoice (Optional)"}
              </Button>
            </div>

            {/* 3-Step Indicator (Product Designer Spec) */}
            <div className="flex items-center gap-4 pt-3 text-xs">
              {[
                { num: 1 as const, label: "Billing Information" },
                { num: 2 as const, label: "Line Items" },
                { num: 3 as const, label: "Payment Details" },
              ].map((s) => (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => setStep(s.num)}
                  className={`flex items-center gap-2 transition-colors ${
                    step === s.num
                      ? "text-[#087f70] font-bold"
                      : step > s.num
                      ? "text-[#10231d] font-medium"
                      : "text-gray-400"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      step === s.num
                        ? "bg-[#087f70] text-white"
                        : step > s.num
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {s.num}
                  </span>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </DialogHeader>

          {/* ── STEP 1: BILLING INFORMATION ── */}
          {step === 1 && (
            <div className="space-y-4 py-3 text-xs">
              {/* Single Hybrid Vendor Combobox (Type to Search Approved Vendors or Enter New External Vendor) */}
              <div className="space-y-1.5 relative">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[#10231d]">Vendor *</label>
                  <span className="text-[11px] text-[#68726d]">
                    {vendorMode === "new_external"
                      ? "New External Supplier (no portal registration required)"
                      : selectedVendor?.portalStatus === "portal_registered"
                      ? "Villeto Vendor Network · Payment terms synced"
                      : "Approved External Directory Vendor"}
                  </span>
                </div>
                <input
                  value={vendorMode === "new_external" ? newVendorName : vendorQuery}
                  onFocus={() => setVendorDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setVendorDropdownOpen(false), 160)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setVendorQuery(val);
                    setVendorDropdownOpen(true);
                    if (vendorMode === "new_external") setNewVendorName(val);
                  }}
                  placeholder="Type vendor name to search approved vendors or add a new external vendor..."
                  className="w-full h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-xs font-medium focus:outline-none focus:border-[#087f70]"
                />

                {vendorDropdownOpen && (
                  <div className="absolute z-40 left-0 right-0 top-[62px] bg-white border border-black/[0.08] rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
                    {filteredVendors.map((v) => {
                      const isPendingExternal =
                        (v.externalOnboardingStatus === "pending_payment_details" ||
                          v.externalOnboardingStatus === "pending_org_approval" ||
                          v.externalOnboardingStatus === "correction_requested") &&
                        !v.verifiedAccountNumber;
                      const isLinkExpired = Boolean(
                        v.externalOnboardingStatus === "pending_payment_details" &&
                          v.secureLinkExpiresAtMs &&
                          v.secureLinkExpiresAtMs <= Date.now(),
                      );
                      const isDisabled = v.status === "inactive";

                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={isDisabled}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            if (isDisabled) return;
                            setVendorMode("existing");
                            setVendorId(v.id);
                            setVendorQuery(v.name);
                            setPaymentTermCode(v.paymentTermCode || "NET30");
                            setSupportType("non_po");
                            setPoNumber("");
                            setIpaId("");
                            setLines([]);
                            setVendorDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-2 ${
                            isDisabled
                              ? "opacity-50 cursor-not-allowed bg-gray-50/70"
                              : isPendingExternal
                              ? "hover:bg-amber-50/70 bg-amber-50/20"
                              : "hover:bg-[#f0faf8]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#10231d] truncate">{v.name}</p>
                            <p className="text-[10px] text-[#68726d] truncate">
                              {isDisabled
                                ? "Inactive supplier — reactivate in My Vendors"
                                : isPendingExternal
                                ? "Draft only · Bill cannot be processed until supplier is verified & approved"
                                : `${v.verifiedBankName} ${maskAccountNumber(v.verifiedAccountNumber)} · ${v.category}`}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              isLinkExpired
                                ? "bg-rose-100 text-rose-800"
                                : v.externalOnboardingStatus === "pending_org_approval"
                                ? "bg-amber-100 text-amber-900"
                                : v.externalOnboardingStatus === "pending_payment_details"
                                ? "bg-indigo-100 text-indigo-900"
                                : v.externalOnboardingStatus === "correction_requested"
                                ? "bg-rose-100 text-rose-800"
                                : v.portalStatus === "portal_registered"
                                ? "bg-[#e7f6f2] text-[#087f70]"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {isLinkExpired
                              ? "Link Expired · Draft Only"
                              : v.externalOnboardingStatus === "pending_org_approval"
                              ? "Pending Org Approval"
                              : v.externalOnboardingStatus === "pending_payment_details"
                              ? "Pending Payment Details"
                              : v.externalOnboardingStatus === "correction_requested"
                              ? "Correction Requested"
                              : v.portalStatus === "portal_registered"
                              ? "Villeto Network"
                              : "External · Verified"}
                          </span>
                        </button>
                      );
                    })}
                    {filteredVendors.length === 0 && vendorQuery.trim().length > 0 && (
                      <div className="px-3.5 py-2.5 text-[11px] text-[#68726d]">
                        No existing supplier found matching{" "}
                        <strong className="text-[#10231d]">&quot;{vendorQuery.trim()}&quot;</strong>.
                      </div>
                    )}
                    {vendorQuery.trim().length > 0 &&
                      !vendors.some((v) => v.name.toLowerCase() === vendorQuery.trim().toLowerCase()) && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setVendorDropdownOpen(false);
                            setShowAddExternalModal(true);
                          }}
                          className="w-full text-left px-3.5 py-2.5 border-t border-gray-100 bg-[#f0faf8] hover:bg-[#e0f4f0] text-[#087f70] font-bold flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Plus className="w-3.5 h-3.5" />
                            Add &quot;{vendorQuery.trim()}&quot; as External Supplier
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#087f70] border border-[#c8ece4]">
                            Verify Bank / Send Link
                          </span>
                        </button>
                      )}
                  </div>
                )}

                {vendorMode === "existing" && selectedVendor && isSelectedVendorPending && (
                  <div
                    className={`mt-2 p-3.5 rounded-xl border space-y-2 text-[11px] ${
                      isSelectedVendorLinkExpired
                        ? "bg-rose-50/70 border-rose-200 text-rose-950"
                        : "bg-amber-50/70 border-amber-200 text-amber-950"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold inline-flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        {isSelectedVendorLinkExpired
                          ? "Supplier Onboarding Link Expired — Bill Processing Blocked"
                          : selectedVendor.externalOnboardingStatus === "pending_org_approval"
                          ? "Supplier Details Submitted — Pending Finance Approval (Bill Processing Blocked)"
                          : "Awaiting Supplier Details — Draft Only (Bill Processing Blocked)"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isSelectedVendorLinkExpired && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = resendExternalSupplierLink(selectedVendor.id);
                              if (res.ok) toast.success(res.message);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#087f70] hover:bg-[#076a5e] text-white text-[10px] font-semibold"
                          >
                            Resend Fresh 72h Link
                          </button>
                        )}
                        {selectedVendor.secureLinkToken &&
                          selectedVendor.externalOnboardingStatus !== "pending_org_approval" && (
                            <a
                              href={`/supplier-onboarding/${selectedVendor.secureLinkToken}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-lg bg-white border border-black/[0.1] hover:bg-gray-50 text-[#10231d] text-[10px] font-semibold"
                            >
                              {isSelectedVendorLinkExpired ? "Preview Expired Link" : "Open Supplier Link"}
                            </a>
                          )}
                      </div>
                    </div>
                    <p className="leading-relaxed">
                      <strong>Bill Processing Blocked:</strong> You can save this invoice as a{" "}
                      <strong>Draft</strong> so details are not lost, but the bill{" "}
                      <strong>cannot be submitted or processed</strong> until{" "}
                      {selectedVendor.name}&apos;s business &amp; bank details are verified and approved by Finance.
                    </p>
                  </div>
                )}

                {vendorMode === "new_external" && (
                  <div className="mt-2 p-3 rounded-xl bg-[#f7faf9] border border-[#087f70]/25 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#10231d]">Supplier Category</label>
                      <input
                        value={newVendorCategory}
                        onChange={(e) => setNewVendorCategory(e.target.value)}
                        className="w-full h-8.5 px-3 rounded-lg border border-gray-200 bg-white text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#10231d]">
                        Supplier Email (Optional)
                      </label>
                      <input
                        value={newVendorEmail}
                        onChange={(e) => setNewVendorEmail(e.target.value)}
                        placeholder="billing@supplier.com"
                        className="w-full h-8.5 px-3 rounded-lg border border-gray-200 bg-white text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Balanced 2-Column Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">Bill Type</label>
                  <Select
                    value={billType}
                    onValueChange={(v) => setBillType(v as "invoice" | "non_invoice_voucher")}
                  >
                    <SelectTrigger className="h-9.5 rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="invoice" className="text-xs">
                        Standard Bill (Invoice Optional)
                      </SelectItem>
                      <SelectItem value="non_invoice_voucher" className="text-xs">
                        Non-Invoice Payment Voucher (Statutory / Lease / Advance)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {billType === "invoice" ? (
                  <div className="space-y-1 min-w-0">
                    <label className="font-semibold text-[#10231d]">Procurement Backing</label>
                    <Select
                      value={supportType}
                      onValueChange={(v) => {
                        const next = v as typeof supportType;
                        setSupportType(next);
                        if (next !== "po_backed") {
                          setPoNumber("");
                        }
                        if (next !== "internal_purchase_approval") {
                          setIpaId("");
                        }
                        // Clear auto-filled PO/IPA line items when switching back to Standalone or changing backing
                        setLines([]);
                      }}
                    >
                      <SelectTrigger className="w-full max-w-full h-9.5 rounded-xl text-xs bg-white overflow-hidden [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="non_po" className="text-xs">
                          Standalone (Non-PO)
                        </SelectItem>
                        {vendorMode === "existing" &&
                          selectedVendor?.portalStatus === "portal_registered" && (
                            <SelectItem value="po_backed" className="text-xs">
                              Match Approved Purchase Order (PO)
                            </SelectItem>
                          )}
                        {(vendorMode === "new_external" ||
                          selectedVendor?.portalStatus !== "portal_registered") && (
                          <SelectItem value="internal_purchase_approval" className="text-xs">
                            Link External Purchase Approval (Internal PO)
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="font-semibold text-[#10231d]">Voucher Type</label>
                    <Select
                      value={voucherType}
                      onValueChange={(v) => setVoucherType(v as typeof voucherType)}
                    >
                      <SelectTrigger className="h-9.5 rounded-xl text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="statutory_fee" className="text-xs">Statutory Fee</SelectItem>
                        <SelectItem value="contract_lease" className="text-xs">Contract / Lease</SelectItem>
                        <SelectItem value="advance_deposit" className="text-xs">Advance Deposit</SelectItem>
                        <SelectItem value="payment_voucher" className="text-xs">Payment Voucher</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {billType === "invoice" && supportType === "po_backed" && (
                  <div className="sm:col-span-2 min-w-0 p-3.5 rounded-xl bg-[#f0faf8] border border-[#c8ece4] space-y-2">
                    <label className="font-bold text-[#087f70] block">
                      Select Approved Purchase Order (Auto-fills Unbilled Accepted Delivery Lines)
                    </label>
                    <Select value={poNumber} onValueChange={handleSelectPo}>
                      <SelectTrigger className="w-full max-w-full h-9 rounded-xl text-xs bg-white overflow-hidden [&>span]:truncate">
                        <SelectValue placeholder="Choose PO with confirmed deliveries..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {DEMO_PURCHASE_ORDERS.map((po) => {
                          const ln = po.lines[0];
                          const remaining = Math.max(0, ln.acceptedGrnQty - ln.alreadyBilledQty);
                          return (
                            <SelectItem key={po.poNumber} value={po.poNumber} className="text-xs">
                              {po.poNumber} · {po.vendorName} — {remaining} unbilled accepted unit(s) ({ln.acceptedGrnQty} GRN / {ln.alreadyBilledQty} already billed)
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    {selectedPo && (
                      <p className="text-[11px] text-[#065f55]">
                        Partial delivery rule: Only <strong>confirmed-good, unbilled quantities</strong> are pre-filled so one PO can cleanly support multiple partial invoices.
                      </p>
                    )}
                  </div>
                )}

                {billType === "invoice" && supportType === "internal_purchase_approval" && (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                    <label className="font-bold text-blue-950 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-blue-700" />
                      Select Approved Internal Purchase Approval (SRPO)
                    </label>
                    <Select value={ipaId} onValueChange={handleSelectIpa}>
                      <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                        <SelectValue placeholder="Choose approved SRPO / IPA to prefill lines..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {ipas.map((ipa) => (
                          <SelectItem key={ipa.id} value={ipa.id} className="text-xs">
                            {ipa.srpoNumber} · {ipa.vendorName} — Remaining: {formatNgn(ipa.remainingAmount)} of {formatNgn(ipa.approvedAmount)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedIpa && (
                      <p className="text-[11px] text-blue-900">
                        Approved by {selectedIpa.approvedBy}. Never issued to vendor — bill total is checked against remaining balance ({formatNgn(selectedIpa.remainingAmount)}).
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">
                    {billType === "invoice" ? "Invoice Number (Optional)" : "Voucher Reference *"}
                  </label>
                  <input
                    value={billType === "invoice" ? invoiceNumber : voucherReference}
                    onChange={(e) =>
                      billType === "invoice"
                        ? setInvoiceNumber(e.target.value)
                        : setVoucherReference(e.target.value)
                    }
                    placeholder={billType === "invoice" ? "e.g. INV-2026-441" : "e.g. LAWMA-DEC-2026"}
                    className="w-full h-9.5 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">Department</label>
                  <Select value={department} onValueChange={setDepartment}>
                    <SelectTrigger className="h-9.5 rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="Administration" className="text-xs">Administration</SelectItem>
                      <SelectItem value="Engineering" className="text-xs">Engineering</SelectItem>
                      <SelectItem value="Operations" className="text-xs">Operations</SelectItem>
                      <SelectItem value="Finance" className="text-xs">Finance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">
                    Payment Terms{" "}
                    {vendorMode === "existing" && selectedVendor?.portalStatus === "portal_registered" && (
                      <span className="text-[10px] font-medium text-[#087f70]">
                        (Inherited from Villeto Vendor)
                      </span>
                    )}
                  </label>
                  {vendorMode === "existing" && selectedVendor?.portalStatus === "portal_registered" ? (
                    <div className="w-full h-9.5 px-3 rounded-xl border border-[#c8ece4] bg-[#f0faf8] text-xs font-semibold text-[#065f55] flex items-center justify-between">
                      <span>
                        {DEMO_PAYMENT_TERMS.find((t) => t.code === paymentTermCode)?.name || "Net 30 Days"}
                      </span>
                      <span className="text-[10px] font-medium text-[#087f70]">Synced</span>
                    </div>
                  ) : (
                    <Select
                      value={paymentTermCode}
                      onValueChange={(code) => {
                        setPaymentTermCode(code);
                        const term = DEMO_PAYMENT_TERMS.find((t) => t.code === code);
                        if (term) {
                          const d = new Date();
                          d.setDate(d.getDate() + term.days);
                          setDueDate(d.toISOString().slice(0, 10));
                        }
                      }}
                    >
                      <SelectTrigger className="h-9.5 rounded-xl text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {DEMO_PAYMENT_TERMS.map((t) => (
                          <SelectItem key={t.code} value={t.code} className="text-xs">
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#10231d]">
                    Due Date{" "}
                    <span className="text-[10px] font-normal text-[#68726d]">
                      (Auto-calculated from terms)
                    </span>
                  </label>
                  <DatePicker
                    date={dueDate ? new Date(`${dueDate}T00:00:00`) : undefined}
                    setDate={(d) => {
                      if (d) setDueDate(d.toISOString().slice(0, 10));
                    }}
                    placeholder="Select due date"
                    className="h-9.5 rounded-xl border-gray-200 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── STEP 2: LINE ITEMS ── */}
          {step === 2 && (
            <div className="space-y-4 py-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#10231d]">Request Items</h3>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold">
                    {lines.length}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowStageModal(true)}
                  className="rounded-xl border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold h-8 gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Item(s)
                </Button>
              </div>

              {lines.length === 0 ? (
                <div className="py-10 text-center rounded-xl border border-dashed border-gray-200 bg-gray-50/50 space-y-2">
                  <FileText className="w-7 h-7 text-gray-300 mx-auto" />
                  <p className="font-semibold text-gray-700">No line items added yet</p>
                  <p className="text-[11px] text-[#68726d]">
                    Use the staged line-item drawer to add items with GL account, VAT, and WHT codes.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowStageModal(true)}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-8 gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Item(s)
                  </Button>
                </div>
              ) : (
                <div className="border border-black/[0.08] rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-100 text-[10px] font-semibold uppercase text-gray-500">
                      <tr>
                        <th className="py-2.5 px-3">Description &amp; GL Account</th>
                        <th className="py-2.5 px-3">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">VAT / WHT</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                        <th className="py-2.5 px-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {lines.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#10231d]">{l.description}</p>
                            <p className="text-[10px] text-[#68726d]">{l.glAccount}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            {l.quantity} {l.unitOfMeasure}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatNgn(l.unitPrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[11px]">
                            <span className="text-emerald-700 block">+{l.vatRate}% VAT</span>
                            <span className="text-amber-700 block">-{l.whtRate}% WHT</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#10231d] font-mono">
                            {formatNgn(l.subtotal)}
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))}
                              className="text-red-500 hover:text-red-700 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Server-calculated Tax & Net Vendor Payable Breakdown */}
              <div className="p-4 rounded-xl bg-[#f7faf9] border border-black/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <p className="text-[10px] uppercase font-semibold text-[#68726d]">Subtotal</p>
                  <p className="text-sm font-bold text-[#10231d]">{formatNgn(totals.subtotal)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-[#68726d]">Input VAT (+)</p>
                  <p className="text-sm font-bold text-emerald-700">+{formatNgn(totals.vat)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-[#68726d]">WHT Retained (-)</p>
                  <p className="text-sm font-bold text-amber-700">-{formatNgn(totals.wht)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-[#087f70]">
                    Net Payable to Vendor
                  </p>
                  <p className="text-sm font-extrabold text-[#087f70]">{formatNgn(totals.netPayable)}</p>
                </div>
              </div>
            </div>
          )}

          {/* ── STEP 3: PAYMENT DETAILS ── */}
          {step === 3 && (
            <div className="space-y-4 py-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-[#10231d]">Payment Method</label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as "bank_transfer" | "company_card")}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="bank_transfer" className="text-xs">
                      Bank Transfer
                    </SelectItem>
                    <SelectItem
                      value="company_card"
                      disabled={!companyCardCapabilityEnabled}
                      className="text-xs"
                    >
                      Company Card {!companyCardCapabilityEnabled ? "(Unavailable — Disabled in Configuration)" : "(Select Eligible Card)"}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {paymentMethod === "bank_transfer" ? (
                vendorMode === "existing" && selectedVendor ? (
                  isSelectedVendorPending ? (
                    <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5 text-amber-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-amber-900 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-amber-600" />
                          Bill Cannot Be Processed — Awaiting Verified &amp; Approved Supplier
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isSelectedVendorLinkExpired
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-200/80 text-amber-950"
                          }`}
                        >
                          {isSelectedVendorLinkExpired
                            ? "Secure Link Expired"
                            : selectedVendor.externalOnboardingStatus === "pending_org_approval"
                            ? "Pending Finance Approval"
                            : "Pending Payment Details"}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        <strong>{selectedVendor.name}</strong> is not yet an active, verified
                        supplier. This bill can only be saved as a <strong>Draft</strong> — submission
                        and processing are completely blocked until Finance verifies and approves the
                        supplier in <em>My Vendors &rarr; External Suppliers</em>.
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-[#f0faf8] border border-[#c8ece4] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#087f70] flex items-center gap-1.5">
                          <Landmark className="w-4 h-4" /> Verified Vendor Payment Account (Prefilled)
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {selectedVendor.pendingBankChange ? "Bank Change Pending Hold" : "Verified"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                        <div>
                          <p className="text-[10px] text-[#68726d]">Beneficiary Name</p>
                          <p className="font-bold text-[#10231d]">{selectedVendor.name}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#68726d]">Settlement Bank</p>
                          <p className="font-bold text-[#10231d]">{selectedVendor.verifiedBankName}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#68726d]">Account Number (Masked)</p>
                          <p className="font-mono font-bold text-[#087f70]">
                            {maskAccountNumber(selectedVendor.verifiedAccountNumber)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="space-y-3 p-4 rounded-xl border border-amber-200 bg-amber-50/40">
                    <div className="flex items-start gap-2 text-[11px] text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <p>
                        Bank details entered for a new external vendor are stored as a{" "}
                        <strong>Pending Vendor Payment Account</strong> (encrypted, masked on read)
                        and require verification &amp; second-person approval before payout.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-semibold text-[#10231d]">Beneficiary Name</label>
                        <input
                          value={beneficiaryName || newVendorName}
                          onChange={(e) => setBeneficiaryName(e.target.value)}
                          placeholder="e.g. Lagos Creative Media Studio"
                          className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-white text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-semibold text-[#10231d]">Beneficiary Bank</label>
                        <Select value={beneficiaryBank} onValueChange={setBeneficiaryBank}>
                          <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="Access Bank PLC">Access Bank PLC</SelectItem>
                            <SelectItem value="Zenith Bank PLC">Zenith Bank PLC</SelectItem>
                            <SelectItem value="Guaranty Trust Bank">Guaranty Trust Bank</SelectItem>
                            <SelectItem value="Providus Bank">Providus Bank</SelectItem>
                            <SelectItem value="Stanbic IBTC Bank">Stanbic IBTC Bank</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <label className="font-semibold text-[#10231d]">Account Number *</label>
                        <input
                          value={accountNumber}
                          maxLength={10}
                          onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, ""))}
                          placeholder="10-digit NUBAN"
                          className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-semibold text-[#10231d]">Sort Code (Optional)</label>
                        <input
                          value={sortCode}
                          onChange={(e) => setSortCode(e.target.value)}
                          placeholder="e.g. 057-434244"
                          className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#10231d]">
                      Select Company AP Payment Card (Legal Entity Owned)
                    </span>
                    <span className="text-[11px] text-[#087f70] font-medium">
                      Managed in Configuration &rarr; Funding &amp; AP Cards
                    </span>
                  </div>

                  <div className="space-y-2 max-h-44 overflow-y-auto pr-0.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
                    {companyApCards
                      .filter((c) => c.isActive)
                      .map((card) => {
                        const active = selectedCardId === card.id;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => setSelectedCardId(card.id)}
                            className={`w-full p-3.5 rounded-xl border flex items-center justify-between text-left transition-all ${
                              active
                                ? "bg-[#f0faf8] border-[#087f70]"
                                : "bg-white border-gray-200 hover:border-gray-300"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CreditCard className="w-4 h-4 text-[#087f70] shrink-0" />
                              <div className="min-w-0">
                                <p className="font-bold text-[#10231d] truncate">
                                  {card.cardLabel} &bull; ••••{card.last4}
                                </p>
                                <p className="text-[11px] text-[#68726d] truncate">
                                  {card.legalEntityName} &middot; {card.network} &middot; Limit {formatNgn(card.monthlyLimit)}/mo &middot; {card.glLiabilityAccount}
                                </p>
                              </div>
                            </div>
                            {active && <CheckCircle2 className="w-4 h-4 text-[#087f70] shrink-0" />}
                          </button>
                        );
                      })}
                  </div>

                  <p className="text-[11px] text-[#68726d]">
                    <strong>ERP Standard:</strong> AP vendor bills are settled using <strong>organization-owned Company AP Cards</strong> (configured by Treasury under <em>Configuration &rarr; Funding &amp; AP Cards</em>), never individual employee T&amp;E cards.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between pt-4 border-t border-black/[0.06]">
            <Button
              type="button"
              variant="outline"
              onClick={() => (step === 1 ? onOpenChange(false) : setStep((step - 1) as 1 | 2))}
              className="rounded-xl text-xs h-9 px-4"
            >
              {step === 1 ? "Cancel" : "Back"}
            </Button>

            <div className="flex items-center gap-2">
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSave(false)}
                  className="rounded-xl border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold h-9 px-4"
                >
                  Save as Draft
                </Button>
              )}
              {step < 3 ? (
                <Button
                  type="button"
                  onClick={() => {
                    if (step === 2 && lines.length === 0) {
                      toast.error("Add at least one line item before continuing.");
                      return;
                    }
                    setStep((step + 1) as 2 | 3);
                  }}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-5"
                >
                  Continue
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={isSelectedVendorPending}
                  onClick={() => handleSave(true)}
                  className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-5 disabled:opacity-50"
                  title={
                    isSelectedVendorPending
                      ? "Bill cannot be processed until the supplier is verified and approved by Finance (Save as Draft only)"
                      : undefined
                  }
                >
                  {isSelectedVendorPending
                    ? "Bill Blocked (Save Draft Only)"
                    : "Submit for Approval"}
                </Button>
              )}
            </div>
          </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── 2-Pane Staged Line Items Modal (Product Designer Spec) ── */}
      <Dialog open={showStageModal} onOpenChange={setShowStageModal}>
        <DialogContent className="sm:max-w-3xl rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#10231d]">Add Line Items</DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Staged items are saved locally until you click Save All to Line Items.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 py-2 text-xs">
            {/* Left Pane: New Item Details */}
            <div className="space-y-3">
              <p className="font-bold text-[#10231d]">New Item Details</p>
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Item Description *</label>
                <input
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  placeholder="e.g. Dell XPS Laptop"
                  className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Quantity *</label>
                  <input
                    type="number"
                    min={1}
                    value={itemQty}
                    onChange={(e) => setItemQty(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Unit Price (₦) *</label>
                  <input
                    type="number"
                    min={1}
                    value={itemUnitPrice}
                    onChange={(e) => setItemUnitPrice(e.target.value)}
                    placeholder="400000"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Unit of Measure</label>
                  <input
                    value={itemUom}
                    onChange={(e) => setItemUom(e.target.value)}
                    placeholder="unit, kg, box"
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <label className="font-semibold text-gray-700">GL Ledger Account *</label>
                    {isSyncedFromAccounting && (
                      <span className="text-[10px] font-medium text-[#087f70]">
                        Synced from Accounting
                      </span>
                    )}
                  </div>
                  <Select value={itemGlId} onValueChange={setItemGlId}>
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {ledgerAccountOptions.map((gl) => (
                        <SelectItem key={gl.id} value={gl.id} className="text-xs">
                          {gl.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">VAT</label>
                  <Select value={itemVatCode} onValueChange={setItemVatCode}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {DEMO_TAX_CODES.map((t) => (
                        <SelectItem key={t.code} value={t.code} className="text-xs">
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Withholding Tax (WHT)</label>
                  <Select value={itemWhtCode} onValueChange={setItemWhtCode}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {DEMO_WHT_CODES.map((w) => (
                        <SelectItem key={w.code} value={w.code} className="text-xs">
                          {w.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleStageItem}
                className="w-full rounded-xl border-[#087f70]/50 text-[#087f70] hover:bg-[#f0faf8] text-xs font-semibold h-9 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add to Staged Items
              </Button>
            </div>

            {/* Right Pane: Staged Items List */}
            <div className="rounded-xl border border-black/[0.06] bg-gray-50/70 p-4 flex flex-col justify-between min-h-[260px]">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#10231d]">
                    Staged Items
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#e7f6f2] text-[#087f70] text-[10px] font-bold">
                    {stagedLines.length}
                  </span>
                </div>

                {stagedLines.length === 0 ? (
                  <div className="py-12 text-center text-[#68726d] space-y-1">
                    <Building2 className="w-6 h-6 text-gray-300 mx-auto" />
                    <p className="font-semibold text-gray-700">No items staged yet</p>
                    <p className="text-[11px]">Fill out the form to add items to your staging list.</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300/80 [&::-webkit-scrollbar-track]:bg-transparent">
                    {stagedLines.map((s) => (
                      <div
                        key={s.id}
                        className="p-2.5 rounded-lg bg-white border border-gray-200 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#10231d] truncate">{s.description}</p>
                          <p className="text-[10px] text-[#68726d]">
                            {s.quantity} × {formatNgn(s.unitPrice)} · {s.glAccount}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-[#087f70]">{formatNgn(s.subtotal)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setStagedLines((prev) => prev.filter((x) => x.id !== s.id))
                            }
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-black/[0.06]">
            <span className="text-xs text-[#68726d]">
              {stagedLines.length === 0
                ? "No items staged yet"
                : `${stagedLines.length} item(s) ready to save`}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowStageModal(false)}
                className="rounded-xl text-xs h-9"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={stagedLines.length === 0}
                onClick={handleCommitStagedItems}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9"
              >
                Save All to Line Items
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Add External Supplier Modal launched directly from Create a Bill */}
      <DemoAddExternalSupplierModal
        open={showAddExternalModal}
        onOpenChange={setShowAddExternalModal}
        initialSupplierName={vendorQuery.trim()}
        entryContext="create_bill"
        onSupplierActivated={(activatedId, activatedName) => {
          setVendorMode("existing");
          setVendorId(activatedId);
          setVendorQuery(activatedName);
          setSupportType("non_po");
          setPoNumber("");
          setIpaId("");
        }}
        onSecureLinkCreated={(pendingId) => {
          const created = useBillPayDemoStore
            .getState()
            .vendors.find((v) => v.id === pendingId);
          if (created) {
            setVendorMode("existing");
            setVendorId(created.id);
            setVendorQuery(created.name);
            setSupportType("non_po");
            setPoNumber("");
            setIpaId("");
          }
        }}
      />
    </>
  );
}
