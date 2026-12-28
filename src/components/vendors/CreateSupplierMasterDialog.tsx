"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Building2, CheckCircle2, Loader2, Plus } from "lucide-react";
import { useAxios } from "@/hooks/useAxios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  asRecord,
  getApiErrorMessage,
  getApiErrorResponseData,
} from "@/lib/types/api-error";
import { invalidateVendorManagement } from "@/queries/vendors/cache";
import { toast } from "sonner";

type Master = { vendorId: string; legalName: string };

export function CreateSupplierMasterDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (master: Master) => void;
}) {
  const axios = useAxios();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [matches, setMatches] = useState<Master[]>([]);
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: async (choice: {
      vendorId?: string;
      createDistinctVendor?: boolean;
    }) =>
      (
        await axios.post(
          "/vendor-network/administration/vendors",
          { name: name.trim(), ...choice },
          { _skipErrorToast: true },
        )
      ).data.data as Master,
    onSuccess: (master) => {
      void invalidateVendorManagement(client);
      onCreated(master);
      close();
      toast.success("Supplier master saved.");
    },
    onError: (reason) => {
      const payload = getApiErrorResponseData(reason);
      const detail = asRecord(payload.data ?? payload);
      if (
        detail.code === "SUPPLIER_MASTER_MATCH" &&
        Array.isArray(detail.candidates)
      ) {
        setMatches(
          detail.candidates.flatMap((candidate) => {
            const row = asRecord(candidate);
            return typeof row.vendorId === "string" &&
              typeof row.legalName === "string"
              ? [{ vendorId: row.vendorId, legalName: row.legalName }]
              : [];
          }),
        );
        setError(
          "Choose an existing master or confirm this is a distinct business.",
        );
      } else {
        setError(
          getApiErrorMessage(reason, "Could not save the supplier master."),
        );
      }
    },
  });

  function close() {
    setName("");
    setMatches([]);
    setError("");
    create.reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !create.isPending) close();
      }}
    >
      <DialogContent className="sm:max-w-lg w-[95vw] rounded-[16px] p-0 overflow-hidden">
        <DialogHeader className="space-y-1.5 border-b border-black/[0.06] bg-white px-6 pt-6 pb-4">
          <div className="flex items-center gap-3 pr-8">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f6f2] text-[#087f70]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-[16px] font-bold text-[#10231d]">
                Create supplier master
              </DialogTitle>
              <DialogDescription className="text-[12px] text-[#68726d]">
                Start with the supplier’s name. You can set up contact details,
                legal entities and registration later.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            create.mutate({});
          }}
        >
          <div className="space-y-4 px-6 py-5">
            <div className="space-y-1.5">
              <Label
                htmlFor="supplier-master-name"
                className="text-[12px] font-semibold text-[#10231d]"
              >
                Supplier name <span className="text-[#d33d44]">*</span>
              </Label>
              <Input
                id="supplier-master-name"
                value={name}
                required
                maxLength={180}
                disabled={create.isPending}
                placeholder="e.g. Acme Industrial Supplies Ltd"
                onChange={(event) => {
                  setName(event.target.value);
                  setMatches([]);
                  setError("");
                }}
                className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px] placeholder:text-[#98a09c] focus-visible:border-[#087f70] focus-visible:ring-[#087f70]/15"
              />
            </div>

            {error && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-[10px] border px-3.5 py-2.5 text-[12px] ${
                  matches.length > 0
                    ? "border-amber-200 bg-amber-50/80 text-amber-900"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {matches.length > 0 && (
              <div className="space-y-2.5 rounded-[12px] border border-black/[0.08] bg-[#f8fafa] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#68726d]">
                  Possible existing masters
                </p>
                <div className="space-y-2">
                  {matches.map((match) => (
                    <div
                      key={match.vendorId}
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-black/[0.06] bg-white p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[#10231d]">
                          {match.legalName}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#68726d]">
                          {match.vendorId}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={create.isPending}
                        onClick={() =>
                          create.mutate({ vendorId: match.vendorId })
                        }
                        className="h-8 shrink-0 gap-1.5 rounded-[8px] border-[#087f70]/30 bg-[#f0faf8] text-[12px] font-semibold text-[#087f70] hover:bg-[#e7f6f2]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Use existing master
                      </Button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={create.isPending}
                  onClick={() => create.mutate({ createDistinctVendor: true })}
                  className="h-9 w-full rounded-[8px] border-black/[0.1] bg-white text-[12px] font-semibold text-[#10231d] hover:bg-[#f5f7f6]"
                >
                  This is a distinct business
                </Button>
              </div>
            )}
          </div>

          <DialogFooter className="border-t border-black/[0.06] bg-[#fafbfb] px-6 py-4 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={create.isPending}
              onClick={close}
              className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px] font-medium text-[#303834] hover:bg-[#f5f7f6]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || create.isPending || matches.length > 0}
              className="h-10 gap-1.5 rounded-[10px] bg-[#087f70] px-4 text-[13px] font-semibold text-white hover:bg-[#076b5e]"
            >
              {create.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Create master
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
