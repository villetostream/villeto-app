"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { invoiceFileError } from "./submission";
import type { ManualBillEditorState } from "./useManualBillEditor";

export function ManualBillAttachment({
  editor,
}: {
  editor: ManualBillEditorState;
}) {
  const [selectionError, setSelectionError] = useState<string | null>(null);
  return (
    <section
      aria-labelledby="bill-document-heading"
      className="space-y-3 rounded-[12px] border border-black/[0.08] bg-white p-4"
    >
      <div>
        <h3
          id="bill-document-heading"
          className="text-[13px] font-bold text-[#10231d]"
        >
          Invoice document{" "}
          {editor.purchaseOrderId
            ? "(optional for a PO-linked bill)"
            : "(required to submit)"}
        </h3>
        <p id="bill-document-help" className="mt-1 text-[12px] text-[#68726d]">
          {editor.purchaseOrderId
            ? "This bill is linked to a purchase order and can be submitted without an invoice document."
            : editor.hasCleanDocument
              ? "A clean invoice document is already attached. You may add another document."
              : "Attach a PDF, JPG, or PNG up to 15 MB to submit for review. You can save a draft without a document."}
        </p>
      </div>
      {editor.invoiceFile && (
        <div className="flex items-center justify-between gap-3 text-[12px]">
          <span className="min-w-0 break-all text-[#10231d]">
            {editor.invoiceFile.name}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              editor.setInvoiceFile(null);
              setSelectionError(null);
            }}
          >
            Remove attachment
          </Button>
        </div>
      )}
      <label
        htmlFor="bill-invoice-document"
        className="block text-[12px] font-medium text-[#10231d]"
      >
        {editor.invoiceFile
          ? "Replace invoice document"
          : "Choose invoice document"}
      </label>
      <input
        id="bill-invoice-document"
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        aria-describedby="bill-document-help"
        className="block w-full text-[12px]"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          const error = invoiceFileError(file);
          setSelectionError(error);
          if (!error) editor.setInvoiceFile(file);
        }}
      />
      {selectionError && (
        <p role="alert" className="text-[12px] text-red-700">
          {selectionError}
        </p>
      )}
    </section>
  );
}
