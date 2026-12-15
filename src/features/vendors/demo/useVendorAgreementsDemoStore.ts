"use client";

import { create } from "zustand";
import { addDays, addMonths, endOfMonth, format, isValid, parse, subDays } from "date-fns";
import { useCardSubscriptionsDemoStore } from "@/features/cards/demo/useCardSubscriptionsDemoStore";
import { useBillPayDemoStore } from "@/features/bill-pay/demo/useBillPayDemoStore";
import type {
  AgreementAmendment,
  AgreementAutomationMode,
  AgreementBillingFrequency,
  AgreementBillingOccurrence,
  AgreementBillingTiming,
  AgreementPaymentArrangement,
  AgreementPaymentMethod,
  AgreementPaymentTerms,
  AgreementPricingModel,
  AgreementType,
  AmendmentType,
  CancellationStep,
  DemoVendorAgreement,
} from "./types";

function parseDateSafe(iso: string): Date {
  const parsed = parse(iso, "yyyy-MM-dd", new Date());
  return isValid(parsed) ? parsed : new Date(2027, 0, 1);
}

export function computeEndDate(startIso: string, commitmentMonths: number): string {
  const start = parseDateSafe(startIso);
  const end = subDays(addMonths(start, Math.max(1, commitmentMonths)), 1);
  return format(end, "yyyy-MM-dd");
}

export function computeNoticeDeadline(
  renewalIso: string | null,
  noticeDays: number,
): string | null {
  if (!renewalIso) return null;
  return format(subDays(parseDateSafe(renewalIso), Math.max(0, noticeDays)), "yyyy-MM-dd");
}

export function computeTotalCommitmentExposure(
  expectedPeriodAmount: number,
  billingFrequency: AgreementBillingFrequency,
  commitmentMonths: number,
): number {
  const stepMonths =
    billingFrequency === "yearly" ? 12 : billingFrequency === "quarterly" ? 3 : 1;
  const periodsInTerm = Math.max(1, Math.round(commitmentMonths / stepMonths));
  return Number((expectedPeriodAmount * periodsInTerm).toFixed(2));
}

function paymentTermsDays(terms: AgreementPaymentTerms): number {
  if (terms === "net_7") return 7;
  if (terms === "net_15") return 15;
  if (terms === "net_30") return 30;
  return 0;
}

function generateInitialOccurrences(params: {
  agreementId: string;
  firstBillingDate: string;
  billingFrequency: AgreementBillingFrequency;
  paymentTerms: AgreementPaymentTerms;
  paymentMethod: AgreementPaymentMethod;
  automationMode: AgreementAutomationMode;
  expectedAmount: number;
  currency: "USD" | "NGN" | "GHS";
  count?: number;
}): AgreementBillingOccurrence[] {
  const stepMonths =
    params.billingFrequency === "yearly"
      ? 12
      : params.billingFrequency === "quarterly"
      ? 3
      : 1;
  const dueOffset = paymentTermsDays(params.paymentTerms);
  const start = parseDateSafe(params.firstBillingDate);
  const total = params.count ?? (params.billingFrequency === "yearly" ? 2 : 4);
  const result: AgreementBillingOccurrence[] = [];

  for (let i = 0; i < total; i++) {
    const periodStart = addMonths(start, i * stepMonths);
    const periodEnd =
      stepMonths === 1
        ? endOfMonth(periodStart)
        : subDays(addMonths(periodStart, stepMonths), 1);
    const invDate = format(periodStart, "yyyy-MM-dd");
    const dueDate = format(addDays(periodStart, dueOffset), "yyyy-MM-dd");
    const periodLabel =
      params.billingFrequency === "yearly"
        ? format(periodStart, "yyyy")
        : params.billingFrequency === "quarterly"
        ? `Q${Math.floor(periodStart.getMonth() / 3) + 1} ${format(periodStart, "yyyy")}`
        : format(periodStart, "MMMM yyyy");

    result.push({
      id: `occ_${params.agreementId}_${i + 1}`,
      agreementId: params.agreementId,
      periodLabel,
      servicePeriod: `${format(periodStart, "MMM d")} – ${format(periodEnd, "MMM d, yyyy")}`,
      expectedInvoiceDate: invDate,
      dueDate,
      expectedAmount: params.expectedAmount,
      actualBilledAmount: null,
      invoiceNumber: null,
      billedQuantity: null,
      billedUnitPrice: null,
      taxAmount: null,
      currency: params.currency,
      status:
        i === 0
          ? params.automationMode === "draft_bill_generation" &&
            params.paymentMethod === "bank_transfer"
            ? "draft_bill_created"
            : "awaiting_invoice"
          : "scheduled",
      settlementTarget:
        params.paymentMethod === "company_card" ? "card_reconciliation" : "bill_pay_ap",
    });
  }
  return result;
}

