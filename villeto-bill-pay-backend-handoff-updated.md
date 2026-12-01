# Villeto Bill Pay — Backend / Frontend Contract Handoff

**Document type:** Proposed product and API contract  
**Audience:** Backend, frontend, product design, QA  
**Scope:** Bill Pay v1 foundation, with explicit boundaries for later capabilities  
**Status:** Working proposal for engineering alignment — not a claim that these routes or payloads already exist

---

## 1. Purpose and expected outcome

This document converts the Bill Pay demo, product-design decisions, and the current backend API reference into a shared implementation contract. The goal is not to reproduce every demo interaction literally. The goal is to give Villeto a coherent Accounts Payable (AP) module that behaves like a proper ERP/spend-management workflow while remaining practical to deliver.

The backend should expose stable domain resources, state transitions, validation results, and response models. The frontend should not have to infer financial state, calculate authoritative balances, fabricate approvers, or simulate payment execution.

### The most important product rule

**Every supplier Villeto pays must exist in the buyer's internal vendor register. The supplier does not have to have a Villeto Vendor Platform account.**

A vendor being registered on the Villeto network is an optional collaboration/onboarding capability. It is not a prerequisite for creating a supplier record, recording a bill, approving a valid liability, or controlling payment to that supplier.

An external supplier must still be subject to the buyer's internal vendor controls: legal-entity relationship, status, tax/compliance data where applicable, approved payment destination, payment-method eligibility, and payment holds. This gives Villeto control of the supplier relationship without forcing every supplier to use the portal.

### Target end-to-end flow

```text
Supplier identity / vendor relationship
        ↓
Bill creation or invoice intake
        ↓
Bill validation + duplicate checks
        ↓
PO / Internal Purchase Approval / recurring validation (when applicable)
        ↓
Configured bill approval workflow
        ↓
AP posting / financial obligation
        ↓
Payment proposal / payment run
        ↓
One payment instruction per payee + destination + currency
        ↓
Payment-run authorization
        ↓
Supported bank-file export / manual execution outside Villeto
        ↓
Record canonical Payment + AP settlement posting
        ↓
Bank reconciliation / clearing
        ↓
Return or reversal handling when applicable
```

An invoice document, an internal Bill, an AP obligation, a payment run, a payment instruction, a Payment, a provider payment attempt, and a bank transaction are related records. They must not be collapsed into one record or one status field. A payment made manually and a payment submitted through a provider must converge on one Payment accounting/settlement model; the execution channel differs, not the AP settlement entity.

---

## 2. Domain language — use these meanings consistently

| Term | Meaning | Must not be confused with |
|---|---|---|
| **Vendor / Supplier** | The buyer's internal record for an organisation or person it may owe money to. | A vendor portal account. |
| **Vendor entity relationship** | The supplier's relationship with one Villeto legal entity, including entity-specific status, sites, payment methods, and payment destinations. | A global vendor status. |
| **Vendor Platform participation** | Whether the supplier has been invited/registered/enabled to collaborate in the Villeto Vendor Platform. | Whether the supplier exists or is approved in the buyer's vendor register. |
| **Invoice** | The supplier's financial document and its identifying details/evidence. | The internal AP Bill record. |
| **Bill** | Villeto's structured payable record, with coding, tax, approval, accounting, and settlement state. | The uploaded PDF or email. |
| **Intake** | The record of a document/message received from email, upload, portal, WhatsApp, or another source. | The final Bill. An intake may produce zero, one, or several Bills. |
| **Due date** | The date by which the supplier expects the invoice to be paid. | The payment method or bank destination. |
| **Payment method** | How Villeto intends to settle a supplier payable, such as bank transfer or an enabled virtual-card payment programme. | Supplier bank details or the company's funding account. |
| **Payment destination** | The approved supplier-side account/profile receiving the payment. | The company's source/funding account. |
| **Funding account** | The buyer legal entity's own bank/payment account from which funds are released. | The supplier's bank account. |
| **Payment run** | A finance user's batch/proposal of bills to pay for one legal entity and payment context. | One transfer to one beneficiary. |
| **Payment instruction** | The instruction to pay one beneficiary/destination, potentially settling one or multiple bills for that same payee. | The whole payment run. |
| **Payment attempt** | A single provider/bank submission or retry attempt for an instruction. | A confirmed settlement. |
| **Recurring bill template** | The reusable agreement/configuration that defines future payable cycles. | One occurrence or one invoice. |
| **Recurring occurrence** | One expected/generated billing cycle belonging to a recurring template. | A reusable template. |
| **Internal Purchase Approval (IPA)** | An internally approved spending commitment that is not issued to the supplier. | A supplier-facing Purchase Order. |
| **Vendor credit note** | A supplier-issued credit document or an approved supplier credit adjustment. | An automatic credit created because a delivery is short. |

### Naming decision: SRPO

Do not expose the acronym **SRPO** to customers. Use **Internal Purchase Approval** in the product. It is an internal approval/commitment only and is not sent to the supplier. If the supplier must receive an order document and acknowledge it, that is a normal Purchase Order. An incoming supplier invoice may reference an IPA and be checked against its approved scope/amount.

### Bill classification should use separate dimensions

Do not overload one `type` field with all possible meanings. Use separate fields:

- `billType`: `invoice` or `non_invoice_voucher`.
- `supportType`: `non_po`, `purchase_order`, or `internal_purchase_approval`. Recurring origin is represented separately by `recurringBillId` and `occurrenceId`; it is not a procurement support type.
- `source`: `manual`, `pdf_upload`, `email_ocr`, `whatsapp`, `vendor_portal`, `api`, or `recurring_schedule`.
- `document` / `evidence`: the invoice, voucher, contract, delivery evidence, or other attachment records.

A Bill may be non-PO and invoice-backed. A Bill may be PO-backed and invoice-backed. A non-invoice voucher is not an invoice with missing fields.

---

## 3. Product and architecture decisions for v1

### Required for a coherent v1

1. Internal vendor register that supports both Villeto-network suppliers and external suppliers.
2. Legal-entity-specific vendor relationships and verified supplier payment destinations.
3. Bill creation for invoice-backed and permitted non-invoice-voucher obligations.
4. Vendor/entity-level default payment method and approved payment destinations, with a permitted per-Bill payment preference. The Bill's invoice due date remains a separate invoice field.
5. Bill line items, accounting allocation, VAT/withholding-tax representation, and server-calculated totals.
6. Intake and document evidence separated from the Bill record.
7. Basic PO and IPA references/matching, with an exception hold when controls fail.
8. Sequential bill approval workflow with actual assigned users/roles and server-owned actor identity.
9. AP posting/obligation integration with Villeto's existing Accounting domain.
10. Payment proposals/runs, per-beneficiary instructions, a unified Payment record, manual payment recording, payment authorization and bank reconciliation. Provider execution is excluded from v1 unless a real provider rail is already integrated and tested.
11. Supplier credit notes and applications, payment terms, partial settlement, and controlled prepayment/advance treatment where supported by Accounting.
12. Immutable audit events, idempotency, concurrency protection, segregation-of-duties controls, and explicit failure/uncertain/returned states.
13. Recurring templates that can generate independent standard Bill records or expected invoice occurrences, with month-end accrual treatment defined by Accounting.

### Defer unless another module already provides it

- Advanced parallel/delegated approval workflow designer.
- Complex 3-way matching across multiple receipts and multiple invoice revisions.
- Fully automated recurring bill approval and payment.
- Live bank/provider payment execution across multiple countries/providers unless a production integration is explicitly confirmed.
- Advanced fraud scoring and automated cooling-off risk decisions beyond the mandatory bank-change controls defined below.
- Automated FX revaluation and complex treasury hedging; basic transaction-currency accounting and realized FX posting are required wherever foreign-currency Bills are enabled.
- Native virtual-card issuance, card replacement, freeze/unfreeze, and card transaction feeds.
- Native fixed-asset subledger and advanced tax filing/remittance automation.

### Accounting boundary recommendation

Reuse Villeto's existing Accounting domain as the accounting source of truth. Bill Pay should create or reference the AP liability/obligation and its posting journal through that domain. Do not create a second, competing general ledger inside Bill Pay.

For v1, the implementation can expose the AP subledger and journal references already supported by Accounting. If the Accounting module is not yet production-ready for a particular posting flow, expose that limitation honestly rather than returning a simulated journal or implying an ERP sync occurred.

---

## 4. Vendor support — platform and external suppliers

### 4.1 Required vendor behaviour

The vendor picker on Bill creation must support:

- **Existing Villeto Platform vendor:** a supplier already registered on the Villeto network and eligible for the selected legal entity.
- **External supplier:** a supplier not registered on the Villeto Vendor Platform. An authorised buyer user can create an internal supplier record and continue.
- **Existing internal vendor:** a supplier already known to the company but not invited to the portal.

Do not make portal registration a condition for selecting or paying a vendor. Do not create a second vendor record when an external supplier is later invited to the portal. Link portal participation to the existing internal supplier identity/relationship.

### 4.2 Vendor and relationship states are separate

Recommended vendor-level fields:

```ts
type VendorSource = "villeto_network" | "buyer_created_external";
type VendorPortalStatus =
  | "not_invited"
  | "invited"
  | "registered"
  | "suspended";
type VendorStatus = "pending_review" | "active" | "inactive" | "blocked";
type VendorEntityRelationshipStatus =
  | "pending_review"
  | "approved"
  | "on_hold"
  | "inactive";
```

`portalStatus` must not be used to determine whether the vendor is approved. A portal-registered supplier can still be blocked by the buyer. An external supplier can be approved for payment without portal access.

### 4.3 Vendor creation and entity relationship

Use the existing Vendor domain if it owns supplier master data. Do not create an isolated Bill Pay vendor table that conflicts with Procurement or Vendor Portal.

**Proposed request — create an external supplier**

`POST /vendors`

```json
{
  "source": "buyer_created_external",
  "legalName": "Adepoju & Partners Limited",
  "displayName": "Adepoju & Partners",
  "categoryId": "cat_professional_services",
  "countryCode": "NG",
  "registrationNumber": null,
  "taxIdentifiers": [
    {
      "type": "TIN",
      "value": "provided-by-user",
      "verificationStatus": "unverified"
    }
  ],
  "contacts": [
    {
      "type": "accounts_payable",
      "name": "Accounts Team",
      "email": "accounts@example.com",
      "phone": null
    }
  ],
  "addresses": []
}
```

**Response**

```json
{
  "data": {
    "vendorId": "vnd_001",
    "legalName": "Adepoju & Partners Limited",
    "displayName": "Adepoju & Partners",
    "source": "buyer_created_external",
    "portal": { "status": "not_invited", "vendorPortalUserId": null },
    "status": "pending_review",
    "createdAt": "2026-11-30T10:00:00Z",
    "version": 1
  }
}
```

Create or activate its relationship with the paying legal entity:

`POST /vendors/:vendorId/entity-relationships`

```json
{
  "legalEntityId": "le_001",
  "currency": "NGN",
  "defaultPaymentMethod": "bank_transfer",
  "defaultVendorPaymentAccountId": "vpa_001",
  "relationshipStatus": "pending_review",
  "invoiceSubmissionMode": "buyer_entry",
  "portalParticipation": "not_invited"
}
```

**Relationship response should include** `vendorEntityRelationshipId`, `legalEntityId`, `status`, `defaultPaymentMethod`, `availablePaymentMethods`, `defaultVendorPaymentAccountId`, `availableSites`, `paymentAccounts`, `paymentReadiness`, `createdAt`, and `version`.

If Villeto's current Vendor API creates the entity relationship in the same operation, that is acceptable. The required result is still a distinct vendor identity and legal-entity relationship.

### 4.4 Eligible vendor picker contract

The current `GET /bill-pay/eligible-invoice-vendors?legalEntityId=...` can be retained, but it must return both portal-registered and internally created external suppliers. Its eligibility rules should be based on the buyer's vendor relationship, not portal membership.

**Proposed response**

```json
{
  "data": {
    "siteRequired": false,
    "vendors": [
      {
        "vendorId": "vnd_dell",
        "vendorEntityRelationshipId": "ver_001",
        "legalName": "Dell Supplies Nigeria Limited",
        "displayName": "Dell Supplies Nigeria",
        "source": "villeto_network",
        "vendorStatus": "active",
        "relationshipStatus": "approved",
        "portal": {
          "status": "registered",
          "canSubmitInvoices": true
        },
        "defaultPaymentMethod": "bank_transfer",
        "availablePaymentMethods": ["bank_transfer"],
        "defaultVendorPaymentAccountId": "vpa_001",
        "sites": [],
        "paymentAccounts": [
          {
            "vendorPaymentAccountId": "vpa_001",
            "bankName": "Access Bank",
            "accountName": "Dell Supplies Nigeria Limited",
            "maskedAccountNumber": "••••••4712",
            "currency": "NGN",
            "verificationStatus": "verified",
            "isDefault": true,
            "isEligibleForPayment": true
          }
        ],
        "paymentReadiness": { "canPay": true, "blockers": [] }
      },
      {
        "vendorId": "vnd_002",
        "vendorEntityRelationshipId": "ver_002",
        "legalName": "Adepoju & Partners Limited",
        "displayName": "Adepoju & Partners",
        "source": "buyer_created_external",
        "vendorStatus": "active",
        "relationshipStatus": "approved",
        "portal": { "status": "not_invited", "canSubmitInvoices": false },
        "defaultPaymentMethod": null,
        "availablePaymentMethods": ["bank_transfer"],
        "defaultVendorPaymentAccountId": null,
        "sites": [],
        "paymentAccounts": [],
        "paymentReadiness": {
          "canPay": false,
          "blockers": ["VERIFIED_PAYMENT_ACCOUNT_REQUIRED"]
        }
      }
    ]
  }
}
```

