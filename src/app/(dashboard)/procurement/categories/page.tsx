"use client";

import { useState, useMemo, useEffect } from "react";
import { Trash2, Search, RefreshCcw, Loader2, X, Plus, FolderOpen, Tag, ArrowUpDown, Check,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import withPermissions from "@/components/permissions/permission-protected-routes";
import {
  useGetProcurementCategories,
  useCreateProcurementCategory,
  type ProcurementCategory,
} from "@/queries/procurement/purchase-requests";
import { useDeleteCategoryApi } from "@/queries/companies/delete-category";
import { useHeaderActionStore } from "@/stores/useHeaderActionStore";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/types/api-error";

// ─── Add Category / Subcategory Modal ─────────────────────────────────────────

function AddProcurementCategoryModal({
  open,
  onClose,
  parentCategory,
}: {
  open: boolean;
  onClose: () => void;
  parentCategory?: { id: string; name: string } | null;
}) {
  if (!open) return null;

  return (
    <AddProcurementCategoryForm
      key={parentCategory?.id ?? "root"}
      onClose={onClose}
      parentCategory={parentCategory}
    />
  );
}

function AddProcurementCategoryForm({
  onClose,
  parentCategory,
}: {
  onClose: () => void;
  parentCategory?: { id: string; name: string } | null;
}) {
  const [name, setName] = useState("");
  const createCategory = useCreateProcurementCategory();

  const handleSubmit = async () => {
    if (!name.trim()) { toast.error("Name is required"); return; }
    try {
      await createCategory.mutateAsync({ name: name.trim(), parentCategoryId: parentCategory?.id });
      toast.success(parentCategory ? `Subcategory added to "${parentCategory.name}"` : `Category "${name.trim()}" created`);
      setName("");
      onClose();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to create"));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
      <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-[460px]">
        <div className="p-8">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-lg font-semibold text-[#0b100e]">
                {parentCategory ? "Add Subcategory" : "New Category"}
              </h2>
              {parentCategory && (
                <p className="text-sm text-[#68726d] mt-0.5">Under <span className="font-medium text-[#0b100e]">{parentCategory.name}</span></p>
              )}
            </div>
            <button onClick={() => { setName(""); onClose(); }} className="w-8 h-8 rounded-full bg-[#f9faf9] hover:bg-[#f9faf9] flex items-center justify-center transition-colors">
              <X className="w-4 h-4 text-[#68726d]" />
            </button>
          </div>
          <div className="space-y-5">
            <div>
              <label className="text-sm font-medium text-[#0b100e] block mb-1.5">
                {parentCategory ? "Subcategory Name" : "Category Name"} <span className="text-[#d33d44]">*</span>
              </label>
              <input
                autoFocus
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleSubmit(); if (e.key === "Escape") { setName(""); onClose(); } }}
                placeholder={parentCategory ? "e.g. Laptop Stands" : "e.g. IT Equipment"}
                className="w-full h-11 px-3.5 rounded-[12px] border border-black/[0.06] text-sm focus:outline-none focus:border-[#087f70] transition-colors bg-white"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button onClick={() => { setName(""); onClose(); }}
                className="flex-1 h-11 rounded-[12px] border border-black/[0.06] text-sm font-semibold text-[#0b100e] hover:bg-[#f9faf9] transition-colors">
                Cancel
              </button>
              <button onClick={handleSubmit}
                disabled={createCategory.isPending || !name.trim()}
                className="flex-1 h-11 rounded-[12px] bg-[#087f70] text-white text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                {createCategory.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {parentCategory ? "Add Subcategory" : "Create Category"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

function ExpenseCategoriesPage() {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [parentForAdd, setParentForAdd] = useState<{ id: string; name: string } | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<{ id: string; name: string } | null>(null);
  const [sortBy, setSortBy] = useState<"az" | "za" | "most" | "least">("az");
  const [sortOpen, setSortOpen] = useState(false);

  const { data: catData, isLoading, refetch } = useGetProcurementCategories();
  const deleteCategoryMutation = useDeleteCategoryApi();

  const rawCategories = useMemo<ProcurementCategory[]>(() => catData?.data || [], [catData?.data]);
  const effectiveSelectedId = selectedId ?? rawCategories[0]?.categoryId ?? null;

  // Register header CTA
  const { setAction, clearAction } = useHeaderActionStore();
  useEffect(() => {
    setAction({ label: "Add Category", onClick: () => { setParentForAdd(null); setIsAddOpen(true); } });
    return () => clearAction();
  }, [setAction, clearAction]);

  // Auto-select first category handled via effectiveSelectedId fallback

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    let results = !q
      ? rawCategories
      : rawCategories.filter((cat) =>
          cat.name.toLowerCase().includes(q) ||
          (cat.children || []).some((sub) => sub.name.toLowerCase().includes(q))
        );

    // Sort
    results = [...results].sort((a, b) => {
      if (sortBy === "az") return a.name.localeCompare(b.name);
      if (sortBy === "za") return b.name.localeCompare(a.name);
      const aCount = (a.children || []).length;
      const bCount = (b.children || []).length;
      if (sortBy === "most") return bCount - aCount;
      if (sortBy === "least") return aCount - bCount;
      return 0;
    });

    return results;
  }, [search, rawCategories, sortBy]);

  const selectedCategory = useMemo(
    () => rawCategories.find((c) => c.categoryId === effectiveSelectedId) || null,
    [rawCategories, effectiveSelectedId]
  );

  const executeDelete = async () => {
    if (!categoryToDelete) return;
    const isParent = rawCategories.some((c) => c.categoryId === categoryToDelete.id);
    try {
      await deleteCategoryMutation.mutateAsync({ categoryId: categoryToDelete.id });
      toast.success("Deleted successfully");
      if (isParent && selectedId === categoryToDelete.id) setSelectedId(null);
      refetch();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to delete"));
    } finally {
      setCategoryToDelete(null);
    }
  };

  const totalSubs = rawCategories.reduce((acc, c) => acc + (c.children?.length || 0), 0);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden h-full">
      {/* ── Split panel (fills full height) ── */}
      <div className="flex-1 bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col md:flex-row overflow-hidden min-h-0">

        {/* ── LEFT: Category list ── */}
        <div className="w-full md:w-72 h-[45%] md:h-auto shrink-0 border-b md:border-b-0 md:border-r border-black/[0.06] flex flex-col bg-[#f9faf9]/60">
          {/* Header + Search + Sort */}
          <div className="p-4 border-b border-black/[0.06] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold uppercase tracking-wider text-[#84908a]">
                Categories
              </span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#e7f6f2] text-[#087f70] text-[10px] font-bold leading-none">
                {rawCategories.length}
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#84908a] pointer-events-none" />
              <input
                placeholder="Search..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] text-[#0b100e] placeholder:text-[#84908a] focus:outline-none focus:border-[#087f70] transition-colors"
              />
            </div>
            {/* Sort control */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSortOpen(v => !v)}
                className="w-full h-9 px-3 rounded-[8px] border border-black/[0.08] bg-white text-[13px] font-medium text-[#68726d] hover:text-[#0b100e] hover:bg-[#f9faf9] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0 text-[#84908a]" />
                <span className="flex-1 text-left">
                  {sortBy === "az" ? "A → Z" : sortBy === "za" ? "Z → A" : sortBy === "most" ? "Most subcategories" : "Fewest subcategories"}
                </span>
              </button>
              {sortOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border border-black/[0.08] rounded-[10px] shadow-lg overflow-hidden">
                  {([
                    { key: "az", label: "A → Z" },
                    { key: "za", label: "Z → A" },
                    { key: "most", label: "Most subcategories" },
                    { key: "least", label: "Fewest subcategories" },
                  ] as { key: typeof sortBy; label: string }[]).map(opt => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => { setSortBy(opt.key); setSortOpen(false); }}
                      className="w-full text-left px-3.5 py-2 text-[12px] font-medium flex items-center justify-between hover:bg-[#f9faf9] transition-colors cursor-pointer"
                    >
                      <span className={sortBy === opt.key ? "text-[#087f70] font-semibold" : "text-[#0b100e]"}>{opt.label}</span>
                      {sortBy === opt.key && <Check className="w-3.5 h-3.5 text-[#087f70]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Category items */}
          <div className="flex-1 overflow-y-auto py-2">
            {isLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-5 h-5 animate-spin text-[#68726d]" />
              </div>
            ) : filteredCategories.length === 0 ? (
              <div className="text-center py-10 px-4">
                <p className="text-[13px] text-[#68726d]">{search ? "No matches found." : "No categories yet."}</p>
              </div>
            ) : (
              filteredCategories.map((cat) => {
                const isActive = effectiveSelectedId === cat.categoryId;
                const subCount = (cat.children || []).length;
                return (
                  <button
                    key={cat.categoryId}
                    type="button"
                    onClick={() => setSelectedId(cat.categoryId)}
                    className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-all group relative cursor-pointer ${
                      isActive
                        ? "bg-[#e7f6f2]/60 border-r-[3px] border-[#087f70]"
                        : "hover:bg-[#f5f7f6]/70 border-r-[3px] border-transparent"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[12px] font-bold ${isActive ? "bg-[#087f70] text-white" : "bg-[#f5f7f6] text-[#68726d]"}`}>
                      {cat.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[13px] font-semibold truncate ${isActive ? "text-[#087f70]" : "text-[#0b100e]"}`}>{cat.name}</p>
                      <p className="text-[12px] text-[#84908a]">{subCount} subcategor{subCount === 1 ? "y" : "ies"}</p>
                    </div>
                    {/* Delete parent — shows on hover */}
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setCategoryToDelete({ id: cat.categoryId, name: cat.name }); }}
                      className="opacity-0 group-hover:opacity-100 w-6 h-6 flex items-center justify-center rounded-md text-[#68726d] hover:text-[#d33d44] hover:bg-[#fdf2f2] transition-all shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </button>
                );
              })
            )}
          </div>

          {/* Add category */}
          <div className="p-3 border-t border-black/[0.06]">
            <button
              type="button"
              onClick={() => { setParentForAdd(null); setIsAddOpen(true); }}
              className="w-full h-9 rounded-[8px] border border-dashed border-black/[0.12] text-[13px] font-medium text-[#68726d] hover:text-[#087f70] hover:border-[#087f70]/60 hover:bg-[#f0faf8] flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Category
            </button>
          </div>
        </div>

        {/* ── RIGHT: Subcategory detail ── */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selectedCategory ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-8 py-12">
              <div className="w-14 h-14 rounded-2xl bg-[#f5f7f6] flex items-center justify-center mb-4">
                <FolderOpen className="w-7 h-7 text-[#84908a]" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#0b100e]">Select a category</p>
              <p className="text-[13px] text-[#68726d] mt-1">Choose a category on the left to view its subcategories.</p>
            </div>
          ) : (
            <>
              {/* Right panel header */}
              <div className="p-4 sm:p-5 border-b border-black/[0.06] flex items-center justify-between gap-4 shrink-0">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#0b100e]">{selectedCategory.name}</h2>
                  <p className="text-[12px] text-[#84908a] mt-0.5">
                    {(selectedCategory.children || []).length} subcategor{(selectedCategory.children || []).length === 1 ? "y" : "ies"}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="h-9 w-9 rounded-[8px] border border-black/[0.08] bg-white flex items-center justify-center text-[#68726d] hover:text-[#0b100e] hover:bg-[#f9faf9] transition-colors cursor-pointer"
                  >
                    <RefreshCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setParentForAdd({ id: selectedCategory.categoryId, name: selectedCategory.name }); setIsAddOpen(true); }}
                    className="h-9 px-4 rounded-[8px] bg-[#087f70] text-white text-[13px] font-semibold hover:bg-[#076c5f] transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Subcategory
                  </button>
                </div>
              </div>

              {/* Subcategory list */}
              <div className="flex-1 overflow-y-auto">
                {(selectedCategory.children || []).length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center px-6">
                    <div className="w-14 h-14 rounded-2xl bg-[#f5f7f6] flex items-center justify-center mb-4">
                      <Tag className="w-6 h-6 text-[#84908a]" strokeWidth={1.5} />
                    </div>
                    <p className="text-[15px] font-semibold text-[#0b100e] mb-1">No subcategories</p>
                    <p className="text-[13px] text-[#68726d] mb-5 max-w-xs">Add subcategories to help teams classify purchase items more precisely.</p>
                    <button
                      type="button"
                      onClick={() => { setParentForAdd({ id: selectedCategory.categoryId, name: selectedCategory.name }); setIsAddOpen(true); }}
                      className="h-9 px-4 rounded-[8px] bg-[#087f70] text-white text-[13px] font-semibold hover:bg-[#076c5f] transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Add Subcategory
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-black/[0.04]">
                    {(selectedCategory.children || []).map((sub, i) => (
                      <div key={sub.categoryId || i} className="flex items-center justify-between px-5 py-3.5 group hover:bg-[#f9faf9] transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#f5f7f6] flex items-center justify-center shrink-0">
                            <Tag className="w-3.5 h-3.5 text-[#68726d]" />
                          </div>
                          <span className="text-[13px] font-semibold text-[#0b100e] truncate">{sub.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCategoryToDelete({ id: sub.categoryId, name: sub.name })}
                          className="h-7 w-7 rounded-[6px] flex items-center justify-center text-[#68726d] opacity-0 group-hover:opacity-100 hover:text-[#d33d44] hover:bg-[#fdf2f2] transition-all shrink-0 ml-4 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Modals ── */}
      <AddProcurementCategoryModal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        parentCategory={parentForAdd}
      />

      <AlertDialog open={categoryToDelete !== null} onOpenChange={(open) => !open && setCategoryToDelete(null)}>
        <AlertDialogContent className="rounded-[14px] border-none shadow-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &quot;{categoryToDelete?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#68726d]">
              This will permanently delete this item. If it is a parent category, its subcategories may also be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-2">
            <AlertDialogCancel className="rounded-[12px]">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={executeDelete} className="rounded-[12px] bg-destructive hover:bg-destructive/90 text-white">
              {deleteCategoryMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default withPermissions(ExpenseCategoriesPage, [
  { resource: "expense.category", action: "manage" },
]);