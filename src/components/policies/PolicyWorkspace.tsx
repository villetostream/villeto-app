"use client";

import type { LucideIcon } from "lucide-react";
import { ReceiptText, ShoppingCart } from "lucide-react";

export function PolicyWorkspaceHeader({
  policyType,
  onPolicyTypeChange,
}: {
  policyType: "expense" | "procurement";
  onPolicyTypeChange: (type: "expense" | "procurement") => void;
}) {
  return (
    <section className="flex flex-col gap-5 border-b border-black/[0.07] pb-5 pt-1 xl:flex-row xl:items-end xl:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-[25px] font-semibold tracking-[-0.035em] text-[#10231d] md:text-[28px]">Policies and controls</h1>
        <p className="mt-2 text-sm leading-5 text-[#718079]">
          Define how money is spent, who approves it, and which controls apply before an expense or purchase moves forward.
        </p>
      </div>
      <div className="inline-flex w-full rounded-[11px] border border-black/[0.07] bg-[#eaf0ed] p-1 sm:w-auto">
        <PolicyTypeButton
          active={policyType === "expense"}
          icon={ReceiptText}
          label="Expense policies"
          detail="Claims and reimbursements"
          tourId="expenses-policy-type-tab"
          onClick={() => onPolicyTypeChange("expense")}
        />
        <PolicyTypeButton
          active={policyType === "procurement"}
          icon={ShoppingCart}
          label="Procurement policies"
          detail="Requests and purchase orders"
          tourId="procurement-policy-type-tab"
          onClick={() => onPolicyTypeChange("procurement")}
        />
      </div>
    </section>
  );
}

function PolicyTypeButton({
  active,
  icon: Icon,
  label,
  detail,
  tourId,
  onClick,
}: {
  active: boolean;
  icon: LucideIcon;
  label: string;
  detail: string;
  tourId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-tour={tourId}
      onClick={onClick}
      className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[8px] px-3 py-2 text-left transition sm:min-w-52 ${active ? "bg-white text-[#10231d] shadow-sm" : "text-[#68756f] hover:text-[#10231d]"}`}
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-[8px] ${active ? "bg-[#e7f7f3] text-[#087f70]" : "bg-black/[0.035] text-[#7d8984]"}`}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold sm:text-sm">{label}</span>
        <span className="hidden truncate text-[11px] text-[#929c97] sm:block">{detail}</span>
      </span>
    </button>
  );
}

export interface PolicySummaryItem {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  tone?: "teal" | "amber" | "blue" | "slate";
}

export function PolicySummaryStrip({ items, isLoading = false }: { items: PolicySummaryItem[]; isLoading?: boolean }) {
  const tones = {
    teal: "bg-[#087f70]/10 text-[#087f70]",
    amber: "bg-[#d97706]/10 text-[#d97706]",
    blue: "bg-[#3b67b0]/10 text-[#3b67b0]",
    slate: "bg-[#68726d]/10 text-[#68726d]",
  };

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="flex flex-col justify-between rounded-[14px] border border-black/[0.06] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#68726d]">{item.label}</p>
                {isLoading ? (
                  <div className="mt-2 h-7 w-14 animate-pulse rounded-[6px] bg-[#f0f2f1]" />
                ) : (
                  <p className="mt-2 text-[26px] font-bold leading-none text-[#0b100e] truncate">
                    {item.value}
                  </p>
                )}
              </div>
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tones[item.tone || "teal"]}`}
              >
                <Icon className="w-5 h-5" />
              </span>
            </div>
            <p className="mt-4 text-[12px] text-[#84908a]">{item.detail}</p>
          </div>
        );
      })}
    </section>
  );
}
