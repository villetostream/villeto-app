# Phase 3 internal bills: buyer read views

Local source status, 14 December 2026. This is the first read-only UI slice for
schedule-generated internal bills. It is not authenticated acceptance or a
deployed workflow.

- Bill Pay's Recurring Bills view links to Generated internal bills.
- The list selects one Finance-eligible legal entity, one status, and one
  bounded server page (20 rows). It calls the lean summary endpoint only.
- The detail page calls the separate internal-bill detail endpoint and shows
  amount, status, service period, reference, PO and approved agreement version.
  It links to the source recurring agreement.
- A draft PO-backed bill shows its linked service receipt and, for Finance
  editors, a bounded page of unused confirmed service receipts. Linking uses
  the current bill version and refreshes only that bill and receipt choices.
- Finance editors can search bounded active expense/input-tax account choices
  and save 1–20 coding lines on each draft. The API validates account ownership
  and exact decimal totals. Saving coding does not submit or post the bill.
- Finance can submit a coded draft after receipt validation or void it with a
  reason. An authorized entity approver can reject a pending bill with a
  reason. The UI offers no approval or AP posting action yet.
- There are no submit, approve, payment or invoice-disposition actions yet.
  Those require the remaining Phase 3 API and receipt decision.

`npm run typecheck`, changed-file ESLint, and `npm run build -- --webpack`
passed. The default Turbopack build could not resolve `next/package.json`
through this isolated worktree's symlinked `node_modules`; the production
Webpack build completed, including both new routes. No browser session was run
against this slice because the local API schema has not been migrated or the
generation worker enabled.
