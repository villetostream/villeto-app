import type { ReactNode } from "react";
import {
  Cards,
  Profile2User,
  Shop,
  LampOn,
  Messages,
  Setting2,
  DocumentText,
  ShoppingCart,
} from "iconsax-reactjs";
import {
  Home09Icon,
  InvoiceIcon,
  MoneySendSquareFreeIcons,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calculator } from "lucide-react";

// ─── Permission Gate Shape ────────────────────────────────────────────────────
// Each nav item declares zero or more { resource, action } pairs.
// A user sees the item if they pass can(resource, action) for ANY one of them,
// OR if the array is empty (always visible to all authenticated users).

export interface NavPermission {
  resource: string;
  action: string;
}

export interface NavItem {
  icon: ReactNode;
  label: string;
  href: string;
  /** Empty = always visible. One or more = user needs at least one of these. */
  permissions: NavPermission[];
  subItems?: SubItem[];
  badge?: string;
  section: string;
  /** If true, renders as disabled span with a "Coming Soon" pill — no navigation */
  comingSoon?: boolean;
}

interface SubItem {
  label: string;
  href?: string;
  /** Empty = always visible. One or more = user needs at least one of these. */
  permissions: NavPermission[];
  badge?: string;
  imageUrl?: string;
  comingSoon?: boolean;
  subItems?: SubItem[];
}

// ─── Navigation Items ─────────────────────────────────────────────────────────

