"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAxios } from "@/hooks/useAxios";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { unwrap } from "@/features/bill-pay/shared/query-utils";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { Button } from "@/components/ui/button";
type Policy = { allowCreatorApproval: boolean; version: number };
export function ApprovalSettings({ legalEntityId }: { legalEntityId: string }) {
  const api = useAxios(),
    client = useQueryClient(),
    permissions = useAuthorizationPolicies().billPay;
  const key = workspaceQueryKey([
    "bill-pay",
    "recurring",
    "approval-settings",
    legalEntityId,
  ]);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      unwrap<Policy>(
        (
          await api.get("/bill-pay/recurring-bill-approval-settings", {
            params: { legalEntityId },
            signal,
          })
        ).data,
      ),
    enabled: permissions.canViewConfiguration,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: async () =>
      api.patch("/bill-pay/recurring-bill-approval-settings", {
        legalEntityId,
        allowCreatorApproval: !query.data?.allowCreatorApproval,
        expectedVersion: query.data?.version,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  if (!permissions.canViewConfiguration) return null;
  return (
    <div className="rounded-xl border p-4 space-y-2 text-sm">
      <h3 className="font-semibold">Agreement approval policy</h3>
      {query.isPending ? (
        <p>Loading policy…</p>
      ) : query.isError ? (
        <p role="alert">
          Could not load policy.{" "}
          <button onClick={() => void query.refetch()} className="underline">
            Retry
          </button>
        </p>
      ) : (
        <>
          <p>
            {query.data.allowCreatorApproval
              ? "A creator with approver permission may approve."
              : "A different authorized approver must approve."}
          </p>
          {permissions.canManageConfiguration && (
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={async () => {
                try {
                  await mutation.mutateAsync();
                  toast.success("Approval policy updated");
                } catch (error) {
                  toast.error(
                    getApiErrorMessage(
                      error,
                      "Could not update approval policy.",
                    ),
                  );
                }
              }}
            >
              {query.data.allowCreatorApproval
                ? "Require another approver"
                : "Allow creator approval"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
