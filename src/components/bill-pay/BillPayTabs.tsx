"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertCircle, FileSpreadsheet } from "lucide-react";
import { StandardBillsTable } from "./StandardBillsTable";
import { RecurringBillsTable } from "./RecurringBillsTable";

interface BillPayTabsProps {
  activeTab: string;
  setActiveTab: (val: string) => void;
  periodFilter?: ReactNode;
  standardTabCounts?: {
    all?: number;
    awaiting?: number;
    for_payment?: number;
    paid?: number;
  };
  children?: ReactNode;
}

export function BillPayTabs({
  activeTab,
  setActiveTab,
  periodFilter,
  standardTabCounts,
  children,
}: BillPayTabsProps) {
  const isRecurring = activeTab === "recurring";

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-6">
      {/* Top View Switcher (Standard Bills vs Recurring Bills) */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
          <button
            type="button"
            onClick={() => setActiveTab("standard")}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
              !isRecurring
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Standard Bills
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("recurring")}
            className={`rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
              isRecurring
                ? "bg-[#087f70] text-white shadow-xs"
                : "text-[#68726d] hover:text-[#10231d]"
            }`}
          >
            Recurring Bills
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <div id="tab-actions" className="flex items-center gap-2" />
          {isRecurring && (
            <>
              <Link
                prefetch={false}
                href="/bill-pay/internal-bills"
                className="inline-flex items-center gap-1.5 h-9 rounded-[8px] border border-black/[0.08] bg-white px-3 text-[13px] font-medium text-[#0b100e] hover:border-[#087f70]/40 hover:bg-[#f0faf8] hover:text-[#087f70] transition-colors"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#087f70]" />
                Generated internal bills
              </Link>
              <Link
                prefetch={false}
                href="/bill-pay/recurring-reviews"
                className="inline-flex items-center gap-1.5 h-9 rounded-[8px] border border-black/[0.08] bg-white px-3 text-[13px] font-medium text-[#0b100e] hover:border-[#087f70]/40 hover:bg-[#f0faf8] hover:text-[#087f70] transition-colors"
              >
                <AlertCircle className="h-3.5 w-3.5 text-[#087f70]" />
                Finance matching reviews
              </Link>
            </>
          )}
          {periodFilter}
        </div>
      </div>

      {children}

      {/* Tab Content */}
      <div className="flex-1 min-h-0 flex flex-col">
        {isRecurring ? (
          <RecurringBillsTable />
        ) : (
          <StandardBillsTable tabCounts={standardTabCounts} />
        )}
      </div>
    </div>
  );
}
