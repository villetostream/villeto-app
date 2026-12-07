"use client";

import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Building2,
  Clock,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { AddExternalSupplierModal } from "@/features/bill-pay/external-payees/AddExternalSupplierModal";
import {
  useExternalPayees,
  type ExternalPayeeOption,
} from "@/features/bill-pay/external-payees/queries";
import { ExternalSupplierDetailsRequest } from "@/features/bill-pay/intake/ExternalSupplierDetailsRequest";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

type ExternalFilter = "all" | "confirmed" | "pending";

interface ExternalSuppliersTabProps {
  addModalOpen: boolean;
  onAddModalOpenChange: (open: boolean) => void;
}

export function ExternalSuppliersTab({
  addModalOpen,
  onAddModalOpenChange,
}: ExternalSuppliersTabProps) {
  const { billPay } = useAuthorizationPolicies();
  const {
    data: legalEntitiesData,
    workspaceEnabled,
    isLoading: entitiesLoading,
  } = useTransactionLegalEntities("finance");

  const legalEntities = useMemo(
    () =>
      (legalEntitiesData?.data ?? []).filter(
        (entity) => entity.legalEntityId && entity.legalEntityId !== "all",
      ),
    [legalEntitiesData?.data],
  );

  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ExternalFilter>("all");
  const [selectedSupplier, setSelectedSupplier] =
    useState<ExternalPayeeOption | null>(null);

  const workspaceEntityId = legalEntities[0]?.legalEntityId || "";
  const effectiveEntityId = workspaceEnabled
    ? workspaceEntityId
    : selectedEntityId || legalEntities[0]?.legalEntityId || "";

  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  const payeesQuery = useExternalPayees(
    effectiveEntityId,
    debouncedSearch,
    Boolean(effectiveEntityId),
    { page: 1, limit: 100 },
  );

  const suppliers = useMemo(
    () => payeesQuery.data?.data ?? [],
    [payeesQuery.data?.data],
  );

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((supplier) => {
      if (statusFilter === "confirmed" && !supplier.canSubmitBill) return false;
      if (statusFilter === "pending" && supplier.canSubmitBill) return false;
      return true;
    });
  }, [suppliers, statusFilter]);

  const counts = useMemo(() => {
    const total = suppliers.length;
    const confirmed = suppliers.filter((s) => s.canSubmitBill).length;
    const pending = total - confirmed;
    return { total, confirmed, pending };
  }, [suppliers]);

  const statCards = [
    {
      title: "Total External Suppliers",
      value: counts.total.toString(),
      accent: "#087f70",
      icon: Users,
      subtitle: "Off-platform suppliers for this entity",
    },
    {
      title: "Confirmed & Ready",
      value: counts.confirmed.toString(),
      accent: "#059669",
      icon: BadgeCheck,
      subtitle: "Bank details confirmed by Finance",
    },
    {
      title: "Pending Confirmation",
      value: counts.pending.toString(),
      accent: "#d97706",
      icon: Clock,
      subtitle: "Draft-only until bank details confirmed",
    },
  ];

  const canCreateExternal =
    billPay.canCreateInvoice || billPay.canEditInvoice;

  return (
    <div className="space-y-6 flex-1 flex flex-col min-h-0">
      {/* Add External Supplier Modal */}
      {effectiveEntityId && (
        <AddExternalSupplierModal
          open={addModalOpen}
          onOpenChange={onAddModalOpenChange}
          legalEntityId={effectiveEntityId}
          source="vendors"
          onSupplierCreated={() => void payeesQuery.refetch()}
        />
      )}

      {/* Supplier Management / Review Dialog */}
      <Dialog
        open={Boolean(selectedSupplier)}
        onOpenChange={(open) => {
          if (!open) setSelectedSupplier(null);
        }}
      >
        <DialogContent className="sm:max-w-xl w-[95vw] rounded-[16px] p-6">
          <DialogHeader className="space-y-1 border-b border-black/[0.06] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f6f2] text-[#087f70]">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="truncate text-[16px] font-bold text-[#10231d]">
                  {selectedSupplier?.name}
                </DialogTitle>
                <DialogDescription className="truncate text-[12px] text-[#68726d]">
                  {selectedSupplier?.category} · {selectedSupplier?.contactEmail}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {selectedSupplier && effectiveEntityId && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-black/[0.06] bg-[#f8fafa] p-3.5 text-[12px]">
                <div>
                  <p className="text-[#68726d]">Contact Email</p>
                  <p className="mt-0.5 font-semibold text-[#10231d]">
                    {selectedSupplier.contactEmail}
                  </p>
                </div>
                <div>
                  <p className="text-[#68726d]">Bill Submission Status</p>
                  <p className="mt-0.5 font-semibold text-[#10231d]">
                    {selectedSupplier.canSubmitBill
                      ? "Unlocked (Confirmed)"
                      : "Draft Only (Pending Confirmation)"}
                  </p>
                </div>
              </div>

              {billPay.canEditInvoice ? (
                <ExternalSupplierDetailsRequest
                  key={`${effectiveEntityId}:${selectedSupplier.externalPayeeId}`}
                  legalEntityId={effectiveEntityId}
                  externalPayeeId={selectedSupplier.externalPayeeId}
                  supplierName={selectedSupplier.name}
                  onConfirmed={() => {
                    void payeesQuery.refetch();
                    setSelectedSupplier((current) =>
                      current
                        ? {
                            ...current,
                            status: "manually_confirmed",
                            canSubmitBill: true,
                          }
                        : null,
                    );
                  }}
                />
              ) : (
                <p className="rounded-[10px] border border-black/[0.08] bg-[#f9faf9] px-3.5 py-2.5 text-[12px] text-[#68726d]">
                  You need Bill Pay invoice edit permissions to email supplier
                  links or confirm bank details.
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 shrink-0">
        {statCards.map((s) => (
          <div
            key={s.title}
            className="flex flex-col justify-between rounded-[14px] border border-black/[0.06] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[13px] font-medium text-[#68726d]">
                  {s.title}
                </p>
                {payeesQuery.isLoading || entitiesLoading ? (
                  <Skeleton className="mt-2 h-7 w-14 rounded-[6px]" />
                ) : (
                  <p className="mt-2 text-[26px] font-bold leading-none text-[#0b100e]">
                    {s.value}
                  </p>
                )}
              </div>
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: `${s.accent}15` }}
              >
                <s.icon className="h-5 w-5" style={{ color: s.accent }} />
              </div>
            </div>
            <p className="mt-4 text-[12px] text-[#84908a]">{s.subtitle}</p>
          </div>
        ))}
      </div>

      {/* External Suppliers Table Card */}
      <div className="flex flex-1 flex-col min-h-0 overflow-hidden rounded-[16px] border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col justify-between gap-4 border-b border-black/[0.06] p-4 sm:p-5 lg:flex-row lg:items-center shrink-0">
          {/* Status Pills */}
          <div className="inline-flex max-w-full overflow-x-auto rounded-[10px] bg-[#f5f7f6] p-1">
            {(
              [
                { id: "all", label: "All External" },
                { id: "confirmed", label: "Confirmed" },
                { id: "pending", label: "Pending Confirmation" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`whitespace-nowrap rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                  statusFilter === tab.id
                    ? "bg-white text-[#10231d] shadow-xs font-semibold"
                    : "text-[#68726d] hover:text-[#10231d]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Legal Entity Picker when multi-entity */}
            {!workspaceEnabled && legalEntities.length > 1 && (
              <Select
                value={effectiveEntityId}
                onValueChange={setSelectedEntityId}
              >
                <SelectTrigger className="h-9 w-[200px] rounded-[10px] border-black/[0.08] bg-white text-[12px]">
                  <SelectValue placeholder="Select legal entity" />
                </SelectTrigger>
                <SelectContent className="rounded-[10px]">
                  {legalEntities.map((entity) => (
                    <SelectItem
                      key={entity.legalEntityId}
                      value={entity.legalEntityId}
                      className="text-[12px]"
                    >
                      {entity.legalName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* Search */}
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#84908a]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search external suppliers..."
                className="h-9 w-full rounded-[10px] border border-black/[0.08] bg-white pl-9 pr-3 text-[13px] text-[#10231d] placeholder:text-[#84908a] focus:border-[#087f70] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto">
          {!effectiveEntityId && !entitiesLoading ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Building2 className="h-10 w-10 text-[#c2ccc8]" />
              <p className="mt-3 text-[14px] font-semibold text-[#10231d]">
                Select an active legal entity
              </p>
              <p className="mt-1 max-w-md text-[12px] text-[#68726d]">
                External suppliers are scoped per legal entity. Switch from the
                read-only all-entities workspace to a single entity to view or
                manage external suppliers.
              </p>
            </div>
          ) : payeesQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-[8px]" />
              ))}
            </div>
          ) : payeesQuery.isError ? (
            <div className="px-6 py-14 text-center space-y-2">
              <p className="text-[13px] font-medium text-[#d33d44]">
                Could not load external suppliers.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void payeesQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : filteredSuppliers.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Mail className="h-10 w-10 text-[#c2ccc8]" />
              <p className="mt-3 text-[14px] font-semibold text-[#10231d]">
                No external suppliers found
              </p>
              <p className="mt-1 max-w-sm text-[12px] text-[#68726d]">
                Add an off-platform supplier to send a 72-hour secure bank
                details link and draft standard bills.
              </p>
              {canCreateExternal && (
                <Button
                  type="button"
                  onClick={() => onAddModalOpenChange(true)}
                  className="mt-4 h-9 gap-1.5 rounded-[10px] bg-[#087f70] text-[12px] font-semibold text-white hover:bg-[#076b5e]"
                >
                  <Plus className="h-4 w-4" />
                  Add External Supplier
                </Button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#f8fafa] text-[12px] font-semibold text-[#68726d]">
                  <th className="px-5 py-3.5">Supplier Name</th>
                  <th className="px-5 py-3.5">Contact Email</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-[13px]">
                {filteredSuppliers.map((supplier) => (
                  <tr
                    key={supplier.externalPayeeId}
                    className="transition-colors hover:bg-[#f9fbfa]"
                  >
                    <td className="px-5 py-3.5 font-semibold text-[#10231d]">
                      {supplier.name}
                    </td>
                    <td className="px-5 py-3.5 text-[#52605b]">
                      {supplier.contactEmail}
                    </td>
                    <td className="px-5 py-3.5 text-[#52605b]">
                      {supplier.category || "External Services"}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          supplier.canSubmitBill
                            ? "bg-[#e7f6f2] text-[#087f70]"
                            : "bg-[#fff9e6] text-[#b27b00]"
                        }`}
                      >
                        {supplier.canSubmitBill
                          ? "Confirmed"
                          : "Pending Confirmation"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedSupplier(supplier)}
                        className="h-8 gap-1.5 rounded-[8px] border-[#087f70]/40 text-[12px] font-semibold text-[#087f70] hover:bg-[#f0faf8]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {supplier.canSubmitBill
                          ? "View Details"
                          : "Manage / Review"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
