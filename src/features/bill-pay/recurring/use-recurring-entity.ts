"use client";
import { useState } from "react";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import { resolveRecurringEntityId } from "@/components/bill-pay/recurring-entity";
export function useRecurringEntity(profileEntityId?: string) {
  const entities = useTransactionLegalEntities("finance");
  const options =
    entities.data?.data?.filter((e) => e.legalEntityId !== "all") || [];
  const selection = useEntityWorkspaceStore((s) => s.selection);
  const primary = useEntityWorkspaceStore(
    (s) => s.snapshot?.primaryAssignment?.legalEntityId || null,
  );
  const [choice, setChoice] = useState("");
  const id = resolveRecurringEntityId(options, {
    profileEntityId,
    workspaceEnabled: entities.workspaceEnabled,
    workspaceSelection: selection,
    primaryAssignmentId: primary,
    legacyChoiceId: choice,
  });
  return {
    entities,
    options,
    id,
    setChoice,
    entity: options.find((e) => e.legalEntityId === id),
  };
}
