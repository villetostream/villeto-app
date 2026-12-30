"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function Pagination({
  total,
  page,
  perPage,
  onPage,
  onPerPage,
  totalPages,
}: {
  total: number;
  page: number;
  perPage: number;
  onPage: (p: number) => void;
  onPerPage: (n: number) => void;
  totalPages?: number;
}) {
  const safePerPage = Math.min(100, Math.max(1, perPage || 20));
  const actualTotalPages = Math.max(
    1,
    totalPages ?? Math.ceil(total / safePerPage),
  );
  const safePage = Math.min(Math.max(1, page), actualTotalPages);
  const start =
    total === 0 ? 0 : Math.min((safePage - 1) * safePerPage + 1, total);
  const end = Math.min(safePage * safePerPage, total);
  const maxVisible = 7;
  const pages: (number | "...")[] = [];
  const pageSizeChoices = Array.from(
    new Set([10, 20, 50, 100, safePerPage]),
  ).sort((a, b) => a - b);

  if (actualTotalPages <= maxVisible) {
    for (let i = 1; i <= actualTotalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (safePage > 3) pages.push("...");
    for (
      let i = Math.max(2, safePage - 1);
      i <= Math.min(actualTotalPages - 1, safePage + 1);
      i++
    ) {
      pages.push(i);
    }
    if (safePage < actualTotalPages - 2) pages.push("...");
    pages.push(actualTotalPages);
  }

  return (
    <div className="p-4 sm:p-5 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 text-[13px] text-[#68726d] bg-white">
      <div className="flex items-center gap-2">
        <span>
          Showing {start}-{end} of {total} entries
        </span>
        <div className="w-18">
          <Select
            value={String(safePerPage)}
            onValueChange={(val) => {
              onPerPage(Math.min(100, Number(val)));
              onPage(1);
            }}
          >
            <SelectTrigger className="h-8 rounded-[8px] border-black/[0.1] text-[12px] bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="min-w-[4.5rem]">
              {pageSizeChoices.map((n) => (
                <SelectItem key={n} value={String(n)} className="text-[12px]">
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-1.5 self-end sm:self-auto">
        <button
          type="button"
          onClick={() => onPage(Math.max(1, safePage - 1))}
          disabled={safePage <= 1}
          className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
        >
          Previous
        </button>

        {pages.map((p, i) =>
          p === "..." ? (
            <span
              key={`ellipsis-${i}`}
              className="w-8 h-8 inline-flex items-center justify-center text-[12px] text-[#84908a]"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p as number)}
              className={`w-8 h-8 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                p === safePage
                  ? "bg-[#00a389] text-white"
                  : "text-[#68726d] hover:bg-[#f5f7f6]"
              }`}
            >
              {p}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPage(Math.min(actualTotalPages, safePage + 1))}
          disabled={safePage >= actualTotalPages}
          className="px-2.5 h-8 rounded-[6px] text-[12px] text-[#68726d] hover:bg-[#f5f7f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
        >
          Next
        </button>
      </div>
    </div>
  );
}
