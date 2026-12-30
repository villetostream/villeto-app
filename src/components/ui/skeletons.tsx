import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";

/**
 * Content-shaped loading skeletons aligned with the unified Vendor design system.
 * ──────────────────────────────────────────────────────────────────────────────
 * Mirrors the real page structure (rounded-[16px] white cards, #f5f7f6 pill tab
 * tracks, search/filter toolbar, white uppercase header bar, row list, and
 * pagination footer) to avoid layout shift and visual mismatch during navigation.
 */

export function StatsCardSkeleton() {
  return (
    <div
      className="flex flex-col justify-between rounded-[14px] border border-black/[0.06] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
      aria-hidden="true"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2.5 flex-1">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-16" />
        </div>
        <Skeleton className="h-10 w-10 rounded-full shrink-0" />
      </div>
      <Skeleton className="mt-4 h-3 w-32" />
    </div>
  );
}

export function TableRowSkeleton({ columns = 6 }: { columns?: number }) {
  return (
    <div
      className="flex items-center gap-6 px-5 py-4 border-b border-black/[0.05] last:border-b-0 bg-white"
      aria-hidden="true"
    >
      {Array.from({ length: columns }).map((_, i) => (
        <Skeleton
          key={i}
          className={`h-4 flex-1 ${i === columns - 2 ? "rounded-full" : "rounded-[6px]"}`}
          style={{
            maxWidth:
              i === 0 ? "190px" : i === columns - 2 ? "92px" : "130px",
          }}
        />
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = 8,
  columns = 6,
  tabs = 4,
  showToolbar = true,
  showFilter = true,
  showPagination = true,
}: {
  rows?: number;
  columns?: number;
  tabs?: number;
  showToolbar?: boolean;
  showFilter?: boolean;
  showPagination?: boolean;
}) {
  return (
    <div
      className="flex flex-col overflow-hidden rounded-[16px] border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
      role="status"
      aria-label="Loading table data"
    >
      {/* Unified Toolbar */}
      {showToolbar && (
        <div className="flex flex-col justify-between gap-4 border-b border-black/[0.06] p-4 sm:p-5 lg:flex-row lg:items-center">
          {/* Pill Tab Track */}
          {tabs > 0 ? (
            <div className="inline-flex items-center gap-1 rounded-[10px] bg-[#f5f7f6] p-1 w-fit max-w-full overflow-hidden">
              {Array.from({ length: tabs }).map((_, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-1.5 rounded-[8px] px-3.5 py-1.5 ${
                    i === 0 ? "bg-white shadow-xs" : ""
                  }`}
                >
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-4 w-5 rounded-full" />
                </div>
              ))}
            </div>
          ) : (
            <Skeleton className="h-5 w-36" />
          )}

          {/* Right Controls: Search & Filter */}
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-full sm:w-64 rounded-[8px]" />
            {showFilter && <Skeleton className="h-9 w-24 rounded-[8px] shrink-0" />}
          </div>
        </div>
      )}

      {/* White Sticky Header Row */}
      <div className="flex items-center gap-6 border-b border-black/[0.06] bg-white px-5 py-3.5">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-3 flex-1"
            style={{ maxWidth: i === 0 ? "120px" : "90px" }}
          />
        ))}
      </div>

      {/* Body Rows */}
      <div className="divide-y divide-black/[0.05]">
        {Array.from({ length: rows }).map((_, i) => (
          <TableRowSkeleton key={i} columns={columns} />
        ))}
      </div>

      {/* Pagination Footer */}
      {showPagination && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-black/[0.06] bg-white px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-8 w-16 rounded-[8px]" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-20 rounded-[8px]" />
            <Skeleton className="h-8 w-8 rounded-[8px]" />
            <Skeleton className="h-8 w-16 rounded-[8px]" />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Reusable skeleton for dashboard table pages using the Vendor layout:
 * optional top pill switcher (e.g. Registered Vendors / External Suppliers)
 * followed directly by the unified rounded-[16px] table card (no stat cards).
 */
export function TablePageSkeleton({
  topTabs = 0,
  tableTabs = 5,
  columns = 6,
  rows = 8,
  showFilter = true,
}: {
  topTabs?: number;
  tableTabs?: number;
  columns?: number;
  rows?: number;
  showFilter?: boolean;
}) {
  return (
    <div className="space-y-4" role="status" aria-label="Loading page">
      {topTabs > 0 && (
        <div className="inline-flex items-center gap-1 rounded-[12px] border border-black/[0.06] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
          {Array.from({ length: topTabs }).map((_, i) => (
            <div
              key={i}
              className={`flex items-center gap-1.5 rounded-[9px] px-4 py-2 ${
                i === 0 ? "bg-[#087f70]/15" : ""
              }`}
            >
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      )}

      <TableSkeleton
        rows={rows}
        columns={columns}
        tabs={tableTabs}
        showFilter={showFilter}
      />
    </div>
  );
}

/** Skeleton for card-grid settings pages (Apps, Integrations, Expense Policy). */
export function SettingsCardsSkeleton({
  topTabs = 0,
  cards = 6,
}: {
  topTabs?: number;
  cards?: number;
}) {
  return (
    <div className="space-y-4" role="status" aria-label="Loading settings">
      {topTabs > 0 && (
        <div className="inline-flex items-center gap-1 rounded-[12px] border border-black/[0.06] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
          {Array.from({ length: topTabs }).map((_, i) => (
            <div
              key={i}
              className={`rounded-[9px] px-4 py-2 ${
                i === 0 ? "bg-[#087f70]/15" : ""
              }`}
            >
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[16px] border border-black/[0.06] bg-white p-5 sm:p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/[0.06]">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-72" />
          </div>
          <Skeleton className="h-9 w-56 rounded-[8px]" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: cards }).map((_, i) => (
            <div
              key={i}
              className="rounded-[14px] border border-black/[0.06] bg-[#fafbfa] p-4 space-y-3"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-[10px] shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Skeleton for Personal Settings (pill switcher + rich profile identity card). */
export function PersonalSettingsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading personal settings">
      {/* Top Pill Switcher */}
      <div className="inline-flex items-center gap-1 rounded-[12px] border border-black/[0.06] bg-white p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
        {["w-20", "w-28", "w-24"].map((w, i) => (
          <div
            key={i}
            className={`rounded-[9px] px-4 py-2 ${
              i === 0 ? "bg-[#087f70]/15" : ""
            }`}
          >
            <Skeleton className={`h-3.5 ${w}`} />
          </div>
        ))}
      </div>

      {/* Main Profile Card */}
      <div className="overflow-hidden rounded-[16px] border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        {/* Identity Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.06] bg-gradient-to-r from-[#f3fbf9] via-[#f8fbfa] to-white px-6 py-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full shrink-0" />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-3.5 w-52" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-28 rounded-full" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            </div>
          </div>
          <Skeleton className="h-9 w-28 rounded-[8px]" />
        </div>

        {/* Field Tiles */}
        <div className="p-6 space-y-6">
          <div className="space-y-3">
            <Skeleton className="h-3 w-36" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-[12px] border border-black/[0.05] bg-[#f9faf9] p-4 space-y-2"
                >
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <Skeleton className="h-3 w-40" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-[12px] border border-black/[0.05] bg-[#f9faf9] p-4 space-y-2"
                >
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-4 w-36" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <Card className="p-6 rounded-[16px] border border-black/[0.06]" role="status" aria-label="Loading chart">
      <Skeleton className="h-4 w-32 mb-4" />
      <Skeleton className="h-[240px] w-full rounded-[12px]" />
    </Card>
  );
}

export function ListItemSkeleton() {
  return (
    <div className="flex items-center gap-3 py-3" aria-hidden="true">
      <Skeleton className="h-9 w-9 rounded-full shrink-0" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

/** Mirrors the dashboard landing page: banner, stats grid, chart, table+activity. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading dashboard">
      <Skeleton className="h-20 w-full rounded-[16px]" />

      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-64" />
        </div>
        <Skeleton className="h-12 w-80 rounded-[10px]" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <StatsCardSkeleton key={i} />
        ))}
      </div>

      <ChartSkeleton />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <div className="lg:col-span-3">
          <TableSkeleton rows={4} columns={4} tabs={0} showFilter={false} showPagination={false} />
        </div>
        <Card className="p-4 rounded-[16px] border border-black/[0.06]">
          <Skeleton className="h-4 w-24 mb-4" />
          {Array.from({ length: 4 }).map((_, i) => (
            <ListItemSkeleton key={i} />
          ))}
        </Card>
      </div>
    </div>
  );
}

/** Generic page-level skeleton matching the unified Vendor table card (no extra page header). */
export function GenericPageSkeleton() {
  return <TablePageSkeleton topTabs={0} tableTabs={4} columns={6} rows={8} />;
}
