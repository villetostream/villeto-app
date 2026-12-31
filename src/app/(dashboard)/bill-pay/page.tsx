"use client";
import type { BillPayDashboardSummary } from "@/queries/bill-pay";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";

import { useGetBillPayDashboardSummary } from "@/queries/bill-pay";
import { BillPayTabs } from "@/components/bill-pay/BillPayTabs";
import { Receipt2, ClipboardText, Cards, TickCircle } from "iconsax-reactjs";
import { Sparkles } from "lucide-react";
import { useHeaderActionStore } from "@/stores/useHeaderActionStore";
// TODO: Uncomment when backend delivers email-configuration endpoints
// import { ConfigureEmailModal } from "@/components/bill-pay/ConfigureEmailModal";
import { Skeleton } from "@/components/ui/skeleton";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
} from "date-fns";

import { DatePicker } from "@/components/ui/date-picker";

function BillPayPage() {
  const router = useRouter();
  const setAction = useHeaderActionStore((state) => state.setAction);
  const clearAction = useHeaderActionStore((state) => state.clearAction);
  const policies = useAuthorizationPolicies();
  // TODO: Uncomment when backend delivers email-configuration endpoints
  // const [showConfigureEmail, setShowConfigureEmail] = useState(false);
  const [activeTab, setActiveTab] = useState("standard");

  const [period, setPeriod] = useState("this_month");
  const [customStartDate, setCustomStartDate] = useState<Date>();
  const [customEndDate, setCustomEndDate] = useState<Date>();

  const periodDates = useMemo(() => {
    const now = new Date();
    if (period === "this_month") {
      return {
        start: format(startOfMonth(now), "yyyy-MM-dd"),
        end: format(endOfMonth(now), "yyyy-MM-dd"),
      };
    }
    if (period === "last_month") {
      const lastMonth = subMonths(now, 1);
      return {
        start: format(startOfMonth(lastMonth), "yyyy-MM-dd"),
        end: format(endOfMonth(lastMonth), "yyyy-MM-dd"),
      };
    }
    if (period === "last_3_months") {
      return {
        start: format(startOfMonth(subMonths(now, 2)), "yyyy-MM-dd"),
        end: format(endOfMonth(now), "yyyy-MM-dd"),
      };
    }
    if (period === "custom") {
      if (customStartDate && customEndDate) {
        // Automatically swap if start is after end to prevent 400 Bad Request
        let s = customStartDate;
        let e = customEndDate;
        if (s > e) {
          s = customEndDate;
          e = customStartDate;
        }
        return {
          start: format(s, "yyyy-MM-dd"),
          end: format(e, "yyyy-MM-dd"),
        };
      }
      // If both aren't selected yet, return undefined to prevent 400 Bad Request from API
      return { start: undefined, end: undefined };
    }
    return { start: undefined, end: undefined };
  }, [period, customStartDate, customEndDate]);

  const { data: legalEntitiesData } = useTransactionLegalEntities("finance");
  const legalEntityId = legalEntitiesData?.data?.[0]?.legalEntityId || "";

  const { data: summaryData, isLoading: isSummaryLoading } =
    useGetBillPayDashboardSummary(
      legalEntityId,
      periodDates.start,
      periodDates.end,
      { refetchInterval: 60_000 },
    );

  useEffect(() => {
    if (
      !policies.billPay.canCreateIntake &&
      !policies.billPay.canCreateInvoice
    ) {
      clearAction();
      return () => clearAction();
    }
    setAction({
      label: "New Bill",
      items: [
        {
          label: "Add a Bill",
          description: "Upload or enter an invoice",
          onClick: () => router.push("/bill-pay/add"),
        },
        ...(policies.billPay.canCreateInvoice ? [{
          label: "Set Up Recurring Bill",
          description: "Track expected vendor invoices",
          onClick: () => router.push("/bill-pay/add-recurring"),
        }] : []),
      ],
      ...(policies.billPay.canViewMailboxConnections && {
        secondaryAction: {
          label: "Manage mailboxes",
          onClick: () => router.push("/bill-pay/settings?tab=mailboxes"),
        },
      }),
    });
    return () => clearAction();
  }, [
    router,
    setAction,
    clearAction,
    policies.billPay.canCreateIntake,
    policies.billPay.canCreateInvoice,
    policies.billPay.canViewMailboxConnections,
  ]);

  // Format the total bills amount
  const baseCurrency = summaryData?.legalEntity?.baseCurrency || "NGN";
  const formatter = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: baseCurrency,
  });
  const totalBillsAmount = summaryData?.metrics?.totalBills?.amount
    ? formatter.format(Number(summaryData.metrics.totalBills.amount))
    : "—";
  const periodFilter = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => router.push("/bill-pay/demo")}
        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] border border-[#087f70]/25 bg-[#f0faf8] text-[#087f70] hover:bg-[#e4f6f2] text-[13px] font-semibold transition-colors cursor-pointer"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Interactive Demo
      </button>
      {period === "custom" && (
        <div className="flex items-center gap-2">
          <DatePicker
            date={customStartDate}
            setDate={setCustomStartDate}
            placeholder="Start Date"
            className="w-[140px] h-9 border-black/[0.08] bg-white text-[#0b100e] rounded-[8px] text-[13px]"
            toDate={customEndDate}
          />
          <span className="text-[#84908a]">-</span>
          <DatePicker
            date={customEndDate}
            setDate={setCustomEndDate}
            placeholder="End Date"
            className="w-[140px] h-9 border-black/[0.08] bg-white text-[#0b100e] rounded-[8px] text-[13px]"
            fromDate={customStartDate}
          />
        </div>
      )}
      <div className="w-[160px]">
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="h-9 px-3 border-black/[0.08] bg-white text-[#0b100e] font-medium rounded-[8px] text-[13px] w-full">
            <SelectValue placeholder="Select period" />
          </SelectTrigger>
          <SelectContent className="rounded-[10px] border-black/[0.08] shadow-lg">
            <SelectItem value="this_month">This Month</SelectItem>
            <SelectItem value="last_month">Last Month</SelectItem>
            <SelectItem value="last_3_months">Last 3 Months</SelectItem>
            <SelectItem value="custom">Custom Range</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );

  const standardTabCounts = summaryData?.metrics
    ? {
        all: summaryData.metrics.totalBills?.count,
        awaiting: summaryData.metrics.awaitingApproval?.count,
        for_payment: summaryData.metrics.readyForPayment?.count,
        paid: summaryData.metrics.completed?.count,
      }
    : undefined;

  return (
    <div className="flex flex-col h-full pb-2">
      <div className="space-y-6 flex-1 flex flex-col min-h-0 overflow-hidden">
        <BillPayTabs
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          periodFilter={periodFilter}
          standardTabCounts={standardTabCounts}
        >
        {/* Multi-entity summary (only in read-only all-entities scope) */}
        {summaryData?.scope === "all" && (
          <div className="space-y-3" aria-label="Bills by currency">
            <p className="text-sm text-[#68726d]">
              All legal entities · Read-only
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {summaryData.totalsByCurrency?.map(
                (
                  group: NonNullable<
                    BillPayDashboardSummary["totalsByCurrency"]
                  >[number],
                ) => (
                  <div
                    key={group.currency}
                    className="rounded-xl border bg-white p-4"
                  >
                    <p className="text-sm font-semibold">{group.currency}</p>
                    <p className="mt-2 text-xl font-semibold">
                      {new Intl.NumberFormat(undefined, {
                        style: "currency",
                        currency: group.currency,
                      }).format(Number(group.metrics.totalBills.amount))}
                    </p>
                    <p className="text-xs text-[#68726d]">
                      {group.metrics.totalBills.count} bills
                    </p>
                  </div>
                ),
              )}
            </div>
            <div className="divide-y rounded-xl border bg-white">
              {summaryData.entityBreakdowns?.map(
                (row: BillPayDashboardSummary) => (
                  <div
                    key={row.legalEntity.legalEntityId}
                    className="flex justify-between gap-3 p-3 text-sm"
                  >
                    <span>
                      {row.legalEntity.code} · {row.legalEntity.legalName}
                    </span>
                    <span>
                      {new Intl.NumberFormat(undefined, {
                        style: "currency",
                        currency: row.legalEntity.baseCurrency,
                      }).format(Number(row.metrics.totalBills.amount))}
                    </span>
                  </div>
                ),
              )}
            </div>
          </div>
        )}

        </BillPayTabs>

        {/* TODO: Uncomment when backend delivers email-configuration endpoints */}
        {/* {policies.billPay.canManageConfiguration && <ConfigureEmailModal open={showConfigureEmail} onOpenChange={setShowConfigureEmail} />} */}
      </div>
    </div>
  );
}

export default withPermissions(BillPayPage, [
  { resource: "bill_pay.invoice", action: "view" },
  { resource: "bill_pay.intake", action: "view" },
]);
