# Villeto Bill Pay: Backend Contract Request

Prepared by Frontend for the Backend team. Purpose: define exactly what the frontend needs (payloads, responses, states) so the module behaves like a standard ERP Accounts Payable (AP) system. Everything here is open to correction; where we are unsure, it is listed in section 15.

## 0. Conventions (apply to every endpoint)

- **Prefix:** `/bill-pay`. Singleton response `{ data: T }`. List response `{ data: T[], meta: PageMeta }` (flat; today lists are double-nested as `{data:{data,meta}}`, please fix).
- **Money:** decimal strings everywhere (`"450000.00"`), never JSON numbers. Currency is ISO 4217. Totals are **always calculated by the server**; the frontend sends quantities, unit prices and codes, never totals.
- **Identity:** actor (creator, approver, releaser) comes from the authenticated session. The client never sends `actorName`, `releaserName` or any "verified" flag.
- **Idempotency:** `Idempotency-Key` header on every mutating POST (create, submit, approve, authorize, release, record-external, reconcile). Not duplicated in the body.
- **Concurrency:** every resource has `version: number`. PATCH/PUT/actions send `If-Match: <version>`. Conflict returns 409.
- **Enums:** lowercase snake\_case only (no `DRAFT` / `draft` mix).
- **Errors:** `{ error: { code, message, fieldErrors?: {field,code,message}[], blockers?: Blocker[] } }`. `Blocker = { code: string; message: string; field?: string; severity: "error" | "warning" }`.
- **Available actions:** every Bill, SRPO, Payment and Template returns `availableActions: string[]` computed by the server from state and the caller's permissions, so the frontend never guesses what a button should do.
- **Audit:** every mutation writes an immutable audit event: actor, role, action, entity, before/after, timestamp, reason (where required).

## 1. The model in plain language

### 1.1 The three vendor types (one vendor register)

Every payee is a record in the buyer's own vendor register. Being on the Villeto Vendor Platform is an **attribute**, not a separate list. This is how SAP, Oracle and NetSuite handle it: one supplier master, with different control levels.

| Type (`vendorType`) | Who | Who owns bank details | Controls |
| --- | --- | --- | --- |
| `provisional` | Typed in while creating a bill (new or one-time external vendor) | Buyer staff, **unverified** | Vendor approval is part of the bill approval. Payment is blocked until the vendor and its bank account are verified. |
| `managed` | External vendor, verified by the buyer | Buyer AP team | Normal AP controls plus bank-change controls (callback, second approver, cooling-off). |
| `platform` | Vendor registered on the Villeto Vendor Platform | **The vendor**, via portal | Bank change needs vendor request plus Villeto verification plus buyer approval. Vendor can submit invoices and see payment status. Eligible for auto-approval policies. |

Rules: when a `provisional` or `managed` vendor later joins the platform, **link** it (`platformVendorId`), never create a second record. Dedupe on create (legal name, TIN, account number).

### 1.2 SRPO explained simply

**SRPO = Self-Recorded Purchase Order.** Think of it as an **internal spending approval slip created before you buy**.

Example: Marketing wants a freelance photographer for ₦400,000. There is no purchase order system with the photographer and no invoice yet. Marketing creates an SRPO: vendor, what is being bought, how much. Managers approve it internally. **It is never sent to the vendor.** Later the photographer emails an invoice. Finance creates the Bill and links the SRPO; the bill pre-fills from it, and the approval trail shows who approved the spend before it happened.

Standard ERP equivalent: an internally approved **purchase requisition / commitment (encumbrance)**. We suggest the UI label **"Spend Approval (SRPO)"** so users understand it without knowing the acronym. It is not a 3-way match: there is no goods receipt. The check is simply "does this bill fit inside the remaining approved SRPO amount?"

The handoff document calls something similar "IPA" (internal purchase approval). Please confirm it is the same thing and use one name.

### 1.3 The document chain

`SRPO (optional, before) → Bill (the obligation) → Approval → Posted to AP → Payment run → Payment instruction → Execution → Bank reconciliation`

Approving a Bill means "we accept this liability." Authorizing a payment means "release this money." They are different approvals, by different people, on different resources.

