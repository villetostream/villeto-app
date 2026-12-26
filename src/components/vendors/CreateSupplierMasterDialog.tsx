"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { asRecord, getApiErrorMessage, getApiErrorResponseData } from "@/lib/types/api-error";
import { invalidateVendorManagement } from "@/queries/vendors/cache";
import { toast } from "sonner";

type Master = { vendorId: string; legalName: string };
export function CreateSupplierMasterDialog({ open, onClose, onCreated }: {
  open: boolean; onClose: () => void; onCreated: (master: Master) => void;
}) {
  const axios = useAxios();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [matches, setMatches] = useState<Master[]>([]);
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: async (choice: { vendorId?: string; createDistinctVendor?: boolean }) =>
      (await axios.post("/vendor-network/administration/vendors", { name: name.trim(), ...choice }, { _skipErrorToast: true })).data.data as Master,
    onSuccess: (master) => {
      void invalidateVendorManagement(client);
      onCreated(master);
      close();
      toast.success("Supplier master saved.");
    },
    onError: (reason) => {
      const payload = getApiErrorResponseData(reason);
      const detail = asRecord(payload.data ?? payload);
      if (detail.code === "SUPPLIER_MASTER_MATCH" && Array.isArray(detail.candidates)) {
        setMatches(detail.candidates.flatMap((candidate) => {
          const row = asRecord(candidate);
          return typeof row.vendorId === "string" && typeof row.legalName === "string"
            ? [{ vendorId: row.vendorId, legalName: row.legalName }] : [];
        }));
        setError("Choose an existing master or confirm this is a distinct business.");
      } else setError(getApiErrorMessage(reason, "Could not save the supplier master."));
    },
  });
  function close() {
    setName(""); setMatches([]); setError(""); create.reset(); onClose();
  }
  return <Dialog open={open} onOpenChange={(value) => { if (!value && !create.isPending) close(); }}>
    <DialogContent>
      <DialogHeader><DialogTitle>Create supplier master</DialogTitle>
        <DialogDescription>Start with the supplier’s name. You can set up contact details, legal entities and registration later.</DialogDescription>
      </DialogHeader>
      <form onSubmit={(event) => { event.preventDefault(); setError(""); create.mutate({}); }} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="supplier-master-name">Supplier name</Label>
          <Input id="supplier-master-name" value={name} required maxLength={180} disabled={create.isPending} onChange={(event) => { setName(event.target.value); setMatches([]); setError(""); }} />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {matches.length > 0 && <div className="space-y-3">
          {matches.map((match) => <div key={match.vendorId} className="flex items-center justify-between gap-3 rounded border p-3">
            <div><p className="text-sm font-medium">{match.legalName}</p><p className="text-xs text-muted-foreground">{match.vendorId}</p></div>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={() => create.mutate({ vendorId: match.vendorId })}>Use existing master</Button>
          </div>)}
          <Button type="button" variant="outline" disabled={create.isPending} onClick={() => create.mutate({ createDistinctVendor: true })}>This is a distinct business</Button>
        </div>}
        <DialogFooter><Button type="button" variant="outline" disabled={create.isPending} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={!name.trim() || create.isPending || matches.length > 0}>{create.isPending ? "Saving…" : "Create master"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
