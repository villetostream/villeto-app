"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  CsvPreviewRow,
  DemoCardInstrument,
  DemoCardSubscription,
  DemoCardTransaction,
} from "./types";

function formatMoney(amount: number, currency: "USD" | "NGN" | "GHS" = "USD") {
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function buildSampleBatchForCard(
  card: DemoCardInstrument,
  batchSeed: number,
  existingRefs: Set<string>,
  subscriptions: DemoCardSubscription[],
): CsvPreviewRow[] {
  const suffix = `${batchSeed + 1}`;
  const isNgn = card.currency === "NGN";
  const awsSub = subscriptions.find((s) =>
    s.merchantName.toLowerCase().includes("amazon"),
  );
  const supaSub = subscriptions.find((s) =>
    s.merchantName.toLowerCase().includes("supabase"),
  );
  const starlinkSub = subscriptions.find((s) =>
    s.merchantName.toLowerCase().includes("starlink"),
  );

  if (isNgn) {
    const rows = [
      {
        tempId: `ngn_1_${suffix}`,
        chargeDate: "2026-12-09",
        merchantName: "STARLINK INTERNET NIG",
        description: "Priority Data Top-Up · Lagos HQ",
        statementReference: `ACC-20261209-81${suffix}1`,
        amount: 75000,
        currency: card.currency,
        glAccount: "6210 · Bandwidth & Fiber",
        matchedSubscriptionId: starlinkSub?.id || null,
        matchedSubscriptionLabel: starlinkSub?.merchantName || null,
      },
      {
        tempId: `ngn_2_${suffix}`,
        chargeDate: "2026-12-09",
        merchantName: "ARIK AIR CORPORATE",
        description: "Domestic Executive Shuttle · Lagos–Abuja",
        statementReference: `ACC-20261209-81${suffix}2`,
        amount: 185000,
        currency: card.currency,
        glAccount: "6420 · Travel & Lodging",
        matchedSubscriptionId: null,
        matchedSubscriptionLabel: null,
      },
      {
        tempId: `ngn_dup_${suffix}`,
        chargeDate: "2026-12-07",
        merchantName: "STARLINK INTERNET NIG",
        description: "Monthly Business Satellite (Already Imported)",
        statementReference: "ACC-20261207-7731",
        amount: 75000,
        currency: card.currency,
        glAccount: "6210 · Bandwidth & Fiber",
        matchedSubscriptionId: starlinkSub?.id || null,
        matchedSubscriptionLabel: starlinkSub?.merchantName || null,
      },
    ];
    return rows.map((r) => ({
      ...r,
      isDuplicateRef: existingRefs.has(r.statementReference.toLowerCase()),
    }));
  }

  const rows = [
    {
      tempId: `usd_1_${suffix}`,
      chargeDate: "2026-12-09",
      merchantName: "AWS EMEA SARL",
      description: "CloudFront & Data Transfer Settlement",
      statementReference: `STMT-20261209-90${suffix}1`,
      amount: 215,
      currency: card.currency,
      glAccount: "6300 · Cloud Hosting & SaaS",
      matchedSubscriptionId: awsSub?.id || null,
      matchedSubscriptionLabel: awsSub?.merchantName || null,
    },
    {
      tempId: `usd_2_${suffix}`,
      chargeDate: "2026-12-09",
      merchantName: "GITHUB INC",
      description: "GitHub Enterprise Cloud · 25 Seats",
      statementReference: `STMT-20261209-90${suffix}2`,
      amount: 525,
      currency: card.currency,
      glAccount: "6300 · Cloud Hosting & SaaS",
      matchedSubscriptionId: null,
      matchedSubscriptionLabel: null,
    },
    {
      tempId: `usd_3_${suffix}`,
      chargeDate: "2026-12-09",
      merchantName: "SUPABASE INC",
      description: "Read-Replica Usage Add-on",
      statementReference: `STMT-20261209-90${suffix}3`,
      amount: 65,
      currency: card.currency,
      glAccount: "6300 · Cloud Hosting & SaaS",
      matchedSubscriptionId: supaSub?.id || null,
      matchedSubscriptionLabel: supaSub?.merchantName || null,
    },
    {
      tempId: `usd_dup_${suffix}`,
      chargeDate: "2026-12-03",
      merchantName: "AWS EMEA SARL",
      description: "Threshold Charge #1 (Previously Imported)",
      statementReference: "CITI-20261203-8821",
      amount: 640,
      currency: card.currency,
      glAccount: "6300 · Cloud Hosting & SaaS",
      matchedSubscriptionId: awsSub?.id || null,
      matchedSubscriptionLabel: awsSub?.merchantName || null,
    },
  ];
  return rows.map((r) => ({
    ...r,
    isDuplicateRef: existingRefs.has(r.statementReference.toLowerCase()),
  }));
}

export function StatementCsvImportModal({
  open,
  onOpenChange,
  cards,
  defaultCardId,
  existingTransactions,
  subscriptions,
  importCountSeed,
  onConfirmImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: DemoCardInstrument[];
  defaultCardId?: string | null;
  existingTransactions: DemoCardTransaction[];
  subscriptions: DemoCardSubscription[];
  importCountSeed: number;
  onConfirmImport: (cardId: string, selectedRows: CsvPreviewRow[]) => void;
}) {
  const fallbackCard = cards[0];
  const [selectedCardId, setSelectedCardId] = useState<string>(
    defaultCardId || fallbackCard?.id || "",
  );
  const [showRawCsv, setShowRawCsv] = useState(false);
  const [uploadedRows, setUploadedRows] = useState<CsvPreviewRow[] | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);

  const activeCard =
    cards.find((c) => c.id === (defaultCardId || selectedCardId)) ||
    cards.find((c) => c.id === selectedCardId) ||
    fallbackCard;

  const existingRefs = useMemo(
    () => new Set(existingTransactions.map((t) => t.statementReference.toLowerCase())),
    [existingTransactions],
  );

  const previewRows = useMemo(() => {
    if (!activeCard) return [];
    if (uploadedRows) return uploadedRows;
    return buildSampleBatchForCard(
      activeCard,
      importCountSeed,
      existingRefs,
      subscriptions,
    );
  }, [activeCard, uploadedRows, importCountSeed, existingRefs, subscriptions]);

  const [uncheckedIds, setUncheckedIds] = useState<Set<string>>(new Set());

  const importableRows = previewRows.filter(
    (r) => !r.isDuplicateRef && !uncheckedIds.has(r.tempId),
  );

  const rawCsvPreviewText = useMemo(() => {
    const header =
      "transaction_date,merchant_descriptor,description,statement_reference,card_last4,currency,debit_amount,gl_account";
    const lines = previewRows.map(
      (r) =>
        `${r.chargeDate},"${r.merchantName}","${r.description}",${r.statementReference},${
          activeCard?.last4 || "1104"
        },${r.currency},${r.amount},"${r.glAccount}"`,
    );
    return [header, ...lines].join("\n");
  }, [previewRows, activeCard]);

  function handleDownloadSampleCsv() {
    const blob = new Blob([rawCsvPreviewText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(activeCard?.alias || "card-statement")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-dec-2026.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded sample bank statement CSV");
  }

  function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeCard) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "").trim();
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) {
        toast.error("CSV must contain a header row and at least one transaction row.");
        return;
      }
      const parsed: CsvPreviewRow[] = lines.slice(1).map((line, i) => {
        const cols = line
          .split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/)
          .map((c) => c.replace(/^"|"$/g, "").trim());
        const date = cols[0] || "2026-12-09";
        const merchant = cols[1] || "IMPORTED MERCHANT";
        const desc = cols[2] || "Imported Statement Charge";
        const ref = cols[3] || `CSV-UPL-${Date.now()}-${i}`;
        const amt = Number(cols[6] || cols[4] || 100) || 100;
        const matchedSub = subscriptions.find((s) =>
          merchant.toLowerCase().includes(s.merchantName.split(" ")[0].toLowerCase()),
        );
        return {
          tempId: `upl_${i}_${Date.now()}`,
          chargeDate: date,
          merchantName: merchant,
          description: desc,
          statementReference: ref,
          amount: amt,
          currency: activeCard.currency,
          glAccount: cols[7] || "6300 · Cloud Hosting & SaaS",
          matchedSubscriptionId: matchedSub?.id || null,
          matchedSubscriptionLabel: matchedSub?.merchantName || null,
          isDuplicateRef: existingRefs.has(ref.toLowerCase()),
        };
      });
      setUploadedRows(parsed);
      setUploadedFilename(file.name);
      setUncheckedIds(new Set());
      toast.success(`Parsed ${parsed.length} row(s) from ${file.name}`);
    };
    reader.readAsText(file);
  }

  if (!activeCard) return null;

  const totalImportSum = importableRows.reduce((sum, r) => sum + r.amount, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#10231d]">
            Import Corporate Card Statement (CSV)
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68726d]">
            Preview statement rows, verify automatic subscription matching and duplicate-reference protection, then import into Card Transactions &amp; Statements.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Card Picker + Upload / Sample Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 p-3.5 rounded-xl bg-[#f8fbfa] border border-black/[0.06]">
            <div className="space-y-1 flex-1">
              <label className="text-xs font-semibold text-gray-700">
                Target Corporate Card
              </label>
              <Select
                value={activeCard.id}
                onValueChange={(val) => {
                  setSelectedCardId(val);
                  setUploadedRows(null);
                  setUploadedFilename(null);
                  setUncheckedIds(new Set());
                }}
              >
                <SelectTrigger className="h-9 rounded-xl bg-white text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  {cards.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.alias} · •••• {c.last4} ({c.currency} · {c.issuer})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#087f70]" />
                <span>{uploadedFilename || "Upload .CSV File"}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadSampleCsv}
                className="h-9 rounded-xl text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-gray-500" />
                Sample CSV
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowRawCsv((v) => !v)}
                className="h-9 rounded-xl text-xs font-semibold"
              >
                <Code2 className="w-3.5 h-3.5 mr-1.5 text-[#087f70]" />
                {showRawCsv ? "Hide Structure" : "CSV Structure"}
              </Button>
            </div>
          </div>

          {/* Raw CSV Structure & Sample Data Format */}
          {showRawCsv && (
            <div className="rounded-xl bg-[#0f1f1a] text-emerald-100 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300/80">
                <span className="font-semibold">
                  Expected CSV Schema (8 columns · UTF-8)
                </span>
                <span>{uploadedFilename || "sample-bank-statement.csv"}</span>
              </div>
              <pre className="text-[11px] font-mono overflow-x-auto leading-relaxed whitespace-pre">
                {rawCsvPreviewText}
              </pre>
            </div>
          )}

          {/* Parsed Statement Preview Table */}
          <div className="rounded-xl border border-gray-200 overflow-hidden">
            <div className="bg-gray-50 px-4 py-2.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#10231d]">
                Statement Data Preview ({previewRows.length} rows parsed)
              </span>
              <span className="text-[#68726d]">
                Selected to import: <strong>{importableRows.length}</strong> · Total:{" "}
                <strong className="text-[#087f70]">
                  {formatMoney(totalImportSum, activeCard.currency)}
                </strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400 bg-white">
                    <th className="py-2.5 px-3 w-8" />
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Merchant &amp; Description</th>
                    <th className="py-2.5 px-3">Statement Ref</th>
                    <th className="py-2.5 px-3">Subscription / Validation</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {previewRows.map((row) => {
                    const checked =
                      !row.isDuplicateRef && !uncheckedIds.has(row.tempId);
                    return (
                      <tr
                        key={row.tempId}
                        className={
                          row.isDuplicateRef
                            ? "bg-amber-50/40 text-gray-400"
                            : "bg-white hover:bg-[#f7fbfa]"
                        }
                      >
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            disabled={row.isDuplicateRef}
                            checked={checked}
                            onChange={(e) => {
                              setUncheckedIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.delete(row.tempId);
                                else next.add(row.tempId);
                                return next;
                              });
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.chargeDate}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#10231d]">
                            {row.merchantName}
                          </p>
                          <p className="text-[11px] text-gray-500">{row.description}</p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          {row.statementReference}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.isDuplicateRef ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                              <AlertCircle className="w-3 h-3" />
                              Duplicate Ref · Auto-Skipped
                            </span>
                          ) : row.matchedSubscriptionLabel ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              Matches: {row.matchedSubscriptionLabel}
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600">
                              One-off Card Charge
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[#10231d]">
                          {formatMoney(row.amount, row.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={importableRows.length === 0}
            onClick={() => {
              onConfirmImport(activeCard.id, importableRows);
              onOpenChange(false);
            }}
            className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
            Import {importableRows.length} Transaction
            {importableRows.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