## 2. Canonical enums

```ts
type VendorType = "provisional" | "managed" | "platform";
type VendorStatus = "pending_approval" | "active" | "inactive" | "blocked";

type PaymentMethod = "bank_transfer" | "virtual_card" | "company_card"; // method only; never "external"
type ExecutionChannel = "bank_file" | "provider_api" | "manual_external";

type AccountVerificationStatus = "pending" | "verified" | "rejected" | "expired";
type AccountOperationalStatus = "active" | "inactive" | "pending_change" | "blocked";

// Bill: separate dimensions, never one overloaded `status`
type BillRecordStatus = "draft" | "submitted" | "approved" | "rejected" | "voided";
type BillApprovalStatus = "not_started" | "in_review" | "correction_requested" | "approved" | "rejected";
type BillMatchingStatus = "not_applicable" | "matched" | "exception" | "override_approved";
type BillPostingStatus = "unposted" | "posted" | "reversed";
type BillPaymentStatus = "unpaid" | "scheduled" | "partially_paid" | "paid" | "failed";
type EvidenceStatus = "none" | "attached" | "verified";
type PaymentReadiness = "ready" | "blocked" | "warning";

type SrpoStatus = "draft" | "pending_approval" | "approved" | "partially_consumed"
  | "fully_consumed" | "closed" | "expired" | "cancelled" | "rejected";
type TemplateStatus = "draft" | "active" | "paused" | "ended";
type OccurrenceStatus = "scheduled" | "generated" | "awaiting_invoice" | "skipped" | "failed";
```

## 3. Vendors

### 3.1 Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/vendors` | List (filter: `vendorType`, `status`, `search`, `legalEntityId`) |
| GET | `/vendors/:id` | Detail incl. payment accounts and default terms |
| POST | `/vendors` | Full create |
| POST | `/vendors/quick-create` | Inline create from the Bill form (creates `provisional`) |
| PATCH | `/vendors/:id` | Update (needs `If-Match`) |
| POST | `/vendors/:id/approve` | Approve a `pending_approval` vendor (different user from creator) |
| POST | `/vendors/:id/link-platform` | Link to a platform identity |
| GET/POST | `/vendors/:id/payment-accounts` | List / add a bank account |
| POST | `/vendors/:id/payment-accounts/:accId/verify` | Verification (name enquiry result is stored; actor from session) |
| POST | `/vendors/:id/payment-accounts/:accId/approve` | Second-person approval of a new or changed account |
| POST | `/vendors/:id/payment-accounts/:accId/set-default` | Default per currency |
| GET | `/bill-pay/eligible-vendors` | Replaces `eligible-invoice-vendors`: **all** active and provisional vendors the user may bill |

### 3.2 Quick create (the hybrid field)

The Bill form has one vendor field: pick an existing vendor, or type a new name and complete a short form.

```ts
interface QuickVendorInput {
  legalName: string;
  email?: string;
  phone?: string;
  taxId?: string;                 // TIN, optional at quick-create, required before verification
  country: string;
  defaultCurrency: string;
  paymentAccount?: NewPaymentAccountInput; // optional here; required before payment
}

interface NewPaymentAccountInput {
  currency: string;
  accountName: string;            // as given by supplier
  bankCode: string;               // from /banks lookup
  accountNumber: string;          // full number sent once, stored encrypted
}
```

Response of quick-create:

```ts
interface VendorSummary {
  vendorId: string;
  legalName: string;
  displayName: string | null;
  vendorType: VendorType;
  status: VendorStatus;
  platformLinked: boolean;
  platformVendorId: string | null;
  defaultPaymentTermId: string | null;
  duplicateWarnings: { vendorId: string; legalName: string; matchedOn: "name"|"tin"|"account" }[];
  version: number;
}
```

If a probable duplicate exists the server returns 409 `VENDOR_DUPLICATE_SUSPECTED` with candidates. The user may select the candidate or resend with `acknowledgeDuplicate: true`.

### 3.3 Vendor detail and payment accounts

