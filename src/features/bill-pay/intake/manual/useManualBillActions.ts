"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAxios } from "@/hooks/useAxios";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";
import {
  useEntityWorkspaceStore,
  workspaceQueryKey,
} from "@/features/entity-workspace/store";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { invalidateInvoiceLists } from "../../shared/query-utils";
import {
  useAttachManualInvoiceDocument,
  useSaveManualBillDraft,
  useUpdateManualBillDraft,
} from "./queries";
import { prepareManualBillSave } from "./save";
import {
  manualBillSubmissionBlocker,
  submissionAttempt,
  submitManualBill,
} from "./submission";

type SaveInput = Parameters<typeof prepareManualBillSave>[0];
export function useManualBillActions(
  input: SaveInput,
  file: File | null,
  externalSupplierReady: boolean,
  onSaved: () => void,
) {
  const router = useRouter();
  const axios = useAxios();
  const client = useQueryClient();
  const { billPay } = useAuthorizationPolicies();
  const saveDraft = useSaveManualBillDraft();
  const updateDraft = useUpdateManualBillDraft();
  const attach = useAttachManualInvoiceDocument();
  const submit = useMutation({
    mutationFn: (payload: Parameters<typeof submitManualBill>[1]) =>
      submitManualBill(axios, payload),
    retry: false,
  });
  const busy = useRef(false);
  const draftKey = useRef<{ signature: string; key: string } | null>(null);
  const attempt = useRef<ReturnType<typeof submissionAttempt> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasCleanDocument =
    input.draft?.intake?.documents?.some(
      (document) =>
        document.documentType === "invoice" &&
        document.malwareScanStatus === "clean",
    ) ?? false;
  const submissionBlocker = manualBillSubmissionBlocker({
    canSubmit:
      billPay.canEditInvoice &&
      (!!input.invoiceId ||
        (billPay.canCreateInvoice && billPay.canCreateIntake)),
    purchaseOrderId: input.purchaseOrderId,
    externalSupplierReady,
    hasCleanDocument,
    file,
  });

  const save = async (mode: "draft" | "submit") => {
    if (busy.current) return;
    setError(null);
    const prepared = prepareManualBillSave(input);
    const blocker = !prepared.ok
      ? prepared.message
      : mode === "submit"
        ? submissionBlocker
        : null;
    if (blocker || !prepared.ok) {
      const message = blocker || "Complete the bill details.";
      setError(message);
      toast.error(message);
      return;
    }
    busy.current = true;
    try {
      let id: string;
      if (mode === "submit") {
        const payload = {
          legalEntityId: input.legalEntityId,
          ...prepared.payload,
          invoiceIntakeId: input.draft?.intake?.invoiceIntakeId,
        };
        attempt.current = submissionAttempt(attempt.current, payload, file);
        id = await submit.mutateAsync({
          ...payload,
          idempotencyKey: attempt.current.key,
          file,
        });
        void client.invalidateQueries({
          queryKey: workspaceQueryKey(["bill-pay"]),
        });
        invalidateInvoiceLists(client);
      } else if (input.invoiceId) {
        id = await updateDraft.mutateAsync({
          invoiceIntakeId: input.draft!.intake!.invoiceIntakeId,
          vendorInvoiceId: input.invoiceId,
          invoice: prepared.payload,
        });
        if (file)
          await attach.mutateAsync({
            invoiceIntakeId: input.draft!.intake!.invoiceIntakeId,
            file,
          });
      } else {
        const signature =
          input.legalEntityId + ":" + input.invoiceNumber.trim().toLowerCase();
        if (draftKey.current?.signature !== signature)
          draftKey.current = { signature, key: crypto.randomUUID() };
        id = await saveDraft.mutateAsync({
          legalEntityId: input.legalEntityId,
          ...prepared.payload,
          idempotencyKey: draftKey.current.key,
          file,
        });
      }
      onSaved();
      useEntityWorkspaceStore.getState().setDirty(false);
      toast.success(
        mode === "submit"
          ? "Bill submitted for review."
          : input.invoiceId
            ? "Draft updated."
            : "Bill saved as a draft.",
      );
      router.push("/bill-pay/" + id);
    } catch (cause) {
      const message = getApiErrorMessage(
        cause,
        mode === "submit"
          ? "Could not submit the bill. Your entries have been kept; retry when ready."
          : "Failed to save bill.",
      );
      setError(message);
      toast.error(message);
    } finally {
      busy.current = false;
    }
  };
  return {
    handleSaveDraft: () => save("draft"),
    handleSubmitForReview: () => save("submit"),
    isSaving:
      saveDraft.isPending ||
      updateDraft.isPending ||
      attach.isPending ||
      submit.isPending,
    isSubmitting: submit.isPending,
    submissionBlocker,
    error,
    hasCleanDocument,
  };
}
