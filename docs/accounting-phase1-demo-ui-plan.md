# Accounting Phase 1 — Backend-Aligned Demo Workflow UI Specification (v3 — Sign-Off Draft)

This is the final pre-implementation specification for Villeto's **Accounting Phase 1 Configuration & Controls Demo Workspace** (`/accounting/demo`), incorporating every P0 architectural correction, ERP-standard refinement, and frontend UI standard.

---

## 1. Non-Negotiable Frontend & Product Standards

| Rule | Specification |
|---|---|
| **Custom UI Controls Only (Mandatory)** | **Never use native HTML `<input type="date">`, `<select>`, or `<input type="checkbox">`.** All date inputs, dropdowns, and checkboxes MUST use Villeto's custom UI components: `DatePicker` (`src/components/ui/date-picker.tsx`), `Select` (`src/components/ui/select.tsx`), `Checkbox` (`src/components/ui/checkbox.tsx`), and `Switch` (`src/components/ui/switch.tsx`). |
| **Demo Route & Isolation** | `/accounting` remains the production workspace with a subtle **Explore Phase 1 Demo** button. `/accounting/demo` hosts the standalone sandbox, clearly badged **`DEMO SANDBOX — SIMULATION ONLY`** with 100% isolated client storage (never touches live APIs or production balances). |
| **Entity Branding** | Exclusively **Villeto Group — Organization**, **Villeto Nigeria Ltd (NGN)**, and **Villeto Ghana Ltd (GHS)**. Zero *Aspire* naming anywhere in UI, seed data, selectors, or tests. |
| **External ERP Disclaimer** | Do **not** imply live Oracle Fusion or QuickBooks sync is operational. Per-entity ledger mode (`SUBLEDGER_EXPORT` vs `STANDALONE_GL`) is labeled **`Simulated — Pending System-of-Record Decision`**, controlling only whether `external_account_id` is required during validation. |
| **Simulated Accounting Clock** | Consistent across Overview, Periods, Mappings, and Simulator: **`Dec 23, 2026` (`FY 2026`)**, where `Jan–Nov 2026 = Closed`, `Dec 2026 = Open`, and `Jan–Dec 2027 = Future`. |
| **Simulated Auth Disclaimer** | Persona switching (`Maker`, `Controller / Checker`, `Operations Viewer`) is explicitly badged **`Simulated Authorization (Demo Only)`**. Production APIs must independently enforce RBAC, legal-entity grants, `requested_by !== approved_by`, period permissions, cross-entity isolation, and server-side immutable audit persistence. |

---

## 2. Complete Phase 1 Data Model & Source-of-Truth ER Diagram

Every UI selector maps to an explicit source-of-truth entity (referencing existing Villeto operational masters where available rather than duplicating them):

```mermaid
erDiagram
    LEGAL_ENTITY ||--|| ACCOUNTING_SETTINGS : "owns foundation"
    LEGAL_ENTITY ||--o{ ACCOUNTING_ACCOUNTS : "owns COA unique(entity,code)"
    LEGAL_ENTITY ||--o{ ACCOUNTING_PERIODS : "owns contiguous fiscal periods"
    LEGAL_ENTITY ||--o{ ENTITY_ACCOUNTING_RULES : "pins template version"
    LEGAL_ENTITY ||--o{ ENTITY_ROLE_ASSIGNMENTS : "control, clearing, fee & FX roles"
    LEGAL_ENTITY ||--o{ ACCOUNTING_INSTRUMENTS : "entity banks & wallets (or Treasury ref)"
    LEGAL_ENTITY ||--o{ ACCOUNTING_TAX_CODES : "entity tax codes"
    LEGAL_ENTITY ||--o{ ACCOUNTING_MAPPINGS : "category + dimension mappings"

    ACCOUNTING_INSTRUMENTS ||--o| ACCOUNTING_INSTRUMENT_GL_BINDINGS : "maps instrument to Asset GL"
    ACCOUNTING_ACCOUNTS ||--o{ ACCOUNTING_INSTRUMENT_GL_BINDINGS : "target Asset GL"

    ACCOUNTING_TAX_CODES ||--o{ ACCOUNTING_TAX_GL_BINDINGS : "maps tax code + role to GL"
    ACCOUNTING_ACCOUNTS ||--o{ ACCOUNTING_TAX_GL_BINDINGS : "target Tax GL"

    FINANCIAL_DIMENSION_DEFINITIONS ||--o{ FINANCIAL_DIMENSION_VALUES : "Department, Cost Center values"
    ACCOUNTING_ACCOUNTS ||--o{ ACCOUNT_STRUCTURES : "valid account + dimension rules"

    PLATFORM_RULE_TEMPLATES ||--o{ ENTITY_ACCOUNTING_RULES : "system-managed blueprint"
    SHARED_CATEGORY_MASTER ||--o{ ACCOUNTING_MAPPINGS : "referenced (never duplicated)"

    CONFIG_CHANGE_REQUESTS ||--o{ CONFIG_CHANGE_REQUEST_ITEMS : "atomic change payload"
    CONFIG_CHANGE_REQUESTS ||--o{ ACCOUNTING_CONFIG_VERSIONS : "creates versioned snapshot"
```

