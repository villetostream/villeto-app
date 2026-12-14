# Phase 3 internal bills: buyer views and decisions

Local source status, 14 December 2026. This buyer slice covers review and
decisions for schedule-generated internal bills. It is not authenticated acceptance or a
deployed workflow.

- Bill Pay's Recurring Bills view links to Generated internal bills.
- The list selects one Finance-eligible legal entity, one status, and one
  bounded server page (20 rows). It calls the lean summary endpoint only.
- The detail page calls the separate internal-bill detail endpoint and shows
  amount, status, service period, reference, PO and approved agreement version.
  It links to the source recurring agreement and, after posting, shows the AP
  journal, obligation and reversal journal identifiers and outstanding amount.
- A draft PO-backed bill shows its linked service receipt and, for Finance
  editors, a bounded page of unused confirmed service receipts. Linking uses
  the current bill version and refreshes only that bill and receipt choices.
- Finance editors can search bounded active expense/input-tax account choices
  and save 1–20 coding lines on each draft. The API validates account ownership
  and exact decimal totals. Saving coding does not submit or post the bill.
- Finance can submit a coded draft after receipt validation or void it with a
  reason. An authorized entity approver can reject a pending bill with a
  reason, approve and post it, or reverse an approved posting with a reason.
  The backend rejects reversal if the obligation has payment activity. The UI
  does not create a payment request or decide a later supplier invoice.
- A late supplier-invoice review links to its existing internal bill, shows the
  bill state, and explains the controlled correction and payment hold. The
  supplier invoice remains in Standard Bills.

`npm run typecheck`, changed-file ESLint, and `npm run build -- --webpack`
passed. The default Turbopack build could not resolve `next/package.json`
through this isolated worktree's symlinked `node_modules`; the production
Webpack build completed, including both new routes. No browser session was run
against this slice because the local API schema has not been migrated or the
generation worker enabled.
