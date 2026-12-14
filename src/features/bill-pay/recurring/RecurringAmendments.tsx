"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import type {
  RecurringProfile,
  RecurringCadence,
} from "@/queries/bill-pay/recurring";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { PurchaseOrderPicker } from "./PurchaseOrderPicker";
import {
  useRecurringAmendments,
  useRecurringAmendment,
  useCreateRecurringAmendment,
  useRecurringAmendmentDecision,
} from "./queries";
export function RecurringAmendments({
  profile,
}: {
  profile: RecurringProfile;
}) {
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState("");
  const permissions = useAuthorizationPolicies().billPay;
  const list = useRecurringAmendments(profile.recurringBillId, open);
  return (
    <div className="space-y-3 border-t pt-4">
      <Button variant="outline" onClick={() => setOpen(!open)}>
        {open ? "Hide future changes" : "Future agreement changes"}
      </Button>
      {open && (
        <>
          <p className="text-sm text-gray-600">
            Approved changes apply only after all generated periods. Existing
            cycles retain their approved terms.
          </p>
          {permissions.canEditInvoice && (
            <AmendmentForm profile={profile} onSaved={setSelected} />
          )}
          {list.isPending ? (
            <p>Loading changes…</p>
          ) : list.isError ? (
            <p role="alert">
              Could not load changes.{" "}
              <button className="underline" onClick={() => void list.refetch()}>
                Retry
              </button>
            </p>
          ) : (
            <>
              {!list.data.data.length && (
                <p className="text-sm">No amendments.</p>
              )}
              <ul className="space-y-2">
                {list.data.data.map((item) => (
                  <li key={item.recurringBillAmendmentId}>
                    <button
                      className="text-sm underline"
                      onClick={() => setSelected(item.recurringBillAmendmentId)}
                    >
                      {item.createdAt.slice(0, 10)} ·{" "}
                      {item.status.replaceAll("_", " ")}
                    </button>
                  </li>
                ))}
              </ul>
              {list.data.meta.totalCount > 20 && (
                <p className="text-sm">Showing the latest 20 changes.</p>
              )}
            </>
          )}
          {selected && (
            <AmendmentDecision
              key={selected}
              id={profile.recurringBillId}
              amendmentId={selected}
            />
          )}
        </>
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
  const [show, setShow] = useState(false),
    mutation = useCreateRecurringAmendment();
  const [firstBillingDate, setDate] = useState(""),
    [reason, setReason] = useState("");
  const [description, setDescription] = useState(profile.description),
    [reference, setReference] = useState(profile.billingReference || "");
  const [cadence, setCadence] = useState<RecurringCadence>(profile.cadence),
    [endDate, setEndDate] = useState(profile.endDate || "");
  const [amount, setAmount] = useState(profile.expectedAmount || ""),
    [tolerance, setTolerance] = useState(profile.variancePercent || "");
  const [po, setPo] = useState(profile.purchaseOrderId || "");
  const field = "block w-full rounded border p-2 mt-1";
  return (
    <div className="space-y-3">
      <Button variant="outline" onClick={() => setShow(!show)}>
        {show ? "Close amendment form" : "Propose future terms"}
      </Button>
      {show && (
        <form
          className="space-y-3 rounded-xl border p-4 text-sm"
          onSubmit={async (e) => {
            e.preventDefault();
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
          <label className="block">
            First billing date under new terms
            <input
              className={field}
              type="date"
              required
              value={firstBillingDate}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="block">
            Reason for change
            <textarea
              className={field}
              required
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <label className="block">
            Schedule name
            <input
              className={field}
              required
              maxLength={255}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label className="block">
            Billing reference
            <input
              className={field}
              maxLength={255}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <label className="block">
            Frequency
            <select
              className={field}
              value={cadence}
              onChange={(e) => setCadence(e.target.value as RecurringCadence)}
            >
              {["weekly", "monthly", "quarterly", "yearly"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block">
            End date
            <input
              className={field}
              type="date"
              min={firstBillingDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
          <label className="block">
            Expected amount ({profile.currency})
            <input
              className={field}
              inputMode="decimal"
              pattern="[0-9]+(\.[0-9]{1,4})?"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="block">
            Tolerance (%)
            <input
              className={field}
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
            />
          </label>
          <PurchaseOrderPicker
            entityId={profile.legalEntityId}
            vendorId={profile.vendorId}
            value={po}
            onChange={setPo}
          />
          <Button
            disabled={
              mutation.isPending || !reason.trim() || !description.trim()
            }
          >
            Submit amendment for approval
          </Button>
        </form>
      )}
    </div>
  );
}
function AmendmentDecision({
  id,
  amendmentId,
}: {
  id: string;
  amendmentId: string;
}) {
  const query = useRecurringAmendment(id, amendmentId),
    mutation = useRecurringAmendmentDecision();
  const permissions = useAuthorizationPolicies().billPay,
    [reason, setReason] = useState("");
  if (query.isPending) return <p>Loading amendment…</p>;
  if (query.isError)
    return (
      <p role="alert">
        Could not load amendment.{" "}
        <button onClick={() => void query.refetch()}>Retry</button>
      </p>
    );
  const value = query.data;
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
    <div className="space-y-3 rounded-xl bg-gray-50 p-4 text-sm">
      <h3 className="font-semibold">
        {value.status.replaceAll("_", " ")} · From{" "}
        {value.terms.firstBillingDate}
      </h3>
      <p>Change reason: {value.reason}</p>
      <dl className="grid grid-cols-2 gap-2">
        {Object.entries(value.terms).map(([key, v]) => (
          <div key={key}>
            <dt className="text-gray-500">{key.replace(/([A-Z])/g, " $1")}</dt>
            <dd className="break-all">{v ?? "None"}</dd>
          </div>
        ))}
      </dl>
      {value.decisionReason && <p>Decision: {value.decisionReason}</p>}
      {value.status === "pending_approval" && (
        <div className="flex flex-wrap gap-2 items-center">
          {permissions.canApproveInvoice && (
            <>
              <label>
                Decision reason
                <input
                  className="ml-2 rounded border p-2"
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <Button
                disabled={mutation.isPending}
                onClick={() => void decide("approve")}
              >
                Approve
              </Button>
              <Button
                variant="outline"
                disabled={mutation.isPending || !reason.trim()}
                onClick={() => void decide("reject")}
              >
                Reject
              </Button>
            </>
          )}
          {permissions.canEditInvoice && (
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => void decide("withdraw")}
            >
              Withdraw
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
