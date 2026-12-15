# Recurring Bill Pay Phase 4 buyer first slice

Status: local source and production build passed on 14 December 2026. CI,
merge, deployment, and authenticated acceptance are separate gates.

An approved generated internal bill now shows its obligation balance, recent
linked payment requests, and a permission-gated **Create payment request**
form. The maker chooses a scoped funding account and verified beneficiary,
selects a remit-to site when the vendor has more than one, and may allocate a
partial amount. Options are paginated and display masked account identifiers.

The dedicated internal-bill payment-request page supports draft submission,
separate checker authorization, recording a payment completed outside Villeto,
matching an imported bank transaction, reconciliation, and a reasoned
correction. It deliberately exposes no provider initiation action. Bill
approval remains separate from all payment actions.

The page uses the existing payment-request and payment routes, plus
`GET /bill-pay/internal-bills/:id/payment-options?kind=funding|beneficiary|site&page=1&limit=20`.
The bill detail API returns the 20 most recent request states and each request's
latest payment state. The generic payment-request list remains a paginated
summary.

On 15 December, the signed-in buyer created and submitted a NGN 1 request
against an approved synthetic internal bill. The maker's authorization attempt
was denied as expected. After a user-approved, single-permission test role was
assigned to a separate employee, checker authorization succeeded. External
recording and reconciliation remain unverified. An attempt from the original
maker tab received a permission denial after the checker signed in on another
Chrome tab; the effective caller identity needs a fresh sign-in check.
Production API still lacked the Phase 3 internal-bill route during the last
verified check, so this buyer source must not be treated as a released payment
flow.
