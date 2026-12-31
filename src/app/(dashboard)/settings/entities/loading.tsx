import { TablePageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <TablePageSkeleton topTabs={0} tableTabs={0} columns={5} rows={6} showFilter={false} />;
}
