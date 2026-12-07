"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/types/api-error";
import type { ExternalPayeeBillSummary } from "@/queries/bill-pay/invoices";
import {
  DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
  EXTERNAL_SUPPLIER_CATEGORIES,
} from "../../shared/external-supplier-categories";
import {
  useCreateExternalPayee,
  useExternalPayees,
  type EligibleInvoiceVendor,
} from "./queries";

interface Props {
  legalEntityId: string;
  selectedName?: string;
  vendors: EligibleInvoiceVendor[];
  vendorsLoading: boolean;
  vendorError?: string;
  onSelectVendor: (vendor: EligibleInvoiceVendor) => void;
  onSelectExternal: (payee: ExternalPayeeBillSummary) => void;
}

export function BillSupplierPicker({
  legalEntityId,
  selectedName,
  vendors,
  vendorsLoading,
  vendorError,
  onSelectVendor,
  onSelectExternal,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<string>(
    DEFAULT_EXTERNAL_SUPPLIER_CATEGORY,
  );
  const [taxId, setTaxId] = useState("");
  const term = search.trim();
  const debouncedSearch = useDebouncedValue(term);
  const payees = useExternalPayees(
    legalEntityId,
    debouncedSearch,
    open && !creating,
  );
  const create = useCreateExternalPayee();
  const vendorMatches = vendors.filter((vendor) =>
    vendor.name.toLowerCase().includes(term.toLowerCase()),
  );
  const searchPending = payees.isPending || term !== debouncedSearch;
  const externalMatches = searchPending ? [] : (payees.data?.data ?? []);

  function closePicker(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearch("");
      setCreating(false);
      setName("");
      setEmail("");
      setCategory(DEFAULT_EXTERNAL_SUPPLIER_CATEGORY);
      setTaxId("");
      create.reset();
    }
  }

  return (
    <Popover open={open} onOpenChange={closePicker}>
      <PopoverTrigger asChild>
        <Button
          id="bill-vendor"
          type="button"
          variant="outline"
          disabled={!legalEntityId}
          className="h-10 w-full justify-start rounded-[8px] border-black/[0.08] text-[13px] font-normal"
        >
          <span className="truncate">
            {selectedName || "Select a vendor or external supplier"}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] space-y-3"
      >
        {creating ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim() || !email.trim() || create.isPending) return;
              create.mutate(
                {
                  legalEntityId,
                  name: name.trim(),
                  contactEmail: email.trim(),
                  category,
                  taxId: taxId.trim() || undefined,
                },
                {
                  onSuccess: (payee) => {
                    onSelectExternal(payee);
                    closePicker(false);
                  },
                },
              );
            }}
          >
            <div className="space-y-1">
              <label
                htmlFor="external-supplier-name"
                className="text-xs font-medium"
              >
                Supplier legal name
              </label>
              <Input
                id="external-supplier-name"
                required
                maxLength={180}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="external-supplier-email"
                className="text-xs font-medium"
              >
                Supplier email
              </label>
              <Input
                id="external-supplier-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <label
                  htmlFor="external-supplier-category"
                  className="text-xs font-medium"
                >
                  Category
                </label>
                <select
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border px-2 text-sm outline-none focus-visible:ring-[3px]"
                  id="external-supplier-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {EXTERNAL_SUPPLIER_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0 space-y-1">
                <label
                  htmlFor="external-supplier-tax-id"
                  className="text-xs font-medium"
                >
                  Tax ID / TIN (optional)
                </label>
                <Input
                  id="external-supplier-tax-id"
                  maxLength={64}
                  value={taxId}
                  onChange={(event) => setTaxId(event.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              New external suppliers are available for drafts only.
            </p>
            {create.isError && (
              <p role="alert" className="text-xs text-destructive">
                {getApiErrorMessage(
                  create.error,
                  "Could not add the supplier.",
                )}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={create.isPending}
                onClick={() => {
                  create.reset();
                  setCreating(false);
                }}
              >
                Back
              </Button>
              <Button
                type="submit"
                disabled={create.isPending || !name.trim() || !email.trim()}
              >
                Add supplier
              </Button>
            </div>
          </form>
        ) : (
          <>
            <Input
              aria-label="Search vendors and external suppliers"
              placeholder="Search by name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {vendorsLoading && (
                <p className="px-2 py-1 text-xs text-muted-foreground">
                  Loading Villeto vendors…
                </p>
              )}
              {vendorError && (
                <p role="alert" className="px-2 py-1 text-xs text-destructive">
                  {vendorError}
                </p>
              )}
              {vendorMatches.map((vendor) => (
                <Button
                  key={vendor.vendorId}
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-between gap-2 text-left"
                  onClick={() => {
                    onSelectVendor(vendor);
                    closePicker(false);
                  }}
                >
                  <span className="truncate">{vendor.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    Villeto vendor
                  </span>
                </Button>
              ))}
              {searchPending && (
                <p className="px-2 py-1 text-xs text-muted-foreground">
                  Loading external suppliers…
                </p>
              )}
              {payees.isError && (
                <button
                  type="button"
                  className="px-2 py-1 text-xs text-destructive underline"
                  onClick={() => void payees.refetch()}
                >
                  Could not load external suppliers. Retry
                </button>
              )}
              {externalMatches.map((payee) => (
                <Button
                  key={payee.externalPayeeId}
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-between gap-2 text-left"
                  onClick={() => {
                    onSelectExternal(payee);
                    closePicker(false);
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{payee.name}</span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {[payee.category, payee.contactEmail]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {payee.canSubmitBill ? "External supplier" : "Draft only"}
                  </span>
                </Button>
              ))}
              {!vendorsLoading &&
                !searchPending &&
                !vendorError &&
                !payees.isError &&
                !vendorMatches.length &&
                !externalMatches.length && (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    No matching suppliers.
                  </p>
                )}
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setName(term);
                setCreating(true);
              }}
            >
              Add external supplier
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