**Frontend requirement:** display portal membership as informational metadata. Do not disable an external vendor merely because `portal.status === "not_invited"`. If its relationship is pending or its bank details are unverified, explain the actual blocker.

### 4.5 Vendor payment accounts and bank-change control

Supplier bank details belong to the vendor/entity relationship or a vendor payment-account resource. They do not belong as raw strings on every Bill.

Recommended fields:

- `vendorPaymentAccountId`, `vendorId`, `vendorEntityRelationshipId`.
- `bankCode`, `bankName`, `accountName`, `accountNumber` (write-only/securely stored), `maskedAccountNumber` (read model), `currency`, `countryCode`.
- `verificationStatus`: `pending`, `verified`, `rejected`, `expired`.
- `status`: `active`, `inactive`, `pending_change`.
- `verificationMethod`, `verifiedAt`, `verifiedBy`, `verificationReference`.
- `isDefault`, `effectiveFrom`, `createdAt`, `version`.

**Important controls**

1. The browser may submit a new bank account to a protected vendor-bank endpoint, but it must never submit a client-generated `verifiedBankName` or mark an account verified.
2. The backend/provider performs account-name resolution and records the verification result.
3. Account-number responses must be masked. Do not expose the full NUBAN in vendor list/detail responses.
4. A bank change creates a new pending account/change request. It must not overwrite the previously verified destination.
5. A pending bank change places a payment hold or requires an explicit controlled resolution. Do not silently route a payment to the new account.
6. The person who requests a bank change must not approve it. The vendor creator, bank-detail requester, bank-detail approver and payment releaser must be checked against the tenant's segregation-of-duties policy; incompatible combinations must be blocked or require an explicitly governed exception.
7. Apply a configurable cooling-off/payment-hold period after a material bank-detail change. The new destination must not become payment-eligible merely because technical account-name verification succeeded. Where risk/policy requires it, require an independently sourced callback or supplier confirmation using previously trusted contact details, not contact details supplied in the change request.
8. Preserve the previous verified account and its audit history. Record who requested, independently verified, approved and activated the new account, timestamps, verification channel, effective date and any exception reason.
9. Never auto-generate a TIN or other statutory identifier when the user omits it. Store it as missing/unverified where optional, or block the workflow where legally required.

**Proposed requests**

- `POST /vendors/:vendorId/entity-relationships/:relationshipId/payment-accounts` — create a pending payment account.
- `POST /vendor-payment-accounts/:accountId/verify` — start/record verification through the configured verification provider; the client cannot pass `verified: true`.
- `POST /vendor-payment-accounts/:accountId/approve` — controlled approval if a distinct approval stage is required.
- `POST /vendor-payment-accounts/:accountId/reject` — reject with reason.

---

## 5. Payment method and destination — what the Bill should capture

This section is about **how the supplier will be paid**, not the invoice due-date terms. The Bill form should let the user choose or confirm a payment method when that information is known, while keeping the supplier's sensitive payment details in a controlled vendor payment profile.

### 5.1 The recommended ERP pattern

A mature AP system generally separates three records:

1. **Supplier payment profile:** the supplier's approved bank account(s), or an approved virtual-card payment profile where the supplier participates in such a programme.
2. **Bill payment preference:** the intended method and optional supplier destination selected for this particular Bill. It normally defaults from the vendor/entity relationship and can be overridden only when policy permits.
3. **Payment instruction:** the final executable instruction created during a payment run. It combines the payable allocation, selected supplier destination, payment method/rail, and the buyer's funding account.

The Bill must not contain duplicated raw bank details or raw card credentials. It should reference a verified supplier payment profile. A payment run must separately select the buyer's funding account. These are two different sides of a transfer.

This mirrors established ERP patterns: supplier bank accounts are maintained as supplier master data, multiple accounts may exist, and the payment programme selects an account that is valid for the method/currency. Some ERPs also permit a payment method or partner bank selection at invoice/payment-line level. [SAP supplier payment details](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/6d31005aa10649649041a0b205f5f4f7/9af9c5536a51204be10000000a174cb4.html) · [Microsoft Dynamics 365 vendor bank accounts](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/maintain-vendor-bank-info) · [SAP supplier payment method](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/3cb1182b4a184bdd93f8d62e3f1f0741/2a37c6535e601e4be10000000a174cb4.html).

### 5.2 What the user should see when creating a Bill

Add a **Payment method** section to both Standard Bill and Recurring Bill creation. It should behave as follows:

- Prefill the vendor/entity relationship's default payment method when one exists.
- Show only methods supported for the selected legal entity, vendor, currency, and configured payment provider.
- For **Bank transfer**, let the user select one of the vendor's active, verified payment accounts. Display the account holder name, bank name, masked account number, currency and verification state. If no verified account exists, offer an authorised action to add one to the vendor record; do not treat portal registration as required.
- For **Supplier virtual card**, show this option only when Villeto has a real supplier virtual-card payment capability and the supplier is enrolled/eligible. Select an approved supplier virtual-card/digital-payment profile.
- For **Company card**, show this option only when the Cards/payment-provider domain exposes an active company-owned card instrument that is explicitly eligible for settling supplier Bills. The user selects a masked card/instrument; do not ask the user to type a PAN, expiry date or CVV into the Bill.
- Do not conflate a supplier virtual-card programme with a company card used at supplier checkout. They have different payer/recipient semantics and may require different provider operations and accounting treatment.
- Allow the user to leave the preference unselected when payment will be decided later, provided the Bill's policy permits it. The payable can still be reviewed/approved; payment readiness will show the missing selection as a blocker before payment execution.
- Allow a permitted per-Bill override without changing the vendor's default. The backend must record who changed it and why when the change is sensitive or occurs after approval.

**Important:** It is valid for the Bill to capture a preferred method, but final validation and payment execution happen later. The approved Bill is the payable. The payment instruction is the executable transfer. If the method or destination changes after approval, the system must revalidate and may require renewed payment authorization.

### 5.3 Bank-transfer destination data

The supplier payment account is created once under the vendor/entity relationship and referenced by Bills and payment instructions. A Bill must not re-submit all bank details every time.

**Proposed write payload — add a supplier bank account**

`POST /vendors/:vendorId/entity-relationships/:relationshipId/payment-accounts`

```json
{
  "countryCode": "NG",
  "currency": "NGN",
  "accountHolderName": "Eko Electricity Distribution Plc",
  "bankCode": "057",
  "accountNumber": "0123456789",
  "accountType": "business_current",
  "remittanceEmail": "remittance@example.com"
}
```

This is illustrative only. The backend must resolve bank name from the authoritative bank directory when possible, validate the country/rail-specific identifiers, encrypt or tokenize sensitive values at rest, and pass the information to the configured verification provider. The client must not supply `verificationStatus: "verified"` or a trusted resolved account name.

The country-specific bank data model should support only the fields relevant to the selected country and rail. Common fields include:

```ts
interface VendorBankAccountInput {
  countryCode: string;
  currency: string;
  accountHolderName: string;
  bankName?: string | null;
  bankCode?: string | null;
  branchCode?: string | null;
  accountNumber?: string | null;       // write-only; never returned in normal reads
  accountType?: string | null;
  routingNumber?: string | null;       // e.g. US routing / ABA where applicable
  sortCode?: string | null;            // e.g. UK
  iban?: string | null;                // where applicable
  swiftBic?: string | null;            // international routing where applicable
  remittanceEmail?: string | null;
}
```

Do not require every field for every country. The API should return the payment rail's required fields/validation rules, because routing conventions vary by country. For Nigeria, the UI may collect the account number and bank selection/code and display the resolved account name after verification. For international transfers, IBAN, SWIFT/BIC, routing number, sort code or local bank keys may be required depending on the destination country and rail. [Microsoft's vendor-bank documentation](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/maintain-vendor-bank-info) documents bank name, account number, routing number, effective/expiry dates and SWIFT/IBAN requirements for non-US accounts; SAP's [Business Partner BankDetails API](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/44e06f22436c43e582db6ccd5250e29b/82ea81714e5b4a4091accaff34f2a06f.html) exposes country, bank key, account holder, bank name and account identifiers.

**Read model — safe bank account summary**

```ts
interface VendorPaymentAccountSummary {
  vendorPaymentAccountId: string;
  type: "bank_account";
  countryCode: string;
  currency: string;
  accountHolderName: string;
  bankName: string;
  bankCode?: string | null;
  maskedAccountNumber: string;         // e.g. ••••6789
  maskedIban?: string | null;
  verificationStatus: "pending" | "verified" | "rejected" | "expired";
  status: "active" | "inactive" | "pending_change" | "blocked";
  isDefault: boolean;
  verifiedAt?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  version: number;
}
```

The full account number is write-only in ordinary application APIs. It must never appear in vendor list/detail responses, Bills, payment-run summaries, logs, analytics or error messages. The backend may pass it to the payment provider through a protected payment adapter.

### 5.4 Card / virtual-card payment data

The word **card** covers different financial behaviours. Villeto must not treat them as one generic Bill payment method:

| Scenario | Correct model | What Bill Pay should store |
|---|---|---|
| Villeto's payment provider issues a one-time/single-use virtual card for a supplier to receive payment | Supplier virtual-card payment | A reference to the supplier's eligible virtual-card/digital-payment profile and programme state. No raw PAN/CVV. |
| Finance pays an existing supplier invoice at the supplier's checkout using a Villeto-owned corporate/virtual card | Card-funded Bill payment | A reference to an eligible company-owned card/payment instrument, returned by the Cards/payment-provider domain. The card is a buyer-side funding instrument, not the supplier's bank account. |
| An employee buys goods/services using a company card and there is no pre-existing AP invoice being settled | Card expense / card transaction | A Cards/Expenses transaction, not a normal AP payment instruction. Link to a Bill only when that transaction is deliberately settling an existing payable. |
| A SaaS provider automatically charges Villeto's corporate card every month | Recurring card subscription | A Cards/Subscriptions profile and card-issuer transaction feed, not a recurring vendor Bill template by default. |
| Supplier gives the buyer a card number to pay them | Do not model as generic free-text card details | Use an approved provider/tokenisation flow or a supported card-payment integration; never store card credentials in a Bill. |

Oracle Fusion's virtual-card supplier-payment pattern is particularly relevant: the supplier must be enrolled in a virtual-card programme, the payment instrument is represented by a separate **Digital Payment Account**, and the invoice selects that profile when its payment method is virtual card. Oracle explicitly distinguishes this from selecting a bank account for other payment methods. [Oracle — Digital Payment Account for Virtual Card Payments](https://docs.oracle.com/en/cloud/saas/readiness/erp/25d/fins25d/25D-fin-wn-f40738.htm).

**Proposed virtual-card supplier profile (only when provider capability exists)**

```ts
interface SupplierVirtualCardProfile {
  supplierCardPaymentProfileId: string;
  vendorId: string;
  vendorEntityRelationshipId: string;
  provider: string;
  programmeId: string;
  enrolmentStatus: "not_enrolled" | "pending" | "enrolled" | "suspended";
  deliveryMethod: "secure_portal" | "remittance_email" | "provider_managed";
  remittanceEmail?: string | null;
  supportedCurrencies: string[];
  status: "active" | "inactive" | "blocked";
  version: number;
}
```

This is a supplier payment profile, not a card object or card credential. The actual virtual-card PAN/expiry/CVV, if issued, belongs to the PCI-controlled issuer/provider environment and should not be returned to the Bill Pay frontend.

**Buyer-owned card instrument reference (only if a card-funded Bill payment is supported)**

```ts
interface CompanyCardPaymentInstrumentSummary {
  companyPaymentInstrumentId: string;
  instrumentType: "virtual" | "physical" | "single_use";
  provider: string;
  brand: string | null;
  last4: string;
  currency: string;
  status: "active" | "frozen" | "expired" | "blocked";
  availableLimit?: string | null;
  eligibleForBillPayment: boolean;
  blockers: Array<{ code: string; message: string }>;
}
```

The Bill Pay API should only receive the provider-owned `companyPaymentInstrumentId`; it must not accept or return the card PAN, expiry date, CVV or reusable provider secret. Whether a card may be used for supplier invoice settlement depends on issuer/programme support, supplier checkout acceptance, limits, and legal-entity policy. A card that is merely available for employee expenses is not automatically eligible for Bill Pay.

### 5.5 Bill-level payment preference contract

**Proposed write shape** (both standard Bill and non-invoice voucher; preference may be null if policy allows deferral):

```json
{
  "paymentPreference": {
    "method": "bank_transfer",
    "vendorPaymentAccountId": "vpa_ekedc_001",
    "supplierCardPaymentProfileId": null,
    "companyPaymentInstrumentId": null
  }
}
```

For virtual card:

```json
{
  "paymentPreference": {
    "method": "virtual_card",
    "vendorPaymentAccountId": null,
    "supplierCardPaymentProfileId": "scpp_001",
    "companyPaymentInstrumentId": null
  }
}
```

For a buyer-owned company card (only when configured for Bill settlement):

```json
{
  "paymentPreference": {
    "method": "company_card",
    "vendorPaymentAccountId": null,
    "supplierCardPaymentProfileId": null,
    "companyPaymentInstrumentId": "cpi_001"
  }
}
```

For deferred selection:

```json
{ "paymentPreference": null }
```

The client should send only the selected method and profile IDs. `selectionSource`, verification state, payment readiness and the resolved display snapshot are server-owned; omit `selectionSource` from client requests if the backend derives it. The response should include:

```ts
interface BillPaymentPreferenceRead {
  method: "bank_transfer" | "virtual_card" | "company_card" | null;
  selectionSource: "vendor_default" | "bill_override" | "payment_run_selection" | null;
  vendorPaymentAccount: VendorPaymentAccountSummary | null;
  supplierCardPaymentProfile: SupplierVirtualCardProfile | null;
  companyPaymentInstrument: CompanyCardPaymentInstrumentSummary | null;
  paymentReadiness: {
    status: "ready" | "blocked" | "warning";
    blockers: Array<{ code: string; message: string }>;
  };
}
```

