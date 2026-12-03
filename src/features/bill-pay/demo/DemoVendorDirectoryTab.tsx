"use client";

import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Building2,
  Search,
  Plus,
  ShieldCheck,
  ShieldAlert,
  CreditCard,
  Receipt,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  ArrowUpRight,
  ExternalLink,
  Ban,
  RotateCw,
  Mail,
  Phone,
  Landmark,
  FileCheck,
  ChevronLeft,
  ChevronRight,
  Check,
  Send,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useBillPayDemoStore } from "./useBillPayDemoStore";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";
import { DemoBankVerificationModal } from "./DemoBankVerificationModal";
import { DemoAddExternalSupplierModal } from "./DemoAddExternalSupplierModal";
import { DemoExternalSupplierReviewModal } from "./DemoExternalSupplierReviewModal";
import { DemoUpdateExternalBankModal } from "./DemoUpdateExternalBankModal";
import { maskAccountNumber, type DemoVendor, type DemoVendorCredit } from "./demo-data";

function getDisplayTin(vendor: DemoVendor): string {
  if (vendor.taxId && vendor.taxId !== "TIN-99418290") {
    return vendor.taxId;
  }
  switch (vendor.id) {
    case "vnd_ekedc":
      return "10492811-0001";
    case "vnd_mainone":
      return "08923419-0001";
    case "vnd_dell":
      return "22094188-0001";
    case "vnd_vi_landlord":
      return "19482014-0001";
    case "vnd_lawma":
      return "01928471-0001";
    default:
      return "10492811-0001";
  }
}