> **Note on Entity-Owned COA & Numbering:** Entity-owned accounts (`unique(legal_entity_id, code)`) are an intentional Phase 1 architecture choice for strict isolation (not a claim that shared charts are unsupported in enterprise ERPs like SAP or Dynamics 365; a group chart mapping can be added in a future Consolidation phase). The `1xxx–6xxx` numbering below is Villeto's demo numbering convention.

---

## 3. Core ERP Governance Models (Closing All P0 Gaps)

### A. 4-Group Account Role Taxonomy (Replaces Flat Control List)

| Configuration Group | Roles | Permitted Account Type(s) | Notes |
|---|---|---|---|
| **1. Control & Settlement Accounts** | `EMPLOYEE_PAYABLE`, `VENDOR_PAYABLE`, `PAYMENT_CLEARING` | `Liability` for payables; **Configurable (`Asset` or `Liability`)** for `PAYMENT_CLEARING` depending on payment flow design | Payables are marked `is_control_account = true` |
| **2. Default Expense & FX Accounts** | `BANK_FEE_EXPENSE`, `REALIZED_FX_GAIN`, `REALIZED_FX_LOSS` | `Expense` (Fees & FX Loss), `Revenue / Other Income` (FX Gain) | Separate from control liabilities; FX calculations are Phase 3 |
| **3. Bank & Wallet Bindings** (`accounting_instrument_gl_bindings`) | Per-instrument binding (e.g. `GTBank NGN ****4821`, `Villeto NGN Wallet`, `Ecobank GHS ****1101`) | `Asset` (`CASH_AND_BANK` / `WALLET`) | Prevents single-bank posting collisions |
| **4. Tax Code Bindings** (`accounting_tax_gl_bindings`) | Per-tax-code binding (`INPUT_VAT`, `OUTPUT_VAT`, `WHT_PAYABLE`) | `Asset` (`INPUT_VAT`), `Liability` (`OUTPUT_VAT`, `WHT_PAYABLE`) | Tax *amounts* come from bill/expense intake; no Phase 1 tax engine |

### B. COA Posting-Origin Policy Matrix (Protects Control & Summary Accounts)

| Account Classification | Operational Category Mapping | Event Accounting Rule | Manual Journal (Future) |
|---|---|---|---|
| **Normal Expense / Asset** (`OPERATIONAL`) | **Allowed** | **Allowed** | Permission-controlled |
| **Bank / Wallet** (`INSTRUMENT`) | **Blocked** | **Allowed via Instrument Binding** | Permission-controlled |
| **Vendor Payable** (`CONTROL_AP`) | **Blocked** | **Allowed via AP Rule only** | Restricted (Controller) |
| **Employee Payable** (`CONTROL_EMP_AP`) | **Blocked** | **Allowed via Employee Rule only** | Restricted (Controller) |
| **Summary Header** (`SUMMARY_HEADER`) | **Blocked** (`is_posting_allowed = false`) | **Blocked** | **Blocked** |