Use a vendor/entity relationship default such as `defaultPaymentMethod` and `defaultVendorPaymentAccountId` to prefill the Bill. Bill-level selection does not mutate that default. A payment run may choose a different eligible method/destination if policy permits, but that choice must appear explicitly in the payment instruction and approval summary.

### 5.6 Payment methods/options endpoint

The frontend needs to know which choices are genuinely available for this vendor, legal entity and currency. Do not hardcode `bank_transfer` and `card` in the UI.

`GET /bill-pay/payment-options?legalEntityId=le_001&vendorId=vnd_001&currency=NGN`

```json
{
  "data": {
    "availableMethods": [
      {
        "code": "bank_transfer",
        "label": "Bank transfer",
        "enabled": true,
        "default": true,
        "requiresVendorPaymentAccount": true,
        "destinations": [
          {
            "vendorPaymentAccountId": "vpa_001",
            "label": "Zenith Bank ••••2901",
            "accountHolderName": "Eko Electricity Distribution Plc",
            "verificationStatus": "verified",
            "currency": "NGN",
            "eligible": true
          }
        ],
        "blockers": []
      },
      {
        "code": "virtual_card",
        "label": "Supplier virtual card",
        "enabled": false,
        "default": false,
        "requiresVendorPaymentAccount": false,
        "supplierCardPaymentProfileId": null,
        "blockers": [
          { "code": "SUPPLIER_NOT_ENROLLED", "message": "This supplier is not enrolled for virtual-card payments." }
        ]
      },
      {
        "code": "company_card",
        "label": "Company card",
        "enabled": false,
        "default": false,
        "requiresVendorPaymentAccount": false,
        "companyPaymentInstruments": [],
        "blockers": [
          { "code": "BILL_CARD_PAYMENT_NOT_CONFIGURED", "message": "Company cards are not enabled for supplier Bill settlement." }
        ]
      }
    ],
    "defaultMethod": "bank_transfer",
    "paymentSelectionRequiredBeforeApproval": false,
    "paymentSelectionRequiredBeforePaymentInstruction": true
  }
}
```

The endpoint's response should be authoritative for the current combination of entity, supplier, currency, provider availability, payment limits and policy. It should return method-specific blockers rather than just hiding an unavailable option.

### 5.7 Payment readiness and lifecycle rules

- Bill approval confirms that the liability is valid and approved. It does not prove that payment destination details are valid or that a bank transfer has been released.
- An approved Bill may remain `paymentReadiness.status = "blocked"` because its supplier has no verified bank account, is not enrolled for virtual-card payment, or has a payment hold.
- Payment preparation/recording/export must validate the current active vendor relationship, selected destination/profile or company card instrument, verification/active/limit state, currency compatibility, bank-change cooling-off state, funding account, available payment amount, duplicate-payment protection and payment authorization. A provider release is only available when a real provider integration is enabled.
- A vendor bank-account change creates a new pending account/version. It must not overwrite the old verified account or silently redirect already-approved Bills or created payment instructions.
- Payment instructions must capture an immutable destination reference/version and a safe display snapshot at creation/authorization. A changed destination after authorization must invalidate or re-open the relevant authorization, according to policy.
- The **funding account** belongs to the paying legal entity and is selected for the payment run/instruction. It is not a vendor field and should not be collected in Bill creation.
- Manual payment recording is an action taken after a payment was made outside Villeto. It is not a supplier payment method to select as though Villeto will execute it.

### 5.8 Recurring Bill payment preference

A recurring Bill template may store a default payment preference just like a Bill. Each generated Bill inherits the method/profile reference, but it remains an independent Bill that can be reviewed and corrected.

Do not copy raw bank details into the recurring template or every generated Bill. At payment-run creation, resolve the currently active, verified supplier destination and revalidate it. If the bank profile changed, became unverified, expired, or was blocked after the template was created, return a payment blocker and require review. Do not automatically redirect a recurring payment to an unapproved destination.

For recurring SaaS charges that the merchant automatically charges to a corporate card, use the separate Cards/Subscriptions model. Do not create a recurring AP Bill merely to represent a corporate-card subscription transaction unless there is an actual supplier invoice/payable that the AP team needs to approve and settle.

## 6. Bill creation and data contract

### 6.1 Bill creation form requirements

For an invoice-backed Bill, support:

- Legal entity (derived from the active entity workspace; visible in the UI).
- Vendor (network supplier or external/internal supplier).
- Invoice number, invoice date, and received date where known.
- Due date as shown on the invoice, or calculated by an agreed invoice-date policy where the source does not provide one; it is not the payment method.
- Currency, subject to legal-entity and payment support.
- Bill description/business purpose.
- Support type: non-PO, PO-backed, or linked to an Internal Purchase Approval.
- Line items: description, quantity, unit price, discount, tax code, expense/asset account, department and any supported accounting dimensions.
- Tax and withholding selections/calculations.
- Supporting files/evidence; invoice attachment optional only where the legal-entity policy permits it.
- Payment method preference (prefilled from the vendor/entity relationship): bank transfer or a provider-enabled supplier virtual-card option.
- For bank transfer, select a verified vendor payment account; do not store raw account details on the Bill. For virtual card, select an eligible supplier virtual-card profile; never collect raw card credentials. The preference may be deferred until payment-run creation where policy allows.

For a non-invoice voucher, support:

- `voucherType`: `contract_lease`, `advance_deposit`, `statutory_fee`, `payment_voucher`, or a governed extensible code.
- Voucher/reference number.
- Business justification.
- Payee/vendor.
- Amount, currency, line/account allocation, tax treatment, payment method preference (optional where policy allows), and evidence/contract reference.
- No fake invoice number or invoice date.

### 6.2 Invoice attachment policy

The product-design direction allows invoice evidence to be optional in some Bill creation scenarios. The current backend capture contract requires `invoiceNumber` and `invoiceDate`, and the current submit route requires a clean invoice document. These rules need to be reconciled before frontend integration.

Recommended distinction:

- For `billType: "invoice"`, invoice number/date should be captured when the user has an invoice. The file attachment is required only when the legal-entity/vendor policy says it is required. The response must tell the frontend whether it is required and why.
- For `billType: "non_invoice_voucher"`, invoice number/date/document are not required. The voucher reference, justification, and required alternative evidence are validated instead.
- A missing invoice attachment is not the same as a non-invoice voucher.

Return validation requirements rather than hardcoding the rule in React.

### 6.3 Proposed Bill create request

Recommended resource naming is `/bill-pay/bills`. The backend may temporarily keep `/bill-pay/intakes/:id/invoice` as a compatibility adapter, but the frontend needs the same domain contract either way.

`POST /bill-pay/bills`

Headers:

```http
Authorization: Bearer <token>
X-Villeto-Legal-Entity: le_001
Idempotency-Key: <unique-request-key>
Content-Type: application/json
```

Invoice-backed, non-PO Bill:

```json
{
  "legalEntityId": "le_001",
  "vendorId": "vnd_001",
  "vendorEntityRelationshipId": "ver_001",
  "vendorSiteId": null,
  "billType": "invoice",
  "supportType": "non_po",
  "source": "manual",
  "description": "November office electricity bill",
  "invoice": {
    "invoiceNumber": "EKEDC-2026-1190",
    "invoiceDate": "2026-11-20",
    "receivedDate": "2026-11-25",
    "servicePeriodStart": "2026-11-01",
    "servicePeriodEnd": "2026-11-30"
  },
  "currency": "NGN",
  "dueDate": "2026-11-20",
  "paymentPreference": {
    "method": "bank_transfer",
    "vendorPaymentAccountId": "vpa_ekedc_001",
    "supplierCardPaymentProfileId": null,
    "companyPaymentInstrumentId": null
  },
  "purchaseOrderId": null,
  "internalPurchaseApprovalId": null,
  "voucher": null,
  "lines": [
    {
      "description": "Electricity supply — November 2026",
      "quantity": "1.0000",
      "unitOfMeasure": "service",
      "unitPrice": "450000.0000",
      "discountAmount": "0.00",
      "taxCodeId": "tax_vat_standard",
      "withholdingTaxCodeId": null,
      "accountingDistribution": [
        {
          "accountId": "gl_6100",
          "departmentId": "dept_admin",
          "costCenterId": null,
          "projectId": null,
          "allocationPercent": "100.0000"
        }
      ]
    }
  ],
  "charges": [],
  "notes": "Created from the finance workspace."
}
```

Non-invoice voucher:

```json
{
  "legalEntityId": "le_001",
  "vendorId": "vnd_lawma",
  "vendorEntityRelationshipId": "ver_lawma_001",
  "billType": "non_invoice_voucher",
  "supportType": "non_po",
  "source": "manual",
  "description": "Monthly statutory waste-management fee",
  "invoice": null,
  "voucher": {
    "voucherType": "statutory_fee",
    "referenceNumber": "LAWMA-2026-11",
    "justification": "Monthly statutory fee for the Lagos office."
  },
  "currency": "NGN",
  "dueDate": "2026-11-25",
  "paymentPreference": null,
  "purchaseOrderId": null,
  "internalPurchaseApprovalId": null,
  "lines": [
    {
      "description": "Waste management service fee",
      "quantity": "1.0000",
      "unitOfMeasure": "service",
      "unitPrice": "85000.0000",
      "discountAmount": "0.00",
      "taxCodeId": null,
      "withholdingTaxCodeId": null,
      "accountingDistribution": [
        {
          "accountId": "gl_statutory_fees",
          "departmentId": "dept_admin",
          "costCenterId": null,
          "projectId": null,
          "allocationPercent": "100.0000"
        }
      ]
    }
  ],
  "charges": [],
  "notes": "Alternative statutory notice attached."
}
```

### 6.4 Bill create response

The response must return the saved record and the server-calculated fields needed to render it. Do not return only `{ billId }` and make the frontend refetch several unrelated endpoints to reconstruct the record.

```json
{
  "data": {
    "billId": "bill_001",
    "billNumber": "BILL-2026-101",
    "billType": "invoice",
    "supportType": "non_po",
    "source": "manual",
    "status": "draft",
    "approvalStatus": "not_submitted",
    "matchingStatus": "not_required",
    "postingStatus": "not_posted",
    "paymentStatus": "unpaid",
    "legalEntity": {
      "legalEntityId": "le_001",
      "legalName": "Villeto Nigeria Limited",
      "baseCurrency": "NGN"
    },
    "vendor": {
      "vendorId": "vnd_001",
      "vendorEntityRelationshipId": "ver_001",
      "legalName": "Eko Electricity Distribution",
      "displayName": "EKEDC",
      "source": "villeto_network",
      "portalStatus": "registered"
    },
    "invoice": {
      "invoiceNumber": "EKEDC-2026-1190",
      "invoiceDate": "2026-11-20",
      "receivedDate": "2026-11-25"
    },
    "dueDate": "2026-11-20",
    "paymentPreference": {
      "method": "bank_transfer",
      "selectionSource": "vendor_default",
      "vendorPaymentAccount": {
        "vendorPaymentAccountId": "vpa_ekedc_001",
        "bankName": "Zenith Bank",
        "accountHolderName": "Eko Electricity Distribution Plc",
        "maskedAccountNumber": "••••2901",
        "verificationStatus": "verified"
      },
      "supplierCardPaymentProfile": null,
      "companyPaymentInstrument": null,
      "paymentReadiness": { "status": "ready", "blockers": [] }
    },
    "currency": "NGN",
    "totals": {
      "subtotal": "450000.00",
      "discountTotal": "0.00",
      "taxTotal": "0.00",
      "withholdingTotal": "0.00",
      "grossAmount": "450000.00",
      "vendorPayableAmount": "450000.00",
      "creditAppliedAmount": "0.00",
      "settledAmount": "0.00",
      "outstandingVendorPayable": "450000.00"
    },
    "paymentReadiness": {
      "canPay": true,
      "blockers": [],
      "warnings": []
    },
    "documentPolicy": {
      "invoiceAttachmentRequired": false,
      "supportingEvidenceRequired": false,
      "missingEvidence": []
    },
    "lines": [],
    "documents": [],
    "version": 1,
    "createdAt": "2026-11-30T10:00:00Z",
    "updatedAt": "2026-11-30T10:00:00Z"
  }
}
```

The example omits repeated line details for readability; the actual response must include them.

### 6.5 Bill line and tax requirements

Use decimal strings for money and quantity. Do not use JavaScript floating-point numbers as the authoritative financial representation.

Line-level fields should support:

- `description`, `quantity`, `unitOfMeasure`, `unitPrice`, `discountAmount`.
- `taxCodeId` and `withholdingTaxCodeId` where applicable.
- `accountingDistribution[]`: account, department, cost centre, project, and allocation percentage/amount where supported.
- PO/IPA line reference for matched Bills.

A category label is not a substitute for the ledger account. The UI may display “Utilities” as a category, but the API must return the actual `accountId` and a readable account object.

**Tax handling:** do not use only a free-form `taxAmount` and `withholdingAmount` at the Bill header. Return itemised tax calculations with their code, type, base, rate, amount, and treatment. Tax codes and rates must be configured/effective-dated by jurisdiction and legal entity; do not hardcode Nigeria rates into the frontend or the API DTO.

At minimum, the response should distinguish:

- Gross supplier invoice amount.
- VAT/input tax amount and recoverability/treatment.
- Withholding tax deducted from the supplier payment, where applicable.
- Net amount payable to the supplier.
- Statutory tax liability retained for remittance.