const RAW_INITIAL_AGREEMENTS: Array<Omit<DemoVendorAgreement, "paymentArrangements">> = [
  {
    id: "agr_m365",
    agreementCode: "AGR-2026-001",
    legalEntityId: "le_ng",
    invoicingVendorId: "vnd_microsoft",
    invoicingVendorName: "Microsoft Ireland Operations",
    serviceProviderName: "Microsoft 365",
    agreementName: "Microsoft 365 Business Standard",
    externalReference: "MS-NCE-884210",
    agreementType: "software_subscription",
    department: "Engineering",
    ownerName: "Tunde Bakare",
    costSharingNote: "Contracting entity: Villeto Nigeria Ltd · Shared across Engineering, Product & Finance",
    poReference: "PO-2026-00108",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    commitmentTermMonths: 12,
    currency: "USD",
    items: [
      {
        id: "itm_m365_1",
        productName: "Microsoft 365 Business Standard",
        productSku: "CFQ7TTC0LDPB",
        pricingModel: "per_unit",
        quantity: 30,
        unitLabel: "licences",
        unitPrice: 12.5,
        expectedPeriodAmount: 375,
      },
    ],
    variableChargesEnabled: false,
    varianceTolerancePercent: 5,
    expectedPeriodAmount: 375,
    totalCommittedExposure: 4500,
    billingFrequency: "monthly",
    firstBillingDate: "2026-01-01",
    billingAnchorDay: 1,
    billingTiming: "in_advance",
    paymentTerms: "due_immediately",
    paymentMethod: "company_card",
    paymentResponsibility: "vendor_autopay",
    automationMode: "expected_invoice",
    paymentSourceLabel: "Citibank Corporate IT P-Card · •••• 1104",
    linkedCardInstrumentId: "card_citi_pcard",
    linkedCardSubscriptionId: "sub_m365_ent",
    linkedRecurringScheduleId: null,
    nextExpectedInvoiceDate: "2027-01-01",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxConfiguration: "7.5% Reverse-Charge VAT (verified per invoice)",
    autoRenew: true,
    renewalDurationMonths: 12,
    renewalDate: "2026-12-31",
    cancellationNoticeDays: 30,
    cancellationNoticeDeadline: "2026-12-01",
    earlyTerminationPenalty: "Remaining months of 12-month NCE commitment due if cancelled mid-term",
    reminderScheduleDays: [90, 60, 30],
    status: "active",
    cancellationStep: "none",
    occurrences: [
      {
        id: "occ_m365_oct",
        agreementId: "agr_m365",
        periodLabel: "October 2026",
        servicePeriod: "Oct 1 – Oct 31, 2026",
        expectedInvoiceDate: "2026-10-01",
        dueDate: "2026-10-01",
        expectedAmount: 375,
        actualBilledAmount: 375,
        invoiceNumber: "E0700U8120",
        billedQuantity: 30,
        billedUnitPrice: 12.5,
        taxAmount: 0,
        currency: "USD",
        status: "reconciled",
        settlementTarget: "card_reconciliation",
        settlementReference: "CITI-20261001-1104",
      },
      {
        id: "occ_m365_nov",
        agreementId: "agr_m365",
        periodLabel: "November 2026",
        servicePeriod: "Nov 1 – Nov 30, 2026",
        expectedInvoiceDate: "2026-11-01",
        dueDate: "2026-11-01",
        expectedAmount: 375,
        actualBilledAmount: 375,
        invoiceNumber: "E0700U9402",
        billedQuantity: 30,
        billedUnitPrice: 12.5,
        taxAmount: 0,
        currency: "USD",
        status: "reconciled",
        settlementTarget: "card_reconciliation",
        settlementReference: "CITI-20261101-1104",
      },
      {
        id: "occ_m365_dec",
        agreementId: "agr_m365",
        periodLabel: "December 2026",
        servicePeriod: "Dec 1 – Dec 31, 2026",
        expectedInvoiceDate: "2026-12-01",
        dueDate: "2026-12-01",
        expectedAmount: 375,
        actualBilledAmount: 437.5,
        invoiceNumber: "E0700V1088",
        billedQuantity: 35,
        billedUnitPrice: 12.5,
        taxAmount: 0,
        currency: "USD",
        status: "matching_exception",
        settlementTarget: "card_reconciliation",
        settlementReference: "CITI-20261201-1104 (Already charged on card)",
        matchCheck: {
          vendorMatched: true,
          agreementActive: true,
          notDuplicateInvoice: true,
          periodMatched: true,
          expectedQuantity: 30,
          billedQuantity: 35,
          quantityMatched: false,
          expectedUnitPrice: 12.5,
          billedUnitPrice: 12.5,
          unitPriceMatched: true,
          withinVarianceTolerance: false,
          currencyMatched: true,
          exceptionSummary:
            "Microsoft billed 35 licences ($437.50) vs 30 agreed licences ($375.00). Record an approved +5 seat amendment or dispute overcharge — do not auto-rewrite agreement.",
        },
      },
      {
        id: "occ_m365_jan",
        agreementId: "agr_m365",
        periodLabel: "January 2027",
        servicePeriod: "Jan 1 – Jan 31, 2027",
        expectedInvoiceDate: "2027-01-01",
        dueDate: "2027-01-01",
        expectedAmount: 375,
        actualBilledAmount: null,
        invoiceNumber: null,
        billedQuantity: null,
        billedUnitPrice: null,
        taxAmount: null,
        currency: "USD",
        status: "scheduled",
        settlementTarget: "card_reconciliation",
      },
    ],
    amendments: [
      {
        id: "amd_m365_01",
        amendmentCode: "AMD-01",
        amendmentType: "quantity_change",
        effectiveDate: "2026-04-01",
        recordedAt: "Mar 28, 2026",
        previousQuantity: 25,
        newQuantity: 30,
        previousUnitPrice: 12.5,
        newUnitPrice: 12.5,
        previousPeriodAmount: 312.5,
        newPeriodAmount: 375,
        financialImpactLabel: "+$62.50 / month (+$562.50 remaining term)",
        reason: "Q2 Engineering & Finance new hires (+5 seats)",
        supportingEvidence: "microsoft-order-amendment-q2.pdf",
        approvedBy: "Sodiq Stars (Controlling Officer)",
      },
    ],
    documents: [
      {
        id: "adoc_m365_1",
        title: "Signed Microsoft 365 Annual NCE Order Form",
        filename: "ms365-nce-order-form-2026.pdf",
        docType: "order_form",
        uploadedAt: "Dec 28, 2025",
        uploadedBy: "Tunde Bakare",
      },
      {
        id: "adoc_m365_2",
        title: "Q2 +5 Licence Amendment Confirmation",
        filename: "microsoft-order-amendment-q2.pdf",
        docType: "amendment_order",
        uploadedAt: "Mar 28, 2026",
        uploadedBy: "Sodiq Stars",
      },
    ],
    activities: [
      {
        id: "act_m365_1",
        timestamp: "Dec 2, 2026 · 09:15",
        actor: "Invoice Matcher",
        action: "Matching exception flagged",
        detail: "Invoice E0700V1088 billed 35 licences vs 30 contracted licences (+16.7%).",
      },
      {
        id: "act_m365_2",
        timestamp: "Mar 28, 2026 · 14:10",
        actor: "Sodiq Stars",
        action: "Approved Amendment AMD-01",
        detail: "Expanded licence quantity from 25 to 30 effective Apr 1, 2026.",
      },
      {
        id: "act_m365_3",
        timestamp: "Dec 29, 2025 · 11:00",
        actor: "Sodiq Stars",
        action: "Approved & Activated Agreement",
        detail: "Approved 12-month commitment ($4,500 exposure) linked to Citibank P-Card •••• 1104.",
      },
    ],
  },
  {
    id: "agr_mainone",
    agreementCode: "AGR-2026-002",
    legalEntityId: "le_ng",
    invoicingVendorId: "vnd_mainone",
    invoicingVendorName: "MainOne Cable (FiberOne)",
    serviceProviderName: "MainOne Cable (Equinix)",
    agreementName: "Lagos HQ & DR Dedicated Fiber Circuits",
    externalReference: "MO-ENT-2026-412",
    agreementType: "telecom_connectivity",
    department: "Engineering",
    ownerName: "Amina Bello",
    poReference: "PO-2026-00412",
    startDate: "2026-06-01",
    endDate: "2027-05-31",
    commitmentTermMonths: 12,
    currency: "NGN",
    items: [
      {
        id: "itm_mo_1",
        productName: "1Gbps Dedicated Enterprise Fiber Circuit",
        productSku: "MO-DIA-1G",
        pricingModel: "per_unit",
        quantity: 2,
        unitLabel: "circuits",
        unitPrice: 205000,
        expectedPeriodAmount: 410000,
      },
    ],
    variableChargesEnabled: false,
    varianceTolerancePercent: 2,
    expectedPeriodAmount: 410000,
    totalCommittedExposure: 4920000,
    billingFrequency: "monthly",
    firstBillingDate: "2026-06-01",
    billingAnchorDay: 1,
    billingTiming: "in_advance",
    paymentTerms: "net_15",
    paymentMethod: "bank_transfer",
    paymentResponsibility: "villeto_managed",
    automationMode: "draft_bill_generation",
    paymentSourceLabel: "Access Corporate Current Account (Bill Pay AP)",
    linkedCardInstrumentId: null,
    linkedCardSubscriptionId: null,
    linkedRecurringScheduleId: "rec_mainone",
    nextExpectedInvoiceDate: "2027-01-01",
    glAccount: "6210 · Bandwidth & Fiber",
    taxConfiguration: "7.5% Nigeria VAT + 5% WHT Services",
    autoRenew: true,
    renewalDurationMonths: 12,
    renewalDate: "2027-05-31",
    cancellationNoticeDays: 30,
    cancellationNoticeDeadline: "2027-05-01",
    earlyTerminationPenalty: "2 months notice fee if terminated before May 31, 2027",
    reminderScheduleDays: [90, 60, 30],
    status: "active",
    cancellationStep: "none",
    occurrences: [
      {
        id: "occ_mo_nov",
        agreementId: "agr_mainone",
        periodLabel: "November 2026",
        servicePeriod: "Nov 1 – Nov 30, 2026",
        expectedInvoiceDate: "2026-11-01",
        dueDate: "2026-11-16",
        expectedAmount: 410000,
        actualBilledAmount: 410000,
        invoiceNumber: "MO-87901",
        billedQuantity: 2,
        billedUnitPrice: 205000,
        taxAmount: 30750,
        currency: "NGN",
        status: "paid",
        settlementTarget: "bill_pay_ap",
        settlementReference: "Bill Pay · NIBSS Transfer #BP-9012",
      },
      {
        id: "occ_mo_dec",
        agreementId: "agr_mainone",
        periodLabel: "December 2026",
        servicePeriod: "Dec 1 – Dec 31, 2026",
        expectedInvoiceDate: "2026-12-01",
        dueDate: "2026-12-16",
        expectedAmount: 410000,
        actualBilledAmount: null,
        invoiceNumber: null,
        billedQuantity: null,
        billedUnitPrice: null,
        taxAmount: null,
        currency: "NGN",
        status: "draft_bill_created",
        settlementTarget: "bill_pay_ap",
        settlementReference: "Draft Bill ready in Bill Pay (awaiting supplier PDF verification)",
      },
      {
        id: "occ_mo_jan",
        agreementId: "agr_mainone",
        periodLabel: "January 2027",
        servicePeriod: "Jan 1 – Jan 31, 2027",
        expectedInvoiceDate: "2027-01-01",
        dueDate: "2027-01-16",
        expectedAmount: 410000,
        actualBilledAmount: null,
        invoiceNumber: null,
        billedQuantity: null,
        billedUnitPrice: null,
        taxAmount: null,
        currency: "NGN",
        status: "scheduled",
        settlementTarget: "bill_pay_ap",
      },
    ],
    amendments: [],
    documents: [
      {
        id: "adoc_mo_1",
        title: "MainOne Master Services Agreement & SLA",
        filename: "mainone-msa-2026-signed.pdf",
        docType: "signed_contract",
        uploadedAt: "May 25, 2026",
        uploadedBy: "Amina Bello",
      },
    ],
    activities: [
      {
        id: "act_mo_1",
        timestamp: "Dec 1, 2026 · 08:00",
        actor: "Recurrence Engine",
        action: "Generated Draft Bill in Bill Pay",
        detail: "Created December 2026 draft bill (₦410,000 · Net 15) awaiting supplier invoice PDF.",
      },
    ],
  },
  {
    id: "agr_aws_ent",
    agreementCode: "AGR-2026-003",
    legalEntityId: "le_ng",
    invoicingVendorId: "vnd_aws",
    invoicingVendorName: "AWS EMEA SARL",
    serviceProviderName: "Amazon Web Services (AWS)",
    agreementName: "AWS Production Cloud & Savings Plan",
    externalReference: "AWS-SP-99104",
    agreementType: "cloud_infrastructure",
    department: "Engineering",
    ownerName: "Tunde Bakare",
    poReference: null,
    startDate: "2026-01-03",
    endDate: "2027-01-02",
    commitmentTermMonths: 12,
    currency: "USD",
    items: [
      {
        id: "itm_aws_1",
        productName: "Compute Savings Plan + Variable S3/RDS Usage",
        productSku: "AWS-CSP-1YR",
        pricingModel: "usage_based",
        quantity: 1,
        unitLabel: "commit pool",
        unitPrice: 1000,
        expectedPeriodAmount: 1000,
      },
    ],
    variableChargesEnabled: true,
    varianceTolerancePercent: 15,
    expectedPeriodAmount: 1000,
    totalCommittedExposure: 12000,
    billingFrequency: "monthly",
    firstBillingDate: "2026-01-03",
    billingAnchorDay: 3,
    billingTiming: "in_arrears",
    paymentTerms: "due_immediately",
    paymentMethod: "company_card",
    paymentResponsibility: "vendor_autopay",
    automationMode: "expected_invoice",
    paymentSourceLabel: "Citibank Corporate IT P-Card · •••• 1104",
    linkedCardInstrumentId: "card_citi_pcard",
    linkedCardSubscriptionId: "sub_aws_prod",
    linkedRecurringScheduleId: null,
    nextExpectedInvoiceDate: "2027-01-03",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxConfiguration: "7.5% Reverse-Charge VAT",
    autoRenew: true,
    renewalDurationMonths: 12,
    renewalDate: "2027-01-02",
    cancellationNoticeDays: 30,
    cancellationNoticeDeadline: "2026-12-03",
    earlyTerminationPenalty: "Savings Plan commitment non-refundable until term end",
    reminderScheduleDays: [90, 60, 30],
    status: "active",
    cancellationStep: "none",
    occurrences: [
      {
        id: "occ_aws_dec",
        agreementId: "agr_aws_ent",
        periodLabel: "December 2026",
        servicePeriod: "Dec 1 – Dec 31, 2026",
        expectedInvoiceDate: "2026-12-03",
        dueDate: "2026-12-03",
        expectedAmount: 1000,
        actualBilledAmount: 1185,
        invoiceNumber: "AWS-2026-12-MULTI",
        billedQuantity: 1,
        billedUnitPrice: 1185,
        taxAmount: 0,
        currency: "USD",
        status: "matching_exception",
        settlementTarget: "card_reconciliation",
        settlementReference: "2 threshold card charges ($640 + $545)",
        matchCheck: {
          vendorMatched: true,
          agreementActive: true,
          notDuplicateInvoice: true,
          periodMatched: true,
          expectedQuantity: 1,
          billedQuantity: 1,
          quantityMatched: true,
          expectedUnitPrice: 1000,
          billedUnitPrice: 1185,
          unitPriceMatched: false,
          withinVarianceTolerance: false,
          currencyMatched: true,
          exceptionSummary:
            "Cumulative Dec usage ($1,185) exceeded $1,000 baseline by +18.5% (above ±15% tolerance).",
        },
      },
    ],
    amendments: [],
    documents: [
      {
        id: "adoc_aws_1",
        title: "AWS 1-Year Compute Savings Plan Confirmation",
        filename: "aws-savings-plan-2026.pdf",
        docType: "order_form",
        uploadedAt: "Jan 2, 2026",
        uploadedBy: "Tunde Bakare",
      },
    ],
    activities: [
      {
        id: "act_aws_1",
        timestamp: "Dec 8, 2026 · 16:45",
        actor: "Card Feed",
        action: "Multi-charge usage variance detected",
        detail: "2 charges ($640 + $545) reconciled under Cards → Subscriptions & Card Transactions.",
      },
    ],
  },
  {
    id: "agr_figma",
    agreementCode: "AGR-2026-004",
    legalEntityId: "le_ng",
    invoicingVendorId: "vnd_figma",
    invoicingVendorName: "Figma Inc.",
    serviceProviderName: "Figma Organization",
    agreementName: "Figma Organization Design Suite",
    externalReference: "FIG-ORG-4410",
    agreementType: "software_subscription",
    department: "Product",
    ownerName: "Kemi Adeyemi",
    poReference: "PO-2026-00055",
    startDate: "2026-01-15",
    endDate: "2027-01-14",
    commitmentTermMonths: 12,
    currency: "USD",
    items: [
      {
        id: "itm_fig_1",
        productName: "Figma Organization Full Seat",
        productSku: "FIG-ORG-SEAT",
        pricingModel: "per_unit",
        quantity: 16,
        unitLabel: "seats",
        unitPrice: 150,
        expectedPeriodAmount: 2400,
      },
    ],
    variableChargesEnabled: false,
    varianceTolerancePercent: 10,
    expectedPeriodAmount: 2400,
    totalCommittedExposure: 2400,
    billingFrequency: "yearly",
    firstBillingDate: "2026-01-15",
    billingAnchorDay: 15,
    billingTiming: "in_advance",
    paymentTerms: "due_immediately",
    paymentMethod: "company_card",
    paymentResponsibility: "vendor_autopay",
    automationMode: "expected_invoice",
    paymentSourceLabel: "Zenith USD Domiciliary Debit · •••• 4821",
    linkedCardInstrumentId: "card_zenith_usd",
    linkedCardSubscriptionId: "sub_figma",
    linkedRecurringScheduleId: null,
    nextExpectedInvoiceDate: "2027-01-15",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxConfiguration: "Exempt (0%)",
    autoRenew: true,
    renewalDurationMonths: 12,
    renewalDate: "2027-01-15",
    cancellationNoticeDays: 30,
    cancellationNoticeDeadline: "2026-12-16",
    earlyTerminationPenalty: "Annual prepaid licences non-refundable after renewal date",
    reminderScheduleDays: [90, 60, 30],
    status: "renewal_review",
    cancellationStep: "none",
    occurrences: [
      {
        id: "occ_fig_2026",
        agreementId: "agr_figma",
        periodLabel: "2026 Annual Term",
        servicePeriod: "Jan 15, 2026 – Jan 14, 2027",
        expectedInvoiceDate: "2026-01-15",
        dueDate: "2026-01-15",
        expectedAmount: 2400,
        actualBilledAmount: 2400,
        invoiceNumber: "FIG-2026-0115",
        billedQuantity: 16,
        billedUnitPrice: 150,
        taxAmount: 0,
        currency: "USD",
        status: "reconciled",
        settlementTarget: "card_reconciliation",
        settlementReference: "ZEN-20260115-4821",
      },
      {
        id: "occ_fig_2027",
        agreementId: "agr_figma",
        periodLabel: "2027 Annual Term",
        servicePeriod: "Jan 15, 2027 – Jan 14, 2028",
        expectedInvoiceDate: "2027-01-15",
        dueDate: "2027-01-15",
        expectedAmount: 2400,
        actualBilledAmount: null,
        invoiceNumber: null,
        billedQuantity: null,
        billedUnitPrice: null,
        taxAmount: null,
        currency: "USD",
        status: "scheduled",
        settlementTarget: "card_reconciliation",
      },
    ],
    amendments: [],
    documents: [
      {
        id: "adoc_fig_1",
        title: "Figma Organization Order Form 2026",
        filename: "figma-org-2026-order.pdf",
        docType: "order_form",
        uploadedAt: "Jan 12, 2026",
        uploadedBy: "Kemi Adeyemi",
      },
    ],
    activities: [
      {
        id: "act_fig_1",
        timestamp: "Dec 9, 2026 · 08:00",
        actor: "Renewal Monitor",
        action: "Entered Renewal Review",
        detail: "Cancellation notice deadline is Dec 16, 2026 (30 days before Jan 15 renewal).",
      },
    ],
  },
  {
    id: "agr_azure_csp",
    agreementCode: "AGR-2026-005",
    legalEntityId: "le_ng",
    invoicingVendorId: "vnd_tekexperts",
    invoicingVendorName: "TekExperts Nigeria Ltd (Microsoft CSP Reseller)",
    serviceProviderName: "Microsoft Azure Cloud",
    agreementName: "Azure Enterprise Hosting via Local CSP",
    externalReference: "CSP-NG-2027-09",
    agreementType: "cloud_infrastructure",
    department: "Engineering",
    ownerName: "Tunde Bakare",
    costSharingNote: "Billed in NGN by local Microsoft CSP reseller to avoid FX card limits",
    poReference: "PR-2026-00891",
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    commitmentTermMonths: 12,
    currency: "NGN",
    items: [
      {
        id: "itm_az_1",
        productName: "Azure Reserved Instances + Support Tier",
        productSku: "AZ-RI-CSP-NG",
        pricingModel: "fixed",
        quantity: 1,
        unitLabel: "enterprise commit",
        unitPrice: 1500000,
        expectedPeriodAmount: 1500000,
      },
    ],
    variableChargesEnabled: true,
    varianceTolerancePercent: 10,
    expectedPeriodAmount: 1500000,
    totalCommittedExposure: 18000000,
    billingFrequency: "monthly",
    firstBillingDate: "2027-01-01",
    billingAnchorDay: 1,
    billingTiming: "in_arrears",
    paymentTerms: "net_30",
    paymentMethod: "bank_transfer",
    paymentResponsibility: "villeto_managed",
    automationMode: "expected_invoice",
    paymentSourceLabel: "Access Corporate Current Account (Bill Pay AP)",
    linkedCardInstrumentId: null,
    linkedCardSubscriptionId: null,
    linkedRecurringScheduleId: null,
    nextExpectedInvoiceDate: "2027-01-01",
    glAccount: "6300 · Cloud Hosting & SaaS",
    taxConfiguration: "7.5% Nigeria VAT + 5% WHT",
    autoRenew: false,
    renewalDurationMonths: 12,
    renewalDate: "2027-12-31",
    cancellationNoticeDays: 60,
    cancellationNoticeDeadline: "2027-11-01",
    earlyTerminationPenalty: "Full 12-month reserved instance balance payable on early exit",
    reminderScheduleDays: [90, 60, 30],
    status: "pending_approval",
    cancellationStep: "none",
    occurrences: [],
    amendments: [],
    documents: [
      {
        id: "adoc_az_1",
        title: "TekExperts CSP Quotation & NGN Rate Lock",
        filename: "tekexperts-azure-csp-quote-2027.pdf",
        docType: "quotation",
        uploadedAt: "Dec 9, 2026",
        uploadedBy: "Tunde Bakare",
      },
    ],
    activities: [
      {
        id: "act_az_1",
        timestamp: "Dec 9, 2026 · 15:20",
        actor: "Tunde Bakare",
        action: "Submitted for Commitment Approval",
        detail: "Routed for Controlling Officer approval based on total 12-month exposure (₦18,000,000), not monthly installment (₦1,500,000).",
      },
    ],
  },
];