- `active` vs `is_posting_allowed`: Disabling `is_posting_allowed` blocks new postings while keeping historical hierarchy rollups; deactivating `active = false` retires the account completely. **Both** run the Blocking Dependency Impact Analysis if active/future mappings or rules reference the account. Once `has_postings = true`, `code`, `account_type`, and `legal_entity_id` are permanently immutable.

### C. Complete Accounting Event Template Catalogue (6 Phase 1 Supported + 5 Deferred)

No arbitrary debit/credit scripting is allowed. Platform templates are version-pinned (`v1.0`); upgrading an entity to a newer platform template version (`v1.1`) requires an explicit migration change request and Controller approval.

| Event Template | Status | Debit Leg(s) | Credit Leg(s) |
|---|---|---|---|
| `EMPLOYEE_EXPENSE_APPROVED` *(Reimbursable)* | **Phase 1 Supported** | `Category Mapping` (Expense/Asset) | `EMPLOYEE_PAYABLE` (Control Liability) |
| `EMPLOYEE_REIMBURSED` *(Full or Partial)* | **Phase 1 Supported** | `EMPLOYEE_PAYABLE` (Control Liability) | `Funding Instrument GL` (Bank/Wallet Asset) |
| `VENDOR_BILL_APPROVED` *(With Tax Bindings)* | **Phase 1 Supported** | `Category Mapping` + `INPUT_VAT` (if applicable) | `VENDOR_PAYABLE` (net payable) + `WHT_PAYABLE` (if applicable) |
| `VENDOR_PAYMENT_SETTLED` | **Phase 1 Supported** | `VENDOR_PAYABLE` (Control Liability) | `Funding Instrument GL` (Bank/Wallet Asset) *(Phase 2 adds `PAYMENT_CLEARING` initiation → settlement lifecycle)* |
| `WALLET_TOP_UP` | **Phase 1 Supported** | `Target Wallet GL` (Asset) | `Source Funding Bank GL` (Asset) |
| `BANK_FEE_CHARGED` | **Phase 1 Supported** | `BANK_FEE_EXPENSE` (Expense) | `Funding Bank GL` (Asset) |
| `EMPLOYEE_ADVANCE_ISSUED` / `CLEARED` | **Deferred (Phase 2)** | `Employee Advance Asset` / `Expense` | `Bank` / `Employee Advance Asset` |
| `CORPORATE_CARD_EXPENSE` | **Deferred (Phase 2)** | `Category Mapping` | `Card Clearing / Card Payable` |
| `VENDOR_PREPAYMENT_ISSUED` / `APPLIED` | **Deferred (Phase 2)** | `Vendor Prepayment Asset` / `Expense` | `Bank` / `Vendor Prepayment Asset` |

**Concrete Vendor Bill Tax Test Case (Used in Simulator):**
- Pre-tax Expense: `₦100,000` | Input VAT (7.5%, supplied by bill intake): `₦7,500` | WHT (5% of taxable base): `₦5,000`
- **Debits:** `6300 Cloud Hosting & SaaS` (`₦100,000`) + `1410 Input VAT Recoverable` (`₦7,500`) = **`₦107,500`**
- **Credits:** `2010 Trade Accounts Payable` (`₦102,500`) + `2210 WHT Payable` (`₦5,000`) = **`₦107,500`**

### D. Corrected 9-Step Dry-Run Resolution Sequence (Accounting Date First!)

> Every simulator run displays **`Simulation Only — No Journal Persisted / No ERP Batch Exported`**.

```mermaid
flowchart TD
    R1["1. Identify Legal Entity & Source Event"] --> R2["2. Determine Accounting Date (Tx Date + Cutover + Closed-Period Policy)"]
    R2 --> R3["3. Validate Fiscal Period (Hold as Exception OR Roll to First Open Period)"]
    R3 --> R4["4. Resolve Rule Template & Approved Entity Version (as of Accounting Date)"]
    R4 --> R5["5. Resolve Category Mapping (Villeto Access Sequence as of Accounting Date)"]
    R5 --> R6["6. Resolve Control, Fee/FX, Bank/Wallet & Tax Bindings"]
    R6 --> R7["7. Validate Account Eligibility (Ownership, Active, Posting-Origin, Dimensions)"]
    R7 --> R8["8. Validate Balanced Journal Preview & Conditional External ERP IDs"]
    R8 --> R9["9. Check Idempotency Key (entity : event_type : source_occurrence_id)"]
```