Illustration only: if a gross payable is ₦1,000,000 and a configured withholding calculation is ₦50,000, the vendor transfer may be ₦950,000 while ₦50,000 remains a tax liability. The Bill must not simply mark ₦1,000,000 as transferred to the vendor. This is an illustration, not a statement of a current statutory rate.

The authoritative tax computation and posting must be done server-side and exposed in the Bill response for the frontend to explain.

### 6.6 Dates and totals must be server-owned

Keep separate fields for:

- `invoiceDate`: date shown on the supplier invoice.
- `receivedDate`: when the buyer received it.
- `postingDate`: accounting date selected/validated by Finance.
- `dueDate`: the supplier-invoice due date or an agreed backend-calculated date; keep it separate from `paymentPreference`.
- `servicePeriodStart` / `servicePeriodEnd`: period the service relates to.
- `paymentTermsId` / `paymentTermsSnapshot`: agreed terms used to calculate the due date and any cash-discount window.
- `discountDueDate`, `discountPercent` and `discountAmountAvailable` where terms support early-payment discounts.

Payment terms must be distinct from payment method and payment destination. The backend should calculate and persist the due date from the applicable terms and date basis (invoice date, receipt date or another configured basis). The payment proposal must consider due date, discount windows, holds, payment blocks, currency, available credits and outstanding payable. Do not let the frontend calculate authoritative due dates or discount eligibility.

The frontend may preview calculations, but the backend response is authoritative. Bill totals, tax totals, payable amount, credits, paid amount, and outstanding amount must be calculated from persisted financial records, not trusted from client-supplied aggregate numbers.

---

## 7. Bill register and detail response

### 7.1 List endpoint

`GET /bill-pay/bills`

Recommended query parameters:

- `legalEntityId`, `vendorId`, `billType`, `supportType`, `source`.
- `approvalStatus`, `matchingStatus`, `postingStatus`, `paymentStatus`, `holdStatus`.
- `dueDateFrom`, `dueDateTo`, `invoiceDateFrom`, `invoiceDateTo`.
- `departmentId`, `accountId`, `search`, `page`, `limit`, `sortBy`, `sortOrder`.

The all-entity workspace may be read-only and should be selected through the existing legal-entity workspace convention. Do not accept `legalEntityId=all` as a normal UUID query if the current gateway uses `X-Villeto-Legal-Entity: all`.

### 7.2 Summary response minimum fields

Each row needs:

- `billId`, `billNumber`, `billType`, `invoiceNumber` (nullable), `description`.
- `legalEntity`, `vendor`, vendor portal/source flags.
- `invoiceDate`, `dueDate`, payment method/destination summary, currency.
- `grossAmount`, `vendorPayableAmount`, `outstandingVendorPayable`.
- approval, matching, posting, payment and hold statuses.
- `isOverdue`, `nextAction`, `availableActions`, `createdAt`, `updatedAt`.

### 7.3 Detail response minimum fields

Include all list fields plus:

- Full line items and accounting distributions.
- Tax summary and calculated totals.
- Payment preference snapshot, selected method, masked supplier destination/profile, payment-readiness blockers, and payment instruction allocations.
- Documents/evidence with scan state and on-demand access metadata.
- Purchase Order / IPA reference and matching result by line.
- Approval workflow steps and decision history.
- AP posting/journal/obligation references.
- Credit-note applications and payment allocations.
- Payment readiness blockers.
- Timeline/audit events relevant to the Bill.
- `version` for optimistic concurrency.

### 7.4 Available actions

Return an explicit action model to avoid frontend logic that guesses based on status alone:

```ts
interface AvailableAction {
  action: string;
  enabled: boolean;
  disabledReason?: string | null;
  requiredPermission?: string;
}
```

Examples: `edit`, `submit`, `approve`, `reject`, `request_correction`, `resolve_matching_exception`, `create_payment`, `record_external_payment`, `void`. The backend remains the authority and must revalidate permissions/state on every mutation.

---

## 8. Intake, evidence and Bill conversion

The existing separate intake pipeline is a good foundation and should remain separate from Bills.

### Required behaviour

- Supported intake sources may include manual, PDF upload, email/OCR, vendor portal, WhatsApp and future API integrations.
- Store original message/document metadata and source identity.
- Malware/file validation runs before evidence is made available.
- OCR/extraction output is a suggestion. Users can correct it before saving/submitting the Bill.
- Intake can be failed, retried, cancelled, reviewed, or converted.
- An intake may create zero, one or multiple Bills.
- Duplicate detection should use vendor, legal entity, normalized invoice number, invoice date, amount, currency, PO reference and document fingerprint; return `possible_duplicate` / `confirmed_duplicate`, candidate Bill IDs, match reasons and the policy outcome. A user override must require permission, a reason and an audit event. Do not rely on invoice number alone, and do not silently merge two invoices.

### Current contract issue to resolve

The current manual intake path creates an intake, captures a vendor invoice using `PUT /intakes/:id/invoice`, then submits through `/intakes/:id/invoice/submit`. It currently requires `vendorId`, `invoiceNumber`, `invoiceDate`, at least one line, and a clean invoice document before submission. That does not yet represent external vendor quick creation, non-invoice vouchers, optional invoice evidence, payment-method selection, or the full Bill model.

Retain the intake workflow, but make conversion create the same Bill model described in Sections 6 and 7. Do not create a weaker “invoice” model for manually entered Bills and a different model for portal Bills.

### Document access

Continue to return a short-lived signed URL only when a user opens a document. Do not expose public storage URLs or load every attachment in the Bills list.

---

## 9. Matching, purchase orders and Internal Purchase Approval

### 9.1 Matching modes

Support at least:

- **No matching:** non-PO operational Bills where policy permits.
- **Two-way match:** PO versus invoice (price, quantities, charges and remaining PO commitment).
- **Three-way match:** PO versus receipt versus invoice.
- **IPA validation:** invoice/Bill compared with an internally approved purchase commitment; it is not a supplier-issued PO.

Not every utility or professional-services Bill needs three-way matching. The matching policy should be determined by legal entity, vendor, item/service category, PO configuration and policy—not hardcoded globally.

### 9.2 Matching result contract

PO/receipt matching and internal commitment validation are separate controls. `BillMatchingResult.policy` must describe only document matching (`none`, `two_way`, `three_way`). IPA must not be added to this enum: it is a pre-commitment validation, not invoice/PO/receipt matching.

Return a structured result that the UI can render by line:

```ts
interface BillMatchingResult {
  matchingStatus: "not_required" | "pending" | "matched" | "exception" | "overridden";
  policy: "none" | "two_way" | "three_way";
  evaluatedAt: string;
  canProceedToApproval: boolean;
  canProceedToPayment: boolean;
  exceptions: Array<{
    exceptionId: string;
    code: string;
    severity: "warning" | "hold" | "blocker";
    message: string;
    lineId?: string;
    expectedValue?: string;
    actualValue?: string;
    resolutionOptions: string[];
  }>;
  lines: Array<{
    billLineId: string;
    purchaseOrderLineId?: string | null;
    orderedQuantity?: string;
    receivedQuantity?: string;
    acceptedQuantity?: string;
    invoicedQuantity: string;
    matchedQuantity?: string;
    poUnitPrice?: string;
    invoiceUnitPrice: string;
    priceVariance?: string;
    quantityVariance?: string;
    status: "matched" | "warning" | "exception" | "not_applicable";
  }>;
}
```

Tolerance values (price and quantity percentage/amount) must come from a configured policy. The demo's `Price ±2% / Qty 0%` can be a sample policy only; it must not become a global hardcoded rule.

### 9.3 Internal commitment validation (IPA)

Expose IPA validation independently from PO/receipt matching. The result should identify the approved commitment, amount consumed by posted/committed Bills, remaining commitment, current Bill amount, excess amount, status, blockers/warnings and whether the Bill may proceed. The backend must define whether draft/submitted Bills reserve commitment and when that reservation is released. Do not create a receipt, PO or vendor credit to make an IPA overrun appear valid.

```ts
interface CommitmentValidationResult {
  status: "not_required" | "valid" | "exception" | "over_limit";
  commitmentId: string | null;
  approvedAmount: string | null;
  consumedAmount: string | null;
  remainingCommitment: string | null;
  billAmount: string;
  excessAmount: string;
  canProceedToApproval: boolean;
  blockers: Array<{ code: string; message: string }>;
  warnings: Array<{ code: string; message: string }>;
  evaluatedAt: string;
}
```

### 9.4 Partial delivery and invoice handling

A receipt records what was actually received and accepted. The system must never create a fictional receipt merely to clear a matching hold.

For partial delivery:

- Preserve ordered, received, accepted, invoiced, and remaining quantities separately.
- An invoice for only the received portion may be matched to the relevant receipt lines; remaining PO quantity stays open.
- An invoice that bills more than received quantity may be placed on hold or partially processed only when the company's policy explicitly allows it.
- A partial approval/payment must be represented as an actual approved payable amount and allocation, not by silently changing the supplier invoice amount.
- A vendor credit note is created only from an actual supplier credit note or an approved commercial adjustment—not automatically because a delivery is short.

Resolution actions may include `request_correction`, `wait_for_receipt`, `accept_variance` (permission + reason), or `match_additional_receipt`. A `record-grn` action must be owned by receiving/procurement and must require actual receipt evidence.

### 9.4 Internal Purchase Approval (IPA)

Recommended lifecycle:

```text
Create IPA → approve internal spending commitment → goods/services received
→ supplier invoice arrives → create Bill linked to IPA → validate against IPA
→ normal Bill approval / AP posting / payment
```

IPA should expose `internalPurchaseApprovalId`, `referenceNumber`, `legalEntityId`, `vendorId` (when known), `scope/description`, `currency`, `approvedAmount`, `approvedLines`, `remainingCommitment`, `approvalStatus`, and evidence. It is never sent to the vendor. A Bill linked to an IPA must not exceed remaining approved commitment without an exception/approval.

---

## 10. Bill approval workflow

### 10.1 Bill approval is not payment authorization

Bill approval answers: **“Is this a valid company liability, supported by the required evidence and approvals?”**

Payment authorization answers: **“May Treasury release these funds from this funding account now?”**

They require separate permissions, records, and endpoints. Do not use `/payment-requests/:id/authorize` to approve a Bill.

### 10.2 Approval rule capability

The current amount-band rule (`minimumAmount`, `maximumAmount`, `requiredApprovals`) is too limited for the designed workflow. For v1, support ordered sequential steps with conditions based on at least:

- Legal entity.
- Amount range and currency.
- Department/cost centre.
- Bill support type (PO, IPA, non-PO, voucher).
- Vendor status/new-vendor flag or bank-change flag where a compliance gate is required.

Each step must resolve to an actual user or role/permission group. The rule must specify sequence, whether one or all assigned approvers must act, and whether the creator is excluded.

### 10.3 Approval route response

When a Bill is submitted, return the resolved workflow snapshot. This prevents a later rule edit from silently changing a workflow already in progress.

```ts
interface BillApprovalWorkflow {
  workflowId: string;
  status: "pending" | "approved" | "rejected" | "returned";
  currentStep: number | null;
  steps: Array<{
    approvalTaskId: string;
    sequence: number;
    label: string;
    approverType: "user" | "role";
    assignedUser?: { userId: string; name: string } | null;
    assignedRole?: { roleId: string; name: string } | null;
    status: "pending" | "approved" | "rejected" | "returned" | "skipped";
    decidedBy?: { userId: string; name: string } | null;
    decidedAt?: string | null;
    comment?: string | null;
  }>;
}
```

### 10.4 Proposed endpoints

- `GET /bill-pay/approval-rules?legalEntityId=...` — list configured rules.
- `POST /bill-pay/approval-rules` — create/update a rule with steps and conditions.
- `GET /bill-pay/approval-tasks?legalEntityId=...&status=pending` — current user's actionable tasks.
- `POST /bill-pay/bills/:billId/submit` — validation + workflow resolution.
- `POST /bill-pay/approval-tasks/:taskId/decision` — approve, reject, return for correction, or request information.

Decision request:

```json
{
  "decision": "approve",
  "comment": "Checked the invoice, coding and supporting evidence.",
  "expectedVersion": 3
}
```

Do not send `actorName`, `actorRole`, or `actorUserId` from the browser. The backend must derive the actor from the authenticated session and record the event.

### 10.5 Self-approval

Default policy: the Bill creator cannot approve their own Bill. A tenant-level exception may exist for small organisations where separation of duties is not practical, but it must be explicitly enabled, permission-gated, and audited. It must not be a frontend-only switch.

### 10.6 Approval outcomes and accounting

Recommended Bill status dimensions:

- `recordStatus`: `draft`, `submitted`, `returned`, `rejected`, `approved`, `voided`.
- `approvalStatus`: `not_submitted`, `pending`, `partially_approved`, `approved`, `rejected`, `returned`.
- `postingStatus`: `not_posted`, `pending`, `posted`, `posting_failed`, `reversed`.
- `matchingStatus`: independent matching result.
- `paymentStatus`: `unpaid`, `scheduled`, `partially_paid`, `paid`, `on_hold`.

Final approval may trigger posting automatically when the legal entity's accounting policy says so, but the response must still show the separate `postingStatus`, `journalEntryId`, `financialObligationId`, and any posting failure. Approval must never imply that money has been transferred.

---

## 11. Payment proposals, instructions, Payments and execution

### 11.1 Correct the current batch model

The demo can select multiple approved Bills from multiple vendors for a payment run. The current `POST /payment-requests` shape requires one `beneficiaryId` and one `destinationAccountId`; that shape is valid for one payee instruction, not a multi-vendor run.

Keep these responsibilities distinct:

