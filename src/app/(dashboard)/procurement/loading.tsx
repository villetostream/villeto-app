import { TablePageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <TablePageSkeleton topTabs={3} tableTabs={5} columns={6} rows={8} />;
}
