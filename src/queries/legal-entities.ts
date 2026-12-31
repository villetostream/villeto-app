import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAxios } from "@/hooks/useAxios";
import { API_KEYS } from "@/lib/constants/apis";

export type LegalEntityStatus = "active" | "inactive";
export type LegalEntityReadiness =
  | "provisional"
  | "procurement_ready"
  | "accounting_ready"
  | "payment_workflow_ready";

export interface LegalEntity {
  legalEntityId: string;
  code: string;
  legalName: string;
  countryOfRegistration: string;
  registeredAddress: string;
  baseCurrency: string;
  taxId?: string | null;
  registrationId?: string | null;
  isDefault: boolean;
  status: LegalEntityStatus;
  readinessStatus: LegalEntityReadiness;
  readinessBlockers: string[];
}

export function isProcurementReadyLegalEntity(entity: LegalEntity) {
  return (
    entity.status === "active" &&
    (entity.readinessStatus === "procurement_ready" ||
      entity.readinessStatus === "accounting_ready" ||
      entity.readinessStatus === "payment_workflow_ready")
  );
}

export interface LegalEntityInput {
  code: string;
  legalName: string;
  countryOfRegistration: string;
  registeredAddress: string;
  baseCurrency: string;
  taxId?: string;
  registrationId?: string;
  isDefault?: boolean;
}

export interface Currency {
  code: string;
  name: string;
  minorUnits: number;
}

export interface EntityWorkspaceSettings {
  enabled: boolean;
  deploymentAvailable: boolean;
  state: "enabled" | "company_disabled" | "deployment_disabled";
}

export function useEntityWorkspaceSettings() {
  const axios = useAxios();
  return useQuery<EntityWorkspaceSettings>({
    queryKey: workspaceQueryKey(["legal-entity-workspace-settings"]),
    queryFn: async () => {
      const response = await axios.get("/legal-entities/workspace/settings");
      return response.data?.data || response.data;
    },
  });
}

export function useEnableEntityWorkspace() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await axios.patch("/legal-entities/workspace/settings", { enabled: true }))
        .data,
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: workspaceQueryKey(["legal-entity-workspace-settings"]),
      });
      client.invalidateQueries({ queryKey: ["entity-workspace-bootstrap"] });
    },
  });
}

export interface EmployeeAssignmentRow {
  user: {
    userId: string;
    firstName: string;
    lastName: string;
    email: string;
    jobTitle: string | null;
    position: string | null;
  };
  assignment: {
    legalEntity: Pick<LegalEntity, "legalEntityId" | "legalName">;
  } | null;
}

export interface EmployeeAssignmentsPage {
  data: EmployeeAssignmentRow[];
  meta: {
    totalCount: number;
    totalPages: number;
    currentPage: number;
    limit: number;
  };
  summary: { unassignedCount: number };
}

export interface EmployeeAssignmentsParams {
  page: number;
  limit: number;
  search: string;
  filter: "all" | "assigned" | "unassigned";
}

export interface EmployeeAssignmentInput {
  userId: string;
  legalEntityId: string;
  effectiveFrom: string;
  reason?: string;
}

const key = ["legal-entities"] as const;

export function useLegalEntities(options?: { enabled?: boolean }) {
  const axios = useAxios();
  return useQuery<{ data: LegalEntity[] }>({
    queryKey: workspaceQueryKey(key),
    queryFn: async ({ signal }) =>
      (await axios.get(API_KEYS.LEGAL_ENTITY.LIST, { signal })).data,
    enabled: options?.enabled,
  });
}

export function useEligibleLegalEntities(
  action:
    | "requester"
    | "approver"
    | "procurement"
    | "finance"
    | "accounting"
    | "administrator"
    | "vendor_administration",
  options?: { enabled?: boolean },
) {
  const axios = useAxios();
  return useQuery<LegalEntity[]>({
    queryKey: workspaceQueryKey(["eligible-legal-entities", action]),
    queryFn: async () => {
      const response = (await axios.get(API_KEYS.LEGAL_ENTITY.ELIGIBLE(action)))
        .data as {
        data?: { entities?: LegalEntity[] };
        entities?: LegalEntity[];
      };
      const payload = response.data || response;
      return Array.isArray(payload.entities) ? payload.entities : [];
    },
    enabled: options?.enabled,
  });
}

export function useCurrencies(options?: { enabled?: boolean }) {
  const axios = useAxios();
  return useQuery<{ data: Currency[] }>({
    queryKey: workspaceQueryKey(["reference-currencies"]),
    queryFn: async () =>
      (await axios.get(API_KEYS.LEGAL_ENTITY.CURRENCIES)).data,
    staleTime: 24 * 60 * 60 * 1000,
    enabled: options?.enabled,
  });
}

export function useCreateLegalEntity() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: LegalEntityInput) =>
      (await axios.post(API_KEYS.LEGAL_ENTITY.LIST, input)).data,
    onSuccess: () =>
      client.invalidateQueries({ queryKey: workspaceQueryKey(key) }),
  });
}

export function useUpdateLegalEntity(id: string) {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<LegalEntityInput>) =>
      (await axios.patch(API_KEYS.LEGAL_ENTITY.DETAIL(id), input)).data,
    onSuccess: () =>
      client.invalidateQueries({ queryKey: workspaceQueryKey(key) }),
  });
}

export function useSetDefaultLegalEntity() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await axios.patch(API_KEYS.LEGAL_ENTITY.DEFAULT(id))).data,
    onSuccess: () =>
      client.invalidateQueries({ queryKey: workspaceQueryKey(key) }),
  });
}

export function useSetLegalEntityStatus() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: LegalEntityStatus;
    }) =>
      (await axios.patch(API_KEYS.LEGAL_ENTITY.STATUS(id), { status })).data,
    onSuccess: () =>
      client.invalidateQueries({ queryKey: workspaceQueryKey(key) }),
  });
}

const employeeAssignmentsKey = ["employee-assignment-page"] as const;

export function useEmployeeAssignmentsPage(params: EmployeeAssignmentsParams) {
  const axios = useAxios();
  return useQuery<EmployeeAssignmentsPage>({
    queryKey: workspaceQueryKey([...employeeAssignmentsKey, params]),
    queryFn: async ({ signal }) =>
      (
        await axios.get(API_KEYS.LEGAL_ENTITY.EMPLOYEE_ASSIGNMENTS, {
          params,
          signal,
        })
      ).data,
  });
}

export function useAssignEmployeeLegalEntity() {
  const axios = useAxios();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, ...input }: EmployeeAssignmentInput) =>
      (
        await axios.post(API_KEYS.LEGAL_ENTITY.USER_ASSIGNMENTS(userId), {
          ...input,
          assignmentType: "primary",
        })
      ).data,
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: workspaceQueryKey(employeeAssignmentsKey),
      }),
  });
}