```ts
interface VendorDetail extends VendorSummary {
  taxId: string | null;
  email: string | null;
  paymentAccounts: VendorPaymentAccount[];
  defaultPaymentAccounts: Record<string /*currency*/, string /*vendorPaymentAccountId*/>;
  acceptedPaymentMethods: PaymentMethod[];
  defaultPaymentTerm: PaymentTerm | null;
  complianceRating: "A" | "B" | "C" | null;
  availableActions: string[];
}

interface VendorPaymentAccount {
  vendorPaymentAccountId: string;
  currency: string;
  accountName: string;
  bankName: string;
  maskedAccountNumber: string;      // "••••7165"; full number never returned
  verificationStatus: AccountVerificationStatus;
  operationalStatus: AccountOperationalStatus;
  nameEnquiryMatch: "exact" | "partial" | "mismatch" | "not_checked";
  verifiedBy: string | null;
  verifiedAt: string | null;
  approvedBy: string | null;
  changedAt: string | null;
  paymentBlockedUntil: string | null;   // cooling-off after a change
  ownedBy: "buyer" | "vendor_portal";  // platform vendors own their accounts
}
```

**Bank-account controls (standard AP fraud prevention):** the person who adds or changes an account cannot verify or approve it; a changed account enters a cooling-off window (`paymentBlockedUntil`); callback confirmation is recorded server-side (who called, whom, when, outcome); the block applies at bill submit, payment-run creation, authorization and release, not only at release. For `platform` vendors, a change must originate from the vendor portal and still needs buyer approval.

## 4. Payment terms (needed when creating a bill)

Payment terms decide the due date, the early-payment discount and which bills a payment run selects. Standard ERPs always hold them as a master list that attaches to the vendor (default) and the bill (actual).

```ts
interface PaymentTerm {
  paymentTermId: string;
  code: string;                         // "NET30"
  name: string;                         // "Net 30 days"
  basis: "invoice_date" | "bill_date" | "receipt_date" | "end_of_month";
  netDays: number;                      // 30
  discount: { percent: string; withinDays: number } | null; // "2" , 10 → 2/10 net 30
  isActive: boolean;
}
```

| Method | Path |
| --- | --- |
| GET | `/payment-terms` |
| POST / PATCH | `/payment-terms`, `/payment-terms/:id` |

Rules:

- Bill create may send `paymentTermId` **or** an explicit `dueDate`. If both: the explicit date wins and `dueDateSource = "manual"`.
- If neither is sent, use the vendor default term; if none, reject with `PAYMENT_TERM_REQUIRED`. A bill must always have a due date (overdue and payment selection depend on it).
- The response always returns `dueDate`, `dueDateSource` (`manual` | `terms`) and `earlyPaymentDiscount: { percent, discountAmount, validUntil } | null`.
- Discount is a payment-time decision, so it is shown on the bill but only applied in the payment run.

## 5. Bills

### 5.1 Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/bills` | List. Filters: `recordStatus`, `approvalStatus`, `paymentStatus`, `vendorId`, `vendorType`, `supportType`, `source`, `dueFrom/To`, `overdue`, `search`, `legalEntityId` |
| GET | `/bills/:id` | Detail |
| POST | `/bills` | Create **draft** (manual entry; does **not** go through intakes) |
| PATCH | `/bills/:id` | Edit draft or correction-requested bill |
| POST | `/bills/:id/validate` | Dry run: returns blockers and evidence requirements without submitting |
| POST | `/bills/:id/submit` | Draft → submitted; creates approval instance |
| POST | `/bills/:id/withdraw` | Creator pulls back before first decision |
| POST | `/bills/:id/void` | Void (unposted) |
| POST | `/bills/:id/reverse` | Reverse (posted; never delete) |
| POST | `/bills/:id/documents` | Attach evidence (multipart) |
| DELETE | `/bills/:id/documents/:docId` | Remove evidence (draft only) |
| GET | `/bills/:id/timeline` | Audit and approval history |

Intakes (email, OCR, portal, WhatsApp) stay as a **staging** area: an intake is converted into a draft Bill via `POST /intakes/:id/convert-to-bill`. Manual bills no longer create intakes.

### 5.2 Create request