- `PaymentRun`: a finance proposal/batch for one legal entity, with selected Bills, funding account, currency/payment context, requested execution date, totals and maker/checker authorization.
- `PaymentInstruction`: a beneficiary-specific instruction within the run, grouped by payee, destination, currency and compatible payment method.
- `Payment`: the canonical financial settlement record created for a manual or provider-channel payment. It owns payment allocations, execution channel, posting state and reconciliation state.
- `PaymentAttempt`: a child record used only when Villeto actually submits a payment through a provider/bank integration. A manual payment must not fabricate a provider attempt.
- `BankTransaction`: the imported/received bank statement movement used for reconciliation.

Do not create separate `Payment` and `ExternalPayment` accounting entities. Manual and provider payments must converge on the same Payment aggregate and AP settlement routines. `executionChannel` describes how the payment was initiated; it is not a different supplier payment method.

For v1, use manual execution unless a real provider rail is already production-integrated. Villeto may prepare payment instructions/export files and record a payment made through the company's bank portal. Do not expose a release action that simulates a transfer. If an ISO 20022 `pain.001` export or local bank bulk-upload format is supported, document the exact supported format, validation, file generation, approval and export audit trail. Do not claim a bank accepted or executed an exported file.

### 11.2 Payment-run creation request

`POST /bill-pay/payment-runs`

```json
{
  "legalEntityId": "le_001",
  "name": "November Week 4 Payment Run",
  "fundingAccountId": "fa_zenith_ngn",
  "currency": "NGN",
  "requestedExecutionDate": "2026-12-02",
  "billAllocations": [
    { "billId": "bill_001", "amount": "450000.00" },
    { "billId": "bill_002", "amount": "205000.00" },
    { "billId": "bill_003", "amount": "150000.00" }
  ]
}
```

`Idempotency-Key` is a required header. Do not duplicate the same key inside the JSON body.

The backend must validate each Bill, payment terms, payment blocks, credit applications, available prepayments and calculate the permitted amount. For a full payment, the UI may send the current outstanding supplier-payable amount, but the backend must recalculate and reject stale or excessive allocations. For a partial payment, the requested amount must be positive and no greater than the available outstanding balance. Payment selection must account for due dates, eligible early-payment discount windows, holds/blocks and policy-defined payment priorities. The backend must return the calculation basis and any discount taken/forfeited.

### 11.3 Payment-run response and state ownership

The payment run owns the proposal/submission/authorization lifecycle. Instructions created under a draft run must not independently show `pending_authorization`. They remain `draft` or expose a derived `runWorkflowStatus` until the run is submitted. After authorization/release, individual instructions and Payments may progress independently.

The run's aggregate execution status is derived from its instructions/payments: a run can be partially completed when some instructions succeed and others fail, return or remain uncertain. Do not force every instruction to inherit a single terminal run status.

A run response should include `paymentRunId`, `runNumber`, `legalEntityId`, `fundingAccount`, `currency`, `requestedExecutionDate`, `workflowStatus`, `executionSummary`, totals, instructions, blockers, warnings and `version`. Each instruction should include beneficiary/destination summary (masked), method, currency, amount, allocations and linked `paymentId` when a Payment exists. Provider attempts are returned only for provider-channel Payments.

### 11.4 Payment-run actions and v1 execution boundary

Recommended endpoints:

- `GET /bill-pay/payment-runs` / `GET /bill-pay/payment-runs/:id`.
- `POST /bill-pay/payment-runs/:id/submit`.
- `POST /bill-pay/payment-runs/:id/authorize` — maker/checker authorization; maker cannot authorize their own run unless an explicitly governed tenant exception allows it.
- `GET /bill-pay/payment-instructions/:id`.
- `POST /bill-pay/payment-runs/:id/export` — optional bank-file/export operation only when a supported bank format is implemented. Export is not payment execution.
- `POST /bill-pay/payment-instructions/:id/record-payment` — record a manual payment made outside Villeto and create/update the canonical Payment aggregate.
- `POST /bill-pay/payments/:paymentId/reverse` — reverse a posted payment only under accounting-period and permission rules; this is not a reconciliation-unmatch action.
- `POST /bill-pay/payments/:paymentId/retry` — provider-channel only, and only after the previous attempt is definitively failed and retry is safe.

A provider `release` endpoint must not be part of the v1 contract unless a real provider adapter is deployed. If provider execution is later enabled, add a separate, explicitly documented release operation and provider callback/polling contract.

### 11.5 Payment readiness blockers

Before a payment can be recorded or submitted for provider execution, validate at least:

- Bill is approved and posted/recognized as payable.
- No matching, commitment, compliance, dispute, duplicate, payment or period-close hold blocks settlement.
- Vendor and legal-entity relationship are active/approved.
- Selected payment account is verified, active, eligible, currency-compatible and not within a bank-change cooling-off period.
- Funding account is active, entity-owned and currency-compatible.
- Instruction amount does not exceed outstanding vendor payable after credit and prepayment applications.
- Duplicate or already-in-flight payment does not exist.
- Required payment authorization is complete.
- Payment terms/discount selection and requested execution date are valid.

Return `blockers[]` and `warnings[]` with stable codes. A pending or recently changed vendor bank account must block payment unless a controlled, audited exception policy explicitly resolves it.

### 11.6 Unified Payment aggregate and accounting lifecycle

```ts
interface Payment {
  paymentId: string;
  legalEntityId: string;
  paymentRunId: string | null;
  paymentInstructionId: string;
  executionChannel: "manual" | "provider";
  paymentMethod: "bank_transfer" | "virtual_card" | "company_card";
  amount: string;
  currency: string;
  paymentDate: string;
  allocations: Array<{ billId: string; amount: string }>;
  executionStatus: "recorded" | "submitted" | "processing" | "pending_confirmation" | "confirmed" | "failed" | "returned" | "reversed";
  postingStatus: "not_posted" | "pending" | "posted" | "posting_failed" | "reversed";
  reconciliationStatus: "unmatched" | "partially_matched" | "cleared" | "disputed";
  bankReference: string | null;
  journalEntryId: string | null;
  version: number;
}
```

The interface is illustrative; the backend must return the canonical persisted state and use the Accounting domain's actual journal/clearing references.

For a manual external bank transfer, Finance records the payment with `executionChannel: "manual"`, actual payment date, amount, bank reference and supporting evidence. Subject to the configured accounting policy, posting records the AP liability settlement against a bank-clearing/suspense account. The payment is not considered bank-cleared merely because Finance recorded it. Reconciliation later matches the bank statement movement and clears the relevant bank-clearing balance.

A bank return is not a generic `rejected` reconciliation result. It is a payment return/reversal event with a reason, bank reference, effective date and accounting reversal. The AP liability is reopened to the extent the returned funds reinstate the supplier obligation. Partial returns must reopen only the returned amount. Do not delete or overwrite the original Payment; preserve the original and append the return/reversal event.

### 11.7 Provider attempts and uncertain outcomes (only when provider execution exists)

A timeout after sending a transfer is not proof of failure. Use `pending_confirmation`, query provider status or wait for its webhook/reconciliation evidence, and do not blindly submit a second transfer.

`PaymentAttempt` exists only under a provider-channel Payment and should include `paymentAttemptId`, `attemptNumber`, `provider`, `providerPaymentId`, `providerReference`, request/response timestamps, status, response code/message, failure code/message, idempotency/reference key, safe diagnostic metadata, `submittedAt`, `confirmedAt` and `settledAt` where known.

Retries must create a new attempt under the same Payment or a clearly linked replacement Payment according to provider idempotency semantics. They must not overwrite prior attempts. A duplicate client retry must return the original idempotent result.

### 11.8 Payment and Bill balances

Do not store and independently mutate `paidAmount`, `creditApplied`, `prepaymentApplied` and `outstandingAmount` as the financial source of truth. Derive them from posted Bill amounts, credit-note applications, prepayment applications and posted Payment allocations/returns. A read response may expose calculated totals for convenient rendering.

Partial payments are first-class. A Bill remains `partially_paid` until its remaining payable reaches zero under the authoritative accounting rules. Overpayments must be rejected or placed in a separately governed supplier-credit/unapplied-cash workflow; never silently increase the Bill's paid amount beyond its payable.

## 12. Bank transactions and reconciliation

### Required capabilities

- Import bank statements or receive bank-feed transactions and preserve original statement/transaction references.
- Match a bank transaction to a canonical Payment (not merely an instruction) or a card settlement record.
- Show candidates, match reasons, amount/currency/date differences and partial-match allocations.
- Support manual matching with permission and an override reason where values differ.
- Prevent one bank transaction from being matched to multiple payments unless an explicit split-allocation feature exists.
- Support partial matches, bank fees/charges and one-to-many or many-to-one matching only where the accounting model explicitly supports allocations.
- Reverse a reconciliation with a reason and audit event. Unmatching a bank line does not reverse the underlying Payment or AP posting.
- Record a returned payment as a separate return/reversal event; do not label it as a rejected reconciliation.

### Suggested canonical endpoint shape

`POST /bill-pay/reconciliation/matches`

```json
{
  "bankTransactionId": "btx_001",
  "targetType": "payment",
  "targetId": "pay_001",
  "matchedAmount": "205000.00",
  "overrideReason": null
}
```

Response should include `reconciliationId`, bank transaction, Payment, matched amount/currency/date/reference, match status, matchedBy and matchedAt.

Do not hardcode fuzzy-name match percentages or fixed date windows in the frontend. Backend matching rules can suggest candidates; a human must resolve ambiguous or materially mismatched cases.

### Accounting timing

For manual payments, posting may debit AP and credit a bank-clearing account; bank reconciliation then clears the bank-clearing balance against the actual bank movement. For provider payments, the Accounting domain must define whether posting occurs at submission, provider confirmation or settlement. In all cases, do not post the same payment twice: provider success and bank-line matching must not each create a second AP settlement journal. Reconciliation confirms bank movement; it does not create a second payment.

A returned payment must reverse the appropriate original payment/clearing entries and reopen the supplier liability as applicable. Respect closed periods: post a permitted reversal in the current open period with a reference to the original posting rather than silently changing a closed-period journal.

## 13. Vendor credits and adjustments

The demo supports vendor credit notes. Add this as a controlled AP adjustment capability, but do not use credits to disguise short deliveries or matching exceptions.

Recommended resources:

- `VendorCreditNote`: supplier-issued credit note or formally approved vendor credit.
- `VendorCreditApplication`: allocation of a credit note to one or more Bills.

Suggested endpoints:

- `GET /bill-pay/vendor-credits?vendorId=...&legalEntityId=...`.
- `POST /bill-pay/vendor-credits` — create/record a credit note with reference, date, currency, reason, amount, evidence and tax impact.
- `POST /bill-pay/vendor-credits/:creditId/applications` — apply a credit to a Bill.
- `GET /bill-pay/vendor-credits/:creditId`.

Application request:

```json
{
  "billId": "bill_001",
  "amount": "50000.00",
  "reason": "Supplier credit note CN-2026-081 applied to this Bill."
}
```

The backend must validate that the vendor, legal entity and currency match; the credit is available; the amount is not above the remaining credit or permitted Bill balance; and accounting/tax treatment is correct. The response should return the updated credit balance, Bill payable balance and accounting journal reference. Do not let the frontend mutate `creditApplied` directly.

Supplier credit notes and their controlled applications are core AP capabilities, not a late add-on. They must be included before payment-run eligibility is calculated so the payment proposal never pays an amount already covered by an applied credit.

### Supplier advances and prepayments

A supplier advance/deposit is not simply a negative Bill or an ordinary supplier credit note. Where v1 supports advances, model the advance payment and its accounting as a prepayment/advance asset, track its unapplied balance, and apply it to a later Bill through an auditable `PrepaymentApplication`. The application must validate vendor, legal entity, currency, remaining advance balance and accounting/tax treatment. Do not treat a prepayment as a vendor credit note. If the existing Accounting domain cannot support this safely, explicitly defer advance settlement and block the UI from implying it is supported.

---

## 14. Recurring vendor Bills

### 14.1 Current gap

The current backend recurring profile mostly represents an expected invoice (`firstExpectedInvoiceDate`, `nextExpectedDate`, `expectedAmount`, `variancePercent`) and matches an incoming invoice to an occurrence. The product-design direction is broader: a reusable recurring template should generate independent standard Bill records, each with its own lifecycle.

The recurring module should support both modes when needed:

1. **Generate bill from schedule:** the system creates an independent draft Bill from the template. If the Bill is invoice-backed and invoice evidence is required, it must remain blocked from submission/approval until the supplier invoice and required evidence are attached. The system must not invent a supplier invoice number, invoice date or supplier-issued document.
2. **Wait for supplier invoice:** the occurrence exists as an expected cycle and is later matched to an incoming invoice, which creates/links the normal Bill record.

The occurrence is not itself an AP liability unless the configured accounting policy explicitly creates an accrual. At period end, an expected service received but not yet invoiced may require an accrual journal. Define whether accruals are manual or generated from recurring occurrences, how estimates are approved, how the accrual reverses, and how the actual Bill clears/reconciles the accrual. Do not silently post both a full expense Bill and an unreversed accrual.

### 14.2 Recurring template fields

```ts
interface RecurringBillTemplate {
  recurringBillId: string;
  legalEntityId: string;
  vendorId: string;
  vendorEntityRelationshipId: string;
  name: string;
  description: string;
  frequency: "weekly" | "monthly" | "quarterly" | "yearly";
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  timezone: string;
  amountType: "fixed" | "variable";
  expectedAmount: string | null;
  varianceTolerancePercent: string | null;
  invoiceRequired: boolean;
  generationMode: "generate_bill" | "await_supplier_invoice";
  billType: "invoice" | "non_invoice_voucher";
  supportType: "non_po" | "purchase_order" | "internal_purchase_approval";
  paymentPreference: {
    method: "bank_transfer" | "virtual_card" | "company_card" | null;
    vendorPaymentAccountId: string | null;
    supplierCardPaymentProfileId: string | null;
    companyPaymentInstrumentId: string | null;
  } | null;
  approvalMode: "each_occurrence"; // v1; auto-approval is deferred unless explicitly enabled by policy
  approvalRuleId: string | null;
  lines: unknown[];
  status: "active" | "paused" | "ended";
  version: number;
}
```

