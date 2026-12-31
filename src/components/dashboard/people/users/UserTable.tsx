import React, { useEffect, useState } from 'react';
import { DataTable } from '@/components/datatable';
import { columns } from './column';
import { useDataTable } from '@/components/datatable/useDataTable';
import { useGetAllRolesApi } from '@/queries/role/get-all-roles';
import { useGetAllUsersApi } from '@/queries/users/get-all-users';
import { useGetAllDepartmentsApi, AppUser } from '@/queries/departments/get-all-departments';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
    formatDepartmentOptionLabel,
    formatRoleOptionLabel,
    getDepartmentOptionValue,
    toStringFilterRecord,
    unwrapFilterKeys,
} from '../user-table-utils';

const UsersTable = () => {
    const tableprops = useTableData();
    const [filtersOpened, setFiltersOpened] = useState(false);
    const debouncedSearch = useDebouncedValue(tableprops.globalSearch.trim(), 300);
    const searchReady = debouncedSearch === tableprops.globalSearch.trim();
    const filters = tableprops.filterBy || {};

    const usersApi = useGetAllUsersApi({
        enabled: searchReady,
        params: {
            view: "summary",
            page: tableprops.page,
            limit: tableprops.pageSize,
            search: debouncedSearch || undefined,
            status: filters.status || "all",
            departmentId: filters.departmentId && filters.departmentId !== "all" ? filters.departmentId : undefined,
            roleId: filters.roleId && filters.roleId !== "all" ? filters.roleId : undefined,
        },
    });
    const depts = useGetAllDepartmentsApi({ enabled: filtersOpened });
    const roles = useGetAllRolesApi({ view: "lookup", limit: 100 }, { enabled: filtersOpened });

    useEffect(() => {
        if (usersApi.data?.meta) {
            tableprops.setBackendMeta(usersApi.data.meta);
        }
    }, [usersApi.data?.meta, tableprops.setBackendMeta]);

    return (
        <DataTable
            data={usersApi?.data?.data ?? []}
            isLoading={usersApi.isLoading || !searchReady}
            manualPagination={true}
            manualFiltering={true}
            columns={columns(() => {})}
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
                    title: "Filter Users",
                    onOpen: () => setFiltersOpened(true),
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
                        {
                            name: "departmentId",
                            label: "Department",
                            type: "select",
                            options: depts?.data?.data?.map((d) => ({
                                label: formatDepartmentOptionLabel(d),
                                value: getDepartmentOptionValue(d),
                            })) || [],
                        },
                        {
                            name: "roleId",
                            label: "Role",
                            type: "select",
                            options: roles?.data?.data?.map((r) => ({
                                label: formatRoleOptionLabel(r),
                                value: r.roleId,
                            })) || [],
                        },
                    ],
                    onFilter: (nextFilters) => {
                        tableprops.setFilterBy(
                            toStringFilterRecord(unwrapFilterKeys(nextFilters)),
                        );
                    },
                },
                bulkActions: [],
            }}
        />
    );
};

export default UsersTable;

export const useTableData = (_data?: AppUser[]) => {
    return useDataTable({
        initialPage: 1,
        initialPageSize: 20,
        totalItems: 0,
        manualSorting: false,
        manualFiltering: true,
        manualPagination: true,
    });
};