import { TablePageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <TablePageSkeleton topTabs={0} tableTabs={4} columns={6} rows={8} />;
}
