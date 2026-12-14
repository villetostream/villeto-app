# Recurring Bill Pay Phase 2 integration

Local frontend branch: `feature/recurring-bill-phase2-ui`, based on main
`8197f4f`. Requires backend `feature/recurring-bill-v1`, including migrations
through 179660 and the recurring matching worker. Source integration and local
checks and the signed-in Owner browser workflow are verified on the existing
`villeto_test` schema. Deployment and staging/production acceptance remain pending.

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
- Backend follow-up: 109 recurring tests across 19 suites, 434 workspace policy
  and HTTP fixture checks, and API build passed. A populated 20,046-PO fixture
  confirms two picker reads, no joins, and indexed plans. Counts exclude actual
  authentication/authorization queries.

## Signed-in browser validation — 14 December 2026

The user signed in with the existing dev account. Buyer port 3006 targets the
updated feature API on port 3010, using the existing dev database's `villeto_test`
schema. No test account or permission expansion was needed. The preview worker
is restricted to this company; outgoing dispatch is disabled.

Observed in the actual UI:

- PO-backed setup lists eligible suppliers and issued PO summaries.
- Draft/rejected editing, explicit draft save, submission, and agreement approval
  work. Draft and pending agreements have zero cycles; approval generates them.
- Creator approval follows the existing enabled policy. The setting was read,
  not changed. Disabling it and approver-only/unauthorized personas were covered
  by the separate real-authentication API acceptance checks.
- Future amendment submission/approval preserves the December amount of 1.0000
  and creates the January cycle at 1.0500 under its new approved terms.
- A labelled synthetic portal-source invoice stays in Standard Bills awaiting
  approval. Finance verifies its reference and full period through the UI; the
  real scheduled worker links it to December. The confirmed evidence panel
  becomes read-only, and View Matched Bill opens that same canonical invoice.
- A second labelled synthetic invoice exceeds January's tolerance. The worker
  puts it in Finance review. Recheck moves it to pending; after the scheduled
  evaluation, its row returns without a browser refresh. Dismissal records the
  supplied reason and removes it from open reviews.
- All-entities mode removes actionable review controls and requires a concrete
  Finance entity. Returning to the primary workspace restores the scoped view.
- Pause, resume and end transitions work on the validation schedule. It is left
  ended. The two DO-NOT-PAY invoice fixtures are retained unapproved for review.

Read-only database comparisons confirmed both original profiles, all four old
occurrences, role assignments, permission names, entity grants, and employment
assignments were preserved. The two fixture invoices created no obligations,
payment requests or payments. The matched fixture has one confirmed match and
one recurring-link outbox event.

### Corrections found during the browser pass

1. React reused the Next button as the submit button when entering Review,
   allowing the same click to save immediately. Distinct element keys now keep
   navigation separate from Save Draft; the browser stayed on Review until the
   explicit save click.
2. Amendment inputs accepted only two fractional digits despite the API returning
   four. They now accept the supported four digits; 1.0500 is browser-valid.
3. A completed worker detail could leave its list summary in the old status.
   On a selected terminal detail/version, the component invalidates only the
   current workspace's review-list prefix. Recheck -> pending -> needs review
   was observed with the list updating automatically. This adds no list polling
   and no per-row detail requests.
4. Confirmed associations no longer display instructions for manually confirming
   an exception. Regression coverage uses a linked record with a cycle ID.

After these changes, typecheck, changed-file ESLint, 121 Vitest tests, 11 Node
tests and the full Webpack production build pass. The changed code files are
190, 334, 301 and 124 lines. Real-browser checks cover the wizard and asynchronous
queue behavior; static component tests do not claim to cover browser events.

## Remaining acceptance

The portal-source invoices were seeded canonical fixtures. Actual supplier portal
login, upload, scanning and submission were not exercised. No invoice approval
or payment was performed. Alternate-role browser sessions, staging migration
rehearsal, deployment, contract support and internal bill generation remain
separate work. The earlier transpile-only schema-bootstrap error was resolved
using compiled entity metadata; the existing dev schema migrations were then
applied separately with snapshots and preservation checks.
