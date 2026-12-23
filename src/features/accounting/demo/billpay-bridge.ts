"use client";

import { useEffect, useState } from "react";
import { useBillPayDemoStore } from "@/features/bill-pay/demo/useBillPayDemoStore";
import type { DemoBill } from "@/features/bill-pay/demo/demo-data";
import { useAccountingPhase1DemoStore } from "./useAccountingPhase1DemoStore";
import { SIMULATED_TODAY } from "./seed-data";
import type {
  DemoLegalEntityId,
  PlatformEventType,
  SimulatorPayload,
} from "./types";

export const BILLPAY_TO_ACCOUNTING_FEED_KEY =
  "villeto_billpay_to_accounting_feed_v1";

export interface BillPayAccountingFeedItem {
  id: string;
  billNumber: string;
  invoiceNumber: string;
  vendorName: string;
  legalEntityId: DemoLegalEntityId;
  department: string;
  category: string;
  glAccount: string;
  invoiceDate: string;
  subtotalAmount: number;
  vatAmount: number;
  whtAmount: number;
  originalAmount: number;
  approvalStatus: DemoBill["approvalStatus"];
  paymentStatus: DemoBill["paymentStatus"];
  poNumber?: string;
}

function normalizeEntityId(id?: string): DemoLegalEntityId {
  return id === "le_gh" ? "le_gh" : "le_ng";
}

function normalizeBillToFeedItem(bill: DemoBill): BillPayAccountingFeedItem {
  const subtotal =
    typeof bill.subtotalAmount === "number" && bill.subtotalAmount > 0
      ? bill.subtotalAmount
      : bill.originalAmount;
  return {
    id: bill.id,
    billNumber: bill.billNumber,
    invoiceNumber: bill.invoiceNumber,
    vendorName: bill.vendorName,
    legalEntityId: normalizeEntityId(bill.legalEntityId),
    department: bill.department || "Operations",
    category: bill.category || "Cloud Hosting & SaaS",
    glAccount: bill.glAccount || "",
    invoiceDate: bill.invoiceDate || SIMULATED_TODAY,
    subtotalAmount: subtotal,
    vatAmount: bill.vatAmount || 0,
    whtAmount: bill.whtAmount || 0,
    originalAmount: bill.originalAmount,
    approvalStatus: bill.approvalStatus,
    paymentStatus: bill.paymentStatus,
    poNumber: bill.poReference?.poNumber,
  };
}

function mapBillPayCategoryToSharedId(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("travel") || lower.includes("transport")) {
    return "cat_travel";
  }
  if (lower.includes("lodging") || lower.includes("hotel")) {
    return "cat_lodging";
  }
  if (
    lower.includes("cloud") ||
    lower.includes("saas") ||
    lower.includes("software") ||
    lower.includes("hosting") ||
    lower.includes("it") ||
    lower.includes("telecom") ||
    lower.includes("bandwidth")
  ) {
    return "cat_cloud";
  }
  if (
    lower.includes("office") ||
    lower.includes("utilit") ||
    lower.includes("facilit") ||
    lower.includes("lease") ||
    lower.includes("suppl")
  ) {
    return "cat_office";
  }
  // Return unmapped category label directly so Accounting holds it as a real Missing Mapping exception!
  return category;
}

function mapDepartmentNameToId(department: string): string | undefined {
  const lower = department.toLowerCase();
  if (lower.includes("oper")) return "dept_ops";
  if (lower.includes("eng") || lower.includes("tech") || lower.includes("it")) {
    return "dept_eng";
  }
  if (lower.includes("fin")) return "dept_fin";
  return "dept_ops";
}