```ts
interface CreateBillRequest {
  legalEntityId: string;
  vendor:
    | { mode: "existing"; vendorId: string; vendorSiteId?: string }
    | { mode: "new"; newVendor: QuickVendorInput };

  supportType: "standalone" | "srpo" | "purchase_order";
  srpoId?: string;                       // required when supportType = "srpo"
  purchaseOrderId?: string;              // required when supportType = "purchase_order"

  invoiceNumber?: string;                // optional: bills may have no invoice
  invoiceDate?: string;                  // yyyy-MM-dd
  billDate: string;                      // accounting document date
  postingDate?: string;                  // defaults to billDate; must be in an open period
  dueDate?: string;
  paymentTermId?: string;
  currency: string;
  description: string;
  reference?: string;

  lineItems: {
    description: string;
    accountId: string;                   // chart-of-accounts ID, NOT free text
    departmentId?: string;
    costCenterId?: string;
    quantity: string;
    unitPrice: string;
    taxCodeId?: string;                  // VAT code
    withholdingTaxCodeId?: string;       // WHT code
    srpoLineId?: string;
    purchaseOrderLineId?: string;
  }[];

  discountAmount?: string;
  shippingAmount?: string;

  payment: {
    method: PaymentMethod;
    vendorPaymentAccountId?: string;     // existing verified account
    newPaymentAccount?: NewPaymentAccountInput; // inline for provisional vendors
    cardInstrumentId?: string;           // only for virtual_card / company_card
  };

  notes?: string;
}
```

Validation notes:

- `vendor.mode="new"` creates a `provisional` vendor and the bill in one transaction.
- `payment.method="bank_transfer"` needs an account; a freshly typed account is `pending` verification.
- `payment.method` is limited by `vendor.acceptedPaymentMethods`. Card methods are not allowed for `provisional` vendors. This corrects the product line "card needs no details": a card needs an eligible issued instrument, never raw card numbers.
- Currency must match the selected account.
- A draft may omit most fields; **submit** enforces the full set.
- Totals are never accepted from the client.

### 5.3 Bill response

```ts
interface Bill {
  billId: string;
  billNumber: string;                    // system sequence
  version: number;
  legalEntity: { legalEntityId: string; code: string; legalName: string };
  vendor: VendorSummary;
  supportType: "standalone" | "srpo" | "purchase_order";
  srpo: { srpoId: string; srpoNumber: string; remainingAmount: string } | null;
  purchaseOrder: { purchaseOrderId: string; poNumber: string } | null;
  source: "manual" | "email_ocr" | "pdf_upload" | "vendor_portal" | "whatsapp" | "recurring";
  recurring: { templateId: string; occurrenceId: string } | null;

  invoiceNumber: string | null;
  invoiceDate: string | null;
  billDate: string;
  postingDate: string;
  dueDate: string;
  dueDateSource: "manual" | "terms";
  paymentTerm: PaymentTerm | null;
  earlyPaymentDiscount: { percent: string; discountAmount: string; validUntil: string } | null;
  currency: string;
  exchangeRate: string | null;           // set at posting for foreign currency
  description: string;

  lineItems: {
    billLineId: string;
    description: string;
    account: { accountId: string; code: string; name: string };
    department: { departmentId: string; name: string } | null;
    quantity: string;
    unitPrice: string;
    lineSubtotal: string;
    taxCode: { taxCodeId: string; code: string; rate: string; inclusive: boolean } | null;
    taxAmount: string;
    withholdingTaxCode: { taxCodeId: string; code: string; rate: string } | null;
    withholdingAmount: string;
    lineTotal: string;
  }[];

  totals: {
    subtotal: string; discount: string; shipping: string;
    taxTotal: string; withholdingTotal: string;
    grossTotal: string;                  // what the invoice says
    netPayable: string;                  // grossTotal minus withholding
    credited: string; paid: string; outstanding: string;
  };

  payment: {
    method: PaymentMethod;
    destination: VendorPaymentAccount | null;   // masked
    readiness: PaymentReadiness;
    readinessBlockers: Blocker[];
  };

  recordStatus: BillRecordStatus;
  approvalStatus: BillApprovalStatus;
  matchingStatus: BillMatchingStatus;
  postingStatus: BillPostingStatus;
  paymentStatus: BillPaymentStatus;
  evidenceStatus: EvidenceStatus;
  evidence: { documentId: string; filename: string; malwareScanStatus: string }[];
  duplicateCheck: { status: "clear" | "suspected" | "confirmed"; matchedBillIds: string[] };
  approval: ApprovalInstanceSummary | null;
  availableActions: string[];            // e.g. ["edit","submit","attach_document","void"]
  createdBy: { userId: string; name: string };
  createdAt: string; updatedAt: string;
}
```

