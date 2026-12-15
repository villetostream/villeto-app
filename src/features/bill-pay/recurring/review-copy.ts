import type { ReviewDetail } from './types';

const reasons: Record<string, string> = {
  verified_reference_missing: "No verified recurring reference",
  linked_invoice_evidence_changed: "Linked invoice evidence changed",
  invoice_not_ready: "Invoice is not ready for matching",
  service_period_missing: "Service period is missing",
  ambiguous_cycles: "More than one cycle matches",
  no_active_cycle: "No active cycle matches this reference and period",
  approved_cycle_unavailable: "An approved cycle is unavailable",
  identity_duplicate_or_competing_invoice:
    "Identity, duplicate, or competing-invoice conflict",
  amount_outside_rule: "Amount needs Finance review",
  finance_dismissed_match: "Finance previously dismissed this match",
  po_authority_blocked: "The purchase order is no longer eligible",
  processing_failed: "Matching could not finish",
  verified_reference_match: "Verified reference and cycle matched",
  finance_confirmed_match: "Finance confirmed the association",
  finance_requested_recheck: "Finance requested another evaluation",
  finance_dismissed_recurring: "Finance dismissed this recurring association",
  existing_finance_link: "Existing Finance association retained",
  settled_link_preserved: "Existing association retained after payment",
  invoice_unavailable: "Invoice is unavailable",
  same_purchase_order: "Same purchase order",
  exact_service_period: "Exact service period",
  same_vendor_and_entity: "Same supplier and legal entity",
  verified_recurring_reference: "Verified recurring billing reference",
  amount_within_rule: "Amount within the approved tolerance",
  supplier_invoice_after_internal_bill:
    "A generated internal bill already claims this service cycle",
};
export const reasonLabel = (reason: string) =>
  reasons[reason] || reason.replaceAll("_", " ");
export const hasActiveInternalBillHold = (
  review?: Pick<ReviewDetail, 'reasonCodes' | 'internalBills'>,
) =>
  Boolean(
    review?.reasonCodes.includes('supplier_invoice_after_internal_bill') &&
      review.internalBills.some((bill) =>
        ['draft', 'pending_approval', 'approved'].includes(bill.status),
      ),
  );
export function validateRecurringEvidence(
  reference: string,
  start: string,
  end: string,
  note: string,
): string | null {
  if (!reference.trim() || !start || !end || !note.trim())
    return "Enter a billing reference, full service period, and verification note.";
  if (end < start) return "Service period end must be on or after its start.";
  return null;
}