function buildInitialArrangement(
  agr: Omit<DemoVendorAgreement, "paymentArrangements">,
): AgreementPaymentArrangement {
  return {
    id: `arr_${agr.id}_1`,
    arrangementCode: "ARR-01",
    effectiveFrom: agr.startDate,
    effectiveTo: null,
    status: "active",
    obligationFlow:
      agr.paymentMethod === "company_card"
        ? "card_funded_charge"
        : "invoice_led_payable",
    paymentMethod: agr.paymentMethod,
    paymentResponsibility: agr.paymentResponsibility,
    paymentTerms: agr.paymentTerms,
    automationMode: agr.automationMode,
    paymentSourceLabel: agr.paymentSourceLabel,
    linkedCardInstrumentId: agr.linkedCardInstrumentId,
    linkedCardSubscriptionId: agr.linkedCardSubscriptionId,
    linkedRecurringScheduleId: agr.linkedRecurringScheduleId,
    reason: "Initial commercial agreement payment arrangement",
  };
}

const INITIAL_AGREEMENTS: DemoVendorAgreement[] = RAW_INITIAL_AGREEMENTS.map((a) => ({
  ...a,
  paymentArrangements: [buildInitialArrangement(a)],
}));

export interface CreateAgreementInput {
  legalEntityId: string;
  invoicingVendorName: string;
  serviceProviderName: string;
  agreementName: string;
  externalReference: string;
  agreementType: AgreementType;
  department: string;
  ownerName: string;
  poReference?: string;
  startDate: string;
  commitmentTermMonths: number;
  currency: "USD" | "NGN" | "GHS";
  productName: string;
  productSku: string;
  pricingModel: AgreementPricingModel;
  quantity: number;
  unitLabel: string;
  unitPrice: number;
  variableChargesEnabled: boolean;
  varianceTolerancePercent: number;
  billingFrequency: AgreementBillingFrequency;
  firstBillingDate: string;
  billingTiming: AgreementBillingTiming;
  paymentTerms: AgreementPaymentTerms;
  paymentMethod: AgreementPaymentMethod;
  automationMode: AgreementAutomationMode;
  linkedCardInstrumentId: string | null;
  cardMode?: "existing_card" | "new_dedicated_virtual";
  paymentSourceLabel: string;
  glAccount: string;
  taxConfiguration: string;
  autoRenew: boolean;
  renewalDurationMonths: number;
  cancellationNoticeDays: number;
  earlyTerminationPenalty: string;
  supportingDocName?: string;
  activateImmediately?: boolean;
}

