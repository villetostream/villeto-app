"use client";

import { Button } from "@/components/ui/button";

type Master = { vendorId: string; legalName: string };
export function SupplierMasterChoice({ choice, selected, loading, unavailable, candidates, onChange }: {
  choice: string;
  selected?: Master;
  loading: boolean;
  unavailable: boolean;
  candidates: Master[];
  onChange: (value: string) => void;
}) {
  if (!choice && candidates.length === 0) return null;
  const options = selected && !candidates.some((item) => item.vendorId === selected.vendorId)
    ? [selected, ...candidates] : candidates;
  return (
    <div className="space-y-2 rounded border p-3">
      {choice && <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Supplier master choice</p>
          {choice === "distinct" ? <p className="text-sm">Confirmed as a distinct business</p>
            : loading ? <p role="status" className="text-sm">Loading selected supplier master…</p>
            : unavailable ? <p role="alert" className="text-sm text-red-700">Selected supplier master is unavailable. Clear this choice before continuing.</p>
            : <p className="text-sm">{selected?.legalName} <span className="text-xs text-muted-foreground">{choice}</span></p>}
        </div>
        <Button type="button" variant="outline" onClick={() => onChange("")}>Clear master choice</Button>
      </div>}
      {candidates.length > 0 && <div>
        <label htmlFor="supplier-master-choice" className="text-sm font-medium">Supplier master match</label>
        <select id="supplier-master-choice" value={choice} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded border p-2 text-sm">
          <option value="">Choose an existing supplier or create a distinct business</option>
          {options.map((match) => <option key={match.vendorId} value={match.vendorId}>{match.legalName}</option>)}
          <option value="distinct">This is a distinct business</option>
        </select>
      </div>}
    </div>
  );
}