/** Converts a live Bill Pay bill into an Accounting resolution payload */
export function billPayItemToAccountingPayload(
  item: BillPayAccountingFeedItem,
  eventType: Extract<
    PlatformEventType,
    "VENDOR_BILL_APPROVED" | "VENDOR_PAYMENT_SETTLED"
  >,
  options: {
    taxCodes: Array<{
      id: string;
      legalEntityId: DemoLegalEntityId;
      taxRole: string;
    }>;
    instruments: Array<{
      id: string;
      legalEntityId: DemoLegalEntityId;
      isActive: boolean;
    }>;
  }
): SimulatorPayload {
  const vatCode = options.taxCodes.find(
    (t) => t.legalEntityId === item.legalEntityId && t.taxRole === "INPUT_VAT"
  );
  const whtCode = options.taxCodes.find(
    (t) => t.legalEntityId === item.legalEntityId && t.taxRole === "WHT_PAYABLE"
  );
  const bank = options.instruments.find(
    (i) => i.legalEntityId === item.legalEntityId && i.isActive
  );

  // Clamp older sample bill dates into Dec 2026 if they are from an earlier demo year,
  // while preserving any 2026 date (so Nov 2026 bills still trigger closed-period rules!)
  const txDate = item.invoiceDate.startsWith("2026-")
    ? item.invoiceDate
    : "2026-12-18";

  const isPayout = eventType === "VENDOR_PAYMENT_SETTLED";
  const netPayable = Math.max(
    1,
    item.subtotalAmount + item.vatAmount - item.whtAmount
  );

  return {
    id: `bp_${item.id}_${eventType}`,
    label: `${item.billNumber} · ${item.vendorName}`,
    description: `Live record from Bill Pay (${item.invoiceNumber})`,
    legalEntityId: item.legalEntityId,
    eventType,
    sourceOccurrenceId: isPayout
      ? `${item.billNumber}-PAY`
      : item.billNumber,
    transactionDate: txDate,
    sourceType: "PROCUREMENT_BILL",
    currency: item.legalEntityId === "le_gh" ? "GHS" : "NGN",
    categoryId: isPayout
      ? undefined
      : mapBillPayCategoryToSharedId(item.category),
    departmentId: mapDepartmentNameToId(item.department),
    instrumentId: isPayout ? bank?.id : undefined,
    amount: isPayout ? netPayable : item.subtotalAmount,
    inputVatAmount: isPayout ? 0 : item.vatAmount,
    inputVatTaxCodeId: !isPayout && item.vatAmount > 0 ? vatCode?.id : undefined,
    whtAmount: isPayout ? 0 : item.whtAmount,
    whtTaxCodeId: !isPayout && item.whtAmount > 0 ? whtCode?.id : undefined,
  };
}

function writeFeedToStorage(items: BillPayAccountingFeedItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      BILLPAY_TO_ACCOUNTING_FEED_KEY,
      JSON.stringify(items)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function readFeedFromStorage(): BillPayAccountingFeedItem[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(BILLPAY_TO_ACCOUNTING_FEED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Syncs Bill Pay demo bills into localStorage whenever Bill Pay updates */
let bridgeSubscribed = false;
export function ensureBillPayAccountingBridge() {
  if (bridgeSubscribed || typeof window === "undefined") return;
  bridgeSubscribed = true;

  const pushBills = (bills: DemoBill[]) => {
    const normalized = bills.map(normalizeBillToFeedItem);
    writeFeedToStorage(normalized);
  };

  pushBills(useBillPayDemoStore.getState().bills);
  useBillPayDemoStore.subscribe((state, prevState) => {
    if (state.bills !== prevState.bills) {
      pushBills(state.bills);
    }
  });
}

/** React hook used by Accounting Demo to read live Bill Pay bills across navigation & reloads */
export function useLiveBillPayFeed(): BillPayAccountingFeedItem[] {
  const liveBills = useBillPayDemoStore((s) => s.bills);
  const [persisted, setPersisted] = useState<BillPayAccountingFeedItem[] | null>(
    null
  );

  useEffect(() => {
    ensureBillPayAccountingBridge();
    setPersisted(readFeedFromStorage());

    const onStorage = (e: StorageEvent) => {
      if (e.key === BILLPAY_TO_ACCOUNTING_FEED_KEY) {
        setPersisted(readFeedFromStorage());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  if (liveBills && liveBills.length > 0) {
    return liveBills.map(normalizeBillToFeedItem);
  }
  return persisted || [];
}

/** React hook used by Bill Pay Demo to read active operational GL accounts from Accounting Setup */
export function useSyncedAccountingGlOptions(
  legalEntityId: string | undefined,
  fallback: ReadonlyArray<{ id: string; code: string; name: string; label: string }>
) {
  const accounts = useAccountingPhase1DemoStore((s) => s.accounts);
  const entityId: DemoLegalEntityId =
    legalEntityId === "le_gh" ? "le_gh" : "le_ng";

  const synced = accounts
    .filter(
      (a) =>
        a.legalEntityId === entityId &&
        a.isActive &&
        a.isPostingAllowed &&
        a.postingOriginClass === "OPERATIONAL" &&
        (a.accountType === "EXPENSE" || a.accountType === "ASSET")
    )
    .map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      label: `${a.code} · ${a.name}`,
    }));

  if (synced.length > 0) {
    return { options: synced, isSyncedFromAccounting: true };
  }
  return { options: [...fallback], isSyncedFromAccounting: false };
}