interface VendorAgreementsDemoState {
  agreements: DemoVendorAgreement[];
  resetData: () => void;
  createAgreement: (input: CreateAgreementInput, actorName: string) => DemoVendorAgreement;
  approveAgreement: (id: string, actorName: string) => void;
  activateAgreement: (id: string, actorName: string) => { message: string };
  recordAmendment: (input: {
    agreementId: string;
    amendmentType: AmendmentType;
    newQuantity: number;
    newUnitPrice: number;
    effectiveDate: string;
    reason: string;
    supportingEvidence: string;
    actorName: string;
    resolveOccurrenceId?: string | null;
  }) => { message: string };
  receiveAndMatchInvoice: (input: {
    agreementId: string;
    occurrenceId: string;
    invoiceNumber: string;
    billedQuantity: number;
    billedUnitPrice: number;
    taxAmount: number;
    actorName: string;
  }) => { matched: boolean; message: string };
  toggleAutoRenew: (agreementId: string, actorName: string) => { message: string };
  advanceCancellationStep: (
    agreementId: string,
    actorName: string,
    note?: string,
  ) => { nextStep: CancellationStep; message: string };
  completeRenewalReview: (
    agreementId: string,
    decision: "renew_unchanged" | "turn_off_autorenew",
    actorName: string,
  ) => { message: string };
  changePaymentArrangement: (input: {
    agreementId: string;
    effectiveFrom: string;
    paymentMethod: AgreementPaymentMethod;
    paymentTerms: AgreementPaymentTerms;
    automationMode: AgreementAutomationMode;
    linkedCardInstrumentId: string | null;
    paymentSourceLabel: string;
    reason: string;
    actorName: string;
  }) => { message: string };
  provisionDownstreamTracking: (
    agreementId: string,
    target: "card_subscription" | "recurring_bill",
    actorName: string,
  ) => { message: string };
  linkExternalRecordToAgreement: (input: {
    agreementId: string;
    kind: "card_subscription" | "recurring_bill";
    recordId: string;
    label: string;
    actorName: string;
  }) => void;
}