export function DemoVendorDirectoryTab() {
  const searchParams = useSearchParams();
  const {
    activeLegalEntityId,
    vendors = [],
    bills = [],
    schedules = [],
    subscriptionCards = [],
    vendorCredits = [],
    createVendorCredit,
    updateVendorStatus,
    resendExternalSupplierLink,
    cancelExternalSupplierOnboarding,
  } = useBillPayDemoStore();

  const [supplierTab, setSupplierTab] = useState<"registered" | "external">("registered");
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 6;

  // Modals state
  const [verifyingVendor, setVerifyingVendor] = useState<DemoVendor | null>(null);
  const [reviewingExternalVendor, setReviewingExternalVendor] = useState<DemoVendor | null>(null);
  const [updatingBankVendor, setUpdatingBankVendor] = useState<DemoVendor | null>(null);
  const [revealDetailAccount, setRevealDetailAccount] = useState(false);
  const [showAddExternalModal, setShowAddExternalModal] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditNumber, setCreditNumber] = useState(`CRN-${Date.now().toString().slice(-5)}`);
  const [creditReason, setCreditReason] = useState("");

  // Sync URL query params (?tab=external&review=vnd_id)
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "external") {
      setSupplierTab("external");
    } else if (tabParam === "registered" || tabParam === "network") {
      setSupplierTab("registered");
    }
    const reviewId = searchParams.get("review");
    if (reviewId) {
      const target = vendors.find((v) => v.id === reviewId);
      if (target && target.externalOnboardingStatus === "pending_org_approval") {
        setSupplierTab("external");
        setReviewingExternalVendor(target);
      }
    }
  }, [searchParams, vendors]);

  const selectedVendor = useMemo(() => {
    return vendors.find((v) => v.id === selectedVendorId) || null;
  }, [vendors, selectedVendorId]);

  // Reset pagination & sub-status filter when tab changes
  useEffect(() => {
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
    setCurrentPage(1);
  }, [supplierTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, categoryFilter]);

  // Wire header back button for full-page takeover
  useEffect(() => {
    if (selectedVendor) {
      useHeaderBackStore.getState().setBackHandler(() => {
        setSelectedVendorId(null);
      }, selectedVendor.name);
      return () => {
        useHeaderBackStore.getState().clearBackHandler();
      };
    } else {
      useHeaderBackStore.getState().clearBackHandler();
    }
  }, [selectedVendor]);

  // Vendor statistics — scoped cleanly to Registered Vendors vs External Suppliers
  const registeredVendors = useMemo(
    () => vendors.filter((v) => v.portalStatus === "portal_registered"),
    [vendors],
  );
  const externalSuppliers = useMemo(
    () => vendors.filter((v) => v.portalStatus === "directory_only"),
    [vendors],
  );
  const pendingApprovalExternal = useMemo(
    () => externalSuppliers.filter((v) => v.externalOnboardingStatus === "pending_org_approval"),
    [externalSuppliers],
  );
  const pendingDetailsOnlyExternal = useMemo(
    () =>
      externalSuppliers.filter((v) => v.externalOnboardingStatus === "pending_payment_details"),
    [externalSuppliers],
  );
  const correctionRequestedExternal = useMemo(
    () =>
      externalSuppliers.filter((v) => v.externalOnboardingStatus === "correction_requested"),
    [externalSuppliers],
  );
  const pendingDetailsExternal = useMemo(
    () => [...pendingDetailsOnlyExternal, ...correctionRequestedExternal],
    [pendingDetailsOnlyExternal, correctionRequestedExternal],
  );
  const activeExternalCount = useMemo(
    () =>
      externalSuppliers.filter(
        (v) =>
          v.status !== "inactive" &&
          (!v.externalOnboardingStatus || v.externalOnboardingStatus === "active"),
      ).length,
    [externalSuppliers],
  );
  const externalActionCount = pendingApprovalExternal.length + pendingDetailsExternal.length;

  const registeredPausedCount = registeredVendors.filter((v) => v.pendingBankChange !== null).length;
  const registeredActiveCount = registeredVendors.filter(
    (v) => (v.status === "approved" || v.status === "active") && v.pendingBankChange === null,
  ).length;
  const totalCreditBalance = vendorCredits.reduce((sum, c) => sum + c.remainingBalance, 0);

  // Filtered vendors list
  const filteredVendors = useMemo(() => {
    const baseList = supplierTab === "registered" ? registeredVendors : externalSuppliers;
    return baseList.filter((v) => {
      const q = searchQuery.toLowerCase().trim();
      const tin = getDisplayTin(v).toLowerCase();
      const matchesSearch =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        tin.includes(q) ||
        (v.contactEmail && v.contactEmail.toLowerCase().includes(q)) ||
        (v.verifiedAccountNumber && v.verifiedAccountNumber.includes(q));

      const isExtActive =
        v.status !== "inactive" &&
        (!v.externalOnboardingStatus || v.externalOnboardingStatus === "active");

      const matchesStatus =
        statusFilter === "ALL" ||
        (supplierTab === "registered" &&
          ((statusFilter === "PAUSED" && v.pendingBankChange !== null) ||
            (statusFilter === "ACTIVE" &&
              (v.status === "approved" || v.status === "active") &&
              !v.pendingBankChange) ||
            (statusFilter === "INACTIVE" && v.status === "inactive"))) ||
        (supplierTab === "external" &&
          ((statusFilter === "ACTIVE" && isExtActive) ||
            (statusFilter === "PENDING_PAYMENT_DETAILS" &&
              v.externalOnboardingStatus === "pending_payment_details") ||
            (statusFilter === "PENDING_ORG_APPROVAL" &&
              v.externalOnboardingStatus === "pending_org_approval") ||
            (statusFilter === "CORRECTION_REQUESTED" &&
              v.externalOnboardingStatus === "correction_requested") ||
            (statusFilter === "INACTIVE" && v.status === "inactive")));

      const matchesCat = categoryFilter === "ALL" || v.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesCat;
    });
  }, [
    registeredVendors,
    externalSuppliers,
    supplierTab,
    searchQuery,
    statusFilter,
    categoryFilter,
  ]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredVendors.length / PAGE_SIZE));
  const paginatedVendors = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredVendors.slice(start, start + PAGE_SIZE);
  }, [filteredVendors, currentPage]);
  const startRecord = filteredVendors.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endRecord = Math.min(currentPage * PAGE_SIZE, filteredVendors.length);

  function handleCopySecureLink(token: string) {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/supplier-onboarding/${token}`
        : `/supplier-onboarding/${token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast.success("Secure supplier onboarding link copied to clipboard.");
  }

  // Data related to the selected vendor
  const vendorBills = useMemo(() => {
    if (!selectedVendor) return [];
    return bills.filter((b) => b.vendorId === selectedVendor.id);
  }, [bills, selectedVendor]);

  const vendorSchedules = useMemo(() => {
    if (!selectedVendor) return [];
    return schedules.filter((s) => s.vendorId === selectedVendor.id);
  }, [schedules, selectedVendor]);

  const vendorCardSubs = useMemo(() => {
    if (!selectedVendor) return [];
    return subscriptionCards.filter((c) => c.vendorName.toLowerCase() === selectedVendor.name.toLowerCase());
  }, [subscriptionCards, selectedVendor]);

  const vendorCreditNotes = useMemo(() => {
    if (!selectedVendor) return [];
    return vendorCredits.filter((c) => c.vendorId === selectedVendor.id);
  }, [vendorCredits, selectedVendor]);

  const totalSpendYtd = useMemo(() => {
    return vendorBills
      .filter((b) => b.paymentStatus === "PAID")
      .reduce((sum, b) => sum + b.originalAmount, 0);
  }, [vendorBills]);

  function handleCreateCreditNote() {
    if (!selectedVendor) return;
    const amountNum = parseFloat(creditAmount);
    if (!amountNum || amountNum <= 0) {
      toast.error("Please enter a valid credit note amount.");
      return;
    }
    if (!creditReason.trim()) {
      toast.error("Please enter a reason for this credit note.");
      return;
    }

    createVendorCredit({
      vendorId: selectedVendor.id,
      creditNoteNumber: creditNumber,
      amount: amountNum,
      reason: creditReason.trim(),
    });

    toast.success(`Credit Note ${creditNumber} of ₦${amountNum.toLocaleString()} issued for ${selectedVendor.name}.`);
    setShowCreditModal(false);
    setCreditAmount("");
    setCreditReason("");
    setCreditNumber(`CRN-${Date.now().toString().slice(-5)}`);
  }

  function handleToggleVendorActive() {
    if (!selectedVendor) return;
    const nextStatus = selectedVendor.status === "inactive" ? "approved" : "inactive";
    updateVendorStatus(selectedVendor.id, nextStatus);
    toast.success(
      `Vendor ${selectedVendor.name} is now ${nextStatus === "inactive" ? "Inactive (bills blocked)" : "Active"}.`
    );
  }

  // ─────────────────────────────────────────────────────────
  // FULL-PAGE DETAIL TAKEOVER (WHEN VENDOR IS SELECTED)
  // ─────────────────────────────────────────────────────────
  if (selectedVendor) {
    const isPaused = selectedVendor.pendingBankChange !== null;
    const isInactive = selectedVendor.status === "inactive";

    return (
      <div className="w-full space-y-6">
        {/* Detail Header Banner */}
        <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#087f70]/15 to-[#087f70]/5 border border-[#c8ece4] flex items-center justify-center text-[#087f70] font-bold text-xl">
                {selectedVendor.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl font-bold text-[#10231d]">{selectedVendor.name}</h1>
                  {selectedVendor.externalOnboardingStatus === "pending_org_approval" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
                      <Clock className="w-3.5 h-3.5" /> Pending Organization Approval
                    </span>
                  ) : selectedVendor.externalOnboardingStatus === "pending_payment_details" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                      <Send className="w-3.5 h-3.5" /> Pending Payment Details
                    </span>
                  ) : selectedVendor.externalOnboardingStatus === "correction_requested" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                      <AlertTriangle className="w-3.5 h-3.5" /> Correction Requested
                    </span>
                  ) : isPaused ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
                      <ShieldAlert className="w-3.5 h-3.5" /> Payouts Paused (Bank Change)
                    </span>
                  ) : isInactive ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                      <Ban className="w-3.5 h-3.5" /> Inactive
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified &amp; Active
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                    {selectedVendor.category}
                  </span>
                </div>
                <p className="text-xs text-[#68726d] mt-1 flex items-center gap-3 flex-wrap">
                  <span>TIN: <strong>{selectedVendor.taxId || "TIN-99418290-001"}</strong></span>
                  <span>&bull;</span>
                  <span>Compliance Grade: <strong className="text-emerald-700 font-bold">{selectedVendor.complianceRating || "A"}</strong></span>
                  <span>&bull;</span>
                  <span>Portal Access: <strong>{selectedVendor.portalStatus === "portal_registered" ? "Active Supplier Portal" : "Offline / Email"}</strong></span>
                </p>
              </div>
            </div>

            {/* Header Actions */}
            {(() => {
              const isPendingInitialOnboarding =
                selectedVendor.portalStatus === "directory_only" &&
                !selectedVendor.verifiedAccountNumber &&
                (selectedVendor.externalOnboardingStatus === "pending_payment_details" ||
                  selectedVendor.externalOnboardingStatus === "pending_org_approval" ||
                  selectedVendor.externalOnboardingStatus === "correction_requested");
              const isActiveExternal =
                selectedVendor.portalStatus === "directory_only" &&
                !isInactive &&
                !isPendingInitialOnboarding &&
                (!selectedVendor.externalOnboardingStatus ||
                  selectedVendor.externalOnboardingStatus === "active");

              return (
                <div className="flex flex-wrap items-center gap-2">
                  {selectedVendor.externalOnboardingStatus === "pending_org_approval" && (
                    <Button
                      type="button"
                      onClick={() => setReviewingExternalVendor(selectedVendor)}
                      className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold h-9 px-3.5 gap-1.5 shadow-sm"
                    >
                      <ShieldCheck className="w-4 h-4" /> Review &amp; Approve Payment Details
                    </Button>
                  )}
                  {(selectedVendor.externalOnboardingStatus === "pending_payment_details" ||
                    selectedVendor.externalOnboardingStatus === "correction_requested") &&
                    selectedVendor.secureLinkToken && (
                      <>
                        <a
                          href={`/supplier-onboarding/${selectedVendor.secureLinkToken}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9 px-3.5 shadow-sm"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Open Supplier Link
                        </a>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleCopySecureLink(selectedVendor.secureLinkToken!)}
                          className="rounded-xl text-xs font-semibold h-9 px-3 gap-1.5 border-black/[0.08]"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy Link
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            const res = resendExternalSupplierLink(selectedVendor.id);
                            if (res.ok) toast.info(res.message);
                          }}
                          className="rounded-xl text-xs font-semibold h-9 px-3 gap-1.5 border-black/[0.08]"
                        >
                          <Send className="w-3.5 h-3.5 text-[#087f70]" /> Resend Link
                        </Button>
                      </>
                    )}
                  {isActiveExternal && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setUpdatingBankVendor(selectedVendor)}
                      className="rounded-xl text-xs font-semibold h-9 px-3.5 gap-1.5 border-[#087f70]/40 text-[#087f70] hover:bg-[#f0faf8]"
                    >
                      <Landmark className="w-3.5 h-3.5" /> Update Payment Details
                    </Button>
                  )}
                  {isPaused && (
                    <Button
                      type="button"
                      onClick={() => setVerifyingVendor(selectedVendor)}
                      className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold h-9 px-3.5 gap-1.5 shadow-sm"
                    >
                      <ShieldCheck className="w-4 h-4" /> Verify &amp; Unfreeze Bank
                    </Button>
                  )}
                  {!isPendingInitialOnboarding && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowCreditModal(true)}
                      className="rounded-xl text-xs font-semibold h-9 px-3.5 gap-1.5 border-black/[0.08]"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#087f70]" /> Issue Credit Note
                    </Button>
                  )}
                  {isPendingInitialOnboarding ? (
                    selectedVendor.externalOnboardingStatus !== "pending_org_approval" ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          const res = cancelExternalSupplierOnboarding(selectedVendor.id);
                          if (res.ok) {
                            toast.warning(res.message);
                            setSelectedVendorId(null);
                          }
                        }}
                        className="rounded-xl text-xs font-semibold h-9 px-3.5 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        <Ban className="w-3.5 h-3.5" /> Revoke Link &amp; Cancel
                      </Button>
                    ) : null
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleToggleVendorActive}
                      className={`rounded-xl text-xs font-semibold h-9 px-3.5 gap-1.5 border-black/[0.08] ${
                        isInactive ? "text-emerald-700 hover:bg-emerald-50" : "text-rose-700 hover:bg-rose-50"
                      }`}
                    >
                      {isInactive ? (
                        <>
                          <RotateCw className="w-3.5 h-3.5" /> Reactivate{" "}
                          {selectedVendor.portalStatus === "directory_only" ? "Supplier" : "Vendor"}
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5" /> Deactivate{" "}
                          {selectedVendor.portalStatus === "directory_only" ? "Supplier" : "Vendor"}
                        </>
                      )}
                    </Button>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Bank Change Alert Banner (if pending) */}
        {isPaused && (
          <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-800 shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-900">
                  Bank Account Change Detected — Payout Freeze Enforced
                </p>
                <p className="text-amber-800 leading-relaxed">
                  The supplier requested an account change from{" "}
                  <strong>{selectedVendor.verifiedBankName} ({selectedVendor.verifiedAccountNumber})</strong>{" "}
                  to <strong>{selectedVendor.pendingBankChange?.newBankName} ({selectedVendor.pendingBankChange?.newAccountNumber})</strong>.
                  All automated and manual payouts to this vendor are blocked until dual-control callback sign-off is completed.
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => setVerifyingVendor(selectedVendor)}
              className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold h-8.5 px-3 shrink-0"
            >
              Dual-Control Review
            </Button>
          </div>
        )}

        {/* Vendor Overview Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">Total Settled (YTD)</p>
            <p className="text-xl font-bold text-[#10231d]">₦{totalSpendYtd.toLocaleString()}</p>
            <p className="text-[11px] text-[#68726d]">{vendorBills.filter((b) => b.paymentStatus === "PAID").length} settled bills</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">Open AP Obligations</p>
            <p className="text-xl font-bold text-[#087f70]">
              ₦{vendorBills.filter((b) => b.paymentStatus !== "PAID").reduce((sum, b) => sum + b.outstandingAmount, 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-[#68726d]">
              {vendorBills.filter((b) => b.paymentStatus !== "PAID").length} outstanding bill(s)
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">Available Credit Notes</p>
            <p className="text-xl font-bold text-purple-700">
              ₦{vendorCreditNotes.reduce((sum, c) => sum + c.remainingBalance, 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-[#68726d]">{vendorCreditNotes.length} credit note(s)</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">Active Commitments</p>
            <p className="text-xl font-bold text-gray-900">{vendorSchedules.length + vendorCardSubs.length}</p>
            <p className="text-[11px] text-[#68726d]">
              {vendorSchedules.length} recurring schedules &middot; {vendorCardSubs.length} virtual cards
            </p>
          </div>
        </div>

        {/* Financial & Bank Details Card */}
        {(() => {
          const hasVerifiedBank = Boolean(
            selectedVendor.verifiedBankName && selectedVendor.verifiedAccountNumber,
          );
          const hasSubmittedBank = Boolean(selectedVendor.submittedBankDetails);
          const resolvedBeneficiaryName = (() => {
            if (selectedVendor.verifiedAccountName) return selectedVendor.verifiedAccountName;
            const upper = selectedVendor.name.toUpperCase().trim();
            return upper.endsWith("LTD") || upper.endsWith("LIMITED") || upper.endsWith("PLC")
              ? upper
              : `${upper} LTD`;
          })();

          return (
            <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-[#087f70]" />
                  <h3 className="font-bold text-sm text-[#10231d]">
                    Settlement Banking &amp; Identity Controls
                  </h3>
                </div>
                {hasVerifiedBank ? (
                  <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> CBN / NIBSS Validated
                  </span>
                ) : hasSubmittedBank ? (
                  <span className="text-[11px] text-amber-800 font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" /> Verified · Pending Org Approval
                  </span>
                ) : (
                  <span className="text-[11px] text-indigo-700 font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-600" /> Awaiting Supplier Bank Details
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1">
                  <p className="text-[11px] text-[#68726d]">
                    {hasVerifiedBank
                      ? "Verified Settlement Bank"
                      : hasSubmittedBank
                      ? "Submitted Settlement Bank (Pending Approval)"
                      : "Settlement Bank"}
                  </p>
                  {hasVerifiedBank ? (
                    <>
                      <p className="font-bold text-[#10231d] text-sm">
                        {selectedVendor.verifiedBankName}
                      </p>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-gray-700 font-semibold">
                          {revealDetailAccount
                            ? selectedVendor.verifiedAccountNumber
                            : maskAccountNumber(selectedVendor.verifiedAccountNumber)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRevealDetailAccount((v) => !v)}
                          className="text-[10px] text-[#087f70] hover:underline inline-flex items-center gap-1"
                        >
                          {revealDetailAccount ? (
                            <>
                              <EyeOff className="w-3 h-3" /> Mask
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" /> Reveal
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  ) : hasSubmittedBank && selectedVendor.submittedBankDetails ? (
                    <>
                      <p className="font-bold text-amber-900 text-sm">
                        {selectedVendor.submittedBankDetails.bankName}
                      </p>
                      <p className="font-mono text-amber-800">
                        {maskAccountNumber(selectedVendor.submittedBankDetails.accountNumber)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-gray-400 italic text-sm">
                        Not submitted yet
                      </p>
                      <p className="text-[11px] text-indigo-700">
                        Secure link emailed to supplier
                      </p>
                    </>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1">
                  <p className="text-[11px] text-[#68726d]">Beneficiary Account Name</p>
                  {hasVerifiedBank ? (
                    <>
                      <p className="font-bold text-[#10231d] text-sm">{resolvedBeneficiaryName}</p>
                      <p className="text-emerald-700 text-[10px] font-semibold">
                        NIBSS Name Match Verified
                      </p>
                    </>
                  ) : hasSubmittedBank && selectedVendor.submittedBankDetails ? (
                    <>
                      <p className="font-bold text-amber-950 text-sm">
                        {selectedVendor.submittedBankDetails.resolvedAccountName}
                      </p>
                      <p className="text-amber-700 text-[10px] font-semibold">
                        {selectedVendor.submittedBankDetails.nameMatchScore}% Match · Awaiting Org Approval
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-gray-400 italic text-sm">
                        Pending verification
                      </p>
                      <p className="text-[11px] text-[#68726d]">
                        Will be resolved via NIBSS Name Enquiry
                      </p>
                    </>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-gray-50 border border-black/[0.06] space-y-1">
                  <p className="text-[11px] text-[#68726d]">Primary Contact &amp; Invoicing</p>
                  <p className="font-bold text-[#10231d]">
                    {selectedVendor.contactEmail ||
                      `billing@${selectedVendor.name.toLowerCase().replace(/[^a-z]/g, "")}.com`}
                  </p>
                  <p className="text-gray-500 text-[11px]">+234 (0) 1 234 5678</p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Associated Bills Section */}
        <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#087f70]" />
              <h3 className="font-bold text-sm text-[#10231d]">
                Accounts Payable Bills ({vendorBills.length})
              </h3>
            </div>
          </div>

          {vendorBills.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#68726d]">
              No bills recorded for this vendor yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] font-semibold text-[#68726d] border-b border-black/[0.06]">
                  <tr>
                    <th className="py-2.5 px-3">Bill #</th>
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Remaining</th>
                    <th className="py-2.5 px-3">Approval</th>
                    <th className="py-2.5 px-3 text-right">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04]">
                  {vendorBills.map((b) => (
                    <tr key={b.id} className="hover:bg-gray-50/60">
                      <td className="py-2.5 px-3 font-semibold text-[#10231d]">{b.billNumber}</td>
                      <td className="py-2.5 px-3 font-mono text-gray-600">{b.invoiceNumber}</td>
                      <td className="py-2.5 px-3 text-[#68726d]">{b.dueDate}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#10231d]">₦{b.originalAmount.toLocaleString()}</td>
                      <td className="py-2.5 px-3 font-bold text-[#087f70]">₦{b.outstandingAmount.toLocaleString()}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-800">
                          {b.approvalStatus.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                          {b.paymentStatus.replace(/_/g, " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Vendor Credit Notes Section */}
        <div className="bg-white rounded-2xl border border-black/[0.06] p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-purple-600" />
              <h3 className="font-bold text-sm text-[#10231d]">
                Vendor Credit Notes &amp; Adjustments ({vendorCreditNotes.length})
              </h3>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCreditModal(true)}
              className="rounded-xl text-xs font-semibold h-7.5 px-3 gap-1 border-black/[0.08]"
            >
              <Plus className="w-3 h-3 text-[#087f70]" /> New Credit Note
            </Button>
          </div>

          {vendorCreditNotes.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#68726d]">
              No credit notes on record for this vendor.
            </div>
          ) : (
            <div className="space-y-2">
              {vendorCreditNotes.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl border border-black/[0.06] bg-gray-50 flex items-center justify-between text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#10231d]">{c.creditNoteNumber}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                        {c.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#68726d]">{c.reason} &middot; Issued {c.issuedDate}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-purple-800 text-sm">₦{c.remainingBalance.toLocaleString()} available</p>
                    <p className="text-[10px] text-[#68726d]">Original: ₦{c.originalAmount.toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Verification Modal */}
        {verifyingVendor && (
          <DemoBankVerificationModal
            open={Boolean(verifyingVendor)}
            onOpenChange={(open) => {
              if (!open) setVerifyingVendor(null);
            }}
            vendorId={verifyingVendor.id}
            vendorName={verifyingVendor.name}
            onApproved={() => {
              setVerifyingVendor(null);
            }}
          />
        )}

        {/* Credit Note Creation Modal */}
        <Dialog open={showCreditModal} onOpenChange={setShowCreditModal}>
          <DialogContent className="sm:max-w-md rounded-2xl p-6">
            <DialogHeader className="space-y-1">
              <DialogTitle className="text-base font-bold text-[#10231d]">
                Issue Vendor Credit Note
              </DialogTitle>
              <DialogDescription className="text-xs text-[#68726d]">
                Record a credit memo issued by {selectedVendor.name} to offset future or current bills.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 py-2 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#68726d]">Credit Note Number</label>
                <Input
                  type="text"
                  value={creditNumber}
                  onChange={(e) => setCreditNumber(e.target.value)}
                  className="rounded-xl h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#68726d]">Credit Amount (NGN)</label>
                <Input
                  type="number"
                  placeholder="e.g. 50000"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  className="rounded-xl h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#68726d]">Reason / Memo</label>
                <Input
                  type="text"
                  placeholder="e.g. Service SLA rebate / damaged goods credit"
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  className="rounded-xl h-9 text-xs"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    "External Vendor Overbilling",
                    "Post-Acceptance Defect / Return",
                    "Volume Rebate / SLA Credit",
                    "Price / VAT Adjustment on Posted Bill",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCreditReason(preset)}
                      className="px-2 py-0.5 rounded-md bg-[#f0faf8] border border-[#c8ece4] text-[10px] font-semibold text-[#065f55] hover:bg-[#e1f5f0]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreditModal(false)}
                className="rounded-xl text-xs h-9"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateCreditNote}
                className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9"
              >
                Create Credit Note
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <DemoExternalSupplierReviewModal
          open={Boolean(reviewingExternalVendor)}
          onOpenChange={(open) => {
            if (!open) setReviewingExternalVendor(null);
          }}
          vendor={reviewingExternalVendor}
        />

        <DemoUpdateExternalBankModal
          open={Boolean(updatingBankVendor)}
          onOpenChange={(open) => {
            if (!open) setUpdatingBankVendor(null);
          }}
          vendor={updatingBankVendor}
        />
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────
  // DIRECTORY LIST VIEW (WHEN NO VENDOR IS SELECTED)
  // ─────────────────────────────────────────────────────────
  return (
    <div className="w-full space-y-5">
      {/* KPI Cards — Scoped to Registered Vendors vs External Suppliers */}
      {supplierTab === "registered" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Registered Vendors
            </p>
            <p className="text-2xl font-bold text-[#10231d]">{registeredVendors.length}</p>
            <p className="text-[11px] text-[#68726d]">Connected on Villeto Network</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Verified &amp; Active
            </p>
            <p className="text-2xl font-bold text-[#087f70]">{registeredActiveCount}</p>
            <p className="text-[11px] text-emerald-700 font-medium">Ready for automated payout</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Bank Change Paused
            </p>
            <p className="text-2xl font-bold text-amber-600">{registeredPausedCount}</p>
            <p className="text-[11px] text-amber-700 font-medium">Dual-control callback pending</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Available Vendor Credits
            </p>
            <p className="text-2xl font-bold text-purple-700">₦{totalCreditBalance.toLocaleString()}</p>
            <p className="text-[11px] text-purple-700 font-medium">
              {vendorCredits.length} {vendorCredits.length === 1 ? "credit note" : "credit notes"} ready to offset
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Total External Suppliers
            </p>
            <p className="text-2xl font-bold text-[#10231d]">{externalSuppliers.length}</p>
            <p className="text-[11px] text-[#68726d]">Off-platform bill pay suppliers</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Active &amp; Verified
            </p>
            <p className="text-2xl font-bold text-[#087f70]">{activeExternalCount}</p>
            <p className="text-[11px] text-emerald-700 font-medium">Available for bill selection</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Pending Payment Details
            </p>
            <p className="text-2xl font-bold text-indigo-700">
              {pendingDetailsOnlyExternal.length + correctionRequestedExternal.length}
            </p>
            <p className="text-[11px] text-indigo-700 font-medium">
              Awaiting supplier secure link submission
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-2xs space-y-1">
            <p className="text-[11px] font-semibold text-[#68726d] uppercase tracking-wider">
              Pending Org Approval
            </p>
            <p className="text-2xl font-bold text-amber-600">{pendingApprovalExternal.length}</p>
            <p className="text-[11px] text-amber-700 font-medium">
              NIBSS verified · awaiting sign-off
            </p>
          </div>
        </div>
      )}

      {/* 2-Tab Segmented Switcher (Registered Vendors | External Suppliers) + Context-Aware CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-2xl bg-[#eef1f0] border border-black/[0.05]">
          <button
            type="button"
            onClick={() => setSupplierTab("registered")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              supplierTab === "registered"
                ? "bg-white text-[#10231d] shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            <span>Registered Vendors</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                supplierTab === "registered"
                  ? "bg-[#f0faf8] text-[#087f70]"
                  : "bg-black/[0.06] text-[#68726d]"
              }`}
            >
              {registeredVendors.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSupplierTab("external")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              supplierTab === "external"
                ? "bg-white text-[#10231d] shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            <span>External Suppliers</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                supplierTab === "external"
                  ? "bg-[#f0faf8] text-[#087f70]"
                  : "bg-black/[0.06] text-[#68726d]"
              }`}
            >
              {externalSuppliers.length}
            </span>
            {externalActionCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                {externalActionCount} pending
              </span>
            )}
          </button>
        </div>

        {activeLegalEntityId !== "all" && (
          <Button
            type="button"
            onClick={() => {
              setSupplierTab("external");
              setShowAddExternalModal(true);
            }}
            className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-9.5 px-4 gap-1.5 shadow-sm shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {supplierTab === "external" ? "Add External Supplier" : "Add External Supplier"}
          </Button>
        )}
      </div>

      {/* External Supplier Onboarding Action Queue (Shown on External Suppliers tab) */}
      {supplierTab === "external" &&
        (pendingApprovalExternal.length > 0 || pendingDetailsExternal.length > 0) && (
          <div className="bg-white rounded-2xl border border-black/[0.06] p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#087f70]" />
                <h3 className="text-xs font-bold text-[#10231d]">
                  External Supplier Onboarding &amp; Account Validation Queue
                </h3>
              </div>
              <span className="text-[11px] text-[#68726d]">
                Suppliers become available for bill selection once verified &amp; approved
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {pendingApprovalExternal.map((ext) => (
                <div
                  key={ext.id}
                  className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-[#10231d] truncate">{ext.name}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/80 text-amber-950">
                        Pending Organization Approval
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-900">
                      NIBSS Verified: <strong>{ext.submittedBankDetails?.bankName}</strong>{" "}
                      <span className="font-mono">
                        {maskAccountNumber(ext.submittedBankDetails?.accountNumber)}
                      </span>{" "}
                      ({ext.submittedBankDetails?.nameMatchScore}% match)
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setReviewingExternalVendor(ext)}
                    className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold h-8 px-3 gap-1.5 shrink-0"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Review &amp; Approve
                  </Button>
                </div>
              ))}

              {pendingDetailsExternal.map((ext) => {
                const isExpired = Boolean(
                  ext.secureLinkExpiresAtMs && ext.secureLinkExpiresAtMs <= Date.now(),
                );
                return (
                  <div
                    key={ext.id}
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                      isExpired || ext.externalOnboardingStatus === "correction_requested"
                        ? "bg-rose-50/60 border-rose-200"
                        : "bg-indigo-50/50 border-indigo-200"
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-[#10231d] truncate">{ext.name}</p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isExpired || ext.externalOnboardingStatus === "correction_requested"
                              ? "bg-rose-200/80 text-rose-900"
                              : "bg-indigo-100 text-indigo-900"
                          }`}
                        >
                          {isExpired
                            ? "Link Expired"
                            : ext.externalOnboardingStatus === "correction_requested"
                            ? "Correction Requested"
                            : "Pending Payment Details"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#68726d] truncate">
                        {isExpired ? "Expired link sent to " : "Secure link emailed to "}
                        <strong>{ext.contactEmail}</strong> ({ext.secureLinkSentAt})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isExpired ? (
                        <>
                          {ext.secureLinkToken && (
                            <a
                              href={`/supplier-onboarding/${ext.secureLinkToken}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 text-[11px] font-semibold"
                            >
                              <ExternalLink className="w-3 h-3" /> Preview Expired
                            </a>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              const res = resendExternalSupplierLink(ext.id);
                              if (res.ok) toast.success(res.message);
                            }}
                            className="rounded-xl h-8 px-3 text-[11px] bg-[#087f70] hover:bg-[#076a5e] text-white font-semibold gap-1"
                          >
                            <Send className="w-3 h-3" /> Resend 72h Link
                          </Button>
                        </>
                      ) : (
                        <>
                          {ext.secureLinkToken && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleCopySecureLink(ext.secureLinkToken!)}
                                className="rounded-xl h-8 px-2.5 text-[11px] bg-white gap-1"
                              >
                                <Copy className="w-3 h-3" /> Copy
                              </Button>
                              <a
                                href={`/supplier-onboarding/${ext.secureLinkToken}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 h-8 rounded-xl bg-[#10231d] hover:bg-[#1a382f] text-white text-[11px] font-semibold"
                              >
                                <ExternalLink className="w-3 h-3" /> Open Supplier Link
                              </a>
                            </>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const res = resendExternalSupplierLink(ext.id);
                              if (res.ok) toast.info(res.message);
                            }}
                            className="rounded-xl h-8 px-2 text-[11px] text-[#087f70] hover:bg-[#087f70]/10"
                            title="Resend Secure Link"
                          >
                            <Send className="w-3 h-3" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Sub-status segmented bar tailored to active tab */}
          <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#f5f7f6] border border-black/[0.04] gap-0.5">
            {(supplierTab === "registered"
              ? ([
                  { key: "ALL", label: "All", badge: 0 },
                  { key: "ACTIVE", label: "Active & Verified", badge: 0 },
                  { key: "PAUSED", label: "Payouts Paused", badge: registeredPausedCount },
                  { key: "INACTIVE", label: "Inactive", badge: 0 },
                ] as const)
              : ([
                  { key: "ALL", label: "All", badge: 0 },
                  { key: "ACTIVE", label: "Active", badge: 0 },
                  {
                    key: "PENDING_PAYMENT_DETAILS",
                    label: "Pending Payment Details",
                    badge: pendingDetailsOnlyExternal.length,
                  },
                  {
                    key: "PENDING_ORG_APPROVAL",
                    label: "Pending Org Approval",
                    badge: pendingApprovalExternal.length,
                  },
                  {
                    key: "CORRECTION_REQUESTED",
                    label: "Correction Requested",
                    badge: correctionRequestedExternal.length,
                  },
                  {
                    key: "INACTIVE",
                    label: "Inactive",
                    badge: externalSuppliers.filter((v) => v.status === "inactive").length,
                  },
                ] as const)
            ).map((filter) => {
              const active = statusFilter === filter.key;
              return (
                <button
                  key={filter.key}
                  type="button"
                  onClick={() => setStatusFilter(filter.key)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all inline-flex items-center gap-1.5 ${
                    active
                      ? "bg-white text-[#10231d] font-semibold shadow-2xs"
                      : "text-[#68726d] hover:text-[#10231d]"
                  }`}
                >
                  <span>{filter.label}</span>
                  {filter.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        filter.key === "PENDING_ORG_APPROVAL" || filter.key === "PAUSED"
                          ? "bg-amber-100 text-amber-900"
                          : filter.key === "CORRECTION_REQUESTED"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-indigo-100 text-indigo-900"
                      }`}
                    >
                      {filter.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            {/* Category Select */}
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[160px] h-8.5 text-xs rounded-xl border-black/[0.08]">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent className="rounded-xl text-xs">
                <SelectItem value="ALL">All Categories</SelectItem>
                <SelectItem value="Utilities">Utilities</SelectItem>
                <SelectItem value="Internet & Telecom">Internet &amp; Telecom</SelectItem>
                <SelectItem value="Real Estate">Real Estate</SelectItem>
                <SelectItem value="Facilities & Rent">Facilities &amp; Rent</SelectItem>
                <SelectItem value="IT Hardware">IT Hardware</SelectItem>
                <SelectItem value="Industrial Supplies">Industrial Supplies</SelectItem>
                <SelectItem value="Government & Regulatory">Government &amp; Regulatory</SelectItem>
                <SelectItem value="Cloud Services">Cloud Services</SelectItem>
              </SelectContent>
            </Select>

            {/* Search input */}
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <Input
                type="text"
                placeholder="Search vendor, TIN, NUBAN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8.5 text-xs rounded-xl border-black/[0.08]"
              />
            </div>
          </div>
        </div>

        {/* Directory Table - No action buttons per user rule */}
        <div className="overflow-x-auto border border-black/[0.06] rounded-xl">
          <table className="w-full text-left text-xs table-fixed min-w-[780px]">
            <thead className="bg-gray-50/80 text-[11px] font-semibold text-gray-500 uppercase tracking-wider border-b border-black/[0.06]">
              <tr>
                <th className="py-3 px-4 w-[26%]">
                  {supplierTab === "external" ? "External Supplier" : "Registered Vendor"}
                </th>
                <th className="py-3 px-4 w-[18%]">
                  {supplierTab === "external" ? "Email" : "Category"}
                </th>
                <th className="py-3 px-4 w-[17%]">Settlement Bank</th>
                <th className="py-3 px-4 w-[13%]">NUBAN Account #</th>
                <th className="py-3 px-4 w-[15%]">Status</th>
                <th className="py-3 px-4 w-[11%] text-right pr-5">
                  {supplierTab === "external" ? "Action" : "Available Credits"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04]">
              {paginatedVendors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#68726d]">
                    No suppliers match your search filters.
                  </td>
                </tr>
              ) : (
                paginatedVendors.map((vendor) => {
                  const isPaused = vendor.pendingBankChange !== null;
                  const isInactive = vendor.status === "inactive";
                  const creditsForVendor = vendorCredits.filter((c) => c.vendorId === vendor.id);
                  const creditSum = creditsForVendor.reduce((sum, c) => sum + c.remainingBalance, 0);
                  const displayTin = getDisplayTin(vendor);

                  return (
                    <tr
                      key={vendor.id}
                      onClick={() => setSelectedVendorId(vendor.id)}
                      className="hover:bg-gray-50/80 transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-[#f0faf8] text-[#087f70] border border-[#c8ece4] flex items-center justify-center font-bold text-xs shrink-0 group-hover:bg-[#e0f4f0] transition-colors">
                            {vendor.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 group-hover:text-[#087f70] transition-colors truncate">
                              {vendor.name}
                            </p>
                            <p className="text-[11px] text-[#68726d] truncate">
                              <span className="font-mono">TIN: {displayTin}</span> ·{" "}
                              <span className="font-medium text-[#087f70]">
                                {supplierTab === "external"
                                  ? vendor.category
                                  : "Villeto Network"}
                              </span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#68726d] truncate">
                        {supplierTab === "external"
                          ? vendor.contactEmail || "—"
                          : vendor.category}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#10231d]">
                        {vendor.verifiedBankName ? (
                          vendor.verifiedBankName
                        ) : vendor.submittedBankDetails ? (
                          <span className="text-amber-800">{vendor.submittedBankDetails.bankName}</span>
                        ) : (
                          <span className="text-gray-400 italic">Awaiting supplier</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {vendor.verifiedAccountNumber ? (
                          <span className="font-mono text-xs text-gray-700 bg-gray-50 px-2 py-0.5 rounded border border-gray-100 inline-block">
                            {maskAccountNumber(vendor.verifiedAccountNumber)}
                          </span>
                        ) : vendor.submittedBankDetails ? (
                          <span className="font-mono text-xs text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 inline-block">
                            {maskAccountNumber(vendor.submittedBankDetails.accountNumber)}
                          </span>
                        ) : (
                          <span className="text-gray-400 font-mono text-xs">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {vendor.externalOnboardingStatus === "pending_org_approval" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-700" /> Pending Org Approval
                          </span>
                        ) : vendor.externalOnboardingStatus === "pending_payment_details" &&
                          vendor.secureLinkExpiresAtMs &&
                          vendor.secureLinkExpiresAtMs <= Date.now() ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <Clock className="w-3 h-3 text-rose-600" /> Link Expired
                          </span>
                        ) : vendor.externalOnboardingStatus === "pending_payment_details" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                            <Send className="w-3 h-3 text-indigo-700" /> Pending Payment Details
                          </span>
                        ) : vendor.externalOnboardingStatus === "correction_requested" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3 h-3 text-rose-600" /> Correction Requested
                          </span>
                        ) : isPaused ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                            <ShieldAlert className="w-3 h-3 text-amber-700" /> Payouts Paused (Bank Change)
                          </span>
                        ) : isInactive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <Ban className="w-3 h-3 text-rose-600" /> Inactive
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            {supplierTab === "external"
                              ? "Active · Verified"
                              : `Grade ${vendor.complianceRating || "A"} · Verified`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right pr-5">
                        {supplierTab === "external" ? (
                          <div
                            className="inline-flex items-center justify-end gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {vendor.externalOnboardingStatus === "pending_org_approval" ? (
                              <button
                                type="button"
                                onClick={() => setReviewingExternalVendor(vendor)}
                                className="px-2.5 py-1 rounded-lg bg-[#087f70] hover:bg-[#076a5e] text-white text-[11px] font-semibold"
                              >
                                Review
                              </button>
                            ) : (vendor.externalOnboardingStatus === "pending_payment_details" ||
                                vendor.externalOnboardingStatus === "correction_requested") &&
                              vendor.secureLinkToken ? (
                              <a
                                href={`/supplier-onboarding/${vendor.secureLinkToken}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10231d] hover:bg-[#1a382f] text-white text-[11px] font-semibold"
                              >
                                <ExternalLink className="w-3 h-3" /> Link
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedVendorId(vendor.id)}
                                className="px-2.5 py-1 rounded-lg border border-black/[0.08] hover:bg-gray-100 text-[#10231d] text-[11px] font-semibold"
                              >
                                View
                              </button>
                            )}
                          </div>
                        ) : creditSum > 0 ? (
                          <span className="font-bold text-purple-700 font-mono tabular-nums text-xs">
                            ₦{creditSum.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-gray-300 font-mono pr-2">&mdash;</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Client-side Pagination Footer */}
        {filteredVendors.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-black/[0.06] text-xs text-[#68726d]">
            <div>
              Showing <span className="font-semibold text-[#10231d]">{startRecord}</span> to{" "}
              <span className="font-semibold text-[#10231d]">{endRecord}</span> of{" "}
              <span className="font-semibold text-[#10231d]">{filteredVendors.length}</span> suppliers
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 px-2.5 rounded-xl border-black/[0.08] text-xs font-semibold gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </Button>
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                return (
                  <Button
                    key={pageNum}
                    type="button"
                    variant={currentPage === pageNum ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`h-8 w-8 p-0 rounded-xl text-xs font-semibold ${
                      currentPage === pageNum
                        ? "bg-[#087f70] text-white hover:bg-[#076a5e]"
                        : "border-black/[0.08] hover:bg-gray-100"
                    }`}
                  >
                    {pageNum}
                  </Button>
                );
              })}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-8 px-2.5 rounded-xl border-black/[0.08] text-xs font-semibold gap-1"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Add External Supplier Modal (Manual Verify + Secure Link) */}
      <DemoAddExternalSupplierModal
        open={showAddExternalModal}
        onOpenChange={setShowAddExternalModal}
        entryContext="vendors"
      />

      {/* Organization Review & Approval Modal for External Suppliers */}
      <DemoExternalSupplierReviewModal
        open={Boolean(reviewingExternalVendor)}
        onOpenChange={(open) => {
          if (!open) setReviewingExternalVendor(null);
        }}
        vendor={reviewingExternalVendor}
      />
    </div>
  );
}
