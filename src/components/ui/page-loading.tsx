import { GenericPageSkeleton } from "@/components/ui/skeletons";

/**
 * Generic fallback loader for dashboard routes that don't have a custom
 * loading.tsx. Renders the unified Vendor-style table card skeleton without
 * an extra page header or legacy stat cards.
 */
export default function PageLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page content"
      className="w-full"
    >
      <GenericPageSkeleton />
    </div>
  );
}
