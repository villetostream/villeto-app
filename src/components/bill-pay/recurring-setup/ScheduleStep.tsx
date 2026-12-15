"use client";
import type { RecurringCadence } from "@/queries/bill-pay/recurring";
import { PurchaseOrderPicker } from "@/features/bill-pay/recurring/PurchaseOrderPicker";
import {
  CADENCE_OPTIONS,
  type RecurringSetupState,
} from "./use-recurring-setup";
const input =
  "mt-1 w-full rounded-[10px] border border-black/10 bg-white px-3 py-2.5 text-sm focus:border-[#087f70] focus:outline-none";
export function ScheduleStep({ state: s }: { state: RecurringSetupState }) {
  return (
    <section className="space-y-5 text-[#10231d]">
      <div>
        <h2 className="font-bold">Schedule and supplier</h2>
        <p className="mt-1 text-sm text-[#68726d]">
          Choose whether each period expects a supplier invoice or generates an internal bill.
        </p>
      </div>
      {s.entity.entities.isError && (
        <p role="alert" className="text-red-700">
          Could not load legal entities.{" "}
          <button
            type="button"
            onClick={() => void s.entity.entities.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      {!s.entity.entities.workspaceEnabled &&
        !s.profile &&
        s.entity.options.length > 1 && (
          <label className="block text-sm font-semibold">
            Legal entity
            <select
              className={input}
              value={s.selectedEntityId}
              onChange={(e) => s.entity.setChoice(e.target.value)}
              required
            >
              <option value="">Choose a legal entity</option>
              {s.entity.options.map((e) => (
                <option value={e.legalEntityId} key={e.legalEntityId}>
                  {e.legalName}
                </option>
              ))}
            </select>
          </label>
        )}
      {!s.selectedEntityId && (
        <p role="status" className="text-sm text-amber-800">
          Select one active legal entity to create a recurring agreement.
        </p>
      )}
      <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">
          Billing mode
          <select
            className={input}
            value={s.billingMode}
            onChange={(e) =>
              s.setBillingMode(
                e.target.value as "invoice_driven" | "schedule_generated",
              )
            }
          >
            <option value="invoice_driven">Expect supplier invoices</option>
            <option value="schedule_generated">Generate internal bills</option>
          </select>
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Schedule name
          <input
            className={input}
            value={s.description}
            maxLength={255}
            onChange={(e) => s.setDescription(e.target.value)}
            required
            placeholder="Monthly maintenance"
          />
        </label>
        <label className="text-sm font-semibold">
          Supplier
          <select
            className={input}
            value={s.vendorId}
            required
            onChange={(e) => {
              s.setVendorId(e.target.value);
              s.setPurchaseOrderId("");
              s.setPoRequired(false);
            }}
            disabled={s.vendors.isLoading || !s.selectedEntityId}
          >
            <option value="">Choose a supplier</option>
            {s.vendors.data?.vendors.map((v) => (
              <option key={v.vendorId} value={v.vendorId}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Billing or account reference
          <input
            className={input}
            value={s.billingReference}
            maxLength={255}
            onChange={(e) => s.setBillingReference(e.target.value)}
            placeholder="Supplier account or billing reference"
          />
          <span className="mt-1 block text-xs font-normal text-[#68726d]">
            {s.billingMode === "schedule_generated"
              ? "Approval confirms this reference. Finance uses it to identify later supplier invoices for manual disposition."
              : "Approval confirms this reference. Finance verifies it on each invoice before automatic linking."}
          </span>
        </label>
      </div>
      {s.vendors.isError && (
        <p role="alert" className="text-sm text-red-700">
          Could not load suppliers.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void s.vendors.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-3">
        <label className="text-sm font-semibold">
          Frequency
          <select
            className={input}
            value={s.cadence}
            onChange={(e) => s.setCadence(e.target.value as RecurringCadence)}
            disabled={s.lockSchedule}
          >
            {CADENCE_OPTIONS.map((c) => (
              <option value={c.value} key={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          First billing date
          <input
            className={input}
            type="date"
            value={s.firstDate}
            onChange={(e) => s.setFirstDate(e.target.value)}
            required
            disabled={s.lockSchedule}
          />
        </label>
        <label className="text-sm font-semibold">
          End date (optional)
          <input
            className={input}
            type="date"
            min={s.firstDate}
            value={s.endDate}
            onChange={(e) => s.setEndDate(e.target.value)}
          />
        </label>
      </div>
      <PurchaseOrderPicker
        key={`${s.selectedEntityId}-${s.vendorId}`}
        entityId={s.selectedEntityId}
        vendorId={s.vendorId}
        value={s.purchaseOrderId}
        onChange={s.setPurchaseOrderId}
        onEnabledChange={s.setPoRequired}
      />
    </section>
  );
}