The actual `lines` type must reuse the Bill line DTO, not an unrelated recurring-only line structure. `recurringBillId` and `occurrenceId` identify origin on a generated Bill; `supportType` remains `non_po`, `purchase_order` or `internal_purchase_approval`. Do not use `recurring_template` as a Bill support type.

Calendar rules must be explicit: timezone, month-end dates (for example, a 29th/30th/31st occurrence in shorter months), leap years, business-day adjustments, daylight-saving behaviour where relevant, and whether a missed scheduled run is generated late or skipped. Generation must be idempotent for the recurring template and period.

### 14.3 Create recurring template request

`POST /bill-pay/recurring-bills`

```json
{
  "legalEntityId": "le_001",
  "vendorId": "vnd_mainone",
  "vendorEntityRelationshipId": "ver_mainone_001",
  "name": "Monthly Office Internet",
  "description": "Office internet service",
  "frequency": "monthly",
  "interval": 1,
  "startDate": "2026-12-25",
  "endDate": null,
  "timezone": "Africa/Lagos",
  "amountType": "variable",
  "expectedAmount": "180000.00",
  "varianceTolerancePercent": "5.0000",
  "invoiceRequired": true,
  "generationMode": "await_supplier_invoice",
  "billType": "invoice",
  "supportType": "non_po",
  "paymentPreference": {
    "method": "bank_transfer",
    "vendorPaymentAccountId": "vpa_mainone_001",
    "supplierCardPaymentProfileId": null,
    "companyPaymentInstrumentId": null
  },
  "approvalMode": "each_occurrence",
  "approvalRuleId": "approval_standard_ap",
  "lines": [
    {
      "description": "Monthly internet subscription",
      "quantity": "1.0000",
      "unitOfMeasure": "month",
      "unitPrice": "180000.0000",
      "taxCodeId": null,
      "accountingDistribution": [
        {
          "accountId": "gl_6210",
          "departmentId": "dept_engineering",
          "allocationPercent": "100.0000"
        }
      ]
    }
  ]
}
```

### 14.4 Occurrence behaviour

Each occurrence must have a unique `(recurringBillId, periodStart)` key to prevent duplicate generation. It should include:

- `occurrenceId`, `periodStart`, `periodEnd`, `expectedDate`, `expectedAmount`.
- `status`: `upcoming`, `awaiting_invoice`, `bill_generated`, `pending_approval`, `approved`, `variance_hold`, `paid`, `skipped`, `cancelled`.
- `generatedBillId` / `matchedBillId`.
- Actual amount/variance and validation result.
- Skip reason and actor.

A generated Bill must be a normal Bill. It gets its own ID, due date/payment-method snapshot, approvals, payment state, posting and audit history. Updating a template must not rewrite historical Bills or already-generated occurrences. Series edits should apply from an explicit effective date; an occurrence-only edit affects only that occurrence.

### 14.5 Auto-approval is not auto-payment

Keep these separate. Auto-approval may be allowed only when tenant policy conditions pass (for example: same active vendor and verified bank account, no material amount variance, no duplicate, required evidence/service confirmation present, valid coding and budget checks). It must be auditable. Payment release still follows the payment-run authorization controls unless a separate, explicitly approved autopay capability exists.

Required actions: create, edit future series, edit one occurrence, pause, resume, end, skip occurrence with reason, list upcoming occurrences, retrieve occurrence detail, and list/match candidate invoices.

---

## 15. Corporate card subscriptions are a separate capability

The demo includes card subscription monitoring, dedicated virtual cards, merchant charges, card replacement, freeze/unfreeze and card expenses. These are not ordinary vendor Bills and should not be forced into the AP lifecycle.

The current `recurring-card-subscriptions` shape (merchant name, cadence, expected amount, variance) can represent a **subscription monitoring profile**. It does not, by itself, implement a card. It cannot truthfully support card issuance, cardholder controls, limits, freeze/unfreeze, replacement, authorization, or card transaction events without a card issuer/provider integration and a proper Cards domain.

For Bill Pay v1:

- Keep card subscription tracking out of the core AP contract or mark it as read-only/planned where appropriate.
- Do not expose actions that appear to freeze/replace a real card unless an issuer integration performs that action and confirms the result.
- Treat card transactions as a separate card-expense/accounting flow. They may share vendor/merchant analytics and reconciliation views, but they do not become AP Bills by default.

---

## 16. Common API, security and response conventions

### 16.1 Legal-entity scope

Continue the current Villeto entity-workspace convention:

- Every Bill, vendor relationship, payment run and payment instruction belongs to one legal entity.
- Mutations require one active authorised legal-entity context.
- If both `X-Villeto-Legal-Entity` and body `legalEntityId` are present, they must match.
- An `all` entity workspace is read-only where supported.
- IDs must always be checked against the authenticated company and entity scope; an ID alone is never authorization.

### 16.2 Envelope consistency

Use one predictable success envelope:

```json
{ "data": { "...": "..." } }
```

Paginated reads:

```json
{
  "data": {
    "items": [],
    "meta": {
      "totalCount": 0,
      "totalPages": 0,
      "currentPage": 1,
      "limit": 20
    }
  }
}
```

If the gateway currently wraps controllers as `{ message, status, data }`, document the complete wire response and keep it consistent. Do not have some mutations return a raw result, others `{ ok: true }`, and others `{ data: T }` without a common client contract.

### 16.3 Error shape

```json
{
  "error": {
    "code": "BILL_VALIDATION_FAILED",
    "message": "The Bill cannot be submitted yet.",
    "fieldErrors": {
      "paymentPreference.vendorPaymentAccountId": ["Select a verified supplier payment account for bank transfer."]
    },
    "blockers": [
      {
        "code": "VENDOR_PAYMENT_ACCOUNT_UNVERIFIED",
        "message": "The supplier payment account must be verified before payment."
      }
    ],
    "correlationId": "req_001",
    "retryable": false
  }
}
```

Use stable machine-readable codes. The frontend should not parse error-message strings to determine business state.

### 16.4 Idempotency and concurrency

- Require `Idempotency-Key` for create/submit/authorize/export/record-payment/reverse and provider-payment mutations that can create financial or external effects. A bank-file export must also be idempotent and auditable.
- Keep the key in the header; do not require a second `idempotencyKey` body field unless there is a documented external-reference reason.
- Enforce database uniqueness/transactional idempotency, not only client-side button disabling.
- Use optimistic concurrency (`version` / `expectedVersion` or `If-Match`) for draft edits, approval decisions where necessary, payment-run changes and recurring-template edits.
- A duplicate request returns the original result or a clear conflict; it must not create duplicate Bills, attempts, instructions, journals or reconciliations.

### 16.5 Financial values

- Amounts, rates, quantities and percentages use decimal strings in JSON.
- Do not accept or return JavaScript floating-point values for authoritative money calculations.
- Currency is an ISO currency code and must be validated against the entity/provider capability.
- If foreign-currency Bills are enabled, expose transaction currency, entity accounting currency, exchange-rate source/date/rate, and accounting-currency amounts separately. Do not imply all amounts are in the entity's base currency. The Accounting domain must define the rate used at initial recognition, the rate used at settlement, realized FX gain/loss posting, and period-end revaluation of open foreign-currency AP balances. Do not implement FX as a frontend conversion or treat a displayed spot rate as an accounting rate.
- Define AP subledger-to-GL control-account reconciliation: period/entity/currency scope, opening balance, posted AP movements, payments/credits/reversals, closing balance, unresolved differences and drill-through references. Bill Pay must not create a second GL; it must expose reconciliation results from the Accounting source of truth.
- Respect accounting periods. Unposted drafts may be cancelled/voided. Posted Bills and posted Payments must be corrected through credit/debit adjustments or reversal documents/journals, never by deleting or silently editing the original posted record.

### 16.6 Actor identity and sensitive fields

- Never trust `actorName`, `actorRole`, `actorUserId`, `releasedBy`, or `verifiedBy` supplied by the browser. Derive actor identity from authentication and permissions.
- Never return full supplier bank account numbers in normal reads.
- Keep account verification references and provider metadata suitably protected.
- Audit events are append-only and include actor, role/permission context, entity, resource, action, timestamp, outcome, reason and correlation ID.
- Enforce segregation of duties across the whole AP chain, not only Bill self-approval: vendor creator, bank-detail requester/approver, Bill creator/approver, payment-run maker/authorizer and payment releaser must be evaluated together under tenant policy. Define incompatible role/action combinations and any tightly controlled, audited exception process.

### 16.7 Frontend-friendly responses

After every meaningful mutation, return the updated resource (or a documented result plus a stable resource URL), with:

- Current statuses and calculated totals.
- Current `version` and `updatedAt`.
- Validation blockers/warnings.
- Available actions.
- New workflow/payment/approval identifiers.

Avoid message-only responses such as `{ ok: true, message: "..." }` for important financial transitions.

---

## 17. Recommended status model

Do not force all process states into one overloaded `status` string. Use canonical field names and keep independent dimensions independent. These are proposed API values; the backend must publish one shared enum/DTO source and a transition table.

| Resource/dimension | Suggested values / rule |
|---|---|
| Intake | `received`, `queued`, `processing`, `completed`, `failed`, `rejected`, `cancelled` |
| Bill `recordStatus` | `draft`, `submitted`, `returned`, `rejected`, `approved`, `voided` |
| Bill `approvalStatus` | `not_submitted`, `pending`, `partially_approved`, `approved`, `rejected`, `returned` |
| Bill `matchingStatus` | `not_required`, `pending`, `matched`, `exception`, `overridden` (PO/receipt matching only) |
| Bill `commitmentValidationStatus` | `not_required`, `pending`, `valid`, `exception`, `over_limit` (IPA control only) |
| Bill `postingStatus` | `not_posted`, `pending`, `posted`, `posting_failed`, `reversed` |
| Bill `paymentReadiness.status` | `ready`, `blocked`, `warning` plus structured blockers/warnings; do not introduce `not_selected` as a competing enum value |
| Bill `paymentStatus` | `unpaid`, `scheduled`, `partially_paid`, `paid`, `on_hold` |
| Payment run `workflowStatus` | `draft`, `pending_authorization`, `authorized`, `cancelled` |
| Payment run `executionSummary.status` | Derived: `not_started`, `partially_completed`, `completed`, `attention_required`; derive from child Payments/instructions, do not duplicate a manually maintained state |
| Payment instruction | `draft`, `authorized`, `ready_for_manual_payment`, `payment_recorded`, `blocked`, `cancelled`; execution details belong to linked Payment |
| Payment `executionStatus` | `recorded`, `submitted`, `processing`, `pending_confirmation`, `confirmed`, `failed`, `returned`, `reversed` |
| Payment `postingStatus` | `not_posted`, `pending`, `posted`, `posting_failed`, `reversed` |
| Payment `reconciliationStatus` | `unmatched`, `partially_matched`, `cleared`, `disputed` |
| PaymentAttempt | Provider-channel child only: `submitted`, `processing`, `pending_confirmation`, `succeeded`, `failed`, `returned` |
| Vendor relationship | `pending_review`, `approved`, `on_hold`, `inactive` |
| Vendor payment-account verification | `pending`, `verified`, `rejected`, `expired` |
| Vendor payment-account operational status | `active`, `inactive`, `pending_change`, `blocked`, with verification kept separate |
| Recurring template | `active`, `paused`, `ended` |
| Recurring occurrence | `upcoming`, `awaiting_invoice`, `bill_generated`, `pending_approval`, `approved`, `variance_hold`, `paid`, `skipped`, `cancelled` |
| Vendor credit | `draft`, `recorded`, `partially_applied`, `fully_applied`, `voided` subject to posting/reversal rules |

A draft PaymentRun must not contain instructions already marked `pending_authorization`. The run owns submission and authorization; after release/recording, child Payment outcomes may diverge. Do not use `rejected` as a bank reconciliation state. A bank return is represented as a return/reversal event against the Payment with accounting consequences.

Use lowercase snake_case in API responses. `status` may be used for a resource's one canonical lifecycle only; where several dimensions exist, use explicit names such as `recordStatus`, `postingStatus`, `executionStatus` and `reconciliationStatus`. Avoid returning both ambiguous `status` and a second field that means the same thing.

## 18. Existing API contract — specific gaps to resolve

This section compares the current Bill Pay API reference with the intended module. It is not a criticism of existing work; it identifies contract changes needed before the frontend binds to it.

