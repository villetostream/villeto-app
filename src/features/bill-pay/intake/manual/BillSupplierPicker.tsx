"use client";

import { useState } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { ExternalPayeeBillSummary } from "@/queries/bill-pay/invoices";
import { AddExternalSupplierModal } from "../../external-payees/AddExternalSupplierModal";
import { EXTERNAL_SUPPLIER_STATUS_META } from "../../external-payees/status";
import { useExternalPayees, type EligibleInvoiceVendor } from "./queries";

interface Props {
  legalEntityId: string;
  selectedName?: string;
  selectedBadge?: string;
  vendors: EligibleInvoiceVendor[];
  vendorsLoading: boolean;
  vendorError?: string;
  onSelectVendor: (vendor: EligibleInvoiceVendor) => void;
  onSelectExternal: (payee: ExternalPayeeBillSummary) => void;
  /** When true (e.g. recurring bills), only show external suppliers that have a linked vendorId. */
  requireVendorId?: boolean;
  disabled?: boolean;
  placeholder?: string;
  triggerClassName?: string;
}

export function BillSupplierPicker({
  legalEntityId,
  selectedName,
  selectedBadge,
  vendors,
  vendorsLoading,
  vendorError,
  onSelectVendor,
  onSelectExternal,
  requireVendorId = false,
  disabled = false,
  placeholder = "Select a Villeto vendor or external supplier",
  triggerClassName,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalInitialName, setModalInitialName] = useState("");

  const term = search.trim();
  const debouncedSearch = useDebouncedValue(term);
  const payees = useExternalPayees(
    legalEntityId,
    debouncedSearch,
    Boolean(legalEntityId),
  );

  const vendorMatches = vendors.filter((vendor) =>
    vendor.name.toLowerCase().includes(term.toLowerCase()),
  );
  const searchPending = payees.isPending || term !== debouncedSearch;
  const registeredVendorIds = new Set(vendors.map((vendor) => vendor.vendorId));
  // Section 4.1: hide archived suppliers from normal selection;
  // when requireVendorId is set, only include external suppliers linked to a vendorId
  // and avoid duplicating suppliers already present in the registered vendor list.
  const externalMatches = searchPending
    ? []
    : (payees.data?.data ?? []).filter(
        (payee) =>
          payee.status !== "archived" &&
          (!requireVendorId ||
            (Boolean(payee.vendorId) &&
              !registeredVendorIds.has(payee.vendorId as string))),
      );

  function closePicker(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearch("");
    }
  }

  function handleOpenAddModal() {
    setModalInitialName(term);
    closePicker(false);
    setAddModalOpen(true);
  }

  return (
    <>
      <Popover open={open} onOpenChange={closePicker}>
        <PopoverTrigger asChild>
          <Button
            id="bill-vendor"
            type="button"
            variant="outline"
            disabled={!legalEntityId || disabled}
            className={`h-10 w-full justify-between gap-2 rounded-[10px] border-black/[0.08] bg-white px-3 text-[13px] font-normal hover:bg-[#f9fbfa] ${triggerClassName ?? ""}`}
          >
            <span className="truncate text-left text-[#10231d]">
              {selectedName || (
                <span className="text-[#84908a]">{placeholder}</span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              {selectedBadge && (
                <span className="rounded-full bg-[#e7f6f2] px-2 py-0.5 text-[10px] font-semibold text-[#087f70]">
                  {selectedBadge}
                </span>
              )}
              <ChevronDown className="h-4 w-4 text-[#68726d]" />
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] space-y-2.5 rounded-[12px] border-black/[0.08] p-3 shadow-lg"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#84908a]" />
            <Input
              aria-label="Search vendors and external suppliers"
              placeholder="Search by vendor name or email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-9 rounded-[8px] border-black/[0.08] pl-8 text-[12px]"
            />
          </div>

          <div className="max-h-60 space-y-1 overflow-y-auto pr-0.5">
            {vendorsLoading && (
              <p className="px-2 py-1.5 text-[12px] text-[#68726d]">
                Loading Villeto vendors...
              </p>
            )}
            {vendorError && (
              <p role="alert" className="px-2 py-1.5 text-[12px] text-[#d33d44]">
                {vendorError}
              </p>
            )}

            {vendorMatches.map((vendor) => (
              <button
                key={vendor.vendorId}
                type="button"
                className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-[#f0faf8]"
                onClick={() => {
                  onSelectVendor(vendor);
                  closePicker(false);
                }}
              >
                <span className="min-w-0 truncate text-[13px] font-semibold text-[#10231d]">
                  {vendor.name}
                </span>
                <span className="shrink-0 rounded-full bg-[#e7f6f2] px-2 py-0.5 text-[10px] font-bold text-[#087f70]">
                  Villeto Network
                </span>
              </button>
            ))}

            {searchPending && (
              <p className="px-2 py-1.5 text-[12px] text-[#68726d]">
                Loading external suppliers...
              </p>
            )}
            {payees.isError && (
              <button
                type="button"
                className="px-2 py-1.5 text-[12px] text-[#d33d44] underline"
                onClick={() => void payees.refetch()}
              >
                Could not load external suppliers. Retry
              </button>
            )}

            {externalMatches.map((payee) => {
              const isInactive = payee.status === "inactive";
              const statusMeta = EXTERNAL_SUPPLIER_STATUS_META[payee.status];
              return (
                <button
                  key={payee.externalPayeeId}
                  type="button"
                  disabled={isInactive}
                  className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors ${
                    isInactive
                      ? "cursor-not-allowed bg-gray-50 opacity-60"
                      : payee.status === "active"
                        ? "hover:bg-[#f0faf8]"
                        : "bg-amber-50/30 hover:bg-amber-50/70"
                  }`}
                  onClick={() => {
                    if (isInactive) return;
                    onSelectExternal(payee);
                    closePicker(false);
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-[#10231d]">
                      {payee.name}
                    </span>
                    <span className="block truncate text-[11px] text-[#68726d]">
                      {[payee.category, payee.contactEmail]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                  >
                    External · {statusMeta.label}
                  </span>
                </button>
              );
            })}

            {!vendorsLoading &&
              !searchPending &&
              !vendorError &&
              !payees.isError &&
              !vendorMatches.length &&
              !externalMatches.length && (
                <div className="px-2.5 py-2.5 text-[12px] text-[#68726d] space-y-1">
                  <p className="font-medium text-[#10231d]">
                    {term
                      ? `No matching suppliers found for "${term}".`
                      : "No eligible vendors or external suppliers for this legal entity."}
                  </p>
                  {!term && vendors.length === 0 && (
                    <p className="text-[11px] leading-relaxed text-[#68726d]">
                      Registered vendors only appear here once they are active,
                      approved, onboarded, and connected to the selected legal
                      entity.
                    </p>
                  )}
                </div>
              )}
          </div>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-[#c8ece4] bg-[#f0faf8] px-3 py-2 text-left text-[12px] font-bold text-[#087f70] transition-colors hover:bg-[#e3f5f1]"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {term
                  ? `Add "${term}" as External Supplier`
                  : "Add External Supplier"}
              </span>
            </span>
            <span className="shrink-0 rounded-full border border-[#c8ece4] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#087f70]">
              Send Link
            </span>
          </button>
        </PopoverContent>
      </Popover>

      <AddExternalSupplierModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        legalEntityId={legalEntityId}
        initialSupplierName={modalInitialName}
        source="create_bill"
        onSupplierCreated={(payee) => onSelectExternal(payee)}
      />
    </>
  );
}