- **Villeto Mapping Access Sequence** *(Villeto-defined policy inspired by SAP/Oracle priority rules — requires Finance PO sign-off)*:
  `Rank 1: Category + Source + Cost Center + Dept` → `Rank 2: Category + Source + Cost Center` → `Rank 3: Category + Source + Dept` → `Rank 4: Category + Source (Fallback)`.
  Equal-rank overlaps across `[effective_from, effective_to]` are **blocked at save/submission time**.
- **Retroactive Mapping Policy**: Backdating a mapping into a `CLOSED` period is blocked. Backdating into an `OPEN` period requires Controller approval + audit reason, and allows re-evaluating held exceptions whose resolved `accounting_date` falls within that `OPEN` period.
- **Conditional External Account ID Check**: Required only in `SUBLEDGER_EXPORT` mode for accounts participating in export; optional in `STANDALONE_GL` mode.

### E. Two-Layer Configuration Approval & Version Lifecycle

Separates **authorization** from **effective activation** (so a version approved on `Dec 23, 2026` effective `Jan 1, 2027` never overwrites the active `Dec 2026` configuration prematurely):

- **Change Request Status**: `DRAFT` → `PENDING_APPROVAL` → `APPROVED` | `REJECTED` (with reason) | `WITHDRAWN`.
- **Configuration Version Status**: `PENDING` → `APPROVED_SCHEDULED` (future `effective_from`) → `ACTIVE` → `SUPERSEDED` | `EXPIRED`.

### F. Configuration Approval vs. Operational Go-Live Separation

Phase 1 explicitly separates three milestones so the UI never falsely claims live posting or ERP sync:

| Milestone | Scope | Status in Phase 1 |
|---|---|---|
| **1. Configuration Validated** | All 8 Pre-Activation Validation Checks pass | Achievable in Phase 1 |
| **2. Configuration Approved** | Controller signs off on validated entity config | **Phase 1 Final Target State** |
| **3. Operational Go-Live** | Requires Phase 2 Posting Engine + Opening Balance Migration (or Signed Zero-Balance Waiver) + Phase 3 ERP Connector (if `SUBLEDGER_EXPORT`) | **Locked in Phase 1 (Dependencies Displayed)** |

### G. Fiscal Period State Machine & Period 13 Adjustment Model

- **Period Types**: Ordinary periods (`period_type: 'REGULAR'`, `1..12`, strictly contiguous, zero gaps, zero overlaps) vs. Year-End Adjustment Period (`period_type: 'ADJUSTMENT'`, `period_number: 13`, anchored to fiscal year-end date `2026-12-31` with a separate adjustment-period identifier — never treated as an ordinary overlapping calendar month).
- **State Machine**:
  `FUTURE` → `OPEN` ⇄ `ON_HOLD` → `CLOSE_PENDING` (pre-close validation lock) → `CLOSED` → `PERMANENTLY_CLOSED` (irreversible), with `CLOSED → OPEN` restricted to **Finance Controller** + mandatory audit reason.
- **Expanded Pre-Close Checklist**:
  1. Unprocessed accounting events *(Blocking — Simulated / Phase 2)*
  2. Unresolved accounting exceptions *(Blocking — Demo Queue)*
  3. Unposted accounting entries *(Blocking — Simulated / Phase 2)*
  4. Untransferred subledger entries *(Blocking for `SUBLEDGER_EXPORT` — Simulated / Phase 3)*
  5. Pending config changes materially affecting this period *(Conditional)*
  6. Unreconciled clearing balances *(Phase 2/3 scope — Labeled Not Yet Connected)*

---

## 4. Screen Specifications & Approved Build Matrix

All date selectors, dropdowns, and checkboxes across every screen use `DatePicker`, `Select`, and `Checkbox` from `src/components/ui/`.