| Existing capability / shape | Gap or risk | Required change |
|---|---|---|
| `GET /eligible-invoice-vendors` | Returns approved/onboarded vendors and sites; does not clearly include buyer-created external vendors or portal participation as a separate attribute. | Return both vendor sources. Add `portal.status`, relationship status, default payment method, payment options, payment readiness and masked verified accounts. |
| `PUT /intakes/:id/invoice` | Requires `vendorId`, invoice number/date and line items. No external-vendor create/resolve path, payment preference, Bill type/voucher, IPA link or recurring template link. | Use the shared Bill DTO and allow permitted non-invoice voucher path. Add payment preference, support type, accounting, tax and evidence requirements. |
| `POST /intakes/:id/invoice/submit` | Current documentation requires a clean invoice attachment. | Make file requirement policy-driven; support no-invoice voucher with alternative evidence. Return structured blockers and workflow result. |
| Payment selection | Current Bill detail does not define a complete method + destination/profile contract. | Add method options, a selected vendor payment-account/profile reference, masked destination summary, payment-readiness blockers and separate funding-account selection at payment-run time. |
| `approval-rules` | Amount range + `requiredApprovals` count does not define who approves or in what sequence. | Add ordered steps, role/user resolution, conditions, creator exclusion, rule version and effective snapshot. |
| `PATCH /invoices/:id/approve` | Single approval action cannot represent the designed multi-step approval chain. | Introduce approval tasks/steps. Keep payment authorization separate. |
| Demo approval mapping to `/payment-requests/:id/authorize` | Bill approval is incorrectly mapped to payment authorization. | Use Bill approval-task decision endpoint. Reserve payment-run authorization for Treasury/payment makers-checkers. |
| `POST /payment-requests` with one `beneficiaryId` | Cannot represent the demo's multi-vendor payment run safely. | Split PaymentRun from per-beneficiary PaymentInstruction and link each instruction to a canonical Payment when settled/recorded. |
| Payment status values | Current list omits a unified manual/provider Payment lifecycle, posting state, return/reversal and reconciliation dimensions. | Use one Payment aggregate; add provider attempts only for provider execution and separate execution, posting and reconciliation states. |
| `beneficiaries` | Duplicates concepts that should be payment accounts tied to a vendor/entity relationship; POST accepts a client-supplied masked identifier. | Make vendor payment-account records authoritative; verification is backend/provider-owned. |
| `funding-accounts` creation | Payload accepts a client-supplied masked identifier/external reference as though the UI can establish ownership. | Use configured/verified company funding accounts. Frontend should select from this list; creation/verification belongs to treasury/account configuration. |
| Recurring profile | Mainly describes an expected invoice and matching occurrence. | Add line/accounting template, fixed/variable policy, invoice requirement, payment preference, generation mode and generated Bill link; define month-end accrual behaviour and calendar rules. |
| Recurring occurrence | Does not clearly identify an independently generated Bill. | Add `generatedBillId` and occurrence lifecycle; keep each generated Bill independent. |
| Recurring card subscription | Describes merchant/cadence/expected amount, not a real card. | Treat as subscription-monitoring metadata or move to Cards domain; do not expose fake issuer actions. |
| Vendor demo payload | Allows auto-generated TIN and puts full NUBAN in a normal vendor model. | Never generate statutory IDs; mask bank details in reads and use controlled verification endpoints. |
| Matching demo actions | Includes simulated receipt creation and hardcoded price/quantity tolerances. | Match to actual procurement receipts; use configured policies; never fake a GRN to clear a hold. |
| Vendor credit demo | Mutates a simple `creditApplied` amount. | Use credit-note and credit-application records with validation and accounting references. |
| Audit UI | Central audit log is in the demo, but the current endpoint reference does not define a complete audit read model. | Provide paginated audit events and resource-specific timeline events. |
| Status casing | API docs use lowercase values in some places; demo uses uppercase values and different labels. | Standardise API enums in lowercase snake_case and document transitions. |
| Response envelopes | Some examples return `{ data: T }`, some return raw result objects, and some describe `{ ok: true }`. | Standardise the gateway wire envelope and error envelope. |

### Additional corrections to the demo contract

- Do not pass `actorName`, `actorRole`, `releaserName`, or `secondApprover` as trusted identity in mutation payloads. The authenticated backend actor is authoritative.
- Do not make `invoiceAttached: true` or `sourceChannelLabel` client-truth fields. Return document records and source metadata from the backend.
- Do not store money values as JavaScript numbers in production API contracts.
- Do not use `simulateRemainingDelivery` to set received quantity to ordered quantity. Only a real receiving action can create a receipt.
- Do not automatically convert a short delivery into a vendor credit. Handle the open PO quantity, matching exception and supplier credit separately.
- Do not set payment status to `paid` solely because the frontend selected a “complete” mode or a request returned HTTP 200. Wait for provider/bank confirmation as defined by the payment integration.

---

## 19. Recommended endpoint inventory

The following is the minimum endpoint surface the frontend needs to complete the v1 workflows. These are proposed names; the backend may map them to the existing route structure where the same semantics and response contract are preserved.

| Domain | Method | Proposed route | Purpose |
|---|---|---|---|
| Vendor | `GET` | `/vendors/eligible?legalEntityId=...` or existing `/bill-pay/eligible-invoice-vendors` | Return network and external suppliers eligible for the active entity, relationship/site/payment readiness and default terms. |
| Vendor | `POST` | `/vendors` | Create an internal supplier record, including external suppliers without portal accounts. |
| Vendor | `POST` | `/vendors/:vendorId/entity-relationships` | Create/activate supplier relationship for a legal entity. |
| Vendor | `GET` | `/vendors/:vendorId` | Vendor detail, portal state, entity relationships and compliance summary. |
| Vendor bank | `POST` | `/vendors/:vendorId/entity-relationships/:relationshipId/payment-accounts` | Register a new supplier destination as pending verification. |
| Vendor bank | `POST` | `/vendor-payment-accounts/:accountId/verify` | Verify the destination through the configured service. |
| Vendor bank | `POST` | `/vendor-payment-accounts/:accountId/approve` | Approve a pending destination/change under maker-checker control. |
| Vendor bank | `POST` | `/vendor-payment-accounts/:accountId/reject` | Reject a pending destination with reason. |
| Payment options | `GET` | `/bill-pay/payment-options?legalEntityId=...&vendorId=...&currency=...` | Return methods enabled for this supplier/entity/currency, eligible verified destinations/profiles, defaults and blockers. |
| Bill | `GET` | `/bill-pay/bills` | Paginated/filterable Bills register. |
| Bill | `POST` | `/bill-pay/bills` | Create a Bill draft. |
| Bill | `GET` | `/bill-pay/bills/:billId` | Full Bill detail/read model. |
| Bill | `PATCH` | `/bill-pay/bills/:billId` | Edit draft only, with version check. |
| Bill | `POST` | `/bill-pay/bills/:billId/documents` | Attach invoice or supporting evidence. |
| Bill | `POST` | `/bill-pay/bills/:billId/submit` | Validate and create the approval workflow. |
| Approval | `GET` | `/bill-pay/approval-rules?legalEntityId=...` | Read approval policy. |
| Approval | `POST` | `/bill-pay/approval-rules` | Configure ordered approval steps and conditions. |
| Approval | `GET` | `/bill-pay/approval-tasks?legalEntityId=...&status=pending` | Read actionable tasks for current user. |
| Approval | `POST` | `/bill-pay/approval-tasks/:taskId/decision` | Approve/reject/return/request information. |
| Matching | `GET` | `/bill-pay/bills/:billId/matching` | Matching result and exceptions by line. |
| Matching | `POST` | `/bill-pay/bills/:billId/matching/resolve` | Resolve an allowed matching exception with action and reason. |
| IPA | `GET` | `/procurement/internal-purchase-approvals?legalEntityId=...&status=approved` | List eligible internal commitments for Bill linking. |
| Payments | `GET` | `/bill-pay/payment-runs` | List payment batches. |
| Payments | `POST` | `/bill-pay/payment-runs` | Create run from approved Bills/allocations; backend groups by payee. |
| Payments | `GET` | `/bill-pay/payment-runs/:runId` | Run summary and generated instructions. |
| Payments | `POST` | `/bill-pay/payment-runs/:runId/submit` | Submit the run for authorization. |
| Payments | `POST` | `/bill-pay/payment-runs/:runId/authorize` | Maker-checker authorization. |
| Payments | `POST` | `/bill-pay/payment-runs/:runId/export` | Export an authorized payment file only when a real bank format is implemented; export is not execution. |
| Payments | `GET` | `/bill-pay/payment-instructions/:instructionId` | Instruction, allocation and attempt detail. |
| Payments | `POST` | `/bill-pay/payment-instructions/:instructionId/record-payment` | Record a manually executed payment and create/update the canonical Payment. |
| Payments | `GET` | `/bill-pay/payments/:paymentId` | Read Payment, allocations, posting, return and reconciliation state. |
| Payments | `POST` | `/bill-pay/payments/:paymentId/reverse` | Reverse a posted payment under period/permission controls. |
| Payments | `POST` | `/bill-pay/payments/:paymentId/retry` | Provider-channel only; retry a definitively failed provider attempt. |
| Payments | `GET` | `/bill-pay/funding-accounts?legalEntityId=...` | List configured funding sources; selection only in Bill Pay. |
| Reconciliation | `GET` | `/bill-pay/bank-transactions` | Imported bank statement lines. |
| Reconciliation | `POST` | `/bill-pay/bank-transactions/import` | Import statement and return import results. |
| Reconciliation | `POST` | `/bill-pay/reconciliation/matches` | Match a bank transaction to a payment/card record. |
| Reconciliation | `POST` | `/bill-pay/reconciliation/:reconciliationId/reverse` | Reverse match with reason. |
| Credits | `GET` | `/bill-pay/vendor-credits` | List credit notes/balances. |
| Credits | `POST` | `/bill-pay/vendor-credits` | Record supplier credit note. |
| Credits | `POST` | `/bill-pay/vendor-credits/:creditId/applications` | Apply credit to a Bill. |
| Recurring | `GET` | `/bill-pay/recurring-bills` | List recurring templates. |
| Recurring | `POST` | `/bill-pay/recurring-bills` | Create recurring template. |
| Recurring | `GET` | `/bill-pay/recurring-bills/:id` | Template and occurrence history. |
| Recurring | `PATCH` | `/bill-pay/recurring-bills/:id` | Update future series with version/effective date. |
| Recurring | `POST` | `/bill-pay/recurring-bills/:id/pause` | Pause future occurrences. |
| Recurring | `POST` | `/bill-pay/recurring-bills/:id/resume` | Resume future occurrences. |
| Recurring | `POST` | `/bill-pay/recurring-bills/:id/end` | End future occurrences. |
| Recurring | `GET` | `/bill-pay/recurring-bill-occurrences` | List occurrences. |
| Recurring | `POST` | `/bill-pay/recurring-bill-occurrences/:id/skip` | Skip one occurrence with reason. |
| Finance controls | `GET` | `/bill-pay/payment-terms` | Read payment terms, due-date basis and discount rules. |
| Finance controls | `GET` | `/bill-pay/ap-reconciliation` | Read AP subledger-to-GL control-account reconciliation for permitted periods/entities. |
| Finance controls | `GET` | `/bill-pay/prepayments` | Read supplier advances and unapplied balances where prepayments are supported. |
| Finance controls | `POST` | `/bill-pay/prepayments/:prepaymentId/applications` | Apply an eligible supplier advance to a Bill. |
| Audit | `GET` | `/bill-pay/audit-events` | Filterable immutable audit log. |

If the backend already has a canonical Procurement, Vendor, Accounting or Audit route for a resource, reuse it rather than introducing a duplicate Bill Pay resource. The frontend needs the contract and relationship semantics, not a particular URL prefix.

---

## 20. Frontend integration checklist by workspace

| Frontend screen | Required reads | Required mutations |
|---|---|---|
| Bills register | `GET /bills` with filters/pagination; summary/KPI endpoint | None from list except supported bulk actions |
| Create Bill | eligible vendors, vendor detail/payment readiness/payment options, legal entity context, accounts/categories/departments, eligible POs/IPAs, tax codes | create external vendor/relationship when needed; create Bill; upload evidence |
| Bill detail | Bill detail, matching results, workflow, documents, credit applications, payment allocations, timeline | edit draft, submit, attach evidence, request correction, resolve permitted exception, void draft/approved Bill by policy |
| Approval inbox | current user's approval tasks and Bill summaries/details | approve, reject, return for correction, request info |
| Vendor directory | vendor list/detail, entity relationships, portal status, payment accounts, tax/compliance status, related Bills/credits | create/update vendor, invite portal, update relationship, add payment account, verify/approve/reject bank change, block/unblock vendor |
| Recurring Bills | templates, upcoming occurrences, generated Bills, expected invoice matches | create/update/pause/resume/end template; skip occurrence; match invoice; edit one occurrence |
| Payment runs | payment-ready Bills, payment terms/discounts, funding accounts, runs/instructions, canonical Payments and bank states | create run, submit, authorize, export supported bank file, record manual payment, reverse payment under policy |
| Reconciliation | statement imports, bank transactions, match candidates, payments, card settlements if separate module | import, match, reverse match with reason |
| Audit | filtered audit events and resource timeline | No direct mutation; export if supported |

### Frontend state handling

- Treat the server response as source of truth after every mutation. Replace/refetch the affected Bill, workflow, payment run, instruction or vendor relationship.
- Disable an action only from `availableActions`/permission information plus local loading state; the backend must still revalidate it.
- Render blockers and warnings from structured codes/messages.
- Keep draft-only editing separate from posted/approved financial corrections. Posted or partially settled Bills should be corrected through credit/debit adjustments, reversals or controlled correction documents—not arbitrary PATCH.

---

## 21. MVP versus later release

