import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Plus } from "lucide-react";

export function ProcurementWorkspaceHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: { label: string; href: string };
}) {
  return (
    <section className="relative overflow-hidden rounded-[18px] bg-[#0b1714] px-6 py-6 text-white shadow-[0_18px_50px_-28px_rgba(8,44,38,0.75)] md:px-8 md:py-7">
      <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-[#21c3aa]/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-24 h-24 w-48 bg-gradient-to-t from-[#0ea894]/10 to-transparent" />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-[26px] font-semibold tracking-[-0.035em] md:text-[32px]">{title}</h1>
          <p className="mt-2 max-w-xl text-[13px] leading-6 text-white/55">{description}</p>
        </div>
        {action && (
          <Link href={action.href} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-primary px-4 text-[12px] font-semibold text-primary-foreground transition hover:-translate-y-0.5 hover:bg-primary-hover">
            <Plus className="size-4" /> {action.label}
          </Link>
        )}
      </div>
    </section>
  );
}

export function ProcurementPageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  const ActionButton = () => (
    <>
      <Plus className="size-3.5" /> {action?.label}
    </>
  );

  return (
    <section className="flex flex-col gap-4 border-b border-black/[0.07] pb-5 pt-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-[25px] font-semibold tracking-[-0.035em] text-[#10231d] md:text-[28px]">
          {title}
        </h1>
        <p className="mt-2 text-[14px] leading-5 text-[#718079]">{description}</p>
      </div>
      {action && (
        action.href ? (
          <Link
            href={action.href}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 self-start rounded-[9px] bg-primary px-4 text-[11px] font-semibold text-primary-foreground transition hover:bg-primary-hover sm:self-auto"
          >
            <ActionButton />
          </Link>
        ) : (
          <button
            onClick={action.onClick}
            type="button"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 self-start rounded-[9px] bg-primary px-4 text-[11px] font-semibold text-primary-foreground transition hover:bg-primary-hover sm:self-auto"
          >
            <ActionButton />
          </button>
        )
      )}
    </section>
  );
}

export function ProcurementMetric({
  label,
  value,
  detail,
  icon,
  tone = "teal",
  isLoading,
}: {
  label: string;
  value: string | number;
  detail: React.ReactNode;
  icon: ReactNode;
  tone?: "teal" | "amber" | "blue" | "rose";
  isLoading?: boolean;
}) {
  const tones = {
    teal: "bg-[#087f70]/10 text-[#087f70]",
    amber: "bg-[#d97706]/10 text-[#d97706]",
    blue: "bg-[#3b67b0]/10 text-[#3b67b0]",
    rose: "bg-[#ef4444]/10 text-[#ef4444]",
  };
  return (
    <div className="flex flex-col justify-between rounded-[14px] border border-black/[0.06] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#68726d]">{label}</p>
          {isLoading ? (
            <div className="mt-2 h-7 w-16 animate-pulse rounded-[6px] bg-[#f0f2f1]" />
          ) : (
            <p className="mt-2 text-[26px] font-bold leading-none text-[#0b100e] truncate">
              {value}
            </p>
          )}
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}
        >
          {icon}
        </span>
      </div>
      {isLoading ? (
        <div className="mt-4 h-3 w-24 animate-pulse rounded-[4px] bg-[#f0f2f1]" />
      ) : (
        <p className="mt-4 text-[12px] text-[#84908a]">{detail}</p>
      )}
    </div>
  );
}

export function ProcurementSection({ title, description, action, children, className }: { title: string; description?: string; action?: { label: string; href?: string; onClick?: () => void }; children: ReactNode; className?: string }) {
  return (
    <section className={`overflow-hidden rounded-[15px] border border-black/[0.07] bg-white shadow-[0_12px_35px_-30px_rgba(14,28,23,0.7)] ${className || ""}`}>
      <div className="flex items-center justify-between gap-4 border-b border-black/[0.06] px-5 py-4 shrink-0">
        <div><h2 className="text-[15px] font-semibold text-[#111815]">{title}</h2>{description && <p className="mt-0.5 text-[12px] text-[#84908a]">{description}</p>}</div>
        {action && (
          action.href ? 
          <Link href={action.href} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087f70] hover:text-[#065f55]">{action.label}<ArrowRight className="size-3.5" /></Link>
          : <button onClick={action.onClick} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087f70] hover:text-[#065f55]">{action.label}<ArrowRight className="size-3.5" /></button>
        )}
      </div>
      {children}
    </section>
  );
}
