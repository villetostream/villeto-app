"use client";

import { Building2, Globe2, Layers } from "lucide-react";
import type { AccountingOwnershipScope } from "@/features/accounting/ownership-boundary";
import { cn } from "@/lib/utils";

const SCOPE_STYLES: Record<
  AccountingOwnershipScope,
  { label: string; className: string; icon: typeof Globe2 }
> = {
  organization: {
    label: "Organization",
    className: "border-[#c8ece4] bg-[#e7f6f2] text-[#087f70]",
    icon: Globe2,
  },
  legal_entity: {
    label: "Legal entity",
    className: "border-black/[0.08] bg-[#f5f7f6] text-[#303834]",
    icon: Building2,
  },
  entity_or_shared: {
    label: "Legal entity or shared ledger",
    className: "border-amber-200 bg-amber-50 text-amber-800",
    icon: Layers,
  },
};

export function OwnershipScopeBadge({
  scope,
  label,
  className,
}: {
  scope: AccountingOwnershipScope;
  label?: string;
  className?: string;
}) {
  const meta = SCOPE_STYLES[scope];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-tight",
        meta.className,
        className,
      )}
    >
      <Icon className="size-3 shrink-0" />
      <span>{label ?? meta.label}</span>
    </span>
  );
}
