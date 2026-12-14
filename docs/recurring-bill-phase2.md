# Recurring Bill Pay Phase 2 integration

Local frontend branch: `feature/recurring-bill-phase2-ui`, based on main
`8197f4f`. Requires backend `feature/recurring-bill-v1`, including migrations
through 179660 and the recurring matching worker. Source integration and local
checks are complete; authenticated browser acceptance and deployment are pending.

## Screens and behavior

- Existing recurring setup saves draft agreements with a supplier, billing
  reference, optional issued PO, dates, expected amount, and tolerance. It no
  longer displays payment or approval settings that the create API cannot save.
- Agreement detail permits draft/rejected editing and submission. Pending
  decisions require approval permission. Configuration permissions govern the
  per-entity creator-approval toggle. Active/paused changes use future amendments
  with separate approval; generated periods retain their terms.
- Standard Bill detail opens recurring evidence only when requested. Finance
  can attest the full service period and supplier account/billing reference on
  unapproved invoices. Linked evidence cannot be edited from this panel.
- `/bill-pay/recurring-reviews` lists Finance exceptions and offers one selected
  evidence panel, recheck, and dismissal. It is linked from the Recurring Bills
  tab. Supplier invoices remain in Standard Bills throughout.
- Existing card-subscription UI is unchanged. Internal bill generation and
  contract-backed workflows remain outside this phase.

## API and query shape

- Reviews and PO choices use 20-row summary requests. Invoice detail, amendment
  terms, and invoice candidates load only when opened. No table row makes an
  invoice-detail request.
- Pending selected review details refresh every five seconds in the foreground.
  Other statuses and closed details do not poll.
- Reads use workspace-generation query keys, request cancellation, entity scope,
  and supplier scope for PO choices. Mutations invalidate matching/cycle/invoice
  caches and send expected versions where required by the API.
- The PO picker uses `GET /bill-pay/recurring-purchase-orders` with entity,
  supplier, optional search, page and limit. It returns ID, PO number, currency
  and status. Backend create/approval remains authoritative for PO eligibility
  and available value.
- UI policies govern visible actions; backend permissions and entity scopes
  remain authoritative, including creator self-approval restrictions.

## Validation

- Typecheck and changed-source ESLint passed.
- 121 Vitest tests plus 11 Node tests passed, including lazy reads, bounded
  query parameters, workspace/supplier cache separation, queued-only polling,
  immutable invoice evidence, and approval permission/state controls.
- Full production build passed with `npm run build -- --webpack`. Default
  Turbopack was blocked by a local-port permission error in its build worker.
- Every touched source/test file is at most 488 physical lines.
- Backend follow-up: 99 recurring tests across 17 suites, 434 workspace policy
  and HTTP fixture checks, and API build passed. A populated 20,046-PO fixture
  confirms two picker reads, no joins, and indexed plans. Counts exclude actual
  authentication/authorization queries.

## Acceptance still required

The existing local API runs a different checkout; no source or schema was changed
there. A disposable full-schema preview initialization failed on unrelated
monolith entity metadata (`ExpenseCategory.source` type `Object`). No authenticated
browser workflow has been accepted. Start a compatible isolated test API and
worker, keep the buyer frontend on port 3006, verify the effective API URL, and
let the user sign in through the UI.

Exercise draft -> submit -> approve, creator approval enabled/disabled, PO-backed
setup, future amendment approval, verified-reference automatic association,
ambiguous/missing/out-of-tolerance exceptions, recheck/dismiss, and cross-entity
and permission denial. Confirm that each source invoice remains in Standard Bills
and no association approves a bill or initiates a payment.
