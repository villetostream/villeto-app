import { TablePageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <TablePageSkeleton topTabs={3} tableTabs={0} columns={5} rows={8} showFilter={false} />;
}
