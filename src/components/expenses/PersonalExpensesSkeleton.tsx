"use client";

import { StatsCardSkeleton, TableSkeleton } from "@/components/ui/skeletons";

export function PersonalExpensesSkeleton({
  statsCount = 4,
  showStats = false,
  tabs = 5,
  columns = 6,
  rows = 8,
}: {
  statsCount?: number;
  showStats?: boolean;
  tabs?: number;
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="space-y-4">
      {showStats && (
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
          style={
            statsCount > 4
              ? { gridTemplateColumns: `repeat(${statsCount}, minmax(0, 1fr))` }
              : undefined
          }
        >
          {Array.from({ length: statsCount }).map((_, i) => (
            <StatsCardSkeleton key={i} />
          ))}
        </div>
      )}

      <TableSkeleton rows={rows} columns={columns} tabs={tabs} />
    </div>
  );
}
