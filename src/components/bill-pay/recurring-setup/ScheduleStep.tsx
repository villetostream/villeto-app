"use client";

import { useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { computeUpcomingScheduledCycles } from "@/components/bill-pay/recurring-schedule-helpers";
import { PurchaseOrderPicker } from "@/features/bill-pay/recurring/PurchaseOrderPicker";
import {
  formatIsoDate,
  parseIsoDate,
} from "@/features/bill-pay/recurring/format";
import type { RecurringCadence } from "@/queries/bill-pay/recurring";
import {
  CADENCE_OPTIONS,
  type RecurringSetupState,
} from "./use-recurring-setup";

const fieldClass =
  "mt-1.5 h-10 w-full rounded-[10px] border border-black/10 bg-white px-3 text-sm text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none";

export function ScheduleStep({ state: s }: { state: RecurringSetupState }) {
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [noEndDate, setNoEndDate] = useState(!s.endDate);

  const vendorList = s.vendors.data?.vendors || [];
  const selectedVendor = vendorList.find((v) => v.vendorId === s.vendorId);
  const filteredVendors = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return vendorList;
    return vendorList.filter((v) => v.name.toLowerCase().includes(q));
  }, [vendorList, supplierSearch]);

  const parsedFirstDate = useMemo(() => parseIsoDate(s.firstDate), [s.firstDate]);
  const parsedEndDate = useMemo(() => parseIsoDate(s.endDate), [s.endDate]);
  const upcomingCycles = useMemo(
    () => computeUpcomingScheduledCycles(parsedFirstDate, s.cadence, 3),
    [parsedFirstDate, s.cadence],
  );

  return (
    <section className="space-y-5 text-[#10231d]">
      <div>
        <h2 className="text-base font-bold text-[#10231d]">
          Schedule &amp; supplier
        </h2>
        <p className="mt-0.5 text-xs text-[#68726d]">
          Choose whether each period expects a supplier invoice or generates an
          internal bill.
        </p>
      </div>

      {s.entity.entities.isError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          Could not load legal entities.{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void s.entity.entities.refetch()}
          >
            Retry
          </button>
        </div>
      )}

      {!s.entity.entities.workspaceEnabled &&
        !s.profile &&
        s.entity.options.length > 1 && (
          <div className="rounded-2xl border border-black/[0.08] bg-white p-4">
            <label className="block text-xs font-semibold text-[#10231d]">
              Legal entity <span className="text-red-500">*</span>
            </label>
            <Select
              value={s.selectedEntityId}
              onValueChange={(val) => s.entity.setChoice(val)}
            >
              <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-sm">
                <SelectValue placeholder="Choose a legal entity" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {s.entity.options.map((e) => (
                  <SelectItem key={e.legalEntityId} value={e.legalEntityId}>
                    {e.legalName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

      {!s.selectedEntityId && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
        >
          Select one active legal entity in the workspace header to create a
          recurring agreement.
        </p>
      )}

      {/* Billing Mode Selection Cards */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#10231d]">
          Billing mode <span className="text-red-500">*</span>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => s.setBillingMode("invoice_driven")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              s.billingMode === "invoice_driven"
                ? "border-[#087f70] bg-[#f0faf8] ring-1 ring-[#087f70]/20"
                : "border-black/[0.08] bg-white hover:border-gray-300"
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                s.billingMode === "invoice_driven"
                  ? "bg-[#087f70] text-white"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#10231d]">
                Expect supplier invoices
              </p>
              <p className="mt-0.5 text-xs text-[#68726d]">
                Wait for supplier invoices to arrive in Standard Bills and match
                against each expected cycle.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => s.setBillingMode("schedule_generated")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              s.billingMode === "schedule_generated"
                ? "border-[#087f70] bg-[#f0faf8] ring-1 ring-[#087f70]/20"
                : "border-black/[0.08] bg-white hover:border-gray-300"
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                s.billingMode === "schedule_generated"
                  ? "bg-[#087f70] text-white"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#10231d]">
                Generate internal bills
              </p>
              <p className="mt-0.5 text-xs text-[#68726d]">
                Automatically generate one draft internal bill per due period
                when no monthly invoice is sent (e.g. rent).
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Supplier & Agreement Identity */}
      <div className="grid gap-4 rounded-2xl border border-black/[0.08] bg-white p-4 sm:grid-cols-2 sm:p-5">
        <div className="sm:col-span-2">
          <label
            htmlFor="recurring-schedule-name"
            className="block text-xs font-semibold text-[#10231d]"
          >
            Schedule name <span className="text-red-500">*</span>
          </label>
          <input
            id="recurring-schedule-name"
            className={fieldClass}
            value={s.description}
            maxLength={255}
            onChange={(e) => s.setDescription(e.target.value)}
            required
            placeholder="e.g. Monthly office maintenance or HQ rent"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#10231d]">
            Supplier <span className="text-red-500">*</span>
          </label>
          <Popover open={supplierOpen} onOpenChange={setSupplierOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                disabled={s.vendors.isLoading || !s.selectedEntityId}
                className="mt-1.5 h-10 w-full justify-between rounded-[10px] border-black/10 bg-white px-3 text-left text-sm font-normal text-[#10231d] hover:bg-gray-50 disabled:opacity-60"
              >
                <span className="truncate">
                  {s.vendors.isLoading ? (
                    <span className="inline-flex items-center gap-1.5 text-[#68726d]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading
                      suppliers…
                    </span>
                  ) : selectedVendor ? (
                    <span className="font-medium">{selectedVendor.name}</span>
                  ) : (
                    <span className="text-[#68726d]">Choose a supplier</span>
                  )}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[var(--radix-popover-trigger-width)] min-w-[260px] rounded-xl border border-black/[0.08] p-2 shadow-lg"
            >
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                <input
                  type="search"
                  value={supplierSearch}
                  onChange={(e) => setSupplierSearch(e.target.value)}
                  placeholder="Search suppliers…"
                  className="h-8.5 w-full rounded-lg border border-black/10 bg-[#fbfcfb] pl-8 pr-2.5 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
                />
              </div>
              <div className="max-h-56 space-y-0.5 overflow-y-auto">
                {filteredVendors.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#68726d]">
                    No matching suppliers found.
                  </p>
                ) : (
                  filteredVendors.map((v) => {
                    const active = v.vendorId === s.vendorId;
                    return (
                      <button
                        key={v.vendorId}
                        type="button"
                        onClick={() => {
                          s.setVendorId(v.vendorId);
                          s.setPurchaseOrderId("");
                          s.setSelectedPo(null);
                          s.setPoRequired(false);
                          setSupplierOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? "bg-[#f0faf8] font-semibold text-[#087f70]"
                            : "text-[#10231d] hover:bg-gray-50"
                        }`}
                      >
                        <span className="truncate">{v.name}</span>
                        {active && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#087f70]" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div>
          <label
            htmlFor="recurring-billing-ref"
            className="block text-xs font-semibold text-[#10231d]"
          >
            Billing or account reference
          </label>
          <input
            id="recurring-billing-ref"
            className={fieldClass}
            value={s.billingReference}
            maxLength={255}
            onChange={(e) => s.setBillingReference(e.target.value)}
            placeholder="Supplier account or billing ID"
          />
          <p className="mt-1 text-[11px] text-[#68726d]">
            {s.billingMode === "schedule_generated"
              ? "Approval confirms this reference to flag late supplier invoices for manual disposition."
              : "Approval confirms this reference. Finance verifies it on each invoice before automatic linking."}
          </p>
        </div>
      </div>

      {s.vendors.isError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          Could not load suppliers.{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void s.vendors.refetch()}
          >
            Retry
          </button>
        </div>
      )}

      {/* Cadence & Dates */}
      <div className="space-y-4 rounded-2xl border border-black/[0.08] bg-white p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              Frequency <span className="text-red-500">*</span>
            </label>
            <Select
              value={s.cadence}
              onValueChange={(val) => s.setCadence(val as RecurringCadence)}
              disabled={s.lockSchedule}
            >
              <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-sm">
                <SelectValue placeholder="Select frequency" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {CADENCE_OPTIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#10231d]">
              First billing date <span className="text-red-500">*</span>
            </label>
            <div className="mt-1.5">
              <DatePicker
                date={parsedFirstDate}
                setDate={(d) => s.setFirstDate(formatIsoDate(d))}
                placeholder="Pick first date"
                disabled={s.lockSchedule}
                className="rounded-[10px] border-black/10"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[#10231d]">
                End date
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#68726d]">
                <Checkbox
                  checked={noEndDate}
                  onCheckedChange={(checked) => {
                    const next = Boolean(checked);
                    setNoEndDate(next);
                    if (next) s.setEndDate("");
                  }}
                  className="data-[state=checked]:bg-[#087f70] data-[state=checked]:border-[#087f70]"
                />
                Ongoing
              </label>
            </div>
            <div className="mt-1.5">
              <DatePicker
                date={noEndDate ? undefined : parsedEndDate}
                setDate={(d) => {
                  setNoEndDate(!d);
                  s.setEndDate(formatIsoDate(d));
                }}
                fromDate={parsedFirstDate}
                placeholder={noEndDate ? "No end date" : "Pick end date"}
                disabled={noEndDate}
                className="rounded-[10px] border-black/10"
              />
            </div>
          </div>
        </div>

        {upcomingCycles.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f9fbfa] border border-black/[0.05] px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#10231d]">
              <CalendarClock className="h-3.5 w-3.5 text-[#087f70]" />
              Upcoming cycles:
            </span>
            {upcomingCycles.map((cycle) => (
              <span
                key={`${cycle.label}-${cycle.dateLabel}`}
                className="rounded-full bg-white border border-black/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-[#52605b]"
              >
                {cycle.label} · {cycle.dateLabel}
              </span>
            ))}
          </div>
        )}
      </div>

      <PurchaseOrderPicker
        key={`${s.selectedEntityId}-${s.vendorId}`}
        entityId={s.selectedEntityId}
        vendorId={s.vendorId}
        value={s.purchaseOrderId}
        onChange={s.setPurchaseOrderId}
        onSelectPo={s.setSelectedPo}
        onEnabledChange={s.setPoRequired}
      />
    </section>
  );
}