| Screen / Component | Phase 1 Build Status | Key Interactive Controls |
|---|---|---|
| **Shell, Demo Ribbon & Entity Switcher** | **Build Full** | `DEMO SANDBOX` badge, Simulated Clock (`Dec 23, 2026`), Entity Switcher (`Villeto Nigeria Ltd`, `Villeto Ghana Ltd`, `Multi-Entity Governance Overview [Read-Only]`), `Simulated Authorization` Persona Switcher (`Adaeze Nwosu — Maker`, `Chidi Okafor — Finance Controller / Checker`, `Tunde Bakare — Operations Viewer`), Unsaved-changes entity-switch guard. |
| **Screen 1 — Accounting Overview & Pre-Activation Validation Summary** | **Build Full** | 6-Pillar Health Cards, 3-Milestone Banner (`Validated → Config Approved → Operational Go-Live [Locked]`), **Dedicated 8-Point Pre-Activation Validation Summary** (blocks `Approve Configuration` until all blockers clear), and `Multi-Entity Governance Overview` when `All Entities` is selected (currency-separated, never summed). |
| **Screen 2 — Entity Accounting Settings** | **Build Full** | Functional currency (locked if `has_postings`), fiscal calendar & future-period opening policy, `go_live_cutoff_date` (`DatePicker`), simulated ledger authority mode (`Select`), approval mode (`Select`), dimension structure preview, read-only `HOLD_AS_EXCEPTION` default policy notice. |
| **Screen 3 — Chart of Accounts, 5-Step CSV Import & Blocking Impact Modal** | **Build Full** | Full COA table with Posting-Origin classification, `active`/`is_posting_allowed` flags, external ref, usage counts. **5-Step CSV Import** (atomic all-or-nothing default; explicitly separates in-file duplicates, same-entity existing codes, cross-entity allowed codes, posted type-change blocks). **Blocking Dependency Impact Modal** showing exact `Active Mappings`, `Accounting Rules`, and `Pending Transactions` counts before allowing replacement-staged deactivation. |
| **Screen 4 — Fiscal Calendar & Periods** | **Wireframe (Revised Lifecycle)** | `FY 2026` contiguous grid (`Jan–Nov Closed`, `Dec Open`) + optional `P13 Adjustment` row + `FY 2027 Future`, Pre-Close Checklist Modal (`CLOSE_PENDING → CLOSED`), Controlled Reopen Modal (`CLOSED → OPEN`, Controller + reason). |
| **Screen 5 — Event Rules & 4-Group Role Bindings** | **Wireframe (Pending Backend Contracts)** | Complete 6-supported + 5-deferred template catalogue (version-pinned, no scripting) + 4-tab role assignment (`Control & Settlement`, `Default Expense & FX`, `Bank & Wallet Bindings`, `Tax Code Bindings`) with strict account-type guards. |
| **Screen 6 — Account Mappings & Precedence** | **Wireframe (Pending Precedence/Dimension Contracts)** | Shared Expense/Procurement categories (zero duplication), Unmapped Categories Alert, Villeto Access Sequence (`Rank 1..4`), `DatePicker` effective dates, compile-time overlap blocking, control/summary account exclusion. |
| **Screen 7 — Dry-Run Resolution Simulator & Exceptions** | **Demonstration Only** | 9-Step Accounting-Date-First Trace, `Simulation Only` banner, 6 interactive scenarios (including `Nov 28, 2026` **Late Employee Expense Receipt** with Demo Scenario Switch between `HOLD_AS_EXCEPTION` and `ROLL_TO_FIRST_OPEN_PERIOD`, `₦100k + VAT/WHT` Vendor Bill, Partial Reimbursement Idempotency, Cross-Entity Leakage Attack, and Missing-Mapping Exception Recovery). |
| **Drawer — Maker-Checker Queue & Audit Log** | **Build Alongside Versioning** | Separates Change Request Status (`Pending/Approved/Rejected/Withdrawn`) from Version Status (`Approved Scheduled/Active/Superseded`), Before/After diffs, SoD lock (`requested_by !== approved_by`), append-only simulated audit log. |

---

## 5. Vitest Acceptance Test Suite (23 Required Cases)

