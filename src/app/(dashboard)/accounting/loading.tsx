import { TablePageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <TablePageSkeleton topTabs={2} tableTabs={0} columns={6} rows={8} />;
}
