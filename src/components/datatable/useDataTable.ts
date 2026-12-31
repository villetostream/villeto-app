import { useReducer, useMemo, useEffect, useCallback } from "react";

export interface SortState {
  id: string;
  desc: boolean;
}

export interface UseDataTableOptions {
  initialPage?: number;
  initialPageSize?: number;
  initialSortBy?: SortState[];
  initialSearch?: string;
  initialFilterBy?: Record<string, string>;
  totalItems?: number;
  manualSorting?: boolean;
  manualFiltering?: boolean;
  manualPagination?: boolean;
}

interface DataTableState {
  page: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
  sortBy: SortState[];
  globalSearch: string;
  filterBy: Record<string, string>;
  selectedDataIds: Set<string>;
}

export interface BackendPaginationMeta {
  totalCount?: number;
  totalPages?: number;
  currentPage?: number;
  limit?: number;
}

type DataTableAction =
  | { type: "SET_PAGE"; page: number }
  | { type: "SET_PAGE_SIZE"; pageSize: number }
  | { type: "SET_TOTAL_ITEMS"; totalItems: number }
  | { type: "SET_BACKEND_META"; meta: BackendPaginationMeta }
  | { type: "SET_SORT_BY"; sort: SortState[] }
  | { type: "SET_GLOBAL_SEARCH"; search: string }
  | { type: "SET_FILTER_BY"; filter: Record<string, string> }
  | { type: "RESET_TABLE"; options: UseDataTableOptions }
  | { type: "SET_SELECTED_DATA_IDS"; selectedIds: Set<string> };

const clampPageSize = (size: number) => Math.min(100, Math.max(1, size || 20));

function dataTableReducer(
  state: DataTableState,
  action: DataTableAction
): DataTableState {
  switch (action.type) {
    case "SET_PAGE":
      return { ...state, page: Math.max(1, action.page) };
    case "SET_PAGE_SIZE": {
      const nextSize = clampPageSize(action.pageSize);
      const nextTotalPages = Math.max(1, Math.ceil(state.totalItems / nextSize));
      return {
        ...state,
        page: 1,
        pageSize: nextSize,
        totalPages: nextTotalPages,
      };
    }
    case "SET_TOTAL_ITEMS": {
      const nextTotalPages = Math.max(
        1,
        Math.ceil(action.totalItems / state.pageSize),
      );
      const nextPage =
        action.totalItems > 0 && state.page > nextTotalPages
          ? nextTotalPages
          : state.page;
      return {
        ...state,
        page: nextPage,
        totalItems: action.totalItems,
        totalPages: nextTotalPages,
      };
    }
    case "SET_BACKEND_META": {
      const nextTotalItems =
        action.meta.totalCount !== undefined
          ? action.meta.totalCount
          : state.totalItems;
      const nextTotalPages = Math.max(
        1,
        action.meta.totalPages ??
          Math.ceil(nextTotalItems / state.pageSize),
      );
      const nextPage =
        nextTotalItems > 0 && state.page > nextTotalPages
          ? nextTotalPages
          : state.page;
      if (
        nextTotalItems === state.totalItems &&
        nextTotalPages === state.totalPages &&
        nextPage === state.page
      ) {
        return state;
      }
      return {
        ...state,
        page: nextPage,
        totalItems: nextTotalItems,
        totalPages: nextTotalPages,
      };
    }
    case "SET_SORT_BY":
      return { ...state, page: 1, sortBy: action.sort };
    case "SET_GLOBAL_SEARCH":
      if (action.search === state.globalSearch) return state;
      return { ...state, page: 1, globalSearch: action.search };
    case "SET_FILTER_BY":
      return { ...state, page: 1, filterBy: action.filter };
    case "SET_SELECTED_DATA_IDS":
      return { ...state, selectedDataIds: action.selectedIds };
    case "RESET_TABLE": {
      const {
        initialPage = 1,
        initialPageSize = 20,
        initialSortBy = [],
        initialSearch = "",
        initialFilterBy = {},
        totalItems = 0,
      } = action.options || {};
      const safeSize = clampPageSize(initialPageSize);
      return {
        page: initialPage,
        pageSize: safeSize,
        totalPages: Math.max(1, Math.ceil(totalItems / safeSize)),
        totalItems,
        sortBy: initialSortBy,
        globalSearch: initialSearch,
        filterBy: initialFilterBy,
        selectedDataIds: new Set<string>(),
      };
    }
    default:
      return state;
  }
}

export function useDataTable(options?: UseDataTableOptions) {
  const {
    initialPage = 1,
    initialPageSize = 20,
    initialSortBy = [],
    initialSearch = "",
    initialFilterBy = {},
    totalItems = 0,
    manualSorting = false,
    manualFiltering = false,
    manualPagination = false,
  } = options || {};

  const safeInitialPageSize = clampPageSize(initialPageSize);

  const [state, dispatch] = useReducer(dataTableReducer, {
    page: initialPage,
    pageSize: safeInitialPageSize,
    totalPages: Math.max(1, Math.ceil(totalItems / safeInitialPageSize)),
    totalItems,
    sortBy: initialSortBy,
    globalSearch: initialSearch,
    filterBy: initialFilterBy,
    selectedDataIds: new Set<string>(),
  });

  // Sync internal page state when initialPage prop changes (e.g. from URL/router)
  useEffect(() => {
    dispatch({ type: "SET_PAGE", page: initialPage });
  }, [initialPage]);

  // Memoize paginationProps for use in DataTable
  const paginationProps = useMemo(
    () => ({
      page: state.page,
      currentPage: state.page,
      pageSize: state.pageSize,
      total: state.totalItems,
      totalPages: state.totalPages,
      setPage: (page: number) => dispatch({ type: "SET_PAGE", page }),
      setPageSize: (size: number) =>
        dispatch({ type: "SET_PAGE_SIZE", pageSize: size }),
    }),
    [state.page, state.pageSize, state.totalItems, state.totalPages]
  );

  // Stable dispatcher wrappers — dispatch from useReducer is guaranteed stable
  const setPage = useCallback((page: number) => dispatch({ type: "SET_PAGE", page }), []);
  const setPageSize = useCallback((size: number) => dispatch({ type: "SET_PAGE_SIZE", pageSize: size }), []);
  const setTotalItems = useCallback((total: number) => dispatch({ type: "SET_TOTAL_ITEMS", totalItems: total }), []);
  const setBackendMeta = useCallback(
    (meta?: BackendPaginationMeta | null) => {
      if (!meta) return;
      dispatch({ type: "SET_BACKEND_META", meta });
    },
    [],
  );
  const setSortBy = useCallback((sort: SortState[]) => dispatch({ type: "SET_SORT_BY", sort }), []);
  const setGlobalSearch = useCallback((search: string) => dispatch({ type: "SET_GLOBAL_SEARCH", search }), []);
  const setFilterBy = useCallback((filter: Record<string, string>) => dispatch({ type: "SET_FILTER_BY", filter }), []);
  const setSelectedDataIds = useCallback((selectedIds: Set<string>) => dispatch({ type: "SET_SELECTED_DATA_IDS", selectedIds }), []);
  const resetTable = useCallback(() => dispatch({ type: "RESET_TABLE", options: options || {} }), [options]);

  // Expose all state and actions
  return {
    ...state,
    setPage,
    setPageSize,
    setTotalItems,
    setBackendMeta,
    setSortBy,
    setGlobalSearch,
    setFilterBy,
    setSelectedDataIds,
    resetTable,
    paginationProps,
    manualSorting,
    manualFiltering,
    manualPagination,
  };
}
