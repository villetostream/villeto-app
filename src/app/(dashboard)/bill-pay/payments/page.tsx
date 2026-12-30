"use client";

import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Download, Search } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/custom-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import withPermissions from "@/components/permissions/permission-protected-routes";
import exportCSV from "@/lib/exportCSV";
import { useGetPayments, useGetBankTransactions } from "@/queries/bill-pay";
import { format } from "date-fns";

type Payment = {
  paymentId: string;
  amount: string;
  currency: string;
  status: string;
  executionDate: string;
  vendorBeneficiary: {
    name: string;
  };
  paymentRequest: {
    paymentRequestId: string;
  };
  billId?: string;
  vendorName?: string;
  dueDate?: string;
  paymentMethod?: string;
};

type BankTransaction = {
  bankTransactionId: string;
  transactionDate: string;
  description: string;
  amount: string;
  currency: string;
  type: string;
  status: string;
};

type PaymentSortKey =
  | "billId"
  | "vendor"
  | "amount"
  | "dueDate"
  | "method"
  | "status"
  | "paymentDate";

type BankSortKey = "date" | "description" | "type" | "amount" | "status";

const PAYMENT_STATUS_TABS = [
  { key: "all", label: "All Payments" },
  { key: "draft", label: "Draft" },
  { key: "awaiting_authorization", label: "Awaiting Authorization" },
  { key: "scheduled", label: "Scheduled" },
  { key: "processing", label: "Processing" },
  { key: "completed", label: "Completed" },
] as const;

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

function renderPaymentStatus(rawStatus?: string) {
  const status = rawStatus?.toLowerCase() || "";
  if (["externally_recorded", "reconciled", "completed"].includes(status)) {
    return (
      <StatusBadge
        status="approved"
        label="Completed"
        className="border-transparent"
      />
    );
  }
  if (["failed", "returned", "rejected"].includes(status)) {
    return (
      <StatusBadge
        status="rejected"
        label="Returned"
        className="border-transparent"
      />
    );
  }
  if (status === "scheduled") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#fff9e6] text-[#b27b00] whitespace-nowrap">
        Scheduled
      </span>
    );
  }
  if (["processing", "in_progress"].includes(status)) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f5f3ff] text-[#7c3aed] whitespace-nowrap">
        Processing
      </span>
    );
  }
  if (
    ["awaiting_authorization", "pending_approval", "pending"].includes(status)
  ) {
    return (
      <StatusBadge
        status="awaiting_authorization"
        label="Awaiting Authorization"
        className="border-transparent"
      />
    );
  }
  if (status === "draft") {
    return (
      <StatusBadge
        status="draft"
        label="Draft"
        className="border-transparent"
      />
    );
  }
  return (
    <StatusBadge
      status={status}
      label={status || "Unknown"}
      className="border-transparent capitalize"
    />
  );
}