Before demo acceptance, `src/features/accounting/demo/resolution-engine.test.ts` must verify:
1. Nigeria account requested in Ghana context → **Rejected**
2. Same account code (`6100`) in Nigeria and Ghana → **Accepted as separate entity records**
3. Inactive GL account selected in mapping → **Rejected**
4. Summary header account (`is_posting_allowed = false`) selected in mapping → **Rejected**
5. Control account (`2010`/`2110`) selected in operational category mapping → **Rejected**
6. Expense account assigned to `EMPLOYEE_PAYABLE` → **Rejected**
7. Two equal-rank mappings with overlapping effective dates → **Rejected**
8. Different-rank mappings both matching → **Highest configured Access Sequence rank wins**
9. Mapping effective date changes (`Dec 2026` vs `Jan 2027`) → **Correct version resolved for `accounting_date`**
10. Closed-period `ROLL_TO_FIRST_OPEN_PERIOD` (`Nov 28, 2026` → `Dec 1, 2026`) → **Accounting date adjusted BEFORE mapping resolution**
11. Closed-period `HOLD_AS_EXCEPTION` → **Recoverable exception generated; original date preserved**
12. Same payment occurrence (`pay_901`) retried → **Duplicate prevented by idempotency key**
13. Distinct partial payment occurrence (`pay_902`) → **Accepted as separate event**
14. Maker attempts to approve own change request → **Rejected**
15. Approved future-dated mapping (`effective_from = 2027-01-01`) → **Status `APPROVED_SCHEDULED`; does not replace active `Dec 2026` version**
16. Account deactivation with active mappings/rules/pending items → **Blocked with dependency counts until replacement staged**
17. Invalid CSV row in atomic mode → **Zero rows committed; in-file vs existing-entity duplicates distinguished**
18. Missing `external_account_id` in `STANDALONE_GL` mode → **Allowed**
19. Missing `external_account_id` on export account in `SUBLEDGER_EXPORT` mode → **Fails Pre-Activation Validation**
20. `CLOSED → OPEN` reopen attempted by `Maker` or `Viewer` → **Rejected**
21. `PERMANENTLY_CLOSED` period reopen attempted by `Controller` → **Rejected**
22. `Period 13 (ADJUSTMENT)` anchored to `2026-12-31` → **Handled via `period_type: 'ADJUSTMENT'` without violating regular period overlap constraints**
23. Switching legal entity with unsaved drawer edits → **Triggers guard and flushes entity-scoped account selectors**

---

## 6. Product Owner & Backend Sign-Off Decision Log

| # | Decision Required | Recommended Default | Owner | Blocks |
|---|---|---|---|---|
| **1** | Confirm Villeto-only demo branding & per-entity `ledger_authority_mode` (`SUBLEDGER_EXPORT` vs `STANDALONE_GL`) | Approve both | Product Owner + Backend Lead | Settings schema & COA external ID validation |
| **2** | Approve 4-group account-role taxonomy (`Control/Settlement`, `Expense/FX Defaults`, `Instrument GL Bindings`, `Tax GL Bindings`) | Approve 4-group split | Backend Lead + Finance | Role bindings API & Screen 5 implementation |
| **3** | Sign off on Villeto Access Sequence (`CC+Dept → CC → Dept → Fallback`) & `account_structures` dimension contract | Approve rank order & structured dimensions | Finance + Backend Lead | Screen 6 mapping engine |
| **4** | Confirm 6 Phase 1 event templates + 5 deferred paths (`Advances`, `Corporate Card`, `Vendor Prepayments`) | Approve catalogue | Product Owner + Finance | Rule templates API & Screen 5 |
| **5** | Approve revised period lifecycle (`CLOSE_PENDING`, `Period 13 ADJUSTMENT`), two-layer approval/version status & retroactive mapping policy | Approve all three | Backend Lead + Finance | Screen 4 & Governance APIs |
| **6** | Confirm Phase 1 ends at **`Configuration Approved`** (`Operational Go-Live` gated on Phase 2/3 dependencies) | Approve 3-milestone separation | Product Owner | Overview enablement gate |
