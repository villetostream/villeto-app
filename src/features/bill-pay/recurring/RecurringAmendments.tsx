"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarClock, ChevronDown, ChevronUp, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  formatAmountWithCommas,
  stripAmountCommas,
} from "@/components/bill-pay/recurring-schedule-helpers";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import type {
  RecurringProfile,
  RecurringCadence,
} from "@/queries/bill-pay/recurring";
import { getApiErrorMessage } from "@/lib/types/api-error";
import {
  formatCurrency,
  formatDate,
  formatIsoDate,
  parseIsoDate,
} from "./format";
import { PurchaseOrderPicker } from "./PurchaseOrderPicker";
import {
  useRecurringAmendments,
  useRecurringAmendment,
  useCreateRecurringAmendment,
  useRecurringAmendmentDecision,
} from "./queries";

const fieldClass =
  "mt-1.5 h-10 w-full rounded-[10px] border border-black/10 bg-white px-3 text-sm text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none";

export function RecurringAmendments({
  profile,
}: {
  profile: RecurringProfile;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const permissions = useAuthorizationPolicies().billPay;
  const list = useRecurringAmendments(profile.recurringBillId, open);

  return (
    <div className="space-y-3 border-t border-gray-100 pt-4">
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(!open)}
        className="h-9 gap-1.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#10231d]"
      >
        <CalendarClock className="h-3.5 w-3.5 text-[#087f70]" />
        {open ? "Hide future changes" : "Future agreement changes"}
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
        )}
      </Button>

      {open && (
        <div className="space-y-4">
          <p className="text-xs text-[#68726d]">
            Approved changes apply only after all generated periods. Existing
            cycles retain their approved terms.
          </p>

          {permissions.canEditInvoice && (
            <AmendmentForm profile={profile} onSaved={setSelected} />
          )}

          {list.isPending ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-[#68726d]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading changes…
            </p>
          ) : list.isError ? (
            <p role="alert" className="text-xs text-red-700">
              Could not load changes.{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => void list.refetch()}
              >
                Retry
              </button>
            </p>
          ) : (
            <div className="space-y-2">
              {!list.data.data.length && (
                <p className="rounded-xl border border-dashed border-gray-200 p-4 text-xs text-[#68726d]">
                  No amendments recorded yet.
                </p>
              )}
              {list.data.data.length > 0 && (
                <div className="space-y-1.5">
                  {list.data.data.map((item) => {
                    const isSelected = selected === item.recurringBillAmendmentId;
                    return (
                      <button
                        key={item.recurringBillAmendmentId}
                        type="button"
                        onClick={() => setSelected(item.recurringBillAmendmentId)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                          isSelected
                            ? "border-[#087f70] bg-[#f0faf8]"
                            : "border-black/[0.06] bg-white hover:bg-gray-50"
                        }`}
                      >
                        <span className="font-semibold text-[#10231d]">
                          Submitted {formatDate(item.createdAt)}
                        </span>
                        <StatusBadge status={item.status} />
                      </button>
                    );
                  })}
                </div>
              )}
              {list.data.meta.totalCount > 20 && (
                <p className="text-[11px] text-[#68726d]">
                  Showing the latest 20 changes.
                </p>
              )}
            </div>
          )}

          {selected && (
            <AmendmentDecision
              key={selected}
              id={profile.recurringBillId}
              currency={profile.currency}
              amendmentId={selected}
            />
          )}
        </div>
      )}
    </div>
  );
}

function AmendmentForm({
  profile,
  onSaved,
}: {
  profile: RecurringProfile;
  onSaved: (id: string) => void;
}) {
  const [show, setShow] = useState(false);
  const mutation = useCreateRecurringAmendment();
  const [firstBillingDate, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState(profile.description);
  const [reference, setReference] = useState(profile.billingReference || "");
  const [cadence, setCadence] = useState<RecurringCadence>(profile.cadence);
  const [endDate, setEndDate] = useState(profile.endDate || "");
  const [amount, setAmount] = useState(profile.expectedAmount || "");
  const [tolerance, setTolerance] = useState(profile.variancePercent || "");
  const [po, setPo] = useState(profile.purchaseOrderId || "");

  const parsedFirst = parseIsoDate(firstBillingDate);
  const parsedEnd = parseIsoDate(endDate);

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setShow(!show)}
        className="h-8.5 gap-1.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#087f70]"
      >
        <Plus className="h-3.5 w-3.5" />
        {show ? "Close amendment form" : "Propose future terms"}
      </Button>

      {show && (
        <form
          className="space-y-4 rounded-2xl border border-black/[0.08] bg-[#fbfcfb] p-4 sm:p-5 text-xs"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!firstBillingDate) {
              toast.error("Select the effective billing date for the new terms.");
              return;
            }
            try {
              const saved = await mutation.mutateAsync({
                id: profile.recurringBillId,
                expectedVersion: profile.version,
                firstBillingDate,
                reason: reason.trim(),
                description: description.trim(),
                billingReference: reference.trim() || null,
                cadence,
                endDate: endDate || null,
                expectedAmount: amount || null,
                variancePercent: tolerance === "" ? null : Number(tolerance),
                purchaseOrderId: po || null,
              });
              toast.success("Future terms submitted for approval");
              setShow(false);
              onSaved(saved.recurringBillAmendmentId);
            } catch (error) {
              toast.error(
                getApiErrorMessage(error, "Could not submit the amendment."),
              );
            }
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#10231d]">
                First billing date under new terms{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="mt-1.5">
                <DatePicker
                  date={parsedFirst}
                  setDate={(d) => setDate(formatIsoDate(d))}
                  placeholder="Pick effective date"
                  className="rounded-[10px] border-black/10 bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#10231d]">
                End date (optional)
              </label>
              <div className="mt-1.5">
                <DatePicker
                  date={parsedEnd}
                  setDate={(d) => setEndDate(formatIsoDate(d))}
                  fromDate={parsedFirst}
                  placeholder="No end date"
                  className="rounded-[10px] border-black/10 bg-white"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#10231d]">
                Reason for change <span className="text-red-500">*</span>
              </label>
              <textarea
                className="mt-1.5 min-h-20 w-full rounded-[10px] border border-black/10 bg-white p-3 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
                required
                maxLength={1000}
                value={reason}
                placeholder="Explain why future terms are being amended"
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div>
              <label className="block font-semibold text-[#10231d]">
                Schedule name <span className="text-red-500">*</span>
              </label>
              <input
                className={fieldClass}
                required
                maxLength={255}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div>
              <label className="block font-semibold text-[#10231d]">
                Billing reference
              </label>
              <input
                className={fieldClass}
                maxLength={255}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>

            <div>
              <label className="block font-semibold text-[#10231d]">
                Frequency
              </label>
              <Select
                value={cadence}
                onValueChange={(v) => setCadence(v as RecurringCadence)}
              >
                <SelectTrigger className="mt-1.5 h-10 w-full rounded-[10px] border-black/10 bg-white text-sm capitalize">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(["weekly", "monthly", "quarterly", "yearly"] as const).map(
                    (c) => (
                      <SelectItem key={c} value={c} className="capitalize">
                        {c}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block font-semibold text-[#10231d]">
                Expected amount ({profile.currency})
              </label>
              <input
                className={fieldClass}
                inputMode="decimal"
                value={amount ? formatAmountWithCommas(amount) : ""}
                placeholder="Leave blank for variable"
                onChange={(e) => {
                  const raw = stripAmountCommas(e.target.value);
                  if (raw === "" || /^[0-9]+(\.[0-9]{0,4})?$/.test(raw)) {
                    setAmount(raw);
                  }
                }}
              />
            </div>

            <div>
              <label className="block font-semibold text-[#10231d]">
                Tolerance (%)
              </label>
              <input
                className={fieldClass}
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value)}
              />
            </div>
          </div>

          <PurchaseOrderPicker
            entityId={profile.legalEntityId}
            vendorId={profile.vendorId}
            value={po}
            onChange={setPo}
          />

          <Button
            type="submit"
            disabled={
              mutation.isPending ||
              !firstBillingDate ||
              !reason.trim() ||
              !description.trim()
            }
            className="h-9.5 rounded-[10px] bg-[#087f70] px-5 text-xs font-semibold text-white hover:bg-[#076b5e]"
          >
            {mutation.isPending ? "Submitting…" : "Submit amendment for approval"}
          </Button>
        </form>
      )}
    </div>
  );
}

function AmendmentDecision({
  id,
  currency,
  amendmentId,
}: {
  id: string;
  currency: string;
  amendmentId: string;
}) {
  const query = useRecurringAmendment(id, amendmentId);
  const mutation = useRecurringAmendmentDecision();
  const permissions = useAuthorizationPolicies().billPay;
  const [reason, setReason] = useState("");

  if (query.isPending) {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-[#68726d]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading amendment…
      </p>
    );
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-xs text-red-700">
        Could not load amendment.{" "}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => void query.refetch()}
        >
          Retry
        </button>
      </p>
    );
  }

  const value = query.data;
  const t = value.terms;
  const formattedTerms: Array<[string, string]> = [
    ["Effective from", formatDate(t.firstBillingDate)],
    ["Schedule name", t.description],
    ["Frequency", t.cadence.charAt(0).toUpperCase() + t.cadence.slice(1)],
    ["End date", t.endDate ? formatDate(t.endDate) : "Ongoing"],
    [
      "Expected amount",
      t.expectedAmount ? formatCurrency(t.expectedAmount, currency) : "Variable",
    ],
    ["Tolerance", t.variancePercent ? `±${t.variancePercent}%` : "Exact"],
    ["Billing reference", t.billingReference || "None"],
    ["Purchase order", t.purchaseOrderId || "Standalone"],
  ];

  async function decide(action: "approve" | "reject" | "withdraw") {
    try {
      await mutation.mutateAsync({
        id,
        amendmentId,
        action: action === "withdraw" ? "withdraw" : "approval-decisions",
        expectedVersion: value.version,
        ...(action === "withdraw"
          ? {}
          : { decision: action, reason: reason.trim() || undefined }),
      });
      toast.success("Amendment decision saved");
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not save amendment decision."),
      );
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-black/[0.06] bg-[#fbfcfb] p-4 sm:p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-[#10231d]">
            Proposed Terms · From {formatDate(t.firstBillingDate)}
          </h3>
          <StatusBadge status={value.status} />
        </div>
      </div>

      <p className="text-[#52605b]">
        <strong className="text-[#10231d]">Change reason:</strong> {value.reason}
      </p>

      <dl className="grid gap-3 rounded-xl border border-black/[0.05] bg-white p-4 sm:grid-cols-2">
        {formattedTerms.map(([label, val]) => (
          <div key={label}>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#68726d]">
              {label}
            </dt>
            <dd className="mt-0.5 break-all text-xs font-semibold text-[#10231d]">
              {val}
            </dd>
          </div>
        ))}
      </dl>

      {value.decisionReason && (
        <p className="rounded-lg bg-white border border-black/[0.06] px-3 py-2 text-[#52605b]">
          <strong className="text-[#10231d]">Decision note:</strong>{" "}
          {value.decisionReason}
        </p>
      )}

      {value.status === "pending_approval" && (
        <div className="flex flex-wrap items-end gap-2.5 pt-1">
          {permissions.canApproveInvoice && (
            <>
              <div className="min-w-[200px] flex-1">
                <label className="block font-semibold text-[#10231d]">
                  Decision reason
                </label>
                <input
                  className="mt-1 h-9 w-full rounded-[10px] border border-black/10 bg-white px-3 text-xs focus:border-[#087f70] focus:outline-none"
                  maxLength={1000}
                  value={reason}
                  placeholder="Required for rejection"
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="sm"
                disabled={mutation.isPending}
                onClick={() => void decide("approve")}
                className="h-9 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
              >
                Approve
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={mutation.isPending || !reason.trim()}
                onClick={() => void decide("reject")}
                className="h-9 rounded-[10px] border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Reject
              </Button>
            </>
          )}
          {permissions.canEditInvoice && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => void decide("withdraw")}
              className="h-9 rounded-[10px] border-black/10 px-4 text-xs font-semibold text-[#52605b]"
            >
              Withdraw
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