function PaymentsDashboard() {
  const [activeTab, setActiveTab] = useState<"payments" | "bank">("payments");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [bankSearch, setBankSearch] = useState("");
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentPageSize, setPaymentPageSize] = useState(20);
  const [bankPage, setBankPage] = useState(1);
  const [bankPageSize, setBankPageSize] = useState(20);
  const [paymentSort, setPaymentSort] = useState<{
    key: PaymentSortKey;
    direction: "asc" | "desc";
  } | null>(null);
  const [bankSort, setBankSort] = useState<{
    key: BankSortKey;
    direction: "asc" | "desc";
  } | null>(null);

  const { data: legalEntitiesData } = useTransactionLegalEntities("finance");
  const legalEntityId = legalEntitiesData?.data?.[0]?.legalEntityId || "";

  useEffect(() => {
    setPaymentPage(1);
    setBankPage(1);
  }, [legalEntityId]);

  const hasClientPaymentFilter = Boolean(
    paymentStatusFilter !== "all" || paymentSearch.trim(),
  );
  const hasClientBankFilter = Boolean(bankSearch.trim());

  const {
    data: paymentsData,
    isLoading: paymentsLoading,
    isError: paymentsError,
  } = useGetPayments(
    legalEntityId,
    hasClientPaymentFilter ? 1 : paymentPage,
    hasClientPaymentFilter ? 100 : paymentPageSize,
    { enabled: activeTab === "payments" },
  );

  const {
    data: bankData,
    isLoading: bankLoading,
    isError: bankError,
  } = useGetBankTransactions(
    legalEntityId,
    hasClientBankFilter ? 1 : bankPage,
    hasClientBankFilter ? 100 : bankPageSize,
    { enabled: activeTab === "bank" },
  );

  const displayPayments = useMemo(() => {
    let list: Payment[] = ((paymentsData as { data?: Payment[] } | undefined)?.data || []);
    if (paymentStatusFilter !== "all") {
      list = list.filter((p) => {
        const status = p.status?.toLowerCase() || "";
        const expected = paymentStatusFilter.toLowerCase();
        if (
          expected === "completed" &&
          ["externally_recorded", "reconciled", "completed"].includes(status)
        )
          return true;
        if (
          expected === "returned" &&
          ["failed", "returned", "rejected"].includes(status)
        )
          return true;
        if (expected === "scheduled" && status === "scheduled") return true;
        if (
          expected === "processing" &&
          ["processing", "in_progress"].includes(status)
        )
          return true;
        if (
          expected === "awaiting_authorization" &&
          ["awaiting_authorization", "pending_approval", "pending"].includes(
            status,
          )
        )
          return true;
        if (expected === "draft" && status === "draft") return true;
        return false;
      });
    }
    if (paymentSearch.trim()) {
      const q = paymentSearch.toLowerCase().trim();
      list = list.filter(
        (p) =>
          (p.vendorName || p.vendorBeneficiary?.name || "")
            .toLowerCase()
            .includes(q) ||
          (p.billId || p.paymentId || "").toLowerCase().includes(q),
      );
    }
    if (paymentSort) {
      list = [...list].sort((a, b) => {
        let valA: string | number = "";
        let valB: string | number = "";
        if (paymentSort.key === "billId") {
          valA = a.billId || a.paymentId || "";
          valB = b.billId || b.paymentId || "";
        } else if (paymentSort.key === "vendor") {
          valA = (a.vendorName || a.vendorBeneficiary?.name || "").toLowerCase();
          valB = (b.vendorName || b.vendorBeneficiary?.name || "").toLowerCase();
        } else if (paymentSort.key === "amount") {
          valA = parseFloat(a.amount || "0");
          valB = parseFloat(b.amount || "0");
        } else if (paymentSort.key === "dueDate") {
          valA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
          valB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
        } else if (paymentSort.key === "method") {
          valA = (a.paymentMethod || "").toLowerCase();
          valB = (b.paymentMethod || "").toLowerCase();
        } else if (paymentSort.key === "status") {
          valA = (a.status || "").toLowerCase();
          valB = (b.status || "").toLowerCase();
        } else if (paymentSort.key === "paymentDate") {
          valA = a.executionDate ? new Date(a.executionDate).getTime() : 0;
          valB = b.executionDate ? new Date(b.executionDate).getTime() : 0;
        }
        if (valA < valB) return paymentSort.direction === "asc" ? -1 : 1;
        if (valA > valB) return paymentSort.direction === "asc" ? 1 : -1;
        return 0;
      });
    }
    return list;
  }, [paymentsData, paymentStatusFilter, paymentSearch, paymentSort]);

  const displayBankTx = useMemo(() => {
    let list: BankTransaction[] =
      (bankData as { data?: BankTransaction[] } | undefined)?.data || [];
    if (bankSearch.trim()) {
      const q = bankSearch.toLowerCase().trim();
      list = list.filter(
        (b) =>
          (b.description || "").toLowerCase().includes(q) ||
          (b.amount || "").includes(q),
      );
    }
    if (bankSort) {
      list = [...list].sort((a, b) => {
        let valA: string | number = "";
        let valB: string | number = "";
        if (bankSort.key === "date") {
          valA = a.transactionDate ? new Date(a.transactionDate).getTime() : 0;
          valB = b.transactionDate ? new Date(b.transactionDate).getTime() : 0;
        } else if (bankSort.key === "description") {
          valA = (a.description || "").toLowerCase();
          valB = (b.description || "").toLowerCase();
        } else if (bankSort.key === "type") {
          valA = (a.type || "").toLowerCase();
          valB = (b.type || "").toLowerCase();
        } else if (bankSort.key === "amount") {
          valA = parseFloat(a.amount || "0");
          valB = parseFloat(b.amount || "0");
        } else if (bankSort.key === "status") {
          valA = (a.status || "").toLowerCase();
          valB = (b.status || "").toLowerCase();
        }
        if (valA < valB) return bankSort.direction === "asc" ? -1 : 1;
        if (valA > valB) return bankSort.direction === "asc" ? 1 : -1;
        return 0;
      });
    }
    return list;
  }, [bankData, bankSearch, bankSort]);

  const paymentsMeta = (paymentsData as { meta?: { totalCount?: number; totalPages?: number; currentPage?: number } } | undefined)?.meta;
  const paymentTotal = hasClientPaymentFilter
    ? displayPayments.length
    : (paymentsMeta?.totalCount ?? displayPayments.length);
  const paymentTotalPages = Math.max(
    1,
    hasClientPaymentFilter
      ? Math.ceil(paymentTotal / paymentPageSize)
      : (paymentsMeta?.totalPages ?? Math.ceil(paymentTotal / paymentPageSize)),
  );
  const pagedPayments = hasClientPaymentFilter
    ? displayPayments.slice(
        (paymentPage - 1) * paymentPageSize,
        paymentPage * paymentPageSize,
      )
    : displayPayments;

  const bankMeta = (bankData as { meta?: { totalCount?: number; totalPages?: number; currentPage?: number } } | undefined)?.meta;
  const bankTotal = hasClientBankFilter
    ? displayBankTx.length
    : (bankMeta?.totalCount ?? displayBankTx.length);
  const bankTotalPages = Math.max(
    1,
    hasClientBankFilter
      ? Math.ceil(bankTotal / bankPageSize)
      : (bankMeta?.totalPages ?? Math.ceil(bankTotal / bankPageSize)),
  );
  const pagedBankTx = hasClientBankFilter
    ? displayBankTx.slice(
        (bankPage - 1) * bankPageSize,
        bankPage * bankPageSize,
      )
    : displayBankTx;

  const handlePaymentSort = (key: PaymentSortKey) => {
    setPaymentSort((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  const handleBankSort = (key: BankSortKey) => {
    setBankSort((curr) =>
      curr?.key === key
        ? curr.direction === "asc"
          ? { key, direction: "desc" }
          : null
        : { key, direction: "asc" },
    );
  };

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {/* Top View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
          <button
            type="button"
            onClick={() => setActiveTab("payments")}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
              activeTab === "payments"
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Ledger Payments
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("bank")}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
              activeTab === "bank"
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Bank Transactions
          </button>
        </div>
      </div>

      {activeTab === "payments" ? (
        <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
            <div className="inline-flex p-1 rounded-[10px] bg-[#f5f7f6] overflow-x-auto max-w-full">
              {PAYMENT_STATUS_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setPaymentStatusFilter(tab.key);
                    setPaymentPage(1);
                  }}
                  className={`px-4 py-1.5 rounded-[8px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                    paymentStatusFilter === tab.key
                      ? "bg-white text-[#0b100e] shadow-xs font-semibold"
                      : "text-[#68726d] hover:text-[#0b100e]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-[#84908a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={paymentSearch}
                  onChange={(e) => {
                    setPaymentSearch(e.target.value);
                    setPaymentPage(1);
                  }}
                  placeholder="Search..."
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
                />
              </div>

              <button
                type="button"
                onClick={() => exportCSV(displayPayments, "ledger-payments")}
                className="h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#0b100e] hover:bg-[#f9faf9] transition-colors flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#68726d]" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {paymentsError && (
            <p role="alert" className="p-4 text-[13px] text-[#d33d44]">
              Payments could not be loaded for this workspace.
            </p>
          )}

          {/* Table */}
          <div className="flex-1 overflow-auto">
            {paymentsLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((row) => (
                  <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
                ))}
              </div>
            ) : pagedPayments.length === 0 ? (
              <div className="py-20 px-6 text-center">
                <p className="text-[15px] font-semibold text-[#0b100e]">
                  No payments found
                </p>
                <p className="text-[13px] text-[#68726d] mt-1">
                  Recorded payments for this workspace will appear here.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                    <SortableHeader
                      title="BILL ID"
                      sortKey="billId"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                    <SortableHeader
                      title="VENDOR"
                      sortKey="vendor"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                    <SortableHeader
                      title="AMOUNT"
                      sortKey="amount"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                    <SortableHeader
                      title="DUE DATE"
                      sortKey="dueDate"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                    <SortableHeader
                      title="METHOD"
                      sortKey="method"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                    <SortableHeader
                      title="STATUS"
                      sortKey="status"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                    <SortableHeader
                      title="PAYMENT DATE"
                      sortKey="paymentDate"
                      currentSort={paymentSort}
                      onSort={handlePaymentSort}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04]">
                  {pagedPayments.map((row) => {
                    const displayId =
                      row.billId ||
                      `INV-${row.paymentId?.split("-")[0].toUpperCase().slice(0, 4)}`;
                    return (
                      <tr
                        key={row.paymentId}
                        className="hover:bg-[#f9faf9] transition-colors text-[13px]"
                      >
                        <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                          {displayId}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                          {row.vendorName || row.vendorBeneficiary?.name || "N/A"}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                          {new Intl.NumberFormat("en-NG", {
                            style: "currency",
                            currency: row.currency || "NGN",
                          }).format(parseFloat(row.amount || "0"))}
                        </td>
                        <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                          {row.dueDate
                            ? format(new Date(row.dueDate), "dd MMM yyyy")
                            : "—"}
                        </td>
                        <td className="py-3.5 px-5 font-normal text-[#68726d] capitalize whitespace-nowrap">
                          {row.paymentMethod || "—"}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          {renderPaymentStatus(row.status)}
                        </td>
                        <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                          {row.executionDate
                            ? format(new Date(row.executionDate), "dd MMM yyyy")
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {paymentTotal > 0 && (
            <Pagination
              total={paymentTotal}
              page={paymentPage}
              perPage={paymentPageSize}
              totalPages={paymentTotalPages}
              onPage={setPaymentPage}
              onPerPage={setPaymentPageSize}
            />
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-end gap-4 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#84908a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={bankSearch}
                onChange={(e) => {
                  setBankSearch(e.target.value);
                  setBankPage(1);
                }}
                placeholder="Search..."
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
              />
            </div>
          </div>

          {bankError && (
            <p role="alert" className="p-4 text-[13px] text-[#d33d44]">
              Bank transactions could not be loaded for this workspace.
            </p>
          )}

          {/* Table */}
          <div className="flex-1 overflow-auto">
            {bankLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((row) => (
                  <Skeleton key={row} className="h-12 w-full rounded-[8px]" />
                ))}
              </div>
            ) : pagedBankTx.length === 0 ? (
              <div className="py-20 px-6 text-center">
                <p className="text-[15px] font-semibold text-[#0b100e]">
                  No bank transactions found
                </p>
                <p className="text-[13px] text-[#68726d] mt-1">
                  Bank transactions for this workspace will appear here.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-bold text-[#84908a] uppercase tracking-wider">
                    <SortableHeader
                      title="DATE"
                      sortKey="date"
                      currentSort={bankSort}
                      onSort={handleBankSort}
                    />
                    <SortableHeader
                      title="DESCRIPTION"
                      sortKey="description"
                      currentSort={bankSort}
                      onSort={handleBankSort}
                    />
                    <SortableHeader
                      title="TYPE"
                      sortKey="type"
                      currentSort={bankSort}
                      onSort={handleBankSort}
                    />
                    <SortableHeader
                      title="AMOUNT"
                      sortKey="amount"
                      currentSort={bankSort}
                      onSort={handleBankSort}
                    />
                    <SortableHeader
                      title="STATUS"
                      sortKey="status"
                      currentSort={bankSort}
                      onSort={handleBankSort}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04]">
                  {pagedBankTx.map((row) => {
                    const status = row.status?.toLowerCase() || "";
                    const variant =
                      status === "matched"
                        ? "approved"
                        : status === "unmatched"
                          ? "pending"
                          : status;
                    return (
                      <tr
                        key={row.bankTransactionId}
                        className="hover:bg-[#f9faf9] transition-colors text-[13px]"
                      >
                        <td className="py-3.5 px-5 font-normal text-[#68726d] whitespace-nowrap">
                          {row.transactionDate
                            ? format(new Date(row.transactionDate), "dd MMM yyyy")
                            : "—"}
                        </td>
                        <td
                          className="py-3.5 px-5 font-semibold text-[#0b100e] max-w-xs truncate"
                          title={row.description}
                        >
                          {row.description}
                        </td>
                        <td className="py-3.5 px-5 font-medium text-[#68726d] uppercase text-[11px] tracking-wider whitespace-nowrap">
                          {row.type}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#0b100e] whitespace-nowrap">
                          {new Intl.NumberFormat("en-NG", {
                            style: "currency",
                            currency: row.currency || "NGN",
                          }).format(parseFloat(row.amount || "0"))}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <StatusBadge
                            status={variant}
                            label={status}
                            className="border-transparent capitalize"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {bankTotal > 0 && (
            <Pagination
              total={bankTotal}
              page={bankPage}
              perPage={bankPageSize}
              totalPages={bankTotalPages}
              onPage={setBankPage}
              onPerPage={setBankPageSize}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default withPermissions(PaymentsDashboard, [
  { resource: "bill_pay.payment_request", action: "view" },
  { resource: "bill_pay.payment", action: "view" },
]);
