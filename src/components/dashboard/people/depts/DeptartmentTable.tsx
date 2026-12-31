import React, { useEffect } from 'react';
import { DataTable } from '@/components/datatable';
import { columns } from './column';
import { Department, useGetAllDepartmentsApi } from '@/queries/departments/get-all-departments';
import { useDataTable } from '@/components/datatable/useDataTable';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { toStringFilterRecord, unwrapFilterKeys } from '../user-table-utils';

const DepartmentTable = () => {
    const tableprops = useTableData();
    const debouncedSearch = useDebouncedValue(tableprops.globalSearch.trim(), 300);
    const searchReady = debouncedSearch === tableprops.globalSearch.trim();
    const statusFilter = tableprops.filterBy?.status;

    const depts = useGetAllDepartmentsApi({
        enabled: searchReady,
        params: {
            page: tableprops.page,
            limit: tableprops.pageSize,
            search: debouncedSearch || undefined,
            isActive:
                statusFilter === "active"
                    ? true
                    : statusFilter === "inactive"
                        ? false
                        : undefined,
        },
    });

    useEffect(() => {
        if (depts.data?.meta) {
            tableprops.setBackendMeta(depts.data.meta);
        }
    }, [depts.data?.meta, tableprops.setBackendMeta]);

    return (
        <DataTable
            data={depts?.data?.data ?? []}
            isLoading={depts.isLoading || !searchReady}
            manualPagination={true}
            manualFiltering={true}
            columns={columns}
            paginationProps={tableprops.paginationProps}
            enableRowSelection={true}
            enableColumnVisibility={true}
            selectedDataIds={tableprops.selectedDataIds}
            setSelectedDataIds={tableprops.setSelectedDataIds}
            tableHeader={{
                actionButton: <></>,
                isSearchable: true,
                isExportable: false,
                isFilter: true,
                enableColumnVisibility: true,
                search: tableprops.globalSearch,
                searchQuery: tableprops.setGlobalSearch,
                filterProps: {
                    title: "Filter Departments",
                    filterData: [
                        {
                            name: "status",
                            label: "Status",
                            type: "select",
                            options: [
                                { label: "Active", value: "active" },
                                { label: "Inactive", value: "inactive" },
                            ],
                        },
                    ],
                    onFilter: (filters) => {
                        tableprops.setFilterBy(
                            toStringFilterRecord(unwrapFilterKeys(filters)),
                        );
                    },
                },
                bulkActions: [],
            }}
        />
    );
};

export default DepartmentTable;

export const useTableData = (_data?: Department[]) => {
    return useDataTable({
        initialPage: 1,
        initialPageSize: 20,
        totalItems: 0,
        manualSorting: false,
        manualFiltering: true,
        manualPagination: true,
    });
}; 