import { create } from "zustand";
import type {
  CardFundingMode,
  CardNetwork,
  CardRequestType,
  CsvPreviewRow,
  DemoCardFundingEvent,
  DemoCardInstrument,
  DemoCardRequest,
  DemoCardStatement,
  DemoCardSubscription,
  DemoCardTransaction,
  DemoIntakeDocument,
  DemoRoleId,
  DemoRoleProfile,
  DemoSubscriptionTask,
  DemoVendorProfile,
  ExternalIngestionMethod,
  PricingModel,
  SubscriptionCadence,
} from "./types";

export const DEMO_ENTITIES = [
  { id: "le_ng", code: "VL-NG", legalName: "Villeto Nigeria Ltd", baseCurrency: "NGN" as const },
  { id: "le_gh", code: "VL-GH", legalName: "Villeto Ghana Ltd", baseCurrency: "GHS" as const },
];

export const DEMO_ROLES: DemoRoleProfile[] = [
  {
    id: "finance_controller",
    label: "Controlling Officer (Admin)",
    userName: "Sodiq Stars",
    department: "Finance & Treasury",
    canIssueNativeCard: true,
    canConnectExternalCard: true,
    canManagePaymentInstrument: true,
    canFundPool: true,
    canFundCardsScope: "all",
    canApproveRequestsScope: "all",
    canSettleStatements: true,
    cardVisibilityScope: "company",
    subscriptionPermissions: {
      viewScope: "entity",
      canCreate: true,
      canManageManager: true,
      canReviewVariance: true,
      canManageRenewal: true,
      canManageDocuments: true,
      canRequestCancellation: true,
    },
  },
  {
    id: "dept_manager",
    label: "Dept Head (Engineering)",
    userName: "Tunde Bakare",
    department: "Engineering",
    canIssueNativeCard: false,
    canConnectExternalCard: false,
    canManagePaymentInstrument: false,
    canFundPool: false,
    canFundCardsScope: "department",
    canApproveRequestsScope: "department",
    canSettleStatements: false,
    cardVisibilityScope: "department",
    subscriptionPermissions: {
      viewScope: "department",
      canCreate: true,
      canManageManager: true,
      canReviewVariance: true,
      canManageRenewal: true,
      canManageDocuments: true,
      canRequestCancellation: true,
    },
  },
  {
    id: "employee",
    label: "IT Contributor (Own Card · Dept Subs)",
    userName: "Chidi Okafor",
    department: "Engineering",
    canIssueNativeCard: false,
    canConnectExternalCard: false,
    canManagePaymentInstrument: false,
    canFundPool: false,
    canFundCardsScope: "none",
    canApproveRequestsScope: "none",
    canSettleStatements: false,
    cardVisibilityScope: "own",
    subscriptionPermissions: {
      viewScope: "department",
      canCreate: false,
      canManageManager: false,
      canReviewVariance: false,
      canManageRenewal: false,
      canManageDocuments: true,
      canRequestCancellation: false,
    },
  },
  {
    id: "accountant",
    label: "GL Accountant (Variance & Recon)",
    userName: "Amina Bello",
    department: "Finance & Treasury",
    canIssueNativeCard: false,
    canConnectExternalCard: true,
    canManagePaymentInstrument: false,
    canFundPool: false,
    canFundCardsScope: "none",
    canApproveRequestsScope: "none",
    canSettleStatements: true,
    cardVisibilityScope: "company",
    subscriptionPermissions: {
      viewScope: "entity",
      canCreate: false,
      canManageManager: false,
      canReviewVariance: true,
      canManageRenewal: false,
      canManageDocuments: true,
      canRequestCancellation: false,
    },
  },
];

export const DEMO_VENDORS: DemoVendorProfile[] = [
  {
    id: "vnd_aws",
    name: "Amazon Web Services (AWS)",
    category: "Cloud Infrastructure",
    domains: ["@amazonaws.com", "@aws.amazon.com"],
    hasPostpaidBills: true,
    openBillPayBalanceNgn: 4200000,
  },
  {
    id: "vnd_supabase",
    name: "Supabase Inc.",
    category: "Database & SaaS",
    domains: ["@supabase.com", "@supabase.io"],
    hasPostpaidBills: false,
    openBillPayBalanceNgn: 0,
  },
  {
    id: "vnd_starlink",
    name: "Starlink Nigeria",
    category: "Connectivity & ISP",
    domains: ["@starlink.com"],
    hasPostpaidBills: false,
    openBillPayBalanceNgn: 0,
  },
  {
    id: "vnd_figma",
    name: "Figma Organization",
    category: "Design Software",
    domains: ["@figma.com"],
    hasPostpaidBills: false,
    openBillPayBalanceNgn: 0,
  },
  {
    id: "vnd_meta",
    name: "Meta Platforms (Ads)",
    category: "Digital Acquisition",
    domains: ["@facebookmail.com", "@meta.com"],
    hasPostpaidBills: false,
    openBillPayBalanceNgn: 0,
  },
  {
    id: "vnd_hubspot",
    name: "HubSpot Inc.",
    category: "CRM & Marketing",
    domains: ["@hubspot.com"],
    hasPostpaidBills: false,
    openBillPayBalanceNgn: 0,
  },
  {
    id: "vnd_mainone",
    name: "MainOne Cable (FiberOne)",
    category: "Enterprise Fiber & Colocation",
    domains: ["@mainone.net"],
    hasPostpaidBills: true,
    openBillPayBalanceNgn: 1850000,
  },
  {
    id: "vnd_google",
    name: "Google Workspace",
    category: "Productivity SaaS",
    domains: ["@google.com"],
    hasPostpaidBills: false,
    openBillPayBalanceNgn: 0,
  },
];

const INITIAL_INSTRUMENTS: DemoCardInstrument[] = [
  {
    id: "card_villeto_supa",
    legalEntityId: "le_ng",
    alias: "Villeto Virtual · Growth Ads",
    issuer: "Villeto Issuing",
    network: "Visa Commercial",
    last4: "8842",
    expiry: "09/28",
    currency: "USD",
    kind: "native_virtual",
    fundingMode: "allocated_balance",
    availableCardBalance: 320, // Low balance -> caused Meta Ads $950 decline!
    lockedVendorName: "Meta Platforms (Ads)",
    cardholderName: "Entity Owned · Marketing",
    ownerUserName: "Sodiq Stars",
    department: "Marketing",
    monthlyLimit: 1500,
    monthlySpent: 1180,
    accountingAccount: "1040 · Villeto USD Card Wallet",
    lastSyncedAt: "Real-time webhook",
    status: "active",
  },
  {
    id: "card_villeto_eng",
    legalEntityId: "le_ng",
    alias: "Villeto Virtual · Dev Tools",
    issuer: "Villeto Issuing",
    network: "Mastercard Corporate",
    last4: "3019",
    expiry: "11/28",
    currency: "USD",
    kind: "native_virtual",
    fundingMode: "pooled_limit",
    availableCardBalance: null,
    lockedVendorName: "Linear & Developer SaaS",
    cardholderName: "Entity Owned · Engineering",
    ownerUserName: "Tunde Bakare",
    department: "Engineering",
    monthlyLimit: 800,
    monthlySpent: 0,
    accountingAccount: "1040 · Villeto USD Card Wallet",
    lastSyncedAt: "Real-time webhook",
    status: "active",
  },
  {
    id: "card_citi_pcard",
    legalEntityId: "le_ng",
    alias: "Citibank Corporate IT P-Card",
    issuer: "Citibank Nigeria",
    network: "Mastercard Corporate",
    last4: "1104",
    expiry: "06/29",
    currency: "USD",
    kind: "external_credit",
    fundingMode: "external_issuer",
    availableCardBalance: null,
    lockedVendorName: null,
    cardholderName: "Group IT Procurement",
    ownerUserName: "Tunde Bakare",
    department: "Engineering",
    monthlyLimit: 10000,
    monthlySpent: 1185,
    accountingAccount: "2110 · Citibank Credit Card Payable",
    ingestionMethod: "csv_statement",
    statementCutoffDay: 28,
    paymentDueDay: 14,
    lastSyncedAt: "Statement imported Dec 8, 2026",
    status: "active",
  },
  {
    id: "card_zenith_usd",
    legalEntityId: "le_ng",
    alias: "Zenith USD Domiciliary Debit",
    issuer: "Zenith Bank Plc",
    network: "Visa Commercial",
    last4: "4821",
    expiry: "04/28",
    currency: "USD",
    kind: "external_debit",
    fundingMode: "external_issuer",
    availableCardBalance: null,
    lockedVendorName: null,
    cardholderName: "Group Treasury (Domiciliary)",
    ownerUserName: "Sodiq Stars",
    department: "Finance & Treasury",
    monthlyLimit: 5000,
    monthlySpent: 125,
    accountingAccount: "1025 · Zenith USD Domiciliary Bank",
    ingestionMethod: "csv_statement",
    statementCutoffDay: 30,
    paymentDueDay: null,
    lastSyncedAt: "Statement imported Dec 5, 2026",
    status: "active",
  },
  {
    id: "card_access_ngn",
    legalEntityId: "le_ng",
    alias: "Access Signatory Business Debit",
    issuer: "Access Bank Plc",
    network: "Verve Corporate",
    last4: "9910",
    expiry: "12/27",
    currency: "NGN",
    kind: "external_debit",
    fundingMode: "external_issuer",
    availableCardBalance: null,
    lockedVendorName: null,
    cardholderName: "Finance Director (Signatory)",
    ownerUserName: "Sodiq Stars",
    department: "Operations",
    monthlyLimit: 1500000,
    monthlySpent: 75000,
    accountingAccount: "1010 · Access Corporate Current Account",
    ingestionMethod: "mailbox_receipt_staging",
    statementCutoffDay: 30,
    paymentDueDay: null,
    lastSyncedAt: "Synced Dec 7, 2026",
    status: "active",
  },
  {
    id: "card_emp_kemi",
    legalEntityId: "le_ng",
    alias: "Kemi Adeyemi · Travel & T&E",
    issuer: "Villeto Issuing",
    network: "Visa Commercial",
    last4: "5512",
    expiry: "08/28",
    currency: "NGN",
    kind: "employee_card",
    fundingMode: "allocated_balance",
    availableCardBalance: 355000,
    lockedVendorName: null,
    cardholderName: "Kemi Adeyemi",
    ownerUserName: "Kemi Adeyemi",
    department: "Product",
    monthlyLimit: 600000,
    monthlySpent: 245000,
    accountingAccount: "1042 · Villeto NGN Card Wallet",
    lastSyncedAt: "Real-time webhook",
    status: "active",
  },
  {
    id: "card_emp_chidi",
    legalEntityId: "le_ng",
    alias: "Chidi Okafor · Field T&E",
    issuer: "Villeto Issuing",
    network: "Visa Commercial",
    last4: "6109",
    expiry: "10/28",
    currency: "NGN",
    kind: "employee_card",
    fundingMode: "allocated_balance",
    availableCardBalance: 63500,
    lockedVendorName: null,
    cardholderName: "Chidi Okafor",
    ownerUserName: "Chidi Okafor",
    department: "Engineering",
    monthlyLimit: 400000,
    monthlySpent: 86500,
    accountingAccount: "1042 · Villeto NGN Card Wallet",
    lastSyncedAt: "Real-time webhook",
    status: "active",
  },
  {
    id: "card_stanbic_gh",
    legalEntityId: "le_gh",
    alias: "Stanbic Corporate USD",
    issuer: "Stanbic Bank Ghana",
    network: "Visa Commercial",
    last4: "3307",
    expiry: "05/28",
    currency: "USD",
    kind: "external_debit",
    fundingMode: "external_issuer",
    availableCardBalance: null,
    lockedVendorName: null,
    cardholderName: "Country Treasury",
    ownerUserName: "Sodiq Stars",
    department: "Operations",
    monthlyLimit: 3000,
    monthlySpent: 310,
    accountingAccount: "1028 · Stanbic Operating Bank",
    ingestionMethod: "csv_statement",
    statementCutoffDay: 30,
    paymentDueDay: null,
    lastSyncedAt: "Synced Dec 4, 2026",
    status: "active",
  },
];

const INITIAL_SUBSCRIPTIONS: DemoCardSubscription[] = [
  {
    id: "sub_aws_prod",
    legalEntityId: "le_ng",
    vendorId: "vnd_aws",
    merchantName: "Amazon Web Services (AWS)",
    description: "Production Cloud Infrastructure & RDS",
    ownerName: "Tunde Bakare",
    department: "Engineering",
    billingEmail: "aws-billing@villeto.com",
    seatOrUnitInfo: "Usage-Metered · 3 Prod VPCs",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "7.5% Reverse-Charge VAT",
    cadence: "monthly",
    pricingModel: "variable",
    currency: "USD",
    expectedAmount: 1000,
    lastChargeAmount: 1185,
    lastChargeDate: "2026-12-08",
    ytdSpend: 11840,
    chargeCount: 14,
    matchedReceiptsCount: 13,
    variancePercent: 15,
    firstExpectedChargeDate: "2026-01-03",
    nextExpectedChargeDate: "2027-01-03",
    renewalNoticeDays: 30,
    contractEndDate: null,
    autoRenew: true,
    status: "active",
    statusReason: "Dec cycle +18.5% above baseline",
    cardInstrumentId: "card_citi_pcard",
    agreementId: "agr_aws_ent",
    agreementCode: "AGR-2026-003",
    commitmentSummary: "12-mo commit ($12,000) · Billed monthly",
  },
  {
    id: "sub_m365_ent",
    legalEntityId: "le_ng",
    vendorId: null,
    merchantName: "Microsoft 365",
    description: "Microsoft 365 Business Standard",
    ownerName: "Tunde Bakare",
    backupManagerName: "Chidi Okafor",
    department: "Engineering",
    billingEmail: "it-billing@villeto.com",
    seatOrUnitInfo: "30 Licences × $12.50/mo",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "7.5% Reverse-Charge VAT",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 375,
    lastChargeAmount: 437.5,
    lastChargeDate: "2026-12-01",
    ytdSpend: 4187.5,
    chargeCount: 12,
    matchedReceiptsCount: 11,
    variancePercent: 5,
    firstExpectedChargeDate: "2026-01-01",
    nextExpectedChargeDate: "2027-01-01",
    renewalNoticeDays: 30,
    contractEndDate: "2026-12-31",
    autoRenew: true,
    status: "renewal_due",
    statusReason: "12-mo commit · Dec billed 35 vs 30 licences (review in Agreement)",
    cardInstrumentId: "card_citi_pcard",
    agreementId: "agr_m365",
    agreementCode: "AGR-2026-001",
    commitmentSummary: "12-mo commit ($4,500) · Paid monthly",
  },
  {
    id: "sub_meta_ads",
    legalEntityId: "le_ng",
    vendorId: "vnd_meta",
    merchantName: "Meta Platforms (Ads)",
    description: "Growth Acquisition Campaigns",
    ownerName: "Sodiq Stars",
    department: "Marketing",
    billingEmail: "growth-billing@villeto.com",
    seatOrUnitInfo: "Threshold Auto-Debit ($950)",
    glAccount: "6450 · Digital Marketing & Ads",
    taxCode: "7.5% Reverse-Charge VAT",
    cadence: "monthly",
    pricingModel: "variable",
    currency: "USD",
    expectedAmount: 1500,
    lastChargeAmount: 950,
    lastChargeDate: "2026-12-09",
    ytdSpend: 14200,
    chargeCount: 18,
    matchedReceiptsCount: 18,
    variancePercent: 20,
    firstExpectedChargeDate: "2026-02-01",
    nextExpectedChargeDate: "2026-12-10",
    renewalNoticeDays: 14,
    contractEndDate: null,
    autoRenew: true,
    status: "payment_declined",
    statusReason: "Declined: Card •••• 8842 balance ($320) below $950 threshold debit",
    cardInstrumentId: "card_villeto_supa",
  },
  {
    id: "sub_figma",
    legalEntityId: "le_ng",
    vendorId: "vnd_figma",
    merchantName: "Figma Organization",
    description: "Product Design Annual Enterprise Seats",
    ownerName: "Kemi Adeyemi",
    department: "Product",
    billingEmail: "design-ops@villeto.com",
    seatOrUnitInfo: "16 Full Design Seats",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "Exempt (0%)",
    cadence: "yearly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 2400,
    lastChargeAmount: 2160,
    lastChargeDate: "2026-01-15",
    ytdSpend: 2160,
    chargeCount: 1,
    matchedReceiptsCount: 1,
    variancePercent: 10,
    firstExpectedChargeDate: "2026-01-15",
    nextExpectedChargeDate: "2027-01-15",
    renewalNoticeDays: 30,
    contractEndDate: "2027-01-15",
    autoRenew: true,
    status: "renewal_due",
    statusReason: "Annual renewal in 37 days (+11% seat expansion review)",
    cardInstrumentId: "card_zenith_usd",
    agreementId: "agr_figma",
    agreementCode: "AGR-2026-004",
    commitmentSummary: "12-mo commit ($2,400) · Paid annually",
  },
  {
    id: "sub_supabase",
    legalEntityId: "le_ng",
    vendorId: "vnd_supabase",
    merchantName: "Supabase Inc.",
    description: "Team Plan & Compute Add-on",
    ownerName: "Chidi Okafor",
    department: "Engineering",
    billingEmail: "platform@villeto.com",
    seatOrUnitInfo: "Team Plan · 12 Developers",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "Exempt (0%)",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 125,
    lastChargeAmount: 125,
    lastChargeDate: "2026-12-05",
    ytdSpend: 1250,
    chargeCount: 10,
    matchedReceiptsCount: 9,
    variancePercent: 5,
    firstExpectedChargeDate: "2026-03-05",
    nextExpectedChargeDate: "2027-01-05",
    renewalNoticeDays: 14,
    contractEndDate: null,
    autoRenew: true,
    status: "active",
    statusReason: "1 receipt pending in Inbox",
    cardInstrumentId: "card_zenith_usd",
  },
  {
    id: "sub_hubspot",
    legalEntityId: "le_ng",
    vendorId: "vnd_hubspot",
    merchantName: "HubSpot Inc.",
    description: "Marketing Hub Professional",
    ownerName: "Amina Bello",
    department: "Marketing",
    billingEmail: "crm-admin@villeto.com",
    seatOrUnitInfo: "5 Core Seats · 10k Contacts",
    glAccount: "6450 · Digital Marketing & Ads",
    taxCode: "Exempt (0%)",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 890,
    lastChargeAmount: 890,
    lastChargeDate: "2026-10-18",
    ytdSpend: 8010,
    chargeCount: 9,
    matchedReceiptsCount: 9,
    variancePercent: 5,
    firstExpectedChargeDate: "2026-02-18",
    nextExpectedChargeDate: "2027-01-18",
    renewalNoticeDays: 30,
    contractEndDate: "2027-02-18",
    autoRenew: false,
    status: "paused",
    statusReason: "Billing paused during Q4 seat renegotiation",
    cardInstrumentId: "card_zenith_usd",
  },
  {
    id: "sub_linear_draft",
    legalEntityId: "le_ng",
    vendorId: null,
    merchantName: "Linear Orbit Inc.",
    description: "Issue Tracking & Product Roadmaps",
    ownerName: null, // Department-managed queue (Engineering)
    backupManagerName: null,
    department: "Engineering",
    billingEmail: "eng-ops@villeto.com",
    seatOrUnitInfo: "28 Business Seats",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "Exempt (0%)",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 336,
    lastChargeAmount: null,
    lastChargeDate: null,
    ytdSpend: 0,
    chargeCount: 0,
    matchedReceiptsCount: 0,
    variancePercent: 5,
    firstExpectedChargeDate: "2027-01-01",
    nextExpectedChargeDate: "2027-01-01",
    renewalNoticeDays: 14,
    contractEndDate: null,
    autoRenew: true,
    status: "draft",
    statusReason: "Awaiting first charge on Jan 1, 2027",
    cardInstrumentId: "card_villeto_eng",
  },
  {
    id: "sub_starlink",
    legalEntityId: "le_ng",
    vendorId: "vnd_starlink",
    merchantName: "Starlink Nigeria",
    description: "Lagos HQ Backup Satellite",
    ownerName: "Amina Bello",
    department: "Operations",
    billingEmail: "facilities@villeto.com",
    seatOrUnitInfo: "1 Business Priority Terminal",
    glAccount: "6210 · Bandwidth & Fiber",
    taxCode: "7.5% Nigeria VAT",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "NGN",
    expectedAmount: 75000,
    lastChargeAmount: 75000,
    lastChargeDate: "2026-12-07",
    ytdSpend: 825000,
    chargeCount: 11,
    matchedReceiptsCount: 11,
    variancePercent: 5,
    firstExpectedChargeDate: "2026-02-10",
    nextExpectedChargeDate: "2027-01-10",
    renewalNoticeDays: 14,
    contractEndDate: null,
    autoRenew: true,
    status: "active",
    cardInstrumentId: "card_access_ngn",
  },
  {
    id: "sub_heroku_ended",
    legalEntityId: "le_ng",
    vendorId: null,
    merchantName: "Heroku (Salesforce)",
    description: "Legacy Staging Dynos (Decommissioned)",
    ownerName: "Chidi Okafor",
    department: "Engineering",
    billingEmail: "devops@villeto.com",
    seatOrUnitInfo: "Migrated to AWS EKS",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "Exempt (0%)",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 210,
    lastChargeAmount: 210,
    lastChargeDate: "2026-09-01",
    ytdSpend: 1890,
    chargeCount: 9,
    matchedReceiptsCount: 9,
    variancePercent: 5,
    firstExpectedChargeDate: "2026-01-01",
    nextExpectedChargeDate: "—",
    renewalNoticeDays: 14,
    contractEndDate: "2026-09-30",
    autoRenew: false,
    status: "cancelled",
    statusReason: "Cancelled Sep 30 · Virtual card terminated",
    cardInstrumentId: "card_villeto_eng",
  },
  {
    id: "sub_gws_gh",
    legalEntityId: "le_gh",
    vendorId: "vnd_google",
    merchantName: "Google Workspace",
    description: "Accra Office Enterprise Mail & Drive",
    ownerName: "Kwame Mensah",
    department: "Operations",
    billingEmail: "it-gh@villeto.com",
    seatOrUnitInfo: "22 Business Plus Seats",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxCode: "Ghana VAT/NHIL",
    cadence: "monthly",
    pricingModel: "fixed",
    currency: "USD",
    expectedAmount: 310,
    lastChargeAmount: 310,
    lastChargeDate: "2026-12-01",
    ytdSpend: 2790,
    chargeCount: 9,
    matchedReceiptsCount: 9,
    variancePercent: 5,
    firstExpectedChargeDate: "2026-04-01",
    nextExpectedChargeDate: "2027-01-01",
    renewalNoticeDays: 15,
    contractEndDate: null,
    autoRenew: true,
    status: "active",
    cardInstrumentId: "card_stanbic_gh",
  },
];

const INITIAL_REQUESTS: DemoCardRequest[] = [
  {
    id: "req_topup_meta",
    legalEntityId: "le_ng",
    requestType: "card_top_up",
    targetCardId: "card_villeto_supa",
    requesterName: "Growth Lead",
    department: "Marketing",
    vendorOrPurpose: "Top-Up · Villeto Virtual •••• 8842 (Meta Ads)",
    justification: "Card balance ($320) declined $950 Meta Ads threshold auto-debit.",
    currency: "USD",
    requestedLimit: 1200,
    cadence: "one_off",
    requestedAt: "Dec 9, 2026 · 14:20",
    status: "pending",
  },
  {
    id: "req_datadog",
    legalEntityId: "le_ng",
    requestType: "subscription_virtual_card",
    requesterName: "Tunde Bakare",
    department: "Engineering",
    vendorOrPurpose: "Datadog APM & Log Management",
    justification: "Dedicated merchant-locked virtual card for production observability.",
    currency: "USD",
    requestedLimit: 380,
    cadence: "monthly",
    requestedAt: "Dec 9, 2026 · 10:05",
    status: "pending",
  },
  {
    id: "req_chidi_topup",
    legalEntityId: "le_ng",
    requestType: "card_top_up",
    targetCardId: "card_emp_chidi",
    requesterName: "Chidi Okafor",
    department: "Engineering",
    vendorOrPurpose: "Top-Up · Chidi Okafor Field T&E •••• 6109",
    justification: "Data center site visit transport & accommodation in Port Harcourt.",
    currency: "NGN",
    requestedLimit: 150000,
    cadence: "one_off",
    requestedAt: "Dec 8, 2026 · 17:10",
    status: "pending",
  },
];

const INITIAL_FUNDING_EVENTS: DemoCardFundingEvent[] = [
  {
    id: "fnd_1",
    legalEntityId: "le_ng",
    timestamp: "Dec 6, 2026 · 09:30",
    actorName: "Sodiq Stars",
    actorRole: "Controlling Officer",
    eventType: "card_allocation",
    targetLabel: "Kemi Adeyemi · Travel & T&E (•••• 5512)",
    ownershipType: "Employee T&E Card",
    currency: "NGN",
    amount: 600000,
    note: "Loaded Q4 Abuja client workshop travel allowance from NGN Issuing Pool",
  },
  {
    id: "fnd_2",
    legalEntityId: "le_ng",
    timestamp: "Dec 2, 2026 · 11:15",
    actorName: "Sodiq Stars",
    actorRole: "Controlling Officer",
    eventType: "card_allocation",
    targetLabel: "Villeto Virtual · Growth Ads (•••• 8842)",
    ownershipType: "Company Subscription Card",
    currency: "USD",
    amount: 1500,
    note: "Monthly Meta Ads card funding allocation from USD Issuing Pool",
  },
  {
    id: "fnd_3",
    legalEntityId: "le_ng",
    timestamp: "Dec 1, 2026 · 08:45",
    actorName: "Sodiq Stars",
    actorRole: "Controlling Officer",
    eventType: "pool_deposit",
    targetLabel: "Villeto USD Central Issuing Pool",
    ownershipType: "Company Treasury Pool",
    currency: "USD",
    amount: 20000,
    note: "Funded from Zenith USD Domiciliary Corporate Account",
  },
];

const INITIAL_STATEMENTS: DemoCardStatement[] = [
  {
    id: "stmt_citi_dec",
    legalEntityId: "le_ng",
    cardInstrumentId: "card_citi_pcard",
    periodLabel: "December 2026 Statement",
    cutoffDayLabel: "Closes 28th · Due 14th",
    closingDate: "2026-12-28",
    dueDate: "2027-01-14",
    currency: "USD",
    totalCharged: 1185,
    transactionCount: 2,
    reconciledCount: 1,
    settlementBankLabel: "Zenith USD Domiciliary (1025)",
    settlementType: "credit_liability_payable",
    status: "open_payable",
  },
  {
    id: "stmt_zenith_dec",
    legalEntityId: "le_ng",
    cardInstrumentId: "card_zenith_usd",
    periodLabel: "December 2026 Domiciliary Card Statement",
    cutoffDayLabel: "Closes 30th · Direct Debit",
    closingDate: "2026-12-30",
    dueDate: "2026-12-30",
    currency: "USD",
    totalCharged: 125,
    transactionCount: 1,
    reconciledCount: 0,
    settlementBankLabel: "Zenith USD Domiciliary (1025)",
    settlementType: "direct_bank_debit",
    status: "reconciling",
    settledAt: "Bank debited per swipe · Awaiting 1 receipt",
  },
];

const INITIAL_TRANSACTIONS: DemoCardTransaction[] = [
  {
    id: "ctx_aws_1",
    legalEntityId: "le_ng",
    subscriptionId: "sub_aws_prod",
    spendType: "subscription",
    cycleKey: "2026-12",
    cardInstrumentId: "card_citi_pcard",
    merchantName: "AWS EMEA SARL",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxLabel: "7.5% Reverse-Charge VAT",
    description: "Threshold Charge #1 · Compute & RDS",
    chargeDate: "2026-12-03",
    amount: 640,
    currency: "USD",
    source: "statement_import",
    receiptStatus: "matched",
    attachedDocumentIds: ["doc_aws_dec_1", "doc_aws_credit_note"],
    statementReference: "CITI-20261203-8821",
  },
  {
    id: "ctx_aws_2",
    legalEntityId: "le_ng",
    subscriptionId: "sub_aws_prod",
    spendType: "subscription",
    cycleKey: "2026-12",
    cardInstrumentId: "card_citi_pcard",
    merchantName: "AWS EMEA SARL",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxLabel: "7.5% Reverse-Charge VAT",
    description: "Threshold Charge #2 · S3 & CloudFront Overage",
    chargeDate: "2026-12-08",
    amount: 545,
    currency: "USD",
    source: "statement_import",
    receiptStatus: "variance_review",
    attachedDocumentIds: [],
    varianceApproved: false,
    statementReference: "CITI-20261208-9140",
  },
  {
    id: "ctx_supa_1",
    legalEntityId: "le_ng",
    subscriptionId: "sub_supabase",
    spendType: "subscription",
    cycleKey: "2026-12",
    cardInstrumentId: "card_zenith_usd",
    merchantName: "SUPABASE INC",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxLabel: "Exempt (0%)",
    description: "Monthly Team Plan",
    chargeDate: "2026-12-05",
    amount: 125,
    currency: "USD",
    source: "statement_import",
    receiptStatus: "missing_receipt",
    attachedDocumentIds: [],
    statementReference: "ZEN-20261205-4412",
  },
  {
    id: "ctx_starlink_1",
    legalEntityId: "le_ng",
    subscriptionId: "sub_starlink",
    spendType: "subscription",
    cycleKey: "2026-12",
    cardInstrumentId: "card_access_ngn",
    merchantName: "STARLINK INTERNET NIG",
    glAccount: "6210 · Bandwidth & Fiber",
    taxLabel: "7.5% Nigeria VAT",
    description: "Monthly Business Satellite",
    chargeDate: "2026-12-07",
    amount: 75000,
    currency: "NGN",
    source: "statement_import",
    receiptStatus: "matched",
    attachedDocumentIds: ["doc_starlink_dec"],
    statementReference: "ACC-20261207-7731",
  },
  {
    id: "ctx_emp_hilton",
    legalEntityId: "le_ng",
    subscriptionId: null,
    spendType: "employee_card",
    cycleKey: "2026-12",
    cardInstrumentId: "card_emp_kemi",
    merchantName: "Transcorp Hilton Abuja",
    glAccount: "6420 · Travel & Lodging",
    taxLabel: "7.5% Nigeria VAT",
    description: "Client Workshop Accommodation · Kemi Adeyemi",
    chargeDate: "2026-12-06",
    amount: 245000,
    currency: "NGN",
    source: "card_feed",
    receiptStatus: "matched",
    attachedDocumentIds: ["doc_hilton_receipt"],
    statementReference: "VLT-20261206-5512",
  },
  {
    id: "ctx_emp_canva_shadow",
    legalEntityId: "le_ng",
    subscriptionId: null,
    spendType: "employee_card",
    shadowItRecurringFlag: true,
    cycleKey: "2026-12",
    cardInstrumentId: "card_emp_chidi",
    merchantName: "Canva Pty Ltd",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxLabel: "Exempt (0%)",
    description: "Recurring SaaS charged to Employee T&E Card · Chidi Okafor",
    chargeDate: "2026-12-08",
    amount: 38000,
    currency: "NGN",
    source: "card_feed",
    receiptStatus: "missing_receipt",
    attachedDocumentIds: [],
    statementReference: "VLT-20261208-6109",
  },
];

const INITIAL_INTAKE_DOCS: DemoIntakeDocument[] = [
  {
    id: "doc_supa_dec",
    legalEntityId: "le_ng",
    docKind: "receipt",
    senderEmail: "billing@supabase.com",
    subject: "Your Supabase Receipt #SUP-2026-1205",
    filename: "supabase-receipt-dec-2026.pdf",
    receivedAt: "Dec 5, 2026 · 09:14",
    vendorId: "vnd_supabase",
    vendorName: "Supabase Inc.",
    invoiceNumber: "SUP-2026-1205",
    billingCycle: "2026-12",
    amount: 125,
    currency: "USD",
    summaryNote: "Paid via Visa •••• 4821 · Balance due $0.00",
    matchHint: "Matches Zenith USD •••• 4821 charge ($125.00 on Dec 5, 2026)",
    status: "needs_review",
    linkedSubscriptionId: "sub_supabase",
    linkedTransactionIds: ["ctx_supa_1"],
  },
  {
    id: "doc_aws_dec_2",
    legalEntityId: "le_ng",
    docKind: "invoice",
    senderEmail: "no-reply@amazonaws.com",
    subject: "AWS Consolidated Usage Invoice #AWS-2026-12-B",
    filename: "aws-emea-supplemental-dec.pdf",
    receivedAt: "Dec 8, 2026 · 16:40",
    vendorId: "vnd_aws",
    vendorName: "Amazon Web Services (AWS)",
    invoiceNumber: "AWS-2026-12-B",
    billingCycle: "2026-12",
    amount: 545,
    currency: "USD",
    summaryNote: "2nd usage invoice in Dec 2026 cycle · Citibank •••• 1104",
    matchHint: "Matches Charge #2 ($545) in Dec 2026 cycle ($1,185 cumulative vs $1,000 expected)",
    status: "needs_review",
    linkedSubscriptionId: "sub_aws_prod",
    linkedTransactionIds: ["ctx_aws_2"],
  },
  {
    id: "doc_mixed_vendor",
    legalEntityId: "le_ng",
    docKind: "invoice",
    senderEmail: "accounts@mainone.net",
    subject: "Invoice #MO-88412 — Dedicated Fiber Circuit",
    filename: "mainone-dec-invoice.pdf",
    receivedAt: "Dec 9, 2026 · 11:02",
    vendorId: "vnd_mainone",
    vendorName: "MainOne Cable (FiberOne)",
    invoiceNumber: "MO-88412",
    billingCycle: "2026-12",
    amount: 205000,
    currency: "NGN",
    summaryNote: "No card settlement evidence found on document",
    matchHint: "Shared vendor (uses both card & AP transfer) — held in review instead of auto-creating payable",
    status: "needs_review",
    linkedSubscriptionId: null,
    linkedTransactionIds: [],
  },
  {
    id: "doc_aws_dec_1",
    legalEntityId: "le_ng",
    docKind: "invoice",
    senderEmail: "no-reply@amazonaws.com",
    subject: "AWS Base Tax Invoice #AWS-2026-12-A",
    filename: "aws-emea-base-dec.pdf",
    receivedAt: "Dec 3, 2026 · 08:12",
    vendorId: "vnd_aws",
    vendorName: "Amazon Web Services (AWS)",
    invoiceNumber: "AWS-2026-12-A",
    billingCycle: "2026-12",
    amount: 640,
    currency: "USD",
    summaryNote: "Linked to Citibank •••• 1104 · Ref CITI-20261203-8821",
    matchHint: "Reconciled to Dec 2026 cycle",
    status: "linked_to_card",
    linkedSubscriptionId: "sub_aws_prod",
    linkedTransactionIds: ["ctx_aws_1"],
  },
  {
    id: "doc_aws_credit_note",
    legalEntityId: "le_ng",
    docKind: "credit_note",
    senderEmail: "no-reply@amazonaws.com",
    subject: "AWS SLA Credit Memo #AWS-CN-901",
    filename: "aws-sla-credit-note-dec.pdf",
    receivedAt: "Dec 4, 2026 · 14:20",
    vendorId: "vnd_aws",
    vendorName: "Amazon Web Services (AWS)",
    invoiceNumber: "AWS-CN-901",
    billingCycle: "2026-12",
    amount: 45,
    currency: "USD",
    summaryNote: "Supporting credit memo attached alongside base invoice on Charge #1",
    matchHint: "Multiple supporting documents on a single cycle charge",
    status: "linked_to_card",
    linkedSubscriptionId: "sub_aws_prod",
    linkedTransactionIds: ["ctx_aws_1"],
  },
];

const INITIAL_SUBSCRIPTION_TASKS: DemoSubscriptionTask[] = [
  {
    id: "tsk_m365_renew",
    legalEntityId: "le_ng",
    subscriptionId: "sub_m365_ent",
    subscriptionName: "Microsoft 365",
    department: "Engineering",
    kind: "renewal_review",
    title: "Renewal review (30 vs 35 licences)",
    detail: "Decide renewal seat count before Dec 31 annual rollover.",
    assigneeUserName: "Tunde Bakare",
    dueDate: "2026-12-15",
    status: "open",
  },
  {
    id: "tsk_aws_var",
    legalEntityId: "le_ng",
    subscriptionId: "sub_aws_prod",
    subscriptionName: "Amazon Web Services (AWS)",
    department: "Engineering",
    kind: "variance_investigation",
    title: "Variance investigation (+18.5% Dec spike)",
    detail: "Review $1,185 cumulative Dec usage against $1,000 monthly baseline.",
    assigneeUserName: "Amina Bello",
    dueDate: "2026-12-14",
    status: "open",
  },
  {
    id: "tsk_supa_inv",
    legalEntityId: "le_ng",
    subscriptionId: "sub_supabase",
    subscriptionName: "Supabase Inc.",
    department: "Engineering",
    kind: "invoice_collection",
    title: "Invoice collection (Dec 2026 receipt)",
    detail: "Supply or confirm Dec 2026 tax invoice for $125 Team Plan.",
    assigneeUserName: "Chidi Okafor",
    dueDate: "2026-12-12",
    status: "open",
  },
  {
    id: "tsk_figma_renew",
    legalEntityId: "le_ng",
    subscriptionId: "sub_figma",
    subscriptionName: "Figma Organization",
    department: "Product",
    kind: "renewal_review",
    title: "Renewal approval before Dec 16 notice deadline",
    detail: "Review 16 annual design seats ($2,400) prior to 30-day cutoff.",
    assigneeUserName: "Sodiq Stars",
    dueDate: "2026-12-16",
    status: "open",
  },
  {
    id: "tsk_linear_dept",
    legalEntityId: "le_ng",
    subscriptionId: "sub_linear_draft",
    subscriptionName: "Linear Orbit Inc.",
    department: "Engineering",
    kind: "renewal_review",
    title: "Department Queue · Confirm manager & Jan 1 launch",
    detail: "No individual Subscription Manager assigned — routed to Engineering department queue.",
    assigneeUserName: null,
    dueDate: "2026-12-20",
    status: "open",
  },
];

interface CardSubscriptionsDemoState {
  legalEntityId: string;
  activeRoleId: DemoRoleId;
  walletBalanceUsd: number;
  walletBalanceNgn: number;
  instruments: DemoCardInstrument[];
  subscriptions: DemoCardSubscription[];
  subscriptionTasks: DemoSubscriptionTask[];
  requests: DemoCardRequest[];
  fundingEvents: DemoCardFundingEvent[];
  statements: DemoCardStatement[];
  transactions: DemoCardTransaction[];
  intakeDocs: DemoIntakeDocument[];
  csvImportCount: number;

  setLegalEntityId: (entityId: string) => void;
  setActiveRoleId: (roleId: DemoRoleId) => void;
  resetData: () => void;

  createSubscription: (input: {
    vendorId: string | null;
    merchantName: string;
    description: string;
    ownerName: string | null;
    department: string;
    billingEmail: string;
    seatOrUnitInfo: string;
    glAccount: string;
    cadence: SubscriptionCadence;
    pricingModel: PricingModel;
    currency: "USD" | "NGN" | "GHS";
    expectedAmount: number | null;
    variancePercent: number | null;
    firstExpectedChargeDate: string;
    renewalNoticeDays: number;
    cardMode: "existing_card" | "new_dedicated_virtual";
    cardInstrumentId: string | null;
    autoTopUpExistingCard?: boolean;
    agreementId?: string | null;
    agreementCode?: string | null;
    commitmentSummary?: string | null;
  }) => DemoCardSubscription;

