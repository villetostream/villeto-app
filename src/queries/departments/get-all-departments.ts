import { workspaceQueryKey } from "@/features/entity-workspace/store";
import {
  keepPreviousData,
  UseQueryOptions,
  UseQueryResult,
  useQuery,
} from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import { STALE_TIMES } from "@/lib/constants/stale-times";
import { User } from "@/features/auth/types";

interface Response {
  data: Department[];
  meta: Meta;
  error: {
    error: string;
    message?: string;
    success: boolean;
  };
  message: string;
  status: number;
  statusCode: number;
  statusText: string;
}

export interface AppUser {
  invited?: boolean;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  status?: string;
  loginCount?: number;
  department?: any;
  departmentId?: string;
  position?: string;
  jobTitle?: string;
  manager?:
    | string
    | {
        userId?: string;
        name?: string | null;
        firstName?: string | null;
        lastName?: string | null;
      }
    | null;
  villetoRole?: any;
  role?: any;
  companyRole?: any;
  companyRoles?: any[];
  employeeExternalId?: string;
  businessUnit?: string;
  location?: string;
  managementLevel?: string;
  jobGrade?: string;
  employmentType?: string;
  employeeStatus?: string;
  cardIssued?: boolean;
  legalEntityName?: string;
  legalEntityCode?: string;
  legalEntity?: {
    code: string;
    legalName: string;
    baseCurrency: string;
    legalEntityId: string;
  };
}

export interface Meta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}
export interface Department {
  name: string;
  departmentName?: string;
  departmentId: string;
  description: string;
  isActive: boolean;
  totalAssignedUsers: number;
  departmentHead: User;
  createdAt: Date;
  updatedAt: Date;
  code?: string;
  head?: any;
  manager?: {
    userId?: string;
    name?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  members?: any[];
}

export interface GetDepartmentsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  isActive?: boolean;
}

export const useGetAllDepartmentsApi = (
  options?: Omit<UseQueryOptions<Response, Error>, "queryKey" | "queryFn"> & {
    params?: GetDepartmentsParams;
  },
): UseQueryResult<Response, Error> => {
  const axiosInstance = useAxios();
  const { params, ...queryOptions } = options ?? {};

  return useQuery<Response, Error>({
    queryKey: workspaceQueryKey(
      params
        ? [...QUERY_KEYS.people.departments, params]
        : QUERY_KEYS.people.departments,
    ),
    queryFn: async ({ signal }) => {
      const apiUrl = `${API_KEYS.DEPARTMENT.DEPARTMENTS}`;
      const response = await axiosInstance.get(apiUrl, {
        params,
        signal,
      });
      return response.data;
    },
    staleTime: STALE_TIMES.SLOW,
    placeholderData: keepPreviousData,
    ...queryOptions,
  });
};
