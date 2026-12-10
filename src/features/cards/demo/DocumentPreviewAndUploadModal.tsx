"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileText, Upload } from "lucide-react";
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
import type { DemoCardTransaction, DemoIntakeDocument } from "./types";

function formatMoney(amount: number, currency: "USD" | "NGN" | "GHS" = "USD") {
  const locale = currency === "NGN" ? "en-NG" : currency === "GHS" ? "en-GH" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function DocumentVisualPreviewModal({
  doc,
  open,
  onOpenChange,
}: {
  doc: DemoIntakeDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!doc) return null;
  const isPaidReceipt =
    doc.docKind === "receipt" ||
    doc.summaryNote.toLowerCase().includes("paid") ||
    doc.summaryNote.toLowerCase().includes("linked");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl rounded-2xl max-h-[90vh] overflow-hidden p-0 gap-0">
        <div className="flex flex-col max-h-[90vh]">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-black/[0.06] shrink-0 text-left">
            <DialogTitle className="text-base font-bold text-[#10231d]">
              Document Preview · {doc.filename}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              Visual invoice/receipt preview alongside extracted classification metadata.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overflow-x-hidden modal-scrollbar px-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* Simulated Rendered PDF Sheet */}
          <div className="md:col-span-3 rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-gray-100 pb-3">
              <div>
                <p className="text-sm font-extrabold text-[#10231d]">{doc.vendorName}</p>
                <p className="text-[11px] text-gray-400">{doc.senderEmail}</p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                  doc.docKind === "credit_note"
                    ? "bg-purple-50 text-purple-700 border border-purple-200"
                    : isPaidReceipt
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {doc.docKind === "credit_note"
                  ? "CREDIT MEMO"
                  : isPaidReceipt
                  ? "PAID · CARD RECEIPT"
                  : "TAX INVOICE"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <p className="text-gray-400">Bill To</p>
                <p className="font-semibold text-gray-800">Villeto Corporate Entity</p>
              </div>
              <div className="text-right">
                <p className="text-gray-400">Reference #</p>
                <p className="font-mono font-semibold text-gray-800">
                  {doc.invoiceNumber}
                </p>
                <p className="text-gray-400 mt-0.5">Period: {doc.billingCycle}</p>
              </div>
            </div>

            <div className="border-t border-b border-gray-100 py-3 space-y-2">
              <div className="flex justify-between text-[11px] text-gray-400 font-semibold uppercase">
                <span>Description</span>
                <span>Amount</span>
              </div>
              <div className="flex justify-between text-gray-800 font-medium">
                <span>{doc.subject}</span>
                <span>
                  {doc.docKind === "credit_note" ? "-" : ""}
                  {formatMoney(doc.amount, doc.currency)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-gray-500">{doc.summaryNote}</span>
              <div className="text-right">
                <p className="text-[10px] uppercase text-gray-400 font-semibold">Total</p>
                <p className="text-base font-extrabold text-[#10231d]">
                  {doc.docKind === "credit_note" ? "-" : ""}
                  {formatMoney(doc.amount, doc.currency)}
                </p>
              </div>
            </div>
          </div>

          {/* Extracted Structured Fields */}
          <div className="md:col-span-2 rounded-xl bg-[#f8fbfa] border border-black/[0.06] p-4 space-y-3 text-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f70]">
              Extracted Metadata
            </p>
            <div className="space-y-2 text-[11px]">
              <div>
                <span className="text-gray-400 block">Document Type</span>
                <span className="font-semibold capitalize text-gray-900">
                  {doc.docKind.replace("_", " ")}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Sender Domain</span>
                <span className="font-mono text-gray-900">
                  @{doc.senderEmail.split("@")[1] || "vendor.com"}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Normalized Ref #</span>
                <span className="font-mono font-semibold text-gray-900">
                  {doc.invoiceNumber.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Settlement Evidence</span>
                <span className="text-gray-800">{doc.summaryNote}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Matching Guidance</span>
                <span className="text-[#087f70] font-medium">{doc.matchHint}</span>
              </div>
            </div>
          </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t border-black/[0.06] bg-white shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
            >
              Close Preview
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const SAMPLE_TEMPLATES = [
  {
    key: "supabase",
    label: "Sample: Supabase Paid Card Receipt ($125)",
    docKind: "receipt" as const,
    vendorName: "Supabase Inc.",
    senderEmail: "billing@supabase.com",
    filename: "supabase-dec-receipt-4821.pdf",
    invoiceNumber: "SUP-2026-1299",
    billingCycle: "2026-12",
    amount: 125,
    currency: "USD" as const,
    summaryNote: "Paid automatically via Visa •••• 4821 · Balance due $0.00",
  },
  {
    key: "github",
    label: "Sample: GitHub Enterprise Tax Invoice ($525)",
    docKind: "invoice" as const,
    vendorName: "GitHub Inc.",
    senderEmail: "billing@github.com",
    filename: "github-enterprise-dec-2026.pdf",
    invoiceNumber: "GH-884120",
    billingCycle: "2026-12",
    amount: 525,
    currency: "USD" as const,
    summaryNote: "Charged to Corporate Mastercard · 25 Enterprise Cloud seats",
  },
  {
    key: "te_hotel",
    label: "Sample: Hotel / Flight T&E Receipt (₦185,000)",
    docKind: "receipt" as const,
    vendorName: "Arik Air Corporate",
    senderEmail: "eticket@arikair.com",
    filename: "arik-air-shuttle-receipt.pdf",
    invoiceNumber: "ARK-77419",
    billingCycle: "2026-12",
    amount: 185000,
    currency: "NGN" as const,
    summaryNote: "Paid via Villeto Corporate Card · Domestic Executive Shuttle",
  },
];

export function UploadReceiptOrInvoiceModal({
  open,
  onOpenChange,
  targetTransaction,
  existingUnlinkedDocs,
  onLinkExistingDoc,
  onUploadNewDoc,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetTransaction?: DemoCardTransaction | null;
  existingUnlinkedDocs: DemoIntakeDocument[];
  onLinkExistingDoc?: (docId: string, txId: string) => void;
  onUploadNewDoc: (input: {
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
  }) => void;
}) {
  const [mode, setMode] = useState<"upload" | "pick_inbox">(
    targetTransaction && existingUnlinkedDocs.length > 0 ? "pick_inbox" : "upload",
  );
  const [selectedExistingDocId, setSelectedExistingDocId] = useState<string>(
    existingUnlinkedDocs[0]?.id || "",
  );

  const [docKind, setDocKind] = useState<"invoice" | "receipt" | "credit_note">(
    "receipt",
  );
  const [vendorName, setVendorName] = useState(
    targetTransaction?.merchantName || SAMPLE_TEMPLATES[0].vendorName,
  );
  const [senderEmail, setSenderEmail] = useState(SAMPLE_TEMPLATES[0].senderEmail);
  const [filename, setFilename] = useState(SAMPLE_TEMPLATES[0].filename);
  const [invoiceNumber, setInvoiceNumber] = useState(
    SAMPLE_TEMPLATES[0].invoiceNumber,
  );
  const [billingCycle, setBillingCycle] = useState(
    targetTransaction?.cycleKey || "2026-12",
  );
  const [amount, setAmount] = useState(
    String(targetTransaction?.amount || SAMPLE_TEMPLATES[0].amount),
  );
  const [currency, setCurrency] = useState<"USD" | "NGN" | "GHS">(
    targetTransaction?.currency || SAMPLE_TEMPLATES[0].currency,
  );
  const [summaryNote, setSummaryNote] = useState(SAMPLE_TEMPLATES[0].summaryNote);

  function applyTemplate(key: string) {
    const tpl = SAMPLE_TEMPLATES.find((t) => t.key === key);
    if (!tpl) return;
    setDocKind(tpl.docKind);
    setVendorName(tpl.vendorName);
    setSenderEmail(tpl.senderEmail);
    setFilename(tpl.filename);
    setInvoiceNumber(tpl.invoiceNumber);
    setBillingCycle(tpl.billingCycle);
    setAmount(String(tpl.amount));
    setCurrency(tpl.currency);
    setSummaryNote(tpl.summaryNote);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    toast.success(`Loaded ${file.name} and extracted receipt metadata`);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === "pick_inbox" && targetTransaction && selectedExistingDocId) {
      onLinkExistingDoc?.(selectedExistingDocId, targetTransaction.id);
      onOpenChange(false);
      return;
    }

    onUploadNewDoc({
      docKind,
      vendorName: vendorName.trim() || "Vendor",
      senderEmail: senderEmail.trim() || "billing@vendor.com",
      filename: filename.trim() || "uploaded-receipt.pdf",
      invoiceNumber: invoiceNumber.trim() || "INV-2026-01",
      billingCycle: billingCycle.trim() || "2026-12",
      amount: Number(amount) || 0,
      currency,
      summaryNote: summaryNote.trim() || "Uploaded supporting receipt",
      linkDirectlyToTxId: targetTransaction?.id || null,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl rounded-2xl max-h-[90vh] overflow-hidden p-0 gap-0">
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[90vh]">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-black/[0.06] shrink-0 text-left">
            <DialogTitle className="text-base font-bold text-[#10231d]">
              {targetTransaction
                ? `Attach Receipt · ${targetTransaction.merchantName} (${formatMoney(
                    targetTransaction.amount,
                    targetTransaction.currency,
                  )})`
                : "Upload Invoice or Card Receipt"}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#68726d]">
              {targetTransaction
                ? "Match an existing document from Inbox or upload a new receipt PDF/image directly to reconcile this charge."
                : "Upload a PDF/image or load a sample vendor document to preview OCR extraction before adding to Inbox."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overflow-x-hidden modal-scrollbar px-6 py-4 space-y-3.5 text-xs">
            {targetTransaction && existingUnlinkedDocs.length > 0 && (
              <div className="inline-flex p-1 bg-[#f3f4f6] rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => setMode("pick_inbox")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    mode === "pick_inbox"
                      ? "bg-white text-[#10231d] shadow-xs"
                      : "text-gray-500"
                  }`}
                >
                  Match from Inbox ({existingUnlinkedDocs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMode("upload")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    mode === "upload"
                      ? "bg-white text-[#10231d] shadow-xs"
                      : "text-gray-500"
                  }`}
                >
                  Upload New File
                </button>
              </div>
            )}
          {mode === "pick_inbox" && targetTransaction ? (
            <div className="space-y-2">
              {existingUnlinkedDocs.map((d) => (
                <label
                  key={d.id}
                  className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer ${
                    selectedExistingDocId === d.id
                      ? "border-[#087f70] bg-[#f0faf8]"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="inbox_doc"
                      checked={selectedExistingDocId === d.id}
                      onChange={() => setSelectedExistingDocId(d.id)}
                    />
                    <div>
                      <p className="font-semibold text-[#10231d]">
                        {d.vendorName} · {d.invoiceNumber}
                      </p>
                      <p className="text-[11px] text-gray-500">{d.filename}</p>
                    </div>
                  </div>
                  <span className="font-bold">
                    {formatMoney(d.amount, d.currency)}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#f8fbfa] border border-black/[0.06]">
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#087f70]" />
                  <span>Choose PDF / Image</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <Select onValueChange={applyTemplate}>
                  <SelectTrigger className="h-8 w-64 rounded-lg bg-white text-xs">
                    <SelectValue placeholder="Load sample document preview…" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    {SAMPLE_TEMPLATES.map((t) => (
                      <SelectItem key={t.key} value={t.key} className="text-xs">
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Live Document Mini-Preview */}
              <div className="p-3.5 rounded-xl border border-emerald-200/70 bg-emerald-50/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-[#087f70]" />
                  <div>
                    <p className="font-bold text-[#10231d]">{filename}</p>
                    <p className="text-[11px] text-[#68726d]">
                      {vendorName} · Ref {invoiceNumber} · {summaryNote}
                    </p>
                  </div>
                </div>
                <span className="font-extrabold text-sm text-[#087f70]">
                  {formatMoney(Number(amount) || 0, currency)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Vendor Name *</label>
                  <input
                    type="text"
                    required
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Document Type</label>
                  <Select
                    value={docKind}
                    onValueChange={(v) =>
                      setDocKind(v as "invoice" | "receipt" | "credit_note")
                    }
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="receipt">Paid Card Receipt</SelectItem>
                      <SelectItem value="invoice">Vendor Tax Invoice</SelectItem>
                      <SelectItem value="credit_note">Credit Note / Refund</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Invoice / Receipt #</label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Amount *</label>
                  <input
                    type="number"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Currency</label>
                  <Select
                    value={currency}
                    onValueChange={(v) => setCurrency(v as "USD" | "NGN" | "GHS")}
                  >
                    <SelectTrigger className="h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="NGN">NGN</SelectItem>
                      <SelectItem value="GHS">GHS</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          )}

          </div>

          <DialogFooter className="px-6 py-4 border-t border-black/[0.06] bg-white shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-xl bg-[#087f70] hover:bg-[#076a5e] text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
              {targetTransaction ? "Attach & Reconcile Charge" : "Upload to Inbox"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