  syncSubscriptionFromAgreement: (input: {
    subscriptionId: string;
    seatOrUnitInfo: string;
    expectedAmount: number | null;
    autoRenew?: boolean;
    status?: DemoCardSubscription["status"];
    statusReason?: string;
  }) => void;

  linkSubscriptionToAgreement: (input: {
    subscriptionId: string;
    agreementId: string;
    agreementCode: string;
    commitmentSummary: string;
  }) => void;

  createOneOffVendorSpend: (input: {
    merchantName: string;
    description: string;
    ownerName: string;
    department: string;
    glAccount: string;
    currency: "USD" | "NGN" | "GHS";
    amount: number;
    chargeDate: string;
    cardMode: "existing_card" | "new_single_use_virtual";
    existingCardId?: string | null;
  }) => { tx: DemoCardTransaction; card: DemoCardInstrument };

  reassignSubscriptionOwner: (
    subId: string,
    nextOwner: string | null,
    backupManager?: string | null,
  ) => void;
  completeSubscriptionTask: (taskId: string) => void;
  updateSubscriptionStatus: (id: string, status: DemoCardSubscription["status"]) => void;

  issueNativeCard: (input: {
    alias: string;
    kind: "native_virtual" | "single_use_virtual" | "employee_card";
    fundingMode: CardFundingMode;
    initialLoad: number;
    monthlyLimit: number;
    currency: "USD" | "NGN" | "GHS";
    ownerUserName: string;
    department: string;
    lockedVendorName?: string;
  }) => DemoCardInstrument;

  connectExternalCard: (input: {
    alias: string;
    issuer: string;
    network: CardNetwork;
    last4: string;
    expiry: string;
    currency: "USD" | "NGN" | "GHS";
    kind: "external_debit" | "external_credit";
    custodianName: string;
    department: string;
    monthlyLimit: number | null;
    ingestionMethod: ExternalIngestionMethod;
    statementCutoffDay: number;
    paymentDueDay: number | null;
    glAccount: string;
  }) => DemoCardInstrument;

  toggleCardStatus: (cardId: string) => void;

  fundSpecificCard: (input: {
    cardId: string;
    amount: number;
    note: string;
  }) => { ok: boolean; message: string };

  submitCardRequest: (input: {
    requestType: CardRequestType;
    cardAssignmentMode?: "new_virtual_card" | "existing_card";
    targetCardId?: string | null;
    requesterName: string;
    department: string;
    vendorOrPurpose: string;
    justification: string;
    currency: "USD" | "NGN" | "GHS";
    requestedLimit: number;
    cadence: SubscriptionCadence | "one_off";
  }) => void;

  approveCardRequest: (requestId: string) => { message: string };
  rejectCardRequest: (requestId: string) => void;

  depositToCentralPool: (currency: "USD" | "NGN", amount: number, sourceBank: string) => void;
  settleCreditStatement: (statementId: string) => void;

  migrateShadowItToSubscription: (txId: string) => { subId: string; message: string };

  importStatementBatch: (
    cardId: string,
    rows: CsvPreviewRow[],
  ) => { added: number; skippedDuplicates: number };

  uploadAndCreateDocument: (input: {
    docKind: "invoice" | "receipt" | "credit_note";
    vendorName: string;
    senderEmail: string;
    filename: string;
    invoiceNumber: string;
    billingCycle: string;
    amount: number;
    currency: "USD" | "NGN" | "GHS";
    summaryNote: string;
    linkDirectlyToTxId?: string | null;
  }) => DemoIntakeDocument;

  importStatementLine: (cardId?: string) => { added: number };
  linkDocumentToCard: (docId: string, extraTxIds?: string[]) => { ok: boolean; message: string };
  moveDocumentToBillPay: (docId: string) => { ok: boolean; message: string };
  recordDuplicateCopy: (docId: string) => { ok: boolean; message: string };
  approveTransactionVariance: (txId: string) => void;
}