function syncDownstreamForActiveAgreement(
  agr: DemoVendorAgreement,
  overrideTarget?: "card_subscription" | "recurring_bill",
): {
  linkedCardSubscriptionId: string | null;
  linkedRecurringScheduleId: string | null;
  downstreamNote: string;
} {
  const mode =
    overrideTarget ??
    (agr.paymentMethod === "company_card" ? "card_subscription" : "recurring_bill");

  if (mode === "card_subscription") {
    const cardsStore = useCardSubscriptionsDemoStore.getState();
    const createdSub = cardsStore.createSubscription({
      vendorId: agr.invoicingVendorId,
      merchantName: agr.serviceProviderName || agr.invoicingVendorName,
      description: agr.agreementName,
      ownerName: agr.ownerName,
      department: agr.department,
      billingEmail: "ap@villeto.com",
      seatOrUnitInfo: `${agr.items[0]?.quantity ?? 1} ${agr.items[0]?.unitLabel ?? "units"} × ${agr.currency} ${agr.items[0]?.unitPrice ?? agr.expectedPeriodAmount}`,
      glAccount: agr.glAccount,
      cadence: agr.billingFrequency,
      pricingModel: agr.variableChargesEnabled ? "variable" : "fixed",
      currency: agr.currency,
      expectedAmount: agr.expectedPeriodAmount,
      variancePercent: agr.varianceTolerancePercent,
      firstExpectedChargeDate: agr.firstBillingDate,
      renewalNoticeDays: agr.cancellationNoticeDays,
      cardMode: agr.linkedCardInstrumentId ? "existing_card" : "new_dedicated_virtual",
      cardInstrumentId: agr.linkedCardInstrumentId,
      agreementId: agr.id,
      agreementCode: agr.agreementCode,
      commitmentSummary: `${agr.commitmentTermMonths}-mo commit (${agr.currency} ${agr.totalCommittedExposure.toLocaleString()}) · Billed ${agr.billingFrequency}`,
    });
    return {
      linkedCardSubscriptionId: createdSub.id,
      linkedRecurringScheduleId: null,
      downstreamNote: "Synced live to Cards → Subscriptions (reconciles in Card Transactions).",
    };
  }

  const bpStore = useBillPayDemoStore.getState();
  const createdScheduleId = bpStore.createRecurringSchedule({
    name: `${agr.agreementName} (${agr.agreementCode})`,
    vendorId: agr.invoicingVendorId || `vnd_${Date.now().toString(36)}`,
    vendorName: agr.invoicingVendorName,
    legalEntityId: agr.legalEntityId,
    agreementId: agr.id,
    agreementCode: agr.agreementCode,
    poReference: agr.poReference || undefined,
    commitmentSource: agr.poReference ? "purchase_order" : "contract",
    authorizedCommitmentLimit: agr.totalCommittedExposure,
    department: agr.department,
    category: agr.items[0]?.productName || agr.agreementName,
    glAccount: agr.glAccount,
    frequency: agr.billingFrequency,
    amountType: agr.variableChargesEnabled ? "variable" : "fixed",
    expectedAmount: agr.expectedPeriodAmount,
    invoiceRequired: agr.automationMode === "expected_invoice",
    approvalMode: "each_occurrence",
    tolerancePercent: agr.varianceTolerancePercent,
    paymentMethod: "bank_transfer",
    startDate: agr.firstBillingDate,
    endDate: agr.endDate,
    initialStatus: "ACTIVE",
  });
  return {
    linkedCardSubscriptionId: null,
    linkedRecurringScheduleId: createdScheduleId,
    downstreamNote: "Synced live to Bill Pay → Recurring Bills for invoice approval & bank payout.",
  };
}

export const useVendorAgreementsDemoStore = create<VendorAgreementsDemoState>(
  (set, get) => ({
    agreements: INITIAL_AGREEMENTS,

    resetData: () => set({ agreements: INITIAL_AGREEMENTS }),

    createAgreement: (input, actorName) => {
      const id = `agr_${Date.now().toString(36)}`;
      const code = `AGR-2026-${String(get().agreements.length + 1).padStart(3, "0")}`;
      const expectedPeriodAmount = Number((input.quantity * input.unitPrice).toFixed(2));
      const totalCommittedExposure = computeTotalCommitmentExposure(
        expectedPeriodAmount,
        input.billingFrequency,
        input.commitmentTermMonths,
      );
      const endDate = computeEndDate(input.startDate, input.commitmentTermMonths);
      const renewalDate = endDate;
      const cancellationNoticeDeadline = computeNoticeDeadline(
        renewalDate,
        input.cancellationNoticeDays,
      );
      const anchorDay = parseDateSafe(input.firstBillingDate).getDate();

      const baseAgreement: DemoVendorAgreement = {
        id,
        agreementCode: code,
        legalEntityId: input.legalEntityId,
        invoicingVendorId: null,
        invoicingVendorName: input.invoicingVendorName,
        serviceProviderName: input.serviceProviderName || input.invoicingVendorName,
        agreementName: input.agreementName,
        externalReference: input.externalReference || `REF-${code}`,
        agreementType: input.agreementType,
        department: input.department,
        ownerName: input.ownerName,
        poReference: input.poReference || null,
        startDate: input.startDate,
        endDate,
        commitmentTermMonths: input.commitmentTermMonths,
        currency: input.currency,
        items: [
          {
            id: `itm_${id}_1`,
            productName: input.productName,
            productSku: input.productSku || "SKU-STD",
            pricingModel: input.pricingModel,
            quantity: input.quantity,
            unitLabel: input.unitLabel || "licences",
            unitPrice: input.unitPrice,
            expectedPeriodAmount,
          },
        ],
        variableChargesEnabled: input.variableChargesEnabled,
        varianceTolerancePercent: input.varianceTolerancePercent,
        expectedPeriodAmount,
        totalCommittedExposure,
        billingFrequency: input.billingFrequency,
        firstBillingDate: input.firstBillingDate,
        billingAnchorDay: anchorDay,
        billingTiming: input.billingTiming,
        paymentTerms: input.paymentTerms,
        paymentMethod: input.paymentMethod,
        paymentResponsibility:
          input.paymentMethod === "company_card" ? "vendor_autopay" : "villeto_managed",
        automationMode: input.automationMode,
        paymentSourceLabel: input.paymentSourceLabel,
        linkedCardInstrumentId:
          input.paymentMethod === "company_card" && input.cardMode !== "new_dedicated_virtual"
            ? input.linkedCardInstrumentId
            : null,
        linkedCardSubscriptionId: null,
        linkedRecurringScheduleId: null,
        nextExpectedInvoiceDate: input.firstBillingDate,
        glAccount: input.glAccount,
        taxConfiguration: input.taxConfiguration,
        autoRenew: input.autoRenew,
        renewalDurationMonths: input.renewalDurationMonths,
        renewalDate,
        cancellationNoticeDays: input.cancellationNoticeDays,
        cancellationNoticeDeadline,
        earlyTerminationPenalty: input.earlyTerminationPenalty,
        reminderScheduleDays: [90, 60, 30],
        status: input.activateImmediately ? "active" : "pending_approval",
        cancellationStep: "none",
        occurrences: input.activateImmediately
          ? generateInitialOccurrences({
              agreementId: id,
              firstBillingDate: input.firstBillingDate,
              billingFrequency: input.billingFrequency,
              paymentTerms: input.paymentTerms,
              paymentMethod: input.paymentMethod,
              automationMode: input.automationMode,
              expectedAmount: expectedPeriodAmount,
              currency: input.currency,
            })
          : [],
        paymentArrangements: [
          {
            id: `arr_${id}_1`,
            arrangementCode: "ARR-01",
            effectiveFrom: input.startDate,
            effectiveTo: null,
            status: "active",
            obligationFlow:
              input.paymentMethod === "company_card"
                ? "card_funded_charge"
                : "invoice_led_payable",
            paymentMethod: input.paymentMethod,
            paymentResponsibility:
              input.paymentMethod === "company_card"
                ? "vendor_autopay"
                : "villeto_managed",
            paymentTerms: input.paymentTerms,
            automationMode: input.automationMode,
            paymentSourceLabel: input.paymentSourceLabel,
            linkedCardInstrumentId:
              input.paymentMethod === "company_card" &&
              input.cardMode !== "new_dedicated_virtual"
                ? input.linkedCardInstrumentId
                : null,
            linkedCardSubscriptionId: null,
            linkedRecurringScheduleId: null,
            reason: "Initial agreement payment arrangement",
          },
        ],
        amendments: [],
        documents: input.supportingDocName
          ? [
              {
                id: `adoc_${id}_1`,
                title: "Uploaded Agreement / Order Form",
                filename: input.supportingDocName,
                docType: "order_form",
                uploadedAt: "Just now",
                uploadedBy: actorName,
              },
            ]
          : [],
        activities: [
          {
            id: `act_${id}_1`,
            timestamp: "Just now",
            actor: actorName,
            action: input.activateImmediately
              ? "Created & Activated Agreement"
              : "Submitted Agreement for Total Commitment Approval",
            detail: `${input.commitmentTermMonths}-month commitment (${input.currency} ${totalCommittedExposure.toLocaleString()} total exposure) billed ${input.billingFrequency}.`,
          },
        ],
      };

      set((s) => ({ agreements: [baseAgreement, ...s.agreements] }));
      return baseAgreement;
    },

    approveAgreement: (id, actorName) => {
      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === id
            ? {
                ...a,
                status: "approved",
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action: "Approved Commercial Commitment",
                    detail: `Approved total exposure of ${a.currency} ${a.totalCommittedExposure.toLocaleString()} (${a.commitmentTermMonths}-month term). Ready for activation.`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
    },

    activateAgreement: (id, actorName) => {
      const target = get().agreements.find((a) => a.id === id);
      if (!target) return { message: "Agreement not found" };
      const generatedOccurrences =
        target.occurrences.length > 0
          ? target.occurrences
          : generateInitialOccurrences({
              agreementId: target.id,
              firstBillingDate: target.firstBillingDate,
              billingFrequency: target.billingFrequency,
              paymentTerms: target.paymentTerms,
              paymentMethod: target.paymentMethod,
              automationMode: target.automationMode,
              expectedAmount: target.expectedPeriodAmount,
              currency: target.currency,
            });

      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === id
            ? {
                ...a,
                status: "active",
                occurrences: generatedOccurrences,
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action: "Activated Agreement & Generated Schedule",
                    detail: `${generatedOccurrences.length} billing occurrences generated. Downstream Card Subscription / Recurring Bill setup is optional.`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
      return {
        message: `${target.agreementCode} activated. Choose whether to set up Card Subscription tracking, Recurring Bills, or leave standalone.`,
      };
    },

    provisionDownstreamTracking: (agreementId, targetType, actorName) => {
      const target = get().agreements.find((a) => a.id === agreementId);
      if (!target) return { message: "Agreement not found" };
      const synced = syncDownstreamForActiveAgreement(target, targetType);
      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === agreementId
            ? {
                ...a,
                linkedCardSubscriptionId:
                  synced.linkedCardSubscriptionId ?? a.linkedCardSubscriptionId,
                linkedRecurringScheduleId:
                  synced.linkedRecurringScheduleId ?? a.linkedRecurringScheduleId,
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action:
                      targetType === "card_subscription"
                        ? "Created Linked Card Subscription"
                        : "Created Linked Recurring Bill Schedule",
                    detail: synced.downstreamNote,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
      return { message: synced.downstreamNote };
    },

    linkExternalRecordToAgreement: ({
      agreementId,
      kind,
      recordId,
      label,
      actorName,
    }) => {
      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === agreementId
            ? {
                ...a,
                linkedCardSubscriptionId:
                  kind === "card_subscription"
                    ? recordId
                    : a.linkedCardSubscriptionId,
                linkedRecurringScheduleId:
                  kind === "recurring_bill"
                    ? recordId
                    : a.linkedRecurringScheduleId,
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action:
                      kind === "card_subscription"
                        ? "Linked Card Subscription"
                        : "Linked Recurring Bill Schedule",
                    detail: `Connected "${label}" to ${a.agreementCode} without duplicating commercial terms.`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
    },

    recordAmendment: (input) => {
      const target = get().agreements.find((a) => a.id === input.agreementId);
      if (!target || !target.items[0]) return { message: "Agreement not found" };
      const item = target.items[0];
      const newPeriodAmount = Number((input.newQuantity * input.newUnitPrice).toFixed(2));
      const delta = Number((newPeriodAmount - item.expectedPeriodAmount).toFixed(2));
      const newTotalExposure = computeTotalCommitmentExposure(
        newPeriodAmount,
        target.billingFrequency,
        target.commitmentTermMonths,
      );
      const code = `AMD-${String(target.amendments.length + 1).padStart(2, "0")}`;

      const amendment: AgreementAmendment = {
        id: `amd_${Date.now().toString(36)}`,
        amendmentCode: code,
        amendmentType: input.amendmentType,
        effectiveDate: input.effectiveDate,
        recordedAt: "Just now",
        previousQuantity: item.quantity,
        newQuantity: input.newQuantity,
        previousUnitPrice: item.unitPrice,
        newUnitPrice: input.newUnitPrice,
        previousPeriodAmount: item.expectedPeriodAmount,
        newPeriodAmount,
        financialImpactLabel: `${delta >= 0 ? "+" : ""}${target.currency} ${delta.toLocaleString()} / ${target.billingFrequency.replace("ly", "")}`,
        reason: input.reason,
        supportingEvidence: input.supportingEvidence || `${code.toLowerCase()}-order.pdf`,
        approvedBy: input.actorName,
      };

      // Sync linked card subscription if applicable
      if (target.linkedCardSubscriptionId) {
        useCardSubscriptionsDemoStore.getState().syncSubscriptionFromAgreement({
          subscriptionId: target.linkedCardSubscriptionId,
          seatOrUnitInfo: `${input.newQuantity} ${item.unitLabel} × ${target.currency} ${input.newUnitPrice}`,
          expectedAmount: newPeriodAmount,
          status: "active",
          statusReason: `Amended via ${target.agreementCode} ${code} (${input.newQuantity} ${item.unitLabel})`,
        });
      }

      // Sync linked Bill Pay recurring schedule if applicable
      if (target.linkedRecurringScheduleId) {
        useBillPayDemoStore
          .getState()
          .updateRecurringScheduleSeries(
            target.linkedRecurringScheduleId,
            { expectedAmount: newPeriodAmount },
            "series",
          );
      }

      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === input.agreementId
            ? {
                ...a,
                expectedPeriodAmount: newPeriodAmount,
                totalCommittedExposure: newTotalExposure,
                items: a.items.map((it, idx) =>
                  idx === 0
                    ? {
                        ...it,
                        quantity: input.newQuantity,
                        unitPrice: input.newUnitPrice,
                        expectedPeriodAmount: newPeriodAmount,
                      }
                    : it,
                ),
                occurrences: a.occurrences.map((occ) => {
                  if (input.resolveOccurrenceId && occ.id === input.resolveOccurrenceId) {
                    return {
                      ...occ,
                      expectedAmount: newPeriodAmount,
                      status:
                        a.paymentMethod === "company_card" ? "reconciled" : "matched",
                      matchCheck: occ.matchCheck
                        ? {
                            ...occ.matchCheck,
                            expectedQuantity: input.newQuantity,
                            quantityMatched:
                              occ.matchCheck.billedQuantity === input.newQuantity,
                            withinVarianceTolerance: true,
                            exceptionSummary: undefined,
                          }
                        : undefined,
                    };
                  }
                  if (occ.status === "scheduled" || occ.status === "awaiting_invoice") {
                    return { ...occ, expectedAmount: newPeriodAmount };
                  }
                  return occ;
                }),
                amendments: [amendment, ...a.amendments],
                documents: [
                  {
                    id: `adoc_${Date.now().toString(36)}`,
                    title: `${code} · ${input.reason}`,
                    filename: amendment.supportingEvidence,
                    docType: "amendment_order",
                    uploadedAt: "Just now",
                    uploadedBy: input.actorName,
                  },
                  ...a.documents,
                ],
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: input.actorName,
                    action: `Recorded Amendment ${code}`,
                    detail: `Changed ${item.quantity} → ${input.newQuantity} ${item.unitLabel} (${target.currency} ${item.expectedPeriodAmount} → ${newPeriodAmount}) effective ${input.effectiveDate}. Historical paid periods preserved.`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));

      return {
        message: `Amendment ${code} recorded (${item.quantity} → ${input.newQuantity} ${item.unitLabel}). Future periods updated without overwriting past invoices.`,
      };
    },

    receiveAndMatchInvoice: (input) => {
      const target = get().agreements.find((a) => a.id === input.agreementId);
      if (!target || !target.items[0]) {
        return { matched: false, message: "Agreement not found" };
      }
      const item = target.items[0];
      const duplicate = target.occurrences.some(
        (o) =>
          o.id !== input.occurrenceId &&
          o.invoiceNumber &&
          o.invoiceNumber.toLowerCase() === input.invoiceNumber.trim().toLowerCase(),
      );
      const billedTotal = Number((input.billedQuantity * input.billedUnitPrice).toFixed(2));
      const qtyMatched = input.billedQuantity === item.quantity;
      const priceMatched = Math.abs(input.billedUnitPrice - item.unitPrice) < 0.01;
      const variancePct =
        item.expectedPeriodAmount > 0
          ? (Math.abs(billedTotal - item.expectedPeriodAmount) / item.expectedPeriodAmount) *
            100
          : 0;
      const withinTolerance = variancePct <= target.varianceTolerancePercent;
      const allMatched = !duplicate && qtyMatched && priceMatched && withinTolerance;

      const exceptionReasons: string[] = [];
      if (duplicate) exceptionReasons.push(`Duplicate invoice #${input.invoiceNumber}`);
      if (!qtyMatched)
        exceptionReasons.push(
          `Quantity mismatch: billed ${input.billedQuantity} vs ${item.quantity} contracted ${item.unitLabel}`,
        );
      if (!priceMatched)
        exceptionReasons.push(
          `Unit rate mismatch: billed ${target.currency} ${input.billedUnitPrice} vs ${target.currency} ${item.unitPrice}`,
        );
      if (!withinTolerance)
        exceptionReasons.push(
          `Total variance ${variancePct.toFixed(1)}% exceeds ±${target.varianceTolerancePercent}% tolerance`,
        );

      const nextStatus = !allMatched
        ? "matching_exception"
        : target.paymentMethod === "company_card"
        ? "reconciled"
        : "matched";

      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === input.agreementId
            ? {
                ...a,
                occurrences: a.occurrences.map((o) =>
                  o.id === input.occurrenceId
                    ? {
                        ...o,
                        invoiceNumber: input.invoiceNumber.trim(),
                        billedQuantity: input.billedQuantity,
                        billedUnitPrice: input.billedUnitPrice,
                        actualBilledAmount: billedTotal,
                        taxAmount: input.taxAmount,
                        status: nextStatus,
                        settlementReference:
                          a.paymentMethod === "company_card"
                            ? "Reconciled to Card Transaction (no Bill Pay payout created)"
                            : allMatched
                            ? "Matched · Ready for Bill Pay approval & transfer"
                            : "Held for variance review before Bill Pay approval",
                        matchCheck: {
                          vendorMatched: true,
                          agreementActive: a.status === "active" || a.status === "renewal_review",
                          notDuplicateInvoice: !duplicate,
                          periodMatched: true,
                          expectedQuantity: item.quantity,
                          billedQuantity: input.billedQuantity,
                          quantityMatched: qtyMatched,
                          expectedUnitPrice: item.unitPrice,
                          billedUnitPrice: input.billedUnitPrice,
                          unitPriceMatched: priceMatched,
                          withinVarianceTolerance: withinTolerance,
                          currencyMatched: true,
                          exceptionSummary:
                            exceptionReasons.length > 0
                              ? exceptionReasons.join(" · ")
                              : undefined,
                        },
                      }
                    : o,
                ),
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: input.actorName,
                    action: allMatched
                      ? `Matched Invoice ${input.invoiceNumber}`
                      : `Flagged Exception on ${input.invoiceNumber}`,
                    detail: allMatched
                      ? target.paymentMethod === "company_card"
                        ? "Verified against agreement terms and reconciled to corporate card charge."
                        : "Verified against agreement terms and routed to Bill Pay approval."
                      : exceptionReasons.join(" · "),
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));

      return {
        matched: allMatched,
        message: allMatched
          ? target.paymentMethod === "company_card"
            ? `Invoice ${input.invoiceNumber} matched terms and reconciled against card spend (not duplicated in Bill Pay).`
            : `Invoice ${input.invoiceNumber} matched agreed terms and is ready in Bill Pay.`
          : `Matching exception flagged: ${exceptionReasons.join(" · ")}`,
      };
    },

    toggleAutoRenew: (agreementId, actorName) => {
      const target = get().agreements.find((a) => a.id === agreementId);
      if (!target) return { message: "Agreement not found" };
      const nextAuto = !target.autoRenew;
      if (target.linkedCardSubscriptionId) {
        useCardSubscriptionsDemoStore.getState().syncSubscriptionFromAgreement({
          subscriptionId: target.linkedCardSubscriptionId,
          seatOrUnitInfo: `${target.items[0]?.quantity ?? 1} ${target.items[0]?.unitLabel ?? "units"}`,
          expectedAmount: target.expectedPeriodAmount,
          autoRenew: nextAuto,
          statusReason: nextAuto
            ? "Auto-renew enabled"
            : `Auto-renew turned off · Stays active until ${target.endDate}`,
        });
      }
      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === agreementId
            ? {
                ...a,
                autoRenew: nextAuto,
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action: nextAuto
                      ? "Enabled Automatic Renewal"
                      : "Turned Off Automatic Renewal",
                    detail: nextAuto
                      ? `Agreement will renew on ${a.renewalDate} unless cancelled before ${a.cancellationNoticeDeadline}.`
                      : `Agreement remains active until ${a.endDate} and will expire without auto-renewing.`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
      return {
        message: nextAuto
          ? "Automatic renewal re-enabled."
          : `Auto-renew turned off — agreement remains active until ${target.endDate}.`,
      };
    },

    advanceCancellationStep: (agreementId, actorName, note) => {
      const order: CancellationStep[] = [
        "none",
        "requested",
        "internal_approval",
        "notice_sent",
        "vendor_confirmed",
        "final_reconciliation",
        "terminated",
      ];
      const labels: Record<CancellationStep, string> = {
        none: "Active",
        requested: "Cancellation Requested",
        internal_approval: "Internal Approval Recorded",
        notice_sent: "Cancellation Notice Sent to Vendor",
        vendor_confirmed: "Vendor Termination Confirmed",
        final_reconciliation: "Final Invoice & Obligation Reconciled",
        terminated: "Agreement Formally Terminated",
      };
      const target = get().agreements.find((a) => a.id === agreementId);
      if (!target) return { nextStep: "none", message: "Agreement not found" };
      const idx = order.indexOf(target.cancellationStep);
      const nextStep = order[Math.min(order.length - 1, idx + 1)];
      const nextAgreementStatus =
        nextStep === "terminated" ? "terminated" : "cancellation_pending";

      if (nextStep === "terminated" && target.linkedCardSubscriptionId) {
        useCardSubscriptionsDemoStore.getState().syncSubscriptionFromAgreement({
          subscriptionId: target.linkedCardSubscriptionId,
          seatOrUnitInfo: `${target.items[0]?.quantity ?? 1} ${target.items[0]?.unitLabel ?? "units"}`,
          expectedAmount: target.expectedPeriodAmount,
          autoRenew: false,
          status: "cancelled",
          statusReason: `Terminated via ${target.agreementCode} cancellation lifecycle`,
        });
      }

      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === agreementId
            ? {
                ...a,
                status: nextAgreementStatus,
                autoRenew: false,
                cancellationStep: nextStep,
                terminationEffectiveDate:
                  nextStep === "terminated" ? a.endDate || "2026-12-31" : a.terminationEffectiveDate,
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action: labels[nextStep],
                    detail:
                      note ||
                      (nextStep === "terminated"
                        ? "Final invoice reconciled; agreement terminated and linked subscription closed."
                        : `Progressed cancellation workflow to: ${labels[nextStep]}.`),
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
      return {
        nextStep,
        message: `${target.agreementCode}: ${labels[nextStep]}`,
      };
    },

    completeRenewalReview: (agreementId, decision, actorName) => {
      const target = get().agreements.find((a) => a.id === agreementId);
      if (!target) return { message: "Agreement not found" };

      if (decision === "turn_off_autorenew") {
        set((s) => ({
          agreements: s.agreements.map((a) =>
            a.id === agreementId
              ? {
                  ...a,
                  status: "active",
                  autoRenew: false,
                  activities: [
                    {
                      id: `act_${Date.now().toString(36)}`,
                      timestamp: "Just now",
                      actor: actorName,
                      action: "Renewal Decision: Non-Renewing",
                      detail: `Turned off auto-renewal before ${a.cancellationNoticeDeadline} deadline. Remains active until ${a.endDate}.`,
                    },
                    ...a.activities,
                  ],
                }
              : a,
          ),
        }));
        return {
          message: `Auto-renew turned off before notice deadline. Active through ${target.endDate}.`,
        };
      }

      const nextEnd = computeEndDate(
        target.renewalDate || target.endDate || "2027-01-15",
        target.renewalDurationMonths,
      );
      const nextDeadline = computeNoticeDeadline(nextEnd, target.cancellationNoticeDays);
      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === agreementId
            ? {
                ...a,
                status: "active",
                endDate: nextEnd,
                renewalDate: nextEnd,
                cancellationNoticeDeadline: nextDeadline,
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: actorName,
                    action: "Renewed Agreement Unchanged",
                    detail: `Extended for ${a.renewalDurationMonths} months through ${nextEnd} (next notice deadline: ${nextDeadline}).`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));
      return {
        message: `${target.agreementCode} renewed through ${nextEnd}.`,
      };
    },

    changePaymentArrangement: (input) => {
      const target = get().agreements.find((a) => a.id === input.agreementId);
      if (!target) return { message: "Agreement not found" };

      const prevEnd = format(subDays(parseDateSafe(input.effectiveFrom), 1), "yyyy-MM-dd");
      const arrCode = `ARR-${String(target.paymentArrangements.length + 1).padStart(2, "0")}`;
      const nextResponsibility =
        input.paymentMethod === "company_card" ? "vendor_autopay" : "villeto_managed";

      // Transition downstream execution cleanly without duplicating the Agreement!
      let nextCardSubId = target.linkedCardSubscriptionId;
      let nextRecScheduleId = target.linkedRecurringScheduleId;
      let transitionNote = "";

      if (input.paymentMethod === "bank_transfer") {
        if (target.linkedCardSubscriptionId) {
          useCardSubscriptionsDemoStore.getState().syncSubscriptionFromAgreement({
            subscriptionId: target.linkedCardSubscriptionId,
            seatOrUnitInfo: `${target.items[0]?.quantity ?? 1} ${target.items[0]?.unitLabel ?? "units"}`,
            expectedAmount: target.expectedPeriodAmount,
            status: "paused",
            statusReason: `Switched to Bill Pay Invoice (${input.paymentTerms.replace("_", " ").toUpperCase()}) effective ${input.effectiveFrom} via ${target.agreementCode} ${arrCode}`,
          });
        }
        const bpStore = useBillPayDemoStore.getState();
        nextRecScheduleId = bpStore.createRecurringSchedule({
          name: `${target.agreementName} (${target.agreementCode} · ${arrCode})`,
          vendorId: target.invoicingVendorId || `vnd_${Date.now().toString(36)}`,
          vendorName: target.invoicingVendorName,
          legalEntityId: target.legalEntityId,
          agreementId: target.id,
          agreementCode: target.agreementCode,
          poReference: target.poReference || undefined,
          commitmentSource: target.poReference ? "purchase_order" : "contract",
          authorizedCommitmentLimit: target.totalCommittedExposure,
          department: target.department,
          category: target.items[0]?.productName || target.agreementName,
          glAccount: target.glAccount,
          frequency: target.billingFrequency,
          amountType: target.variableChargesEnabled ? "variable" : "fixed",
          expectedAmount: target.expectedPeriodAmount,
          invoiceRequired: input.automationMode === "expected_invoice",
          approvalMode: "each_occurrence",
          tolerancePercent: target.varianceTolerancePercent,
          paymentMethod: "bank_transfer",
          startDate: input.effectiveFrom,
          endDate: target.endDate,
          initialStatus: "ACTIVE",
        });
        transitionNote =
          "Future periods now route to Bill Pay → Recurring Bills; prior card cycles remain reconciled in Card Transactions.";
      } else {
        const cardsStore = useCardSubscriptionsDemoStore.getState();
        const createdSub = cardsStore.createSubscription({
          vendorId: target.invoicingVendorId,
          merchantName: target.serviceProviderName || target.invoicingVendorName,
          description: target.agreementName,
          ownerName: target.ownerName,
          department: target.department,
          billingEmail: "ap@villeto.com",
          seatOrUnitInfo: `${target.items[0]?.quantity ?? 1} ${target.items[0]?.unitLabel ?? "units"} × ${target.currency} ${target.items[0]?.unitPrice ?? target.expectedPeriodAmount}`,
          glAccount: target.glAccount,
          cadence: target.billingFrequency,
          pricingModel: target.variableChargesEnabled ? "variable" : "fixed",
          currency: target.currency,
          expectedAmount: target.expectedPeriodAmount,
          variancePercent: target.varianceTolerancePercent,
          firstExpectedChargeDate: input.effectiveFrom,
          renewalNoticeDays: target.cancellationNoticeDays,
          cardMode: input.linkedCardInstrumentId
            ? "existing_card"
            : "new_dedicated_virtual",
          cardInstrumentId: input.linkedCardInstrumentId,
          agreementId: target.id,
          agreementCode: target.agreementCode,
          commitmentSummary: `${target.commitmentTermMonths}-mo commit (${target.currency} ${target.totalCommittedExposure.toLocaleString()}) · ${arrCode}`,
        });
        nextCardSubId = createdSub.id;
        transitionNote =
          "Future periods now route to Cards → Subscriptions & reconcile in Card Transactions; prior AP bills stay in Bill Pay.";
      }

      const newArr: AgreementPaymentArrangement = {
        id: `arr_${Date.now().toString(36)}`,
        arrangementCode: arrCode,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: null,
        status: "active",
        obligationFlow:
          input.paymentMethod === "company_card"
            ? "card_funded_charge"
            : "invoice_led_payable",
        paymentMethod: input.paymentMethod,
        paymentResponsibility: nextResponsibility,
        paymentTerms: input.paymentTerms,
        automationMode: input.automationMode,
        paymentSourceLabel: input.paymentSourceLabel,
        linkedCardInstrumentId:
          input.paymentMethod === "company_card" ? input.linkedCardInstrumentId : null,
        linkedCardSubscriptionId: nextCardSubId,
        linkedRecurringScheduleId: nextRecScheduleId,
        reason: input.reason,
      };

      const dueOffset = paymentTermsDays(input.paymentTerms);

      set((s) => ({
        agreements: s.agreements.map((a) =>
          a.id === input.agreementId
            ? {
                ...a,
                paymentMethod: input.paymentMethod,
                paymentResponsibility: nextResponsibility,
                paymentTerms: input.paymentTerms,
                automationMode: input.automationMode,
                paymentSourceLabel: input.paymentSourceLabel,
                linkedCardInstrumentId:
                  input.paymentMethod === "company_card"
                    ? input.linkedCardInstrumentId
                    : null,
                linkedCardSubscriptionId: nextCardSubId,
                linkedRecurringScheduleId: nextRecScheduleId,
                paymentArrangements: [
                  newArr,
                  ...a.paymentArrangements.map((old) =>
                    old.status === "active"
                      ? { ...old, status: "superseded" as const, effectiveTo: prevEnd }
                      : old,
                  ),
                ],
                occurrences: a.occurrences.map((occ) => {
                  const isFuture =
                    (occ.status === "scheduled" ||
                      occ.status === "awaiting_invoice" ||
                      occ.status === "draft_bill_created") &&
                    occ.expectedInvoiceDate >= input.effectiveFrom;
                  if (!isFuture) return occ;
                  return {
                    ...occ,
                    dueDate: format(
                      addDays(parseDateSafe(occ.expectedInvoiceDate), dueOffset),
                      "yyyy-MM-dd",
                    ),
                    settlementTarget:
                      input.paymentMethod === "company_card"
                        ? "card_reconciliation"
                        : "bill_pay_ap",
                    settlementReference:
                      input.paymentMethod === "company_card"
                        ? `Switched to Card Autopay (${arrCode})`
                        : `Switched to Bill Pay ${input.paymentTerms.replace("_", " ").toUpperCase()} (${arrCode})`,
                  };
                }),
                activities: [
                  {
                    id: `act_${Date.now().toString(36)}`,
                    timestamp: "Just now",
                    actor: input.actorName,
                    action: `Updated Payment Arrangement (${arrCode})`,
                    detail: `Same agreement ${a.agreementCode} switched to ${
                      input.paymentMethod === "company_card"
                        ? "Card-Funded Autopay"
                        : `Invoice-Led Bill Pay (${input.paymentTerms.replace("_", " ").toUpperCase()})`
                    } effective ${input.effectiveFrom}. ${transitionNote}`,
                  },
                  ...a.activities,
                ],
              }
            : a,
        ),
      }));

      return {
        message: `${target.agreementCode} preserved; payment arrangement ${arrCode} active from ${input.effectiveFrom}. ${transitionNote}`,
      };
    },
  }),
);