### 5.4 Submit

`POST /bills/:id/submit` returns `{ data: Bill }` on success or **422** with `blockers[]`. Blocker codes the frontend will handle:

`VENDOR_PENDING_APPROVAL` (allowed, adds vendor step) · `PAYMENT_ACCOUNT_UNVERIFIED` · `PAYMENT_ACCOUNT_COOLING_OFF` · `DUPLICATE_SUSPECTED` · `SRPO_BALANCE_EXCEEDED` · `SRPO_EXPIRED` · `PERIOD_CLOSED` · `DUE_DATE_MISSING` · `ACCOUNT_NOT_POSTABLE` · `CURRENCY_MISMATCH` · `NO_APPROVAL_ROUTE` · `EVIDENCE_REQUIRED` (only when policy requires it).

Duplicate rule: unique key on normalised `vendor + invoiceNumber`. A suspected duplicate is a **hold with review**, not a successful response carrying `duplicate: true`.

### 5.5 Rules

- Evidence is optional by default. A policy may require it above an amount; `POST /bills/:id/validate` tells the form beforehand.
- Editing amount, vendor, account or lines after approval restarts approval (`approvalStatus` returns to `in_review`).
- Reject is terminal. **Request correction** returns the bill to the creator (`correction_requested`) and keeps history.
- Unposted documents are voided; posted documents are reversed, never deleted.

## 6. Approval workflow (replaces random assignment)

Today's `/approval-rules` are amount bands for **payments**. Rename them "payment authorization rules" and add a real **bill approval workflow**.

### 6.1 Definition

```ts
interface ApprovalWorkflow {
  workflowId: string;
  name: string;
  appliesTo: "bill" | "srpo" | "vendor" | "payment_run";
  legalEntityId: string | "all";
  priority: number;                       // lowest number evaluated first; first match wins
  conditions: {
    minAmount?: string; maxAmount?: string; currency?: string;
    departmentIds?: string[];
    vendorTypes?: VendorType[];
    supportTypes?: string[];
    newVendorOnly?: boolean;
    paymentAccountChangedWithinDays?: number;
  };
  steps: {
    stepNumber: number;
    name: string;
    approverType: "user" | "role" | "group" | "requester_manager" | "department_head";
    approverRef: string | null;
    requiredApprovals: number;            // distinct people
    allowDelegate: boolean;
    escalateAfterHours?: number;
    escalateToRef?: string;
  }[];
  preventSelfApproval: boolean;           // default true, server-enforced
  isActive: boolean;
  version: number;
}
```

Endpoints: `GET/POST /approval-workflows`, `GET/PATCH /approval-workflows/:id`, `POST /approval-workflows/:id/activate`, `POST /approval-workflows/simulate` (given a draft bill payload, returns the route that would apply, used by the settings screen).

### 6.2 Instance and actions

On submit the server **snapshots** the route into an instance so later configuration edits do not change in-flight bills.

```ts
interface ApprovalInstanceSummary {
  instanceId: string;
  workflowId: string; workflowVersion: number;
  currentStep: number; totalSteps: number;
  status: "in_review" | "approved" | "rejected" | "correction_requested" | "cancelled";
  steps: {
    stepNumber: number; name: string;
    status: "pending" | "active" | "approved" | "rejected" | "skipped";
    assignees: { userId: string; name: string }[];
    decisions: { userId: string; name: string; decision: "approved" | "rejected" | "correction_requested"; comment: string | null; decidedAt: string }[];
    requiredApprovals: number;
  }[];
}
```