export const useCardSubscriptionsDemoStore = create<CardSubscriptionsDemoState>(
  (set, get) => ({
    legalEntityId: "le_ng",
    activeRoleId: "finance_controller",
    walletBalanceUsd: 18500,
    walletBalanceNgn: 12400000,
    instruments: INITIAL_INSTRUMENTS,
    subscriptions: INITIAL_SUBSCRIPTIONS,
    subscriptionTasks: INITIAL_SUBSCRIPTION_TASKS,
    requests: INITIAL_REQUESTS,
    fundingEvents: INITIAL_FUNDING_EVENTS,
    statements: INITIAL_STATEMENTS,
    transactions: INITIAL_TRANSACTIONS,
    intakeDocs: INITIAL_INTAKE_DOCS,
    csvImportCount: 0,

    setLegalEntityId: (legalEntityId) => set({ legalEntityId }),
    setActiveRoleId: (activeRoleId) => set({ activeRoleId }),

    resetData: () =>
      set({
        walletBalanceUsd: 18500,
        walletBalanceNgn: 12400000,
        instruments: INITIAL_INSTRUMENTS,
        subscriptions: INITIAL_SUBSCRIPTIONS,
        subscriptionTasks: INITIAL_SUBSCRIPTION_TASKS,
        requests: INITIAL_REQUESTS,
        fundingEvents: INITIAL_FUNDING_EVENTS,
        statements: INITIAL_STATEMENTS,
        transactions: INITIAL_TRANSACTIONS,
        intakeDocs: INITIAL_INTAKE_DOCS,
        csvImportCount: 0,
      }),

    createOneOffVendorSpend: (input) => {
      const state = get();
      const entityId = state.legalEntityId;
      let card: DemoCardInstrument | undefined;
      let createdCard = false;

      if (input.cardMode === "existing_card" && input.existingCardId) {
        card = state.instruments.find((c) => c.id === input.existingCardId);
      }
      if (!card) {
        createdCard = true;
        const last4 = String(Math.floor(1000 + Math.random() * 9000));
        card = {
          id: `card_su_${Date.now().toString(36)}`,
          legalEntityId: entityId,
          alias: `Single-Use · ${input.merchantName.split(" ")[0]}`,
          issuer: "Villeto Issuing",
          network: "Visa Commercial",
          last4,
          expiry: "12/26",
          currency: input.currency,
          kind: "single_use_virtual",
          fundingMode: "allocated_balance",
          availableCardBalance: 0,
          lockedVendorName: input.merchantName,
          cardholderName: `Entity Owned · ${input.department}`,
          ownerUserName: input.ownerName || `${input.department} Dept Queue`,
          department: input.department,
          monthlyLimit: input.amount,
          monthlySpent: input.amount,
          accountingAccount:
            input.currency === "NGN"
              ? "1042 · Villeto NGN Card Wallet"
              : "1040 · Villeto USD Card Wallet",
          lastSyncedAt: "Auto-closes after first charge",
          status: "active",
        };
      }

      const tx: DemoCardTransaction = {
        id: `ctx_oo_${Date.now().toString(36)}`,
        legalEntityId: entityId,
        subscriptionId: null,
        spendType: "one_off_vendor",
        cycleKey: input.chargeDate.slice(0, 7),
        cardInstrumentId: card.id,
        merchantName: input.merchantName,
        glAccount: input.glAccount,
        taxLabel: input.currency === "NGN" ? "7.5% Nigeria VAT" : "Exempt (0%)",
        description: input.description,
        chargeDate: input.chargeDate,
        amount: input.amount,
        currency: input.currency,
        source: "card_feed",
        receiptStatus: "missing_receipt",
        attachedDocumentIds: [],
        statementReference: `ONE-${Date.now().toString(36).toUpperCase()}`,
        cardholderUserName: input.ownerName,
        isNewlyAdded: true,
      };

      set((s) => ({
        instruments: createdCard
          ? [card as DemoCardInstrument, ...s.instruments]
          : s.instruments.map((c) =>
              c.id === (card as DemoCardInstrument).id
                ? { ...c, monthlySpent: c.monthlySpent + input.amount }
                : c,
            ),
        transactions: [tx, ...s.transactions],
      }));
      return { tx, card };
    },

    createSubscription: (input) => {
      const entityId = get().legalEntityId;
      let resolvedCardId = input.cardInstrumentId;

      if (input.cardMode === "new_dedicated_virtual") {
        const last4 = String(Math.floor(1000 + Math.random() * 9000));
        const newCard: DemoCardInstrument = {
          id: `card_dv_${Date.now().toString(36)}`,
          legalEntityId: entityId,
          alias: `Villeto Virtual · ${input.merchantName.split(" ")[0]}`,
          issuer: "Villeto Issuing",
          network: "Visa Commercial",
          last4,
          expiry: "12/29",
          currency: input.currency,
          kind: "native_virtual",
          fundingMode: "pooled_limit",
          availableCardBalance: null,
          lockedVendorName: input.merchantName,
          cardholderName: `Entity Owned · ${input.department}`,
          ownerUserName: input.ownerName || `${input.department} Dept Queue`,
          department: input.department,
          monthlyLimit: input.expectedAmount
            ? Math.round(input.expectedAmount * 1.25)
            : 500,
          monthlySpent: 0,
          accountingAccount:
            input.currency === "NGN"
              ? "1042 · Villeto NGN Card Wallet"
              : "1040 · Villeto USD Card Wallet",
          lastSyncedAt: "Real-time webhook",
          status: "active",
        };
        resolvedCardId = newCard.id;
        set((s) => ({ instruments: [newCard, ...s.instruments] }));
      }

      const newSub: DemoCardSubscription = {
        id: `sub_${Date.now().toString(36)}`,
        legalEntityId: entityId,
        vendorId: input.vendorId,
        merchantName: input.merchantName,
        description: input.description,
        ownerName: input.ownerName,
        department: input.department,
        billingEmail: input.billingEmail || "ap@villeto.com",
        seatOrUnitInfo: input.seatOrUnitInfo || "Standard Plan",
        glAccount: input.glAccount || "6300 · Cloud Hosting & SaaS",
        taxCode: "Exempt (0%)",
        cadence: input.cadence,
        pricingModel: input.pricingModel,
        currency: input.currency,
        expectedAmount: input.expectedAmount,
        lastChargeAmount: null,
        lastChargeDate: null,
        ytdSpend: 0,
        chargeCount: 0,
        matchedReceiptsCount: 0,
        variancePercent: input.variancePercent,
        firstExpectedChargeDate: input.firstExpectedChargeDate,
        nextExpectedChargeDate: input.firstExpectedChargeDate,
        renewalNoticeDays: input.renewalNoticeDays,
        contractEndDate: input.cadence === "yearly" ? input.firstExpectedChargeDate : null,
        autoRenew: true,
        status: input.agreementId ? "active" : "draft",
        statusReason: input.commitmentSummary
          ? `${input.commitmentSummary} · First charge ${input.firstExpectedChargeDate}`
          : `Scheduled first charge on ${input.firstExpectedChargeDate}`,
        cardInstrumentId: resolvedCardId,
        agreementId: input.agreementId ?? null,
        agreementCode: input.agreementCode ?? null,
        commitmentSummary: input.commitmentSummary ?? null,
      };
      set((state) => ({ subscriptions: [newSub, ...state.subscriptions] }));
      return newSub;
    },

    syncSubscriptionFromAgreement: (input) =>
      set((state) => ({
        subscriptions: state.subscriptions.map((s) =>
          s.id === input.subscriptionId
            ? {
                ...s,
                seatOrUnitInfo: input.seatOrUnitInfo,
                expectedAmount: input.expectedAmount,
                autoRenew: input.autoRenew ?? s.autoRenew,
                status: input.status ?? s.status,
                statusReason: input.statusReason ?? s.statusReason,
              }
            : s,
        ),
      })),

    linkSubscriptionToAgreement: (input) =>
      set((state) => ({
        subscriptions: state.subscriptions.map((s) =>
          s.id === input.subscriptionId
            ? {
                ...s,
                agreementId: input.agreementId,
                agreementCode: input.agreementCode,
                commitmentSummary: input.commitmentSummary,
              }
            : s,
        ),
      })),

    reassignSubscriptionOwner: (subId, nextOwner, backupManager) =>
      set((state) => ({
        subscriptions: state.subscriptions.map((s) =>
          s.id === subId
            ? {
                ...s,
                ownerName: nextOwner,
                backupManagerName:
                  backupManager !== undefined ? backupManager : s.backupManagerName,
              }
            : s,
        ),
      })),

    completeSubscriptionTask: (taskId) =>
      set((state) => ({
        subscriptionTasks: state.subscriptionTasks.map((t) =>
          t.id === taskId ? { ...t, status: "completed" } : t,
        ),
      })),

    updateSubscriptionStatus: (id, status) =>
      set((state) => ({
        subscriptions: state.subscriptions.map((s) =>
          s.id === id ? { ...s, status } : s,
        ),
      })),

    issueNativeCard: (input) => {
      const state = get();
      const role = DEMO_ROLES.find((r) => r.id === state.activeRoleId) || DEMO_ROLES[0];
      const last4 = String(Math.floor(1000 + Math.random() * 9000));
      const newCard: DemoCardInstrument = {
        id: `card_nat_${Date.now().toString(36)}`,
        legalEntityId: state.legalEntityId,
        alias: input.alias,
        issuer: "Villeto Issuing",
        network: "Visa Commercial",
        last4,
        expiry: "12/29",
        currency: input.currency,
        kind: input.kind,
        fundingMode: input.fundingMode,
        availableCardBalance:
          input.fundingMode === "allocated_balance" ? input.initialLoad : null,
        lockedVendorName: input.lockedVendorName || null,
        cardholderName:
          input.kind === "employee_card"
            ? input.ownerUserName
            : `Entity Owned · ${input.department}`,
        ownerUserName: input.ownerUserName,
        department: input.department,
        monthlyLimit: input.monthlyLimit,
        monthlySpent: 0,
        accountingAccount:
          input.currency === "NGN"
            ? "1042 · Villeto NGN Card Wallet"
            : "1040 · Villeto USD Card Wallet",
        lastSyncedAt: "Real-time webhook",
        status: "active",
      };

      const maybeEvent: DemoCardFundingEvent | null =
        input.fundingMode === "allocated_balance" && input.initialLoad > 0
          ? {
              id: `fnd_${Date.now().toString(36)}`,
              legalEntityId: state.legalEntityId,
              timestamp: "Just now",
              actorName: role.userName,
              actorRole: role.label,
              eventType: "card_allocation",
              targetLabel: `${newCard.alias} (•••• ${last4})`,
              ownershipType:
                input.kind === "employee_card"
                  ? "Employee T&E Card"
                  : "Company Subscription Card",
              currency: input.currency,
              amount: input.initialLoad,
              note: `Initial balance allocated at card issuance`,
            }
          : null;

      set((s) => ({
        instruments: [newCard, ...s.instruments],
        walletBalanceUsd:
          input.fundingMode === "allocated_balance" && input.currency === "USD"
            ? Math.max(0, s.walletBalanceUsd - input.initialLoad)
            : s.walletBalanceUsd,
        walletBalanceNgn:
          input.fundingMode === "allocated_balance" && input.currency === "NGN"
            ? Math.max(0, s.walletBalanceNgn - input.initialLoad)
            : s.walletBalanceNgn,
        fundingEvents: maybeEvent
          ? [maybeEvent, ...s.fundingEvents]
          : s.fundingEvents,
      }));
      return newCard;
    },

    connectExternalCard: (input) => {
      const entityId = get().legalEntityId;
      const newCard: DemoCardInstrument = {
        id: `card_ext_${Date.now().toString(36)}`,
        legalEntityId: entityId,
        alias: input.alias,
        issuer: input.issuer,
        network: input.network,
        last4: input.last4.slice(-4),
        expiry: input.expiry || "12/28",
        currency: input.currency,
        kind: input.kind,
        fundingMode: "external_issuer",
        availableCardBalance: null,
        cardholderName: input.custodianName,
        ownerUserName: input.custodianName,
        department: input.department,
        monthlyLimit: input.monthlyLimit,
        monthlySpent: 0,
        accountingAccount: input.glAccount,
        ingestionMethod: input.ingestionMethod,
        statementCutoffDay: input.statementCutoffDay,
        paymentDueDay: input.paymentDueDay,
        lastSyncedAt:
          input.ingestionMethod === "commercial_network_feed"
            ? "Network feed connected · Awaiting settlement batch"
            : "Registered · Ready for CSV statement import",
        status: "active",
      };
      set((state) => ({ instruments: [newCard, ...state.instruments] }));
      return newCard;
    },

    toggleCardStatus: (cardId) =>
      set((state) => ({
        instruments: state.instruments.map((c) =>
          c.id === cardId
            ? { ...c, status: c.status === "active" ? "frozen" : "active" }
            : c,
        ),
      })),

    fundSpecificCard: ({ cardId, amount, note }) => {
      const state = get();
      const role = DEMO_ROLES.find((r) => r.id === state.activeRoleId) || DEMO_ROLES[0];
      const card = state.instruments.find((c) => c.id === cardId);
      if (!card) return { ok: false, message: "Card not found" };
      if (card.fundingMode === "external_issuer") {
        return {
          ok: false,
          message: "External bank cards are funded directly at the issuing bank, not from Villeto wallets.",
        };
      }
      if (card.currency === "USD" && amount > state.walletBalanceUsd) {
        return { ok: false, message: "Insufficient USD Central Issuing Pool balance." };
      }
      if (card.currency === "NGN" && amount > state.walletBalanceNgn) {
        return { ok: false, message: "Insufficient NGN Central Issuing Pool balance." };
      }

      const event: DemoCardFundingEvent = {
        id: `fnd_${Date.now().toString(36)}`,
        legalEntityId: state.legalEntityId,
        timestamp: "Just now",
        actorName: role.userName,
        actorRole: role.label,
        eventType:
          card.fundingMode === "allocated_balance" ? "card_allocation" : "limit_update",
        targetLabel: `${card.alias} (•••• ${card.last4})`,
        ownershipType:
          card.kind === "employee_card"
            ? "Employee T&E Card"
            : "Company Subscription Card",
        currency: card.currency,
        amount,
        note: note || `Allocated to ${card.cardholderName}`,
      };

      set((s) => ({
        walletBalanceUsd:
          card.fundingMode === "allocated_balance" && card.currency === "USD"
            ? s.walletBalanceUsd - amount
            : s.walletBalanceUsd,
        walletBalanceNgn:
          card.fundingMode === "allocated_balance" && card.currency === "NGN"
            ? s.walletBalanceNgn - amount
            : s.walletBalanceNgn,
        instruments: s.instruments.map((c) =>
          c.id === cardId
            ? {
                ...c,
                availableCardBalance:
                  c.fundingMode === "allocated_balance"
                    ? (c.availableCardBalance || 0) + amount
                    : null,
                monthlyLimit:
                  c.fundingMode === "pooled_limit"
                    ? (c.monthlyLimit || 0) + amount
                    : c.monthlyLimit,
              }
            : c,
        ),
        // Auto-recover declined subscription if this card was topped up above threshold!
        subscriptions: s.subscriptions.map((sub) =>
          sub.cardInstrumentId === cardId && sub.status === "payment_declined"
            ? {
                ...sub,
                status: "active",
                statusReason: "Card funded · Ready for merchant retry",
              }
            : sub,
        ),
        fundingEvents: [event, ...s.fundingEvents],
      }));

      return {
        ok: true,
        message:
          card.fundingMode === "allocated_balance"
            ? `Funded ${card.alias} (•••• ${card.last4}) with ${card.currency} ${amount.toLocaleString()}`
            : `Increased ${card.alias} monthly spend limit by ${card.currency} ${amount.toLocaleString()}`,
      };
    },

    submitCardRequest: (input) => {
      const entityId = get().legalEntityId;
      const req: DemoCardRequest = {
        id: `req_${Date.now().toString(36)}`,
        legalEntityId: entityId,
        ...input,
        requestedAt: "Just now",
        status: "pending",
      };
      set((s) => ({ requests: [req, ...s.requests] }));
    },

    approveCardRequest: (requestId) => {
      const state = get();
      const req = state.requests.find((r) => r.id === requestId);
      if (!req) return { message: "Request not found" };

      if (req.requestType === "card_top_up" && req.targetCardId) {
        get().fundSpecificCard({
          cardId: req.targetCardId,
          amount: req.requestedLimit,
          note: `Approved top-up request from ${req.requesterName}: ${req.justification}`,
        });
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === requestId ? { ...r, status: "approved" } : r,
          ),
        }));
        return {
          message: `Approved top-up and funded card with ${req.currency} ${req.requestedLimit.toLocaleString()}.`,
        };
      }

      // Existing-card assignment: no new card is issued, just attach to the chosen card.
      if (
        (req.requestType === "subscription_virtual_card" ||
          req.requestType === "one_off_vendor_spend") &&
        req.cardAssignmentMode === "existing_card" &&
        req.targetCardId
      ) {
        const existing = state.instruments.find((c) => c.id === req.targetCardId);
        const isRecurring = req.requestType === "subscription_virtual_card";
        const attachedSub: DemoCardSubscription | null = isRecurring
          ? {
              id: `sub_ex_${Date.now().toString(36)}`,
              legalEntityId: req.legalEntityId,
              vendorId: null,
              merchantName: req.vendorOrPurpose,
              description: req.justification,
              ownerName: req.requesterName,
              department: req.department,
              billingEmail: "ap@villeto.com",
              seatOrUnitInfo: "Attached to existing card",
              glAccount: "6300 · Cloud Hosting & SaaS",
              taxCode: "Exempt (0%)",
              cadence: req.cadence === "one_off" ? "monthly" : req.cadence,
              pricingModel: "fixed",
              currency: req.currency,
              expectedAmount: req.requestedLimit,
              lastChargeAmount: null,
              lastChargeDate: null,
              ytdSpend: 0,
              chargeCount: 0,
              matchedReceiptsCount: 0,
              variancePercent: 10,
              firstExpectedChargeDate: "2027-01-01",
              nextExpectedChargeDate: "2027-01-01",
              renewalNoticeDays: 30,
              contractEndDate: null,
              autoRenew: true,
              status: "draft",
              statusReason: `Approved on existing card ${existing?.alias ?? ""}`,
              cardInstrumentId: req.targetCardId,
            }
          : null;
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === requestId ? { ...r, status: "approved" } : r,
          ),
          subscriptions: attachedSub ? [attachedSub, ...s.subscriptions] : s.subscriptions,
        }));
        return {
          message: isRecurring
            ? `Approved ${req.vendorOrPurpose} on existing card ${existing?.alias ?? ""} — no new card issued.`
            : `Approved one-off spend of ${req.currency} ${req.requestedLimit.toLocaleString()} on existing card ${existing?.alias ?? ""}.`,
        };
      }

      const last4 = String(Math.floor(1000 + Math.random() * 9000));
      const isSub = req.requestType === "subscription_virtual_card";
      const isOneOff = req.requestType === "one_off_vendor_spend";

      const issuedCard: DemoCardInstrument = {
        id: `card_iss_${Date.now().toString(36)}`,
        legalEntityId: req.legalEntityId,
        alias: isOneOff
          ? `Single-Use · ${req.vendorOrPurpose.split(" ")[0]}`
          : isSub
          ? `Villeto Virtual · ${req.vendorOrPurpose.split(" ")[0]}`
          : `${req.requesterName} · T&E Card`,
        issuer: "Villeto Issuing",
        network: "Visa Commercial",
        last4,
        expiry: "12/29",
        currency: req.currency,
        kind: isOneOff ? "single_use_virtual" : isSub ? "native_virtual" : "employee_card",
        fundingMode: "allocated_balance",
        availableCardBalance: req.requestedLimit,
        lockedVendorName: isSub || isOneOff ? req.vendorOrPurpose : null,
        cardholderName:
          isSub || isOneOff ? `Entity Owned · ${req.department}` : req.requesterName,
        ownerUserName: req.requesterName,
        department: req.department,
        monthlyLimit: req.requestedLimit,
        monthlySpent: 0,
        accountingAccount:
          req.currency === "NGN"
            ? "1042 · Villeto NGN Card Wallet"
            : "1040 · Villeto USD Card Wallet",
        lastSyncedAt: "Real-time webhook",
        status: "active",
      };

      const maybeSub: DemoCardSubscription | null = isSub
        ? {
            id: `sub_iss_${Date.now().toString(36)}`,
            legalEntityId: req.legalEntityId,
            vendorId: null,
            merchantName: req.vendorOrPurpose,
            description: req.justification,
            ownerName: req.requesterName,
            department: req.department,
            billingEmail: "ap@villeto.com",
            seatOrUnitInfo: "Approved Subscription Card",
            glAccount: "6300 · Cloud Hosting & SaaS",
            taxCode: "Exempt (0%)",
            cadence: req.cadence === "one_off" ? "monthly" : req.cadence,
            pricingModel: "fixed",
            currency: req.currency,
            expectedAmount: req.requestedLimit,
            lastChargeAmount: null,
            lastChargeDate: null,
            ytdSpend: 0,
            chargeCount: 0,
            matchedReceiptsCount: 0,
            variancePercent: 10,
            firstExpectedChargeDate: "2027-01-01",
            nextExpectedChargeDate: "2027-01-01",
            renewalNoticeDays: 30,
            contractEndDate: null,
            autoRenew: true,
            status: "draft",
            statusReason: "Card provisioned · Awaiting first merchant charge",
            cardInstrumentId: issuedCard.id,
          }
        : null;

      set((s) => ({
        requests: s.requests.map((r) =>
          r.id === requestId ? { ...r, status: "approved" } : r,
        ),
        instruments: [issuedCard, ...s.instruments],
        subscriptions: maybeSub ? [maybeSub, ...s.subscriptions] : s.subscriptions,
      }));

      return {
        message: isOneOff
          ? `Issued single-use Virtual Card •••• ${last4} for ${req.vendorOrPurpose} (auto-closes after first charge).`
          : isSub
          ? `Issued merchant-locked Virtual Card •••• ${last4} and created ${req.vendorOrPurpose} subscription.`
          : `Issued & funded Employee T&E Card •••• ${last4} for ${req.requesterName}.`,
      };
    },

    rejectCardRequest: (requestId) =>
      set((s) => ({
        requests: s.requests.map((r) =>
          r.id === requestId ? { ...r, status: "rejected" } : r,
        ),
      })),

    depositToCentralPool: (currency, amount, sourceBank) => {
      const state = get();
      const role = DEMO_ROLES.find((r) => r.id === state.activeRoleId) || DEMO_ROLES[0];
      const evt: DemoCardFundingEvent = {
        id: `fnd_pool_${Date.now().toString(36)}`,
        legalEntityId: state.legalEntityId,
        timestamp: "Just now",
        actorName: role.userName,
        actorRole: role.label,
        eventType: "pool_deposit",
        targetLabel: `Villeto ${currency} Central Issuing Pool`,
        ownershipType: "Company Treasury Pool",
        currency,
        amount,
        note: `Bank transfer from ${sourceBank}`,
      };
      set((s) => ({
        walletBalanceUsd: currency === "USD" ? s.walletBalanceUsd + amount : s.walletBalanceUsd,
        walletBalanceNgn: currency === "NGN" ? s.walletBalanceNgn + amount : s.walletBalanceNgn,
        fundingEvents: [evt, ...s.fundingEvents],
      }));
    },

    settleCreditStatement: (statementId) =>
      set((s) => ({
        statements: s.statements.map((st) =>
          st.id === statementId
            ? { ...st, status: "settled", settledAt: "Settled Dec 9, 2026" }
            : st,
        ),
      })),

    migrateShadowItToSubscription: (txId) => {
      const state = get();
      const tx = state.transactions.find((t) => t.id === txId);
      if (!tx) return { subId: "", message: "Transaction not found" };

      const last4 = String(Math.floor(1000 + Math.random() * 9000));
      const newCard: DemoCardInstrument = {
        id: `card_mig_${Date.now().toString(36)}`,
        legalEntityId: tx.legalEntityId,
        alias: `Villeto Virtual · ${tx.merchantName.split(" ")[0]}`,
        issuer: "Villeto Issuing",
        network: "Visa Commercial",
        last4,
        expiry: "12/29",
        currency: tx.currency,
        kind: "native_virtual",
        fundingMode: "allocated_balance",
        availableCardBalance: tx.amount,
        lockedVendorName: tx.merchantName,
        cardholderName: "Entity Owned · Engineering",
        ownerUserName: "Chidi Okafor",
        department: "Engineering",
        monthlyLimit: tx.amount,
        monthlySpent: tx.amount,
        accountingAccount:
          tx.currency === "NGN"
            ? "1042 · Villeto NGN Card Wallet"
            : "1040 · Villeto USD Card Wallet",
        lastSyncedAt: "Real-time webhook",
        status: "active",
      };

      const newSub: DemoCardSubscription = {
        id: `sub_mig_${Date.now().toString(36)}`,
        legalEntityId: tx.legalEntityId,
        vendorId: null,
        merchantName: tx.merchantName,
        description: "Migrated from Employee T&E Card to Dedicated Vendor Virtual Card",
        ownerName: "Chidi Okafor",
        department: "Engineering",
        billingEmail: "design-ops@villeto.com",
        seatOrUnitInfo: "Team Subscription",
        glAccount: "6300 · Cloud Hosting & SaaS",
        taxCode: "Exempt (0%)",
        cadence: "monthly",
        pricingModel: "fixed",
        currency: tx.currency,
        expectedAmount: tx.amount,
        lastChargeAmount: tx.amount,
        lastChargeDate: tx.chargeDate,
        ytdSpend: tx.amount,
        chargeCount: 1,
        matchedReceiptsCount: 0,
        variancePercent: 5,
        firstExpectedChargeDate: tx.chargeDate,
        nextExpectedChargeDate: "2027-01-08",
        renewalNoticeDays: 14,
        contractEndDate: null,
        autoRenew: true,
        status: "active",
        cardInstrumentId: newCard.id,
      };

      set((s) => ({
        instruments: [newCard, ...s.instruments],
        subscriptions: [newSub, ...s.subscriptions],
        transactions: s.transactions.map((t) =>
          t.id === txId
            ? {
                ...t,
                spendType: "subscription",
                shadowItRecurringFlag: false,
                subscriptionId: newSub.id,
                cardInstrumentId: newCard.id,
                description: `Migrated to Dedicated Vendor Card •••• ${last4}`,
              }
            : t,
        ),
      }));

      return {
        subId: newSub.id,
        message: `Issued dedicated Virtual Card •••• ${last4} for ${tx.merchantName} and moved recurring commitment out of Employee T&E Card.`,
      };
    },

    importStatementBatch: (cardId, rows) => {
      const state = get();
      const card =
        state.instruments.find((c) => c.id === cardId) || state.instruments[0];
      const existingRefs = new Set(
        state.transactions.map((t) => t.statementReference.toLowerCase()),
      );

      const validRows = rows.filter(
        (r) => !existingRefs.has(r.statementReference.toLowerCase()),
      );
      const skippedDuplicates = rows.length - validRows.length;

      if (validRows.length === 0) {
        return { added: 0, skippedDuplicates };
      }

      const createdTxs: DemoCardTransaction[] = validRows.map((r, idx) => ({
        id: `ctx_imp_${Date.now().toString(36)}_${idx}`,
        legalEntityId: card.legalEntityId,
        subscriptionId: r.matchedSubscriptionId,
        spendType: card.kind === "employee_card" ? "employee_card" : "subscription",
        cycleKey: r.chargeDate.slice(0, 7) || "2026-12",
        cardInstrumentId: card.id,
        merchantName: r.merchantName,
        glAccount: r.glAccount,
        taxLabel: card.currency === "NGN" ? "7.5% Nigeria VAT" : "7.5% Reverse-Charge VAT",
        description: r.description,
        chargeDate: r.chargeDate,
        amount: r.amount,
        currency: r.currency,
        source: "statement_import",
        receiptStatus: "missing_receipt",
        attachedDocumentIds: [],
        statementReference: r.statementReference,
        cardholderUserName: card.ownerUserName,
        isNewlyAdded: true,
      }));

      const addedSum = createdTxs.reduce((acc, t) => acc + t.amount, 0);

      set((s) => {
        const hasExistingStmt = s.statements.some(
          (st) => st.cardInstrumentId === card.id,
        );
        const updatedStatements: DemoCardStatement[] = hasExistingStmt
          ? s.statements.map((st) =>
              st.cardInstrumentId === card.id
                ? {
                    ...st,
                    totalCharged: st.totalCharged + addedSum,
                    transactionCount: st.transactionCount + createdTxs.length,
                    status:
                      st.settlementType === "credit_liability_payable"
                        ? "open_payable"
                        : "reconciling",
                  }
                : st,
            )
          : [
              {
                id: `stmt_${Date.now().toString(36)}`,
                legalEntityId: card.legalEntityId,
                cardInstrumentId: card.id,
                periodLabel: "December 2026 Imported Statement",
                cutoffDayLabel: `Closes ${card.statementCutoffDay || 28}th`,
                closingDate: "2026-12-28",
                dueDate: "2027-01-14",
                currency: card.currency,
                totalCharged: addedSum,
                transactionCount: createdTxs.length,
                reconciledCount: 0,
                settlementBankLabel: card.accountingAccount,
                settlementType:
                  card.kind === "external_credit"
                    ? "credit_liability_payable"
                    : "direct_bank_debit",
                status:
                  card.kind === "external_credit" ? "open_payable" : "reconciling",
              },
              ...s.statements,
            ];

        return {
          transactions: [...createdTxs, ...s.transactions],
          statements: updatedStatements,
          instruments: s.instruments.map((c) =>
            c.id === card.id
              ? {
                  ...c,
                  monthlySpent: c.monthlySpent + addedSum,
                  lastSyncedAt: `Imported ${createdTxs.length} line(s) just now`,
                }
              : c,
          ),
          csvImportCount: s.csvImportCount + 1,
        };
      });

      return { added: createdTxs.length, skippedDuplicates };
    },

    uploadAndCreateDocument: (input) => {
      const state = get();
      const txToLink = input.linkDirectlyToTxId
        ? state.transactions.find((t) => t.id === input.linkDirectlyToTxId)
        : null;

      const newDoc: DemoIntakeDocument = {
        id: `doc_upl_${Date.now().toString(36)}`,
        legalEntityId: state.legalEntityId,
        docKind: input.docKind,
        senderEmail: input.senderEmail,
        subject: `${input.vendorName} ${input.docKind.toUpperCase()} ${input.invoiceNumber}`,
        filename: input.filename,
        receivedAt: "Uploaded just now",
        vendorId: null,
        vendorName: input.vendorName,
        invoiceNumber: input.invoiceNumber,
        billingCycle: input.billingCycle,
        amount: input.amount,
        currency: input.currency,
        summaryNote: input.summaryNote,
        matchHint: txToLink
          ? `Attached directly to ${txToLink.merchantName} (${txToLink.statementReference})`
          : "Extracted via OCR · Ready for review in Inbox",
        status: txToLink ? "linked_to_card" : "needs_review",
        linkedSubscriptionId: txToLink?.subscriptionId || null,
        linkedTransactionIds: txToLink ? [txToLink.id] : [],
      };

      set((s) => ({
        intakeDocs: [newDoc, ...s.intakeDocs],
        transactions: txToLink
          ? s.transactions.map((t) =>
              t.id === txToLink.id
                ? {
                    ...t,
                    attachedDocumentIds: Array.from(
                      new Set([...t.attachedDocumentIds, newDoc.id]),
                    ),
                    receiptStatus:
                      t.receiptStatus === "variance_review" && !t.varianceApproved
                        ? "variance_review"
                        : "matched",
                  }
                : t,
            )
          : s.transactions,
      }));

      return newDoc;
    },

    importStatementLine: (cardId) => {
      const state = get();
      const batch = state.csvImportCount + 1;
      const entityId = state.legalEntityId;
      const targetCard =
        (cardId && state.instruments.find((c) => c.id === cardId)) ||
        state.instruments.find(
          (c) =>
            c.legalEntityId === entityId &&
            (c.kind === "external_credit" || c.kind === "external_debit"),
        ) ||
        state.instruments[0];
      const newTx: DemoCardTransaction = {
        id: `ctx_csv_${Date.now().toString(36)}`,
        legalEntityId: entityId,
        subscriptionId: entityId === "le_ng" ? "sub_aws_prod" : "sub_gws_gh",
        spendType: "subscription",
        cycleKey: "2026-12",
        cardInstrumentId: targetCard.id,
        merchantName: entityId === "le_ng" ? "AWS EMEA SARL" : "GOOGLE WORKSPACE",
        glAccount: "6300 · Cloud Hosting & SaaS",
        taxLabel: "7.5% Reverse-Charge VAT",
        description:
          entityId === "le_ng"
            ? "CloudFront & Data Transfer Usage"
            : "Monthly Workspace Seats",
        chargeDate: "2026-12-09",
        amount: entityId === "le_ng" ? 195 : 310,
        currency: targetCard.currency,
        source: "statement_import",
        receiptStatus: "missing_receipt",
        attachedDocumentIds: [],
        statementReference: `STMT-${batch}-${Math.floor(1000 + Math.random() * 9000)}`,
      };
      set((s) => ({
        transactions: [newTx, ...s.transactions],
        csvImportCount: batch,
      }));
      return { added: 1 };
    },

    linkDocumentToCard: (docId, extraTxIds) => {
      const doc = get().intakeDocs.find((d) => d.id === docId);
      if (!doc) return { ok: false, message: "Document not found" };
      const targetTxIds = Array.from(
        new Set([...doc.linkedTransactionIds, ...(extraTxIds || [])]),
      );

      set((s) => ({
        intakeDocs: s.intakeDocs.map((d) =>
          d.id === docId
            ? { ...d, status: "linked_to_card", linkedTransactionIds: targetTxIds }
            : d,
        ),
        transactions: s.transactions.map((tx) => {
          if (targetTxIds.includes(tx.id)) {
            return {
              ...tx,
              attachedDocumentIds: Array.from(
                new Set([...tx.attachedDocumentIds, doc.id]),
              ),
              receiptStatus:
                tx.receiptStatus === "variance_review" && !tx.varianceApproved
                  ? "variance_review"
                  : "matched",
            };
          }
          return tx;
        }),
      }));
      return {
        ok: true,
        message: `Linked ${doc.invoiceNumber} to ${targetTxIds.length || 1} card transaction(s).`,
      };
    },

    moveDocumentToBillPay: (docId) => {
      const doc = get().intakeDocs.find((d) => d.id === docId);
      if (!doc) return { ok: false, message: "Document not found" };
      set((s) => ({
        intakeDocs: s.intakeDocs.map((d) =>
          d.id === docId ? { ...d, status: "sent_to_bill_pay" } : d,
        ),
      }));
      return {
        ok: true,
        message: `Moved ${doc.invoiceNumber} to Bill Pay as an unpaid AP draft.`,
      };
    },

    recordDuplicateCopy: (docId) => {
      const original = get().intakeDocs.find((d) => d.id === docId);
      if (!original) return { ok: false, message: "Source document not found" };

      const dupDoc: DemoIntakeDocument = {
        ...original,
        id: `doc_dup_${Date.now().toString(36)}`,
        senderEmail: "finance.ops@villeto.com",
        subject: `Fwd: ${original.subject}`,
        receivedAt: "Dec 9, 2026 · 18:15",
        status: "duplicate",
        summaryNote: `Duplicate of ${original.invoiceNumber}`,
        matchHint: `Already received for ${original.vendorName} (${original.billingCycle}) — blocked without rejecting other cycle charges.`,
      };
      set((s) => ({ intakeDocs: [dupDoc, ...s.intakeDocs] }));
      return {
        ok: true,
        message: `Duplicate invoice ${original.invoiceNumber} flagged and blocked.`,
      };
    },

    approveTransactionVariance: (txId) =>
      set((s) => ({
        transactions: s.transactions.map((tx) =>
          tx.id === txId
            ? {
                ...tx,
                varianceApproved: true,
                receiptStatus:
                  tx.attachedDocumentIds.length > 0 ? "matched" : "missing_receipt",
              }
            : tx,
        ),
      })),
  }),
);
