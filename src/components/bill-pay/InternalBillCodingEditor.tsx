"use client";

import { useState } from "react";
import { useDebounce } from "use-debounce";
import { toast } from "sonner";
import { Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatAmountWithCommas,
  stripAmountCommas,
} from "@/components/bill-pay/recurring-schedule-helpers";
import { formatCurrency } from "@/features/bill-pay/recurring/format";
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
    initialLines?.length
      ? initialLines
      : [{ ledgerAccountId: "", amount, description: "Service" }],
  );
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const [page, setPage] = useState(1);
  const accounts = useInternalBillCodingAccounts(billId, debouncedSearch, page);
  const save = useSaveInternalBillCoding();
  const options = accounts.data?.data || [];

  const targetTotal = Number(amount) || 0;
  const allocatedTotal = lines.reduce(
    (sum, line) => sum + (Number(line.amount) || 0),
    0,
  );
  const diff = Number((targetTotal - allocatedTotal).toFixed(4));
  const isBalanced = Math.abs(diff) < 0.0001;

  function edit(
    index: number,
    field: keyof InternalBillCodingLine,
    value: string,
  ) {
    setLines((current) =>
      current.map((line, at) =>
        at === index ? { ...line, [field]: value } : line,
      ),
    );
  }

  async function submit() {
    try {
      await save.mutateAsync({ id: billId, lines, expectedVersion: version });
      toast.success("Accounting coding saved");
    } catch {
      toast.error(
        "Could not save coding. Check accounts, amounts, and the current bill version.",
      );
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#10231d]">
            Finance accounting coding
          </h2>
          <p className="mt-1 text-xs text-[#68726d]">
            Allocate positive lines totaling{" "}
            <strong className="text-[#10231d]">
              {formatCurrency(amount, currency)}
            </strong>{" "}
            before submission.
          </p>
        </div>
        <div
          className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
            isBalanced
              ? "border-[#c8ece4] bg-[#f0faf8] text-[#087f70]"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          {isBalanced
            ? `Balanced · ${formatCurrency(allocatedTotal, currency)}`
            : `Allocated ${formatCurrency(allocatedTotal, currency)} (${diff > 0 ? `${formatCurrency(diff, currency)} remaining` : `${formatCurrency(Math.abs(diff), currency)} over`})`}
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search GL accounts by code or name…"
          aria-label="Search accounting accounts"
          className="h-9.5 w-full rounded-[10px] border border-black/10 bg-[#fbfcfb] pl-9 pr-3 text-xs text-[#10231d] placeholder:text-gray-400 focus:border-[#087f70] focus:outline-none"
        />
      </div>

      {accounts.isError && (
        <button
          type="button"
          onClick={() => void accounts.refetch()}
          className="text-xs font-semibold text-red-600 underline"
        >
          Could not load accounts. Try again
        </button>
      )}

      <div className="space-y-2.5">
        {lines.map((line, index) => (
          <div
            key={index}
            className="grid gap-2.5 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-3 sm:grid-cols-[minmax(0,1.2fr)_140px_minmax(0,1fr)_auto] items-center"
          >
            <Select
              value={line.ledgerAccountId}
              onValueChange={(val) => edit(index, "ledgerAccountId", val)}
            >
              <SelectTrigger
                aria-label={`Account for coding line ${index + 1}`}
                className="h-9.5 w-full rounded-[10px] border-black/10 bg-white text-xs"
              >
                <SelectValue placeholder="Select GL account" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {line.ledgerAccountId &&
                  !options.some(
                    (account) =>
                      account.ledgerAccountId === line.ledgerAccountId,
                  ) && (
                    <SelectItem value={line.ledgerAccountId}>
                      {line.ledgerAccountId.slice(0, 8)} · selected
                    </SelectItem>
                  )}
                {options.map((account) => (
                  <SelectItem
                    key={account.ledgerAccountId}
                    value={account.ledgerAccountId}
                  >
                    {account.code} · {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <input
              type="text"
              inputMode="decimal"
              value={line.amount ? formatAmountWithCommas(line.amount) : ""}
              onChange={(event) => {
                const raw = stripAmountCommas(event.target.value);
                if (raw === "" || /^[0-9]+(\.[0-9]{0,4})?$/.test(raw)) {
                  edit(index, "amount", raw);
                }
              }}
              aria-label={`Amount for coding line ${index + 1}`}
              placeholder="Amount"
              className="h-9.5 min-w-0 rounded-[10px] border border-black/10 bg-white px-3 text-xs font-semibold text-[#10231d] focus:border-[#087f70] focus:outline-none"
            />

            <input
              type="text"
              value={line.description}
              onChange={(event) =>
                edit(index, "description", event.target.value)
              }
              aria-label={`Description for coding line ${index + 1}`}
              placeholder="Line description"
              className="h-9.5 min-w-0 rounded-[10px] border border-black/10 bg-white px-3 text-xs text-[#10231d] focus:border-[#087f70] focus:outline-none"
            />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={lines.length === 1}
              onClick={() =>
                setLines((current) => current.filter((_, at) => at !== index))
              }
              className="h-9 w-9 p-0 text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"
              aria-label={`Remove line ${index + 1}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={lines.length >= 20}
          onClick={() =>
            setLines((current) => [
              ...current,
              { ledgerAccountId: "", amount: "", description: "" },
            ])
          }
          className="h-9 gap-1.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#087f70]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add coding line
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={() => void submit()}
          disabled={
            save.isPending ||
            accounts.isError ||
            lines.some((line) => !line.ledgerAccountId)
          }
          className="h-9 rounded-[10px] bg-[#087f70] px-4 text-xs font-semibold text-white hover:bg-[#076b5e]"
        >
          {save.isPending ? "Saving…" : "Save coding"}
        </Button>

        {(accounts.data?.meta.totalPages || 0) > 1 && (
          <div className="ml-auto flex items-center gap-2 text-[#68726d]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="h-8 rounded-lg border-black/10 text-xs"
            >
              Previous
            </Button>
            <span>
              Page {page} of {accounts.data?.meta.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= (accounts.data?.meta.totalPages || 1)}
              onClick={() => setPage(page + 1)}
              className="h-8 rounded-lg border-black/10 text-xs"
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