export const navigationItems: NavItem[] = [
  {
    icon: <HugeiconsIcon icon={Home09Icon} />,
    label: "Overview",
    href: "/dashboard",
    permissions: [], // Always visible
    section: "MAIN MENU",
  },
  {
    icon: <HugeiconsIcon icon={MoneySendSquareFreeIcons} />,
    label: "Expenses",
    href: "/expenses",
    permissions: [
      { resource: "expense.report", action: "read_own" },
      { resource: "expense.report", action: "read_department" },
      { resource: "expense.report", action: "read_company" },
      { resource: "expense.report", action: "create" },
    ],
    section: "MAIN MENU",
    subItems: [
      {
        label: "All Expenses",
        href: "/expenses",
        permissions: [
          { resource: "expense.report", action: "read_own" },
          { resource: "expense.report", action: "read_department" },
          { resource: "expense.report", action: "read_company" },
        ],
      },
      {
        label: "Card Transactions",
        href: "/cards/demo/transactions",
        permissions: [],
        badge: "Demo",
      },
      {
        label: "Reimbursements",
        href: "/expenses/reimbursements",
        permissions: [{ resource: "expense.report", action: "read_own" }],
      },
      {
        label: "Travel",
        href: "/expenses/travel",
        permissions: [],
        comingSoon: true,
      },
    ],
  },
  {
    icon: <Cards />,
    label: "Cards",
    href: "/cards/demo",
    permissions: [],
    section: "MAIN MENU",
    subItems: [
      {
        label: "All Cards",
        href: "/cards/demo",
        permissions: [],
        badge: "Demo",
      },
      {
        label: "Card Requests",
        href: "/cards/demo/requests",
        permissions: [],
        badge: "Demo",
      },
      {
        label: "Subscriptions",
        href: "/cards/demo/subscriptions",
        permissions: [],
        badge: "Demo",
      },
      {
        label: "Statements & Funding",
        href: "/cards/demo/statements",
        permissions: [],
        badge: "Demo",
      },
    ],
  },
  {
    icon: <ShoppingCart />,
    label: "Procurement",
    href: "/procurement",
    // Visible if the user can read at least one PR scope (own/department/company)
    permissions: [
      { resource: "procurement.purchase_order", action: "read_company" },
      { resource: "procurement.purchase_order", action: "approval_decision" },
      { resource: "procurement.purchase_order", action: "issue" },
      { resource: "procurement.purchase_request", action: "read_own" },
      { resource: "procurement.purchase_request", action: "read_department" },
      { resource: "procurement.purchase_request", action: "read_company" },
    ],
    section: "MANAGEMENT",
    subItems: [
      {
        label: "Overview",
        href: "/procurement",
        permissions: [
          { resource: "procurement.purchase_request", action: "read_own" },
          { resource: "procurement.purchase_request", action: "read_department" },
          { resource: "procurement.purchase_request", action: "read_company" },
        ],
      },
      {
        label: "Purchase Requests",
        href: "/procurement/purchase-request",
        // Backend requires procurement.purchase_request.read_own (or a
        // broader scope) to load this page at all — confirmed via:
        // "User does not have the required permission:
        //  procurement.purchase_request.read_own"
        permissions: [
          { resource: "procurement.purchase_request", action: "read_own" },
          { resource: "procurement.purchase_request", action: "read_department" },
          { resource: "procurement.purchase_request", action: "read_company" },
        ],
      },
      {
        label: "Purchase Orders",
        href: "/procurement/purchase-order",
        permissions: [
          { resource: "procurement.purchase_order", action: "read_own" },
          { resource: "procurement.purchase_order", action: "read_department" },
          { resource: "procurement.purchase_order", action: "read_company" },
        ],
      },
      {
        label: "PO Change Requests",
        href: "/procurement/po-change-requests",
        permissions: [
          { resource: "procurement.purchase_order", action: "read_company" },
          { resource: "procurement.purchase_order", action: "approval_decision" },
          { resource: "procurement.purchase_order", action: "issue" },
        ],
      },
      {
        label: "Confirmation",
        href: "/procurement/confirmation",
        permissions: [
          { resource: "procurement.purchase_order", action: "read_own" },
          { resource: "procurement.purchase_order", action: "read_department" },
          { resource: "procurement.purchase_order", action: "read_company" },
        ],
      },
      {
        label: "Invoices",
        href: "/procurement/invoices",
        permissions: [{ resource: "procurement.vendor_invoice", action: "read_company" }],
      },
      {
        label: "Categories",
        href: "/procurement/categories",
        permissions: [{ resource: "expense.category", action: "manage" }],
      },
    ],
  },
  {
    icon: <HugeiconsIcon icon={InvoiceIcon} />,
    label: "Bill Pay",
    href: "/bill-pay",
    permissions: [
      { resource: "bill_pay.invoice", action: "view" },
      { resource: "bill_pay.intake", action: "view" },
      { resource: "bill_pay.invoice", action: "create" },
      { resource: "bill_pay.payment", action: "initiate" },
      { resource: "bill_pay.payment", action: "schedule" },
    ],
    section: "MANAGEMENT",
    subItems: [
      {
        label: "All Bills & Invoices",
        href: "/bill-pay",
        permissions: [
          { resource: "bill_pay.invoice", action: "view" },
          { resource: "bill_pay.intake", action: "view" },
        ],
      },
      {
        label: "Payments",
        href: "/bill-pay/payments",
        permissions: [
          { resource: "bill_pay.payment", action: "schedule" },
          { resource: "bill_pay.payment", action: "initiate" },
        ],
      },
      {
        label: "Mailbox",
        href: "/bill-pay/mailbox",
        permissions: [
          { resource: "bill_pay.mailbox_connection", action: "view" },
          { resource: "bill_pay.mailbox_email", action: "view" },
        ],
      },
      {
        label: "Settings",
        href: "/bill-pay/settings",
        permissions: [
          { resource: "bill_pay.configuration", action: "manage" },
          { resource: "bill_pay.mailbox_connection", action: "manage" },
        ],
      },
      {
        label: "Architecture Demo",
        href: "/bill-pay/demo",
        permissions: [],
        badge: "Demo",
        subItems: [
          {
            label: "Standard Bills (AP)",
            href: "/bill-pay/demo?tab=standard",
            permissions: [],
          },
          {
            label: "Recurring & Contracts",
            href: "/bill-pay/demo?tab=recurring",
            permissions: [],
          },
          {
            label: "Company Expenses (Cards)",
            href: "/bill-pay/demo/company-expenses",
            permissions: [],
          },
          {
            label: "Payments Queue",
            href: "/bill-pay/demo/payments",
            permissions: [],
          },
          {
            label: "Intake & Supplier Portal",
            href: "/bill-pay/demo/intake",
            permissions: [],
          },
          {
            label: "Vendors & Governance",
            href: "/bill-pay/demo/vendors",
            permissions: [],
          },
        ],
      },
    ],
  },
  {
    icon: <DocumentText />,
    label: "Policies",
    href: "/policies/expense-policy",
    permissions: [
      { resource: "policy.domain", action: "expense" },
      { resource: "policy.domain", action: "procurement" },
      { resource: "policy.domain", action: "all" },
      { resource: "policy", action: "read_company" },
      { resource: "policy", action: "manage" }
    ],
    section: "MANAGEMENT",
    subItems: [
      {
        label: "Expense",
        href: "/policies/expense-policy",
        permissions: [
          { resource: "policy.domain", action: "expense" },
          { resource: "policy.domain", action: "all" }
        ],
      },
      {
        label: "Procurement",
        href: "/policies/procurement-policy",
        permissions: [
          { resource: "policy.domain", action: "procurement" },
          { resource: "policy.domain", action: "all" }
        ],
      },
      {
        label: "Policy Governance",
        href: "/policies/governance",
        permissions: [{ resource: "policy", action: "update_approval_setting" }],
      },
    ],
  },
  {
    icon: <Shop />,
    label: "Vendors",
    href: "/vendors",
    permissions: [
      { resource: "vendor.directory", action: "read" },
      { resource: "vendor", action: "read_company" },
      { resource: "vendor.master_list", action: "manage" },
    ],
    section: "MANAGEMENT",
    subItems: [
      {
        label: "My Vendors",
        href: "/vendors",
        permissions: [
          { resource: "vendor.directory", action: "read" },
          { resource: "vendor", action: "read_company" },
        ],
      },
      {
        label: "Master Vendor List",
        href: "/vendors/master",
        permissions: [
          { resource: "vendor.master_list", action: "manage" },
          { resource: "vendor.entity_configuration", action: "manage" },
          { resource: "vendor", action: "create" },
          { resource: "bill_pay.invoice", action: "create" },
          { resource: "bill_pay.invoice", action: "edit" },
        ],
      },
      {
        label: "Agreements",
        href: "/vendors/demo/agreements",
        permissions: [],
        badge: "Demo",
      },
    ],
  },
  {
    icon: <Profile2User />,
    label: "People",
    href: "/people",
    permissions: [
      { resource: "user", action: "manage" },
      { resource: "user", action: "read" },
    ],
    section: "MANAGEMENT",
  },
  {
    icon: <Calculator />,
    label: "Accounting",
    href: "/accounting",
    permissions: [
      { resource: "accounting.account", action: "view" },
      { resource: "accounting.journal", action: "view" },
      { resource: "accounting.configuration", action: "manage" },
    ],
    section: "MANAGEMENT",
  },
  {
    icon: <LampOn />,
    label: "Insights",
    href: "/insights",
    permissions: [],
    section: "ANALYTICS",
    comingSoon: true,
  },
  {
    icon: <Messages />,
    label: "Inbox",
    href: "/cards/demo/inbox",
    permissions: [],
    section: "OTHERS",
    badge: "Demo",
  },
  {
    icon: <Setting2 />,
    label: "Settings",
    href: "/settings/data-integration",
    permissions: [],
    section: "OTHERS",
    subItems: [
      {
        label: "Data Integration",
        href: "/settings/data-integration",
        permissions: [],
        comingSoon: true,
      },

      {
        label: "Company Settings",
        href: "/settings/company-settings",
        permissions: [{ resource: "user", action: "manage" }],
      },
      {
        label: "Legal Entities",
        href: "/settings/entities",
        permissions: [
          { resource: "legal_entity", action: "view" },
          { resource: "legal_entity", action: "manage" },
        ],
      },
      {
        label: "Apps",
        href: "/settings/apps",
        permissions: [],
        comingSoon: true,
      },
      {
        label: "Personal Settings",
        href: "/settings/personal-settings",
        permissions: [], // Always visible
      },
    ],
  },
];