| Method | Path | Body |
| --- | --- | --- |
| GET | `/approvals/tasks?assignedTo=me&status=pending` | – (inbox) |
| POST | `/bills/:id/approve` | `{ comment?: string }` |
| POST | `/bills/:id/reject` | `{ reason: string }` |
| POST | `/bills/:id/request-correction` | `{ reason: string }` |
| POST | `/approvals/tasks/:taskId/delegate` | `{ toUserId: string }` |

Rules (server-enforced): creator can never approve their own bill; steps are sequential; `requiredApprovals` means distinct people; a bill with a `provisional` vendor automatically gets a vendor-approval step; no eligible approver returns 422 `NO_ELIGIBLE_APPROVER` instead of falling back to random assignment; approval notifications are sent per task. **Approved bills are posted to AP but never auto-paid.**

## 7. SRPO (Spend Approval)

```ts
interface CreateSrpoRequest {
  legalEntityId: string;
  vendor: { mode: "existing"; vendorId: string } | { mode: "new"; newVendor: QuickVendorInput };
  description: string;
  currency: string;
  validFrom: string; validTo: string;     // after this it expires
  departmentId?: string;
  lineItems: { description: string; accountId: string; quantity: string; unitPrice: string; taxCodeId?: string }[];
  tolerancePercent?: string;             // allowed overrun when billing, default 0
  notes?: string;
}

interface Srpo {
  srpoId: string; srpoNumber: string; version: number;
  vendor: VendorSummary;
  status: SrpoStatus;
  approvedAmount: string;
  consumedAmount: string;
  remainingAmount: string;
  lineItems: { srpoLineId: string; description: string; account: {accountId:string;code:string;name:string}; quantity: string; unitPrice: string; consumedQuantity: string; remainingQuantity: string }[];
  linkedBills: { billId: string; billNumber: string; amount: string }[];
  approval: ApprovalInstanceSummary | null;
  availableActions: string[];
}
```

