"use client";

import { AlertCircle, Building2, CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Master = { vendorId: string; legalName: string };

export function SupplierMasterChoice({
  choice,
  selected,
  loading,
  unavailable,
  candidates,
  onChange,
}: {
  choice: string;
  selected?: Master;
  loading: boolean;
  unavailable: boolean;
  candidates: Master[];
  onChange: (value: string) => void;
}) {
  if (!choice && candidates.length === 0) return null;

  const options =
    selected && !candidates.some((item) => item.vendorId === selected.vendorId)
      ? [selected, ...candidates]
      : candidates;

  return (
    <div
      className={`space-y-3 rounded-[12px] border p-4 ${
        unavailable
          ? "border-rose-200 bg-rose-50/70"
          : choice
            ? "border-[#c8ece4] bg-[#f0faf8]/70"
            : "border-black/[0.08] bg-[#f8fafa]"
      }`}
    >
      {choice && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[12px] font-bold text-[#10231d]">
              Supplier master choice
            </p>
            {choice === "distinct" ? (
              <p className="flex items-center gap-1.5 text-[12px] font-medium text-[#087f70]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Confirmed as a distinct business</span>
              </p>
            ) : loading ? (
              <p
                role="status"
                className="flex items-center gap-1.5 text-[12px] text-[#52605b]"
              >
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#087f70]" />
                <span>Loading selected supplier master…</span>
              </p>
            ) : unavailable ? (
              <p
                role="alert"
                className="flex items-start gap-1.5 text-[12px] font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>
                  Selected supplier master is unavailable. Clear this choice
                  before continuing.
                </span>
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#10231d]">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#087f70]" />
                <span className="font-semibold">{selected?.legalName}</span>
                <span className="rounded-md bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-[#68726d] border border-black/[0.06]">
                  {choice}
                </span>
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange("")}
            className="h-8 shrink-0 gap-1 rounded-[8px] border-black/[0.1] bg-white px-2.5 text-[12px] font-medium text-[#303834] hover:bg-[#f5f7f6]"
          >
            <X className="h-3.5 w-3.5" />
            Clear master choice
          </Button>
        </div>
      )}

      {candidates.length > 0 && (
        <div className="space-y-1.5">
          <Label
            htmlFor="supplier-master-choice"
            className="text-[12px] font-semibold text-[#10231d]"
          >
            Supplier master match
          </Label>
          <Select value={choice || undefined} onValueChange={onChange}>
            <SelectTrigger
              id="supplier-master-choice"
              className="h-10 w-full rounded-[10px] border-black/[0.08] bg-white text-[13px]"
            >
              <SelectValue placeholder="Choose an existing supplier or create a distinct business" />
            </SelectTrigger>
            <SelectContent className="rounded-[10px]">
              {options.map((match) => (
                <SelectItem
                  key={match.vendorId}
                  value={match.vendorId}
                  className="text-[13px]"
                >
                  {match.legalName}
                </SelectItem>
              ))}
              <SelectItem value="distinct" className="text-[13px] font-medium">
                This is a distinct business
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}
