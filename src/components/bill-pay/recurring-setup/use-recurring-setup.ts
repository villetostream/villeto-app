"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useRecurringEntity } from "@/features/bill-pay/recurring/use-recurring-entity";
import { useEligibleInvoiceVendors } from "@/features/bill-pay/intake/manual/queries";
import {
  useCreateRecurring,
  useUpdateRecurring,
  type RecurringCadence,
  type RecurringProfile,
} from "@/queries/bill-pay/recurring";
import { getApiErrorMessage } from "@/lib/types/api-error";
import type { PurchaseOrderChoice } from "@/features/bill-pay/recurring/types";
export interface RecurringSetupPrefill {
  legalEntityId?: string;
  vendorId?: string;
  description?: string;
  expectedAmount?: string;
  firstDate?: string;
  purchaseOrderId?: string;
  billingReference?: string;
  sourceInvoiceNumber?: string;
}
export interface RecurringBillFormProps {
  profile?: RecurringProfile;
  initialValues?: RecurringSetupPrefill;
  lockSchedule?: boolean;
  fullHeight?: boolean;
  onSaved: (id: string) => void;
  onCardSaved?: (id: string) => void;
  onCancel?: () => void;
}
export const CADENCE_OPTIONS: Array<{
  value: RecurringCadence;
  label: string;
}> = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];
export function useRecurringSetupState({
  profile,
  initialValues,
  lockSchedule = false,
  onSaved,
}: RecurringBillFormProps) {
  const entity = useRecurringEntity(
      profile?.legalEntityId || initialValues?.legalEntityId,
    ),
    selectedEntityId = entity.id;
  const vendors = useEligibleInvoiceVendors(selectedEntityId);
  const [vendorId, setVendorId] = useState(
    profile?.vendorId || initialValues?.vendorId || "",
  );
  const [billingMode, setBillingMode] = useState<
    "invoice_driven" | "schedule_generated"
  >(profile?.billingMode || "invoice_driven");
  const [poRequired, setPoRequired] = useState(
    Boolean(profile?.purchaseOrderId || initialValues?.purchaseOrderId),
  );
  const [purchaseOrderId, setPurchaseOrderId] = useState(
    profile?.purchaseOrderId || initialValues?.purchaseOrderId || "",
  );
  const [selectedPo, setSelectedPo] = useState<PurchaseOrderChoice | null>(null);
  const previous = useRef(selectedEntityId);
  useEffect(() => {
    if (!profile && previous.current && previous.current !== selectedEntityId) {
      setVendorId("");
      setPurchaseOrderId("");
      setSelectedPo(null);
      setPoRequired(false);
    }
    previous.current = selectedEntityId;
  }, [selectedEntityId, profile]);
  const [description, setDescription] = useState(
    profile?.description || initialValues?.description || "",
  );
  const [billingReference, setBillingReference] = useState(
    profile?.billingReference || initialValues?.billingReference || "",
  );
  const [cadence, setCadence] = useState<RecurringCadence>(
    profile?.cadence || "monthly",
  );
  const [firstDate, setFirstDate] = useState(
    profile?.firstExpectedInvoiceDate || initialValues?.firstDate || "",
  );
  const [endDate, setEndDate] = useState(profile?.endDate || "");
  const [expectedAmount, setExpectedAmount] = useState(
    profile?.expectedAmount || initialValues?.expectedAmount || "",
  );
  const [variancePercent, setVariancePercent] = useState(
    profile?.variancePercent || "",
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const create = useCreateRecurring(),
    update = useUpdateRecurring(),
    pending = create.isPending || update.isPending;
  const isStep1Complete = Boolean(
    selectedEntityId &&
      vendorId &&
      description.trim() &&
      firstDate &&
      (!poRequired || purchaseOrderId),
  );
  const isStep2Complete = billingMode !== "schedule_generated" || Boolean(expectedAmount);
  const canAccessStep = (target: number) =>
    target === 1 || (isStep1Complete && (target === 2 || isStep2Complete));
  const handleNextStep = () => {
    if (!isStep1Complete)
      return toast.error(
        "Choose the supplier, schedule name, and first billing date.",
      );
    if (step === 2 && !isStep2Complete)
      return toast.error("Enter the amount for each generated internal bill.");
    setStep((s) => (s === 1 ? 2 : 3));
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isStep1Complete || pending) return;
    if (!isStep2Complete)
      return toast.error("Enter the amount for each generated internal bill.");
    if (endDate && endDate < firstDate)
      return toast.error(
        "End date must be on or after the first billing date.",
      );
    if (variancePercent && !expectedAmount)
      return toast.error(
        "Enter an expected amount before setting a tolerance.",
      );
    const input = {
      legalEntityId: selectedEntityId,
      vendorId,
      billingMode,
      description: description.trim(),
      billingReference: billingReference.trim() || null,
      purchaseOrderId: purchaseOrderId || null,
      cadence,
      firstExpectedInvoiceDate: firstDate,
      endDate: endDate || null,
      expectedAmount: expectedAmount || null,
      variancePercent:
        billingMode === "schedule_generated" || variancePercent === ""
          ? null
          : Number(variancePercent),
    };
    try {
      const saved = profile
        ? await update.mutateAsync({
            id: profile.recurringBillId,
            expectedVersion: profile.version,
            ...input,
          })
        : await create.mutateAsync(input);
      toast.success(
        profile ? "Draft agreement updated" : "Draft agreement saved",
      );
      onSaved(saved.recurringBillId);
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, "Could not save the recurring agreement."),
      );
    }
  }
  return {
    profile,
    lockSchedule,
    entity,
    selectedEntityId,
    vendors,
    vendorId,
    setVendorId,
    billingMode,
    setBillingMode,
    purchaseOrderId,
    setPurchaseOrderId,
    selectedPo,
    setSelectedPo,
    poRequired,
    setPoRequired,
    description,
    setDescription,
    billingReference,
    setBillingReference,
    cadence,
    setCadence,
    firstDate,
    setFirstDate,
    endDate,
    setEndDate,
    expectedAmount,
    setExpectedAmount,
    variancePercent,
    setVariancePercent,
    step,
    setStep,
    pending,
    isStep1Complete,
    isStep2Complete,
    canAccessStep,
    handleNextStep,
    submit,
  };
}
export type RecurringSetupState = ReturnType<typeof useRecurringSetupState>;