| Capability | V1 requirement | Later enhancement |
|---|---|---|
| Vendors | Internal supplier record; network and external suppliers; entity relationship; portal status separate | Supplier self-service onboarding automation, richer compliance workflows |
| Bank accounts | Add pending account, verify, approve/change hold, masked reads | Advanced fraud scoring, multiple verification providers, automated change risk analysis |
| Payment method selection | Bank-transfer destination reference, vendor default method, Bill-level preference/override, payment readiness; external payment may be recorded after settlement | Supplier virtual card or buyer-owned company card only after issuer/provider, supplier acceptance, limits and accounting are implemented |
| Bills | Invoice-backed and no-invoice voucher, draft/edit/submit, lines/coding/tax/evidence | Advanced import, multi-document consolidation, AI classification assistance |
| Matching | PO two-way, selected three-way, IPA validation, basic tolerances/exceptions | Multiple receipts, four-way inspection, advanced policy matrix |
| Approvals | Sequential steps, amount/department/entity conditions, self-approval restriction | Parallel approvals, delegation, substitutes, dynamic manager hierarchy |
| Accounting | Use existing accounting/AP obligation/posting interfaces; immutable journals | Native advanced GL/tax modules only if explicitly chosen as product scope |
| Payment | Payment proposal/run, per-payee instructions, one canonical Payment aggregate, dual control, manual payment recording, supported bank-file export, payment posting and return/reversal controls | Live provider execution across rails, automated cross-border treasury, autopay |
| Payment terms | Due-date calculation, holds/blocks, payment-run eligibility and configured discount windows | Advanced discount optimization and cash forecasting |
| Supplier advances | Explicitly supported prepayment record/application only if Accounting supports the asset and clearing journals; otherwise defer and block the workflow | Advanced advance automation and multi-stage settlement |
| FX accounting | Transaction/base currency, recognition rate and realized FX at settlement wherever foreign-currency Bills are enabled | Automated period-end revaluation and advanced treasury FX |
| AP control | AP subledger-to-GL control-account reconciliation visibility and exception reporting | Automated continuous reconciliation and advanced close automation |
| Accruals | Define month-end treatment for received-but-not-invoiced recurring services; manual accrual workflow if automation is not in v1 | Automated recurring accrual generation/reversal |
| Reconciliation | CSV/imported statement lines, manual/assisted Payment matching, returned-payment reversal, AP clearing-account treatment | Bank feeds, automated cash application, advanced matching models |
| Vendor credits | Record/apply supplier credit notes | Automated supplier statement reconciliation and dispute workflows |
| Recurring Bills | Template, occurrences, independent generated Bills or invoice-matching mode, pause/resume/skip | Auto-approval and autopay under richer policies |
| Cards | Clear boundary; no simulated real-card operations | Actual card issuance/controls/transactions via issuer integration |

---

## 22. Acceptance criteria — minimum end-to-end tests

The module should not be considered ready for frontend integration until these scenarios pass in a shared test environment.

### Vendor scenarios

1. Select an existing Villeto Platform vendor and create a Bill.
2. Create an external supplier without portal registration, create its entity relationship, add payment details, and create a Bill.
3. Confirm that an external supplier can be selected even with `portal.status = not_invited`.
4. Confirm that an unverified supplier bank account blocks payment release but does not silently change or invalidate an otherwise approved Bill.
5. Submit a bank-account change and confirm the old verified account remains unchanged until the new account completes the verification/approval path.
6. Confirm full account numbers and fabricated TINs are never returned/generated.

### Bill and payment-selection scenarios

7. Create a Bill with a vendor-default bank-transfer method and verify the verified destination is preselected without exposing the full account number.
8. Change the payment method for one Bill (where permitted) and verify the vendor default is unchanged and the override is audited.
9. Create a Bill without a selected payment destination where policy permits; confirm it may be approved but cannot enter a releasable payment instruction.
10. Create a Bill with an unverified/pending bank account and confirm payment release is blocked.
11. Create a Bill with supplier-virtual-card preference only for an enrolled supplier and enabled provider; confirm no card PAN/CVV is exposed to the frontend.
12. Create a Bill with company-card preference only when an active company instrument is explicitly enabled for Bill settlement; verify instrument limits/status and payment authorization are checked.
13. Create a permitted Bill without an invoice attachment and confirm the policy response explains why it is allowed.
14. Create a non-invoice voucher with voucher reference, justification and required evidence; verify invoice number is not required.
15. Submit a likely duplicate supplier invoice and verify candidate Bills, match reasons, policy blocker/warning and audited override behaviour.
16. Verify that line totals, VAT, withholding, net supplier payable and outstanding amounts are calculated by the backend with decimal arithmetic.

### Procurement and approval scenarios

17. Create a PO-backed Bill with a full match; confirm approval can proceed.
18. Create a three-way match exception due to a short receipt; confirm the system does not fabricate a receipt or auto-create a credit note.
19. Link a Bill to an IPA; confirm remaining commitment is calculated and an excess amount is held.
20. Submit a Bill and verify it resolves to the configured sequential approval tasks.
21. Confirm the creator cannot approve their own Bill unless an explicit tenant policy permits it and records the exception.
22. Confirm final Bill approval does not execute a bank transfer.
23. Simulate posting failure and verify the Bill shows approved but posting failed/needs resolution rather than falsely appearing payable/paid.

### Payment and reconciliation scenarios

24. Create one payment run selecting Bills for two vendors and verify the backend creates separate beneficiary instructions.
25. Create a run with two Bills for the same vendor/destination and verify they can be allocated into one instruction where allowed.
26. Confirm a draft run's instructions are not prematurely marked pending authorization; run submission/authorization owns that workflow state.
27. Confirm an unverified, recently changed or cooling-off vendor account blocks payment recording/export/release as configured.
28. Record a payment made outside Villeto and verify it creates the canonical Payment with `executionChannel: manual`, not a fabricated PaymentAttempt.
29. Verify manual Payment posting clears AP against the configured clearing account and bank reconciliation subsequently clears the bank movement without duplicating AP settlement.
30. Verify a returned payment creates an auditable return/reversal, reopens the correct outstanding Bill amount and preserves the original Payment.
31. Verify partial payments reduce only the relevant outstanding payable and do not mark the whole Bill paid early.
32. Verify overpayments are rejected or routed to a governed unapplied-cash/supplier-credit process.
33. Apply a real vendor credit note and verify credit balance, Bill balance, payment proposal amount and accounting references update correctly.
34. Verify payment-run selection respects due dates, payment holds, cash-discount windows and applied credits.
35. Verify maker/checker and cross-workflow segregation-of-duties restrictions for vendor creation, bank changes, Bill approval and payment authorization.
36. Verify AP subledger totals reconcile to the GL control account and differences are surfaced, not silently adjusted.
37. For foreign-currency Bills, verify recognition rate, settlement rate and realized FX posting; test period-end revaluation if enabled.
38. Verify a posted Bill/Payment cannot be deleted or edited in place; corrections use credit/debit adjustments or reversals and respect closed periods.
39. Verify supplier advance applications reduce payable correctly and preserve the prepayment asset/journal trail, if advances are enabled.

### Recurring scenarios

40. Create a recurring template and generate an occurrence exactly once.
41. Confirm every generated occurrence creates an independent Bill with a separate due date, approval and payment lifecycle.
42. Update the template and verify historical Bills are unchanged.
43. Pause/resume/end a template and verify scheduled occurrence behaviour.
44. Verify auto-approval (if enabled in a later release) is not the same as automatic payment.
45. Verify an expected recurring occurrence at month-end can be accrued when policy requires, and the actual Bill clears/reverses the accrual without duplicating expense recognition.
46. Verify calendar generation handles month-end dates, time zones and duplicate occurrence requests idempotently.

---


## 23. Backend deliverables requested from the team

For every endpoint the team intends to expose to the frontend, please provide:

1. Exact method and path.
2. Required headers and query parameters.
3. Request TypeScript DTO / JSON example, with required/optional fields.
4. Full success response TypeScript type / JSON example.
5. Error response shape and stable business error codes.
6. Permission required and legal-entity scope rules.
7. Allowed status transitions and what the operation changes.
8. Idempotency/concurrency behaviour.
9. Whether processing is synchronous or asynchronous and how the frontend retrieves the final state.
10. A test fixture for: success, validation blocker, permission denial, conflict/stale version, and external-provider pending/failure where relevant.

Please also provide one complete end-to-end API sequence for each of these cases:

- Existing platform vendor → create invoice-backed non-PO Bill → approval → payment run → manual payment record → payment posting → bank reconciliation.
- External vendor → internal vendor creation → bank verification/cooling-off/independent approval → Bill creation → approval → payment run → manual payment record.
- PO-backed Bill with partial delivery/matching hold.
- No-invoice voucher.
- Recurring template → occurrence → generated Bill or matched invoice.
- Manual payment recorded, posted, bank-reconciled and, separately, returned/reversed.

The frontend needs to integrate against the real contract, not infer it from demo Zustand actions or placeholder `ok: true` responses.

---

## 24. Decisions to confirm together

These decisions materially affect DTOs, accounting entries and state transitions. Items already fixed by this proposal should not be reopened unless the product/backend team has contrary implementation constraints.

1. **Vendor identity ownership:** Confirm the canonical shared Villeto network identity and buyer-owned vendor/entity relationship/linking model, including duplicate resolution when an external supplier later joins the network.
2. **Invoice evidence policy:** Which Bill types/legal-entity policies can be submitted without an invoice file, and what alternative evidence is mandatory for each voucher type?
3. **V1 payment execution:** Confirm v1 is manual external execution plus payment recording (and optionally a supported bank-file export), with no simulated provider release. If a production provider integration exists, identify the provider, supported currencies/rails, callback/polling contract and test evidence.
4. **Canonical payment model:** Confirm one Payment aggregate for manual/provider execution, with provider-only PaymentAttempt children; confirm PaymentInstruction is the pre-execution beneficiary instruction and how it links to Payment.
5. **Manual payment accounting:** Confirm posting timing and accounts (AP liability to bank-clearing/suspense, then bank reconciliation), and the exact return/reversal flow including partial returns and closed periods.
6. **Accounting posting:** Does final Bill approval post immediately through Accounting, or does a separate posting action/job occur? Expose actual posting state and journal/obligation references.
7. **Payment terms:** Which payment-term rules, due-date basis, discount windows, payment holds and payment-run prioritization are in v1?
8. **Tax configuration:** Which legal entities/countries and tax codes are in v1? Define WHT liability, remittance and certificate ownership/roadmap, and VAT recoverability treatment.
9. **Foreign currency:** Are foreign-currency Bills enabled in v1? If yes, define rate source/date, initial recognition, settlement FX gain/loss and period-end revaluation responsibility in Accounting.
10. **Supplier advances:** Are supplier advances/prepayments supported in v1? If yes, confirm the prepayment asset, application and clearing journals; otherwise explicitly defer the workflow.
11. **Recurring generation and accruals:** For each template, generate a draft Bill or await an invoice? What is the month-end accrual process for services received but not invoiced, and how does the actual Bill clear the accrual?
12. **Segregation of duties:** Define incompatible combinations across vendor creation, bank-detail change, Bill creation/approval, payment-run creation/authorization and payment recording/reversal. Which exception policies are allowed and audited?
13. **Bank-change cooling-off:** Define the cooling-off duration, independent callback/confirmation requirements, payment holds and exception authority by risk/policy.
14. **AP-to-GL reconciliation:** Which Accounting endpoint/report exposes the AP control-account reconciliation, period scope and drill-through to underlying journals?
15. **Card scope:** Is card issuance/transaction management part of Bill Pay, or does it remain a distinct future Cards module? No issuer actions should be represented without a real integration.

## 25. ERP behaviour references used for this proposal

These are official product-documentation references for the general patterns described here. They are not claims that Villeto must copy a particular vendor's implementation.

- Microsoft Dynamics 365 Finance — [Vendor invoice dates](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/vendor-invoice-dates): distinguishes invoice received date, invoice date, posting date and due date, and explains the separation of invoice date, received date, posting date and due date (with due-date policy handled separately from the payment method).
- Microsoft Dynamics 365 Finance — [Vendor payment overview](https://learn.microsoft.com/en-us/dynamics365/finance/cash-bank-management/tasks/vendor-payment-overview): payment proposals select invoices by due date/cash discount and allow a finance user to review the proposal before generating payments.
- Microsoft Dynamics 365 Finance — [Maintain vendor bank account information](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/maintain-vendor-bank-info): vendor master bank details, bank name/account/routing identifiers, effective dates and verification/prenote process.
- SAP S/4HANA — [Payment Details](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/6d31005aa10649649041a0b205f5f4f7/9af9c5536a51204be10000000a174cb4.html): partner bank details, payment method and company funding bank account are separate payment configuration concepts.
- Oracle Fusion — [Digital Payment Account for Virtual Card Payments](https://docs.oracle.com/en/cloud/saas/readiness/erp/25d/fins25d/25D-fin-wn-f40738.htm): suppliers enrolled in virtual-card programmes use a separate digital payment account selected on the invoice; ordinary payment methods use bank accounts.
- SAP Ariba — [Supplier and Payment Information on One-Time Vendor Invoices](https://help.sap.com/docs/buying-invoicing/invoicing-data-import-and-administration-guide/supplier-and-payment-information-on-one-time-vendor-invoices): payment-method-specific payment data may include bank name, branch, account type, account identifier and country-specific routing fields for one-time suppliers.
- Microsoft Dynamics 365 Finance — [Accounts payable invoice matching overview](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/accounts-payable-invoice-matching): distinguishes two-way and three-way matching and compares discrepancies against configured tolerances.
- Microsoft Dynamics 365 Finance — [Vendor invoices overview](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/vendor-invoices-overview): describes matching partial receipt quantities and maintaining remaining quantities across subsequent invoices.
- Oracle Payables — [Two-, Three-, and Four-way Matching](https://docs.oracle.com/cd/E18727_01/doc.121/e12797/T295436T366808.htm): explains PO/invoice, receipt/invoice and acceptance/invoice matching, with tolerance-based holds.

---

## Final implementation principle

Villeto should make the complex journey easier by hiding unnecessary accounting and payment-infrastructure complexity from the user—not by removing the controls that make an ERP trustworthy.

The frontend needs clear workflows and predictable responses. The backend needs durable domain records and enforceable transitions. The product needs one consistent supplier identity, one Bill lifecycle, an auditable approval process, and one canonical Payment accounting lifecycle that works for manual and provider execution. It must prove what was authorized, what was recorded or submitted, what was posted, what the bank confirmed, what was returned/reversed, and what was reconciled. AP subledger balances must remain explainable against the GL, and posted financial records must be corrected through controlled adjustments/reversals rather than destructive edits.