Endpoints: `GET/POST /srpos`, `GET/PATCH /srpos/:id`, `POST /srpos/:id/submit`, `/approve`, `/reject`, `/cancel`, `/close`, `GET /srpos?vendorId=&status=approved,partially_consumed` (for the bill form's SRPO picker).

Lifecycle: `draft → pending_approval → approved → partially_consumed → fully_consumed | closed | expired`. Rules:

- Never issued to the vendor; no goods receipt; no 3-way matching.
- Linking a bill creates a **consumption** against `remainingAmount`. Over-run beyond tolerance blocks submit (`SRPO_BALANCE_EXCEEDED`).
- The bill pre-fills vendor, lines, account and currency from the SRPO and can be edited within tolerance.
- Product decision needed: does a bill linked to an approved SRPO skip approval or still follow its own workflow? Recommended: it still goes through a lighter workflow (finance confirmation), because the SRPO approved the spend and the bill confirms the invoice.
- Keep SRPO checks separate from the PO matching policy: `matchingPolicy: none | two_way | three_way` applies to real POs only.

## 8. Recurring bill templates

A recurring bill is a **template** that generates ordinary draft Bills. It is not a separate kind of bill.

```ts
interface CreateRecurringTemplateRequest {
  legalEntityId: string;
  name: string;
  vendor: { mode: "existing"; vendorId: string } | { mode: "new"; newVendor: QuickVendorInput };
  description: string;
  currency: string;
  paymentTermId?: string;
  lineItems: CreateBillRequest["lineItems"];
  payment: CreateBillRequest["payment"];

  schedule: {
    frequency: "weekly" | "monthly" | "quarterly" | "yearly";
    interval: number;                    // every N periods
    dayOfMonth?: number;                 // 29–31 → "last_day" if monthOverflow = "last_day"
    monthOverflow: "last_day" | "first_of_next";
    businessDayAdjustment: "none" | "previous" | "next";
    timezone: string;
    startDate: string;
    endDate?: string;
    maxOccurrences?: number;
    generateDaysBeforeDue?: number;
  };

  amount: { type: "fixed" } | { type: "variable"; baselineAmount: string; tolerancePercent: string };
  generationMode: "generate_bill" | "await_supplier_invoice";
  approvalMode: "manual" | "auto_within_policy";
}
```

Endpoints: `GET/POST /recurring-templates`, `GET/PATCH /recurring-templates/:id` (`If-Match`; response says `effectiveFrom`), `POST .../submit` (template itself is approved once), `/pause`, `/resume`, `/end`, `GET /recurring-templates/:id/occurrences`, `POST /recurring-occurrences/:id/skip` (reason), `POST /recurring-occurrences/:id/generate-now`, `POST /recurring-occurrences/:id/link-invoice`.

Generation (server job):

- Idempotent key `templateId + periodStart`; running twice never creates two bills.
- Creates a draft Bill with `source="recurring"`, `recurring: {templateId, occurrenceId}`. The bill keeps its underlying `supportType`; `recurring_template` is **not** a support type.
- `await_supplier_invoice`: creates an expected occurrence with no Bill. When the invoice arrives it is linked to the occurrence and converted to a Bill. Say how an unbilled month-end is **accrued**.
- Template edits apply to future occurrences only, from `effectiveFrom`.

**Auto-approval (`auto_within_policy`) fires only if all are true:** template is approved and active; amount is within tolerance of the **template baseline** (not the previous bill, to prevent drift); payment destination unchanged and verified; vendor active and not blocked; no duplicate or open exception; within budget and contract end date. The approval is recorded as "approved by policy" with the template reference. Any failed condition routes the bill to normal approval with the reason shown (`autoApprovalOutcome: { eligible: boolean; failedConditions: string[] }`). Auto-approval never triggers payment.

## 9. Payments (v1 scope)

**Decision requested:** v1 prepares and authorizes payments and exports instructions (bank file) or records payments made outside Villeto. It does **not** execute live provider transfers, and no endpoint simulates one. Provider execution is a later slice.

`Approved bills → Payment run → per-payee instructions → submit → authorize (different people) → export bank file or record external payment → settlement posted → reconcile`

| Method | Path | Note |
| --- | --- | --- |
| POST | `/payment-runs` | `{ legalEntityId, fundingAccountId, paymentDate, billIds[] or selectionCriteria }` returns run + instructions grouped per payee |
| GET | `/payment-runs/:id` | Run, instructions, totals, blockers |
| POST | `/payment-runs/:id/submit` | draft to pending\_authorization (instructions inherit the run's state) |
| POST | `/payment-runs/:id/authorize` / `reject` | Maker is not checker; configurable number of authorizers |
| POST | `/payment-runs/:id/export` | Bank file (CSV, pain.001 or local bank format) |
| POST | `/payment-instructions/:id/record-payment` | Paid outside Villeto: `{ paymentDate, amount, bankReference, proofDocumentId? }` |
| POST | `/payments/:id/return` | Bank returned the payment; reopens the liability |
| GET | `/payments`, `/payments/:id` |  |
| POST | `/reconciliations` | `{ bankTransactionId, payments: [{paymentId, amount}] }` (supports 1:N and N:1) |
| POST | `/reconciliations/:id/reverse` | `{ reason }` |

Rules:

- One `Payment` record with `executionChannel`. Provider attempts exist only for `provider_api`; a manual payment is not an "attempt".
- A manual payment posts when recorded (clears the liability against a bank-clearing account); reconciliation later marks it cleared. A bank return is a reversal, not a "rejected" state.
- Run selection applies payment terms, holds, partial payments, vendor credit netting, early-payment discounts and WHT, and lists blockers per instruction (unverified account, cooling-off, hold, unapplied credit).
- Bank-statement import is a multipart upload with a dedupe key, sign and currency convention, and an opening/closing balance check. Amount-only matches are suggestions, never automatic.
- Mismatches (for example a ₦15,000 difference) need an approved adjustment, not silent matching.

## 10. Company card subscription (capability-flagged)

- `GET /capabilities` returns `{ companyCard: { enabled: boolean; reason?: string } }`. The frontend hides or disables the option and shows the reason.
- `GET /company-cards?eligible=true` returns existing eligible cards (masked).
- `POST /card-subscriptions` with `{ legalEntityId, vendorId, name, cardInstrumentId, cadence, expectedAmount, variancePercent?, firstExpectedChargeDate, ownerUserId }`.
- Out of scope for Bill Pay: issuing, freezing or replacing cards, seat intelligence and card-expense clearing. Those belong to a card/expense module.

## 11. State transitions (summary)

| Resource | From to To | Trigger |
| --- | --- | --- |
| Bill | draft to submitted | submit (passes validation) |
| Bill | submitted to approved | last approval step passes |
| Bill | submitted to draft (`correction_requested`) | request-correction |
| Bill | submitted to rejected | reject (terminal) |
| Bill | draft or unposted to voided | void |
| Bill | posted to reversed | reverse |
| Bill payment | unpaid to scheduled to paid / partially\_paid | payment run lifecycle |
| SRPO | draft to pending\_approval to approved | submit, approvals |
| SRPO | approved to partially\_consumed to fully\_consumed | bills link |
| Template | draft to active to paused / ended | submit, pause, end |
| Vendor account | pending to verified; on change pending\_change to verified | verify, approve |

Approved bills are immutable unless reversed or re-opened by the restart-approval rule.

## 12. Remove, rename, add (versus today's API and demo)

**Remove:**

- Simulation modes (`simulate_failure`, `awaiting_webhook`, user-picked "Confirm Settlement" outcomes).
- `actorName`, `releaserName`, `callbackConfirmed`, `docVerified`, `secondApprover` in payloads, and client-supplied masked account identifiers.
- `external_record` as a payment method, and external payments modelled as "attempts".
- `recurring_template` as a support type.
- `no_invoice_voucher` as a separate type (becomes a bill with `evidenceStatus = none`; confirm with product).
- Manual bills created through intakes.
- Card issuing and card-expense endpoints from this module.

**Rename or split:**

- `/approval-rules` becomes payment authorization rules.
- `/payment-requests` becomes `/payment-runs` plus `/payment-instructions`.
- `vendorInvoiceId`, `billId` and `financialObligationId` become one `billId` (state the mapping if the obligation stays internal).
- `eligible-invoice-vendors` becomes `eligible-vendors`.
- `beneficiaries` become vendor payment accounts.

**Add:** sections 3 to 10, plus funding account to GL bank account link, VAT and WHT liability tracking, vendor credit notes (applied as subledger matches), duplicate detection, notifications and per-endpoint permission checks.

## 13. Accounting hooks the backend must confirm

- Bill approval posts: DR expense (or GR/IR) and input VAT; CR accounts payable and WHT payable.
- Payment posts: DR accounts payable; CR bank (funding account's GL account); bank fees as a separate line.
- Vendor credit application is a subledger match; the GL entry is made when the credit note is posted.
- Foreign currency: rate at posting vs payment, realized gain or loss, period-end revaluation of open payables.
- Posting respects open periods; the AP subledger reconciles to the GL control account.
- Accrual for recurring bills whose invoice has not arrived by period end.

## 14. Permissions (minimum)

`bill.create`, `bill.submit`, `bill.approve`, `bill.void`, `srpo.create`, `srpo.approve`, `vendor.create`, `vendor.approve`, `vendor.account.verify`, `vendor.account.approve`, `workflow.configure`, `template.manage`, `paymentrun.create`, `paymentrun.authorize`, `payment.record`, `reconcile`.

Segregation of duties: vendor creator, bank-account approver and payment authorizer are different people; bill creator and bill approver are different people.

## 15. Open decisions for Product and Backend

1. Do SRPO-linked bills skip approval or follow a lighter route? (Recommended: lighter route.)
2. Is `no_invoice_voucher` retired, with advance deposits becoming a separate prepayment document?
3. Is IPA (in the handoff) the same thing as SRPO?
4. v1 payment execution: bank-file export plus manual recording only?
5. Recurring amount types: fixed, and variable with tolerance (proposed). Anything else?
6. Can platform vendors submit invoices directly to Villeto in v1, or later?
7. Multi-currency in v1, or NGN only? (The contract supports both.)

## 16. Suggested delivery order

1. Vendors (types, quick-create, accounts, verification), payment terms, and Bills (draft, optional invoice, payment details).
2. Approval engine and bill lifecycle.
3. Payment runs, authorization, export, external recording and reconciliation.
4. SRPO, then recurring templates (both reuse the Bill pipeline).
5. Company card subscription and platform-vendor portal controls.
