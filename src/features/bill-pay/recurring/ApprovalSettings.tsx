"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, SlidersHorizontal } from "lucide-react";
import { useAxios } from "@/hooks/useAxios";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { unwrap } from "@/features/bill-pay/shared/query-utils";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import { Button } from "@/components/ui/button";

type Policy = { allowCreatorApproval: boolean; version: number };

export function ApprovalSettings({ legalEntityId }: { legalEntityId: string }) {
  const api = useAxios();
  const client = useQueryClient();
  const permissions = useAuthorizationPolicies().billPay;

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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#fbfcfb] p-4 text-xs">
      <div className="space-y-1">
        <h3 className="flex items-center gap-1.5 font-bold text-[#10231d]">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#087f70]" />
          Agreement approval policy
        </h3>
        {query.isPending ? (
          <p className="inline-flex items-center gap-1.5 text-[#68726d]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading policy…
          </p>
        ) : query.isError ? (
          <p role="alert" className="text-red-700">
            Could not load policy.{" "}
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-semibold underline"
            >
              Retry
            </button>
          </p>
        ) : (
          <p className="text-[#52605b]">
            {query.data.allowCreatorApproval
              ? "A creator with approver permission may approve."
              : "A different authorized approver must approve."}
          </p>
        )}
      </div>

      {!query.isPending && !query.isError && permissions.canManageConfiguration && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={mutation.isPending}
          className="h-8.5 rounded-[10px] border-black/10 text-xs font-semibold text-[#10231d]"
          onClick={async () => {
            try {
              await mutation.mutateAsync();
              toast.success("Approval policy updated");
            } catch (error) {
              toast.error(
                getApiErrorMessage(error, "Could not update approval policy."),
              );
            }
          }}
        >
          {query.data.allowCreatorApproval
            ? "Require another approver"
            : "Allow creator approval"}
        </Button>
      )}
    </div>
  );
}
