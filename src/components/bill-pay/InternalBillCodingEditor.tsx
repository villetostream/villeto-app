"use client";

import { useState } from "react";
import { useDebounce } from "use-debounce";
import { toast } from "sonner";
import {
  useInternalBillCodingAccounts,
  useSaveInternalBillCoding,
  type InternalBillCodingLine,
} from "@/queries/bill-pay/internal-bills";

interface Props {
  billId: string;
  version: number;
  amount: string;
  currency: string;
  initialLines: InternalBillCodingLine[] | null;
}

export function InternalBillCodingEditor({
  billId,
  version,
  amount,
  currency,
  initialLines,
}: Props) {
  const [lines, setLines] = useState<InternalBillCodingLine[]>(
    initialLines?.length ? initialLines : [{ ledgerAccountId: "", amount, description: "Service" }],
  );
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const [page, setPage] = useState(1);
  const accounts = useInternalBillCodingAccounts(billId, debouncedSearch, page);
  const save = useSaveInternalBillCoding();
  const options = accounts.data?.data || [];

  function edit(index: number, field: keyof InternalBillCodingLine, value: string) {
    setLines((current) => current.map((line, at) =>
      at === index ? { ...line, [field]: value } : line,
    ));
  }

  async function submit() {
    try {
      await save.mutateAsync({ id: billId, lines, expectedVersion: version });
      toast.success("Accounting coding saved");
    } catch {
      toast.error("Could not save coding. Check accounts, amounts, and the current bill version.");
    }
  }

  return (
    <section className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <h2 className="text-sm font-bold text-[#10231d]">Finance accounting coding</h2>
      <p className="mt-1 text-xs text-gray-600">
        Choose active expense accounts and, when applicable, the input tax account.
        Positive lines must total {amount} {currency} before submission.
      </p>
      <input
        type="search"
        value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(1); }}
        placeholder="Search accounts by code or name"
        aria-label="Search accounting accounts"
        className="mt-4 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs"
      />
      {accounts.isError && (
        <button type="button" onClick={() => void accounts.refetch()} className="mt-2 text-xs font-semibold text-red-600 underline">
          Could not load accounts. Try again
        </button>
      )}
      <div className="mt-4 space-y-3">
        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 rounded-lg border border-gray-100 p-3 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1fr)_auto]">
            <select
              value={line.ledgerAccountId}
              onChange={(event) => edit(index, "ledgerAccountId", event.target.value)}
              aria-label={`Account for coding line ${index + 1}`}
              className="min-w-0 rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs"
            >
              <option value="">Select account</option>
              {line.ledgerAccountId && !options.some((account) => account.ledgerAccountId === line.ledgerAccountId) && (
                <option value={line.ledgerAccountId}>{line.ledgerAccountId.slice(0, 8)} · selected</option>
              )}
              {options.map((account) => (
                <option key={account.ledgerAccountId} value={account.ledgerAccountId}>
                  {account.code} · {account.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="decimal"
              value={line.amount}
              onChange={(event) => edit(index, "amount", event.target.value)}
              aria-label={`Amount for coding line ${index + 1}`}
              className="min-w-0 rounded-lg border border-gray-200 px-2 py-2 text-xs"
            />
            <input
              type="text"
              value={line.description}
              onChange={(event) => edit(index, "description", event.target.value)}
              aria-label={`Description for coding line ${index + 1}`}
              className="min-w-0 rounded-lg border border-gray-200 px-2 py-2 text-xs"
            />
            <button type="button" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, at) => at !== index))} className="text-xs font-semibold text-red-600 disabled:opacity-40">
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        <button type="button" disabled={lines.length >= 20} onClick={() => setLines((current) => [...current, { ledgerAccountId: "", amount: "", description: "" }])} className="font-semibold text-[#087f70] disabled:opacity-40">
          Add coding line
        </button>
        <button type="button" onClick={() => void submit()} disabled={save.isPending || accounts.isError || lines.some((line) => !line.ledgerAccountId)} className="rounded-lg bg-[#087f70] px-3 py-2 font-semibold text-white disabled:opacity-50">
          {save.isPending ? "Saving…" : "Save coding"}
        </button>
        {(accounts.data?.meta.totalPages || 0) > 1 && (
          <div className="ml-auto flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="disabled:opacity-40">Previous</button>
            <span>Page {page} of {accounts.data?.meta.totalPages}</span>
            <button type="button" disabled={page >= (accounts.data?.meta.totalPages || 1)} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Next</button>
          </div>
        )}
      </div>
    </section>
  );
}
