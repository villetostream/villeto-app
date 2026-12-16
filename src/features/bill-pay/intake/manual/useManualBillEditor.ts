"use client";

import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  useTransactionLegalEntities,
  useWorkspaceUnsavedChanges,
} from "@/features/entity-workspace/hooks";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import { useHeaderBackStore } from "@/stores/useHeaderBackStore";
import {
  useEligibleInvoiceVendors,
  useSaveManualBillDraft,
  useSubmitManualBill,
  useUpdateManualBillDraft,
} from "./queries";
import type {
  BillPayInvoiceDetail,
  ExternalPayeeBillSummary,
} from "@/queries/bill-pay/invoices";
import { useEligibleLegalEntities } from "@/queries/legal-entities";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { useExternalPayees } from "../../external-payees/queries";
import {
  getManualBillSubmitEligibility,
  prepareManualBillSave,
  validateManualBillAttachment,
} from "./save";
import { calculateBillDueDate, sameBillDate } from "./bill-details";
import {
  useBillDepartments,
  useBillPurchaseOrders,
  useLoadBillPurchaseOrder,
  type BillPurchaseOrder,
} from "./queries";
import { loadedLineItems, type EditableBillLineItem } from "./types";

export function useManualBillEditor(
  invoiceId?: string,
  draft?: BillPayInvoiceDetail,
) {
  const router = useRouter();
  const [selectedEntityId, setSelectedEntityId] = useState(() => {
    if (draft?.legalEntity?.legalEntityId) {
      return draft.legalEntity.legalEntityId;
    }
    if (!invoiceId && typeof window !== "undefined") {
      return (
        new URLSearchParams(window.location.search).get("legalEntityId") || ""
      );
    }
    return "";
  });
  const [prefillExternalPayeeId] = useState(() =>
    !invoiceId && typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("externalPayeeId") || ""
      : "",
  );
  const prefillApplied = useRef(false);
  const [vendorSelection, setRawVendorSelection] = useState<{
    entityId: string;
    vendorId: string;
    vendorSiteId: string;
    externalPayee: ExternalPayeeBillSummary | null;
  }>({
    entityId: draft?.legalEntity?.legalEntityId || "",
    vendorId: draft?.vendor?.vendorId || "",
    vendorSiteId: draft?.vendorSiteId || "",
    externalPayee: draft?.externalPayee ?? null,
  });
  const [invoiceNumber, setInvoiceNumber] = useState(
    draft?.invoiceNumber || "",
  );
  const [nonPoReason, setNonPoReason] = useState(draft?.nonPoReason || "");
  const [description, setDescription] = useState(draft?.notes || "");
  const [defaultInvoiceDate] = useState<Date>(() => new Date());
  const [invoiceDate, setInvoiceDate] = useState<Date | undefined>(() =>
    draft?.invoiceDate
      ? parseISO(draft.invoiceDate.slice(0, 10))
      : defaultInvoiceDate,
  );
  const [dueDateOverride, setDueDateOverride] = useState<Date | undefined>(
    draft?.dueDate &&
      !sameBillDate(
        parseISO(draft.dueDate.slice(0, 10)),
        calculateBillDueDate(
          draft.invoiceDate
            ? parseISO(draft.invoiceDate.slice(0, 10))
            : undefined,
          draft.paymentTerms?.days,
        ),
      )
      ? parseISO(draft.dueDate.slice(0, 10))
      : undefined,
  );
  const [lineItems, setLineItems] = useState<EditableBillLineItem[]>(() =>
    loadedLineItems(draft),
  );
  const [billType, setBillType] = useState(draft?.billType || "");
  const [departmentId, setDepartmentId] = useState(
    draft?.departmentId ||
      draft?.lineItems?.[0]?.department?.departmentId ||
      "",
  );
  const [manualTermsDays, setManualTermsDays] = useState<number | undefined>(
    draft?.paymentTerms?.days ?? undefined,
  );
  const [poSelection, setPoSelection] = useState<{
    entityId: string;
    vendorId: string;
    order: BillPurchaseOrder;
  } | null>(() =>
    draft?.purchaseOrder
      ? {
          entityId: draft.legalEntity?.legalEntityId || "",
          vendorId: draft.vendor?.vendorId || "",
          order: {
            ...draft.purchaseOrder,
            currency: draft.currency,
            paymentTerms: draft.paymentTerms || {},
            lineItems: [],
          },
        }
      : null,
  );
  const [poSearch, setPoSearch] = useState("");
  const [poPage, setPoPage] = useState(1);
  const poRequest = useRef(0);
  const loadPo = useLoadBillPurchaseOrder();
  const setVendorSelection: typeof setRawVendorSelection = (action) => {
    const next =
      typeof action === "function" ? action(vendorSelection) : action;
    if (
      next.entityId !== vendorSelection.entityId ||
      next.vendorId !== vendorSelection.vendorId ||
      next.externalPayee?.externalPayeeId !==
        vendorSelection.externalPayee?.externalPayeeId
    ) {
      poRequest.current += 1;
      setPoSelection(null);
      setLineItems([]);
      setPoPage(1);
      setPoSearch("");
      setManualTermsDays(undefined);
      setDueDateOverride(undefined);
    }
    setRawVendorSelection(next);
  };
  const [saved, setSaved] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const draftKey = useRef<{ signature: string; key: string } | null>(null);
  const directSubmitKey = useRef<{ signature: string; key: string } | null>(
    null,
  );
  const { setBackHandler, clearBackHandler } = useHeaderBackStore();

  const saveDraft = useSaveManualBillDraft();
  const updateDraft = useUpdateManualBillDraft();
  const submitBill = useSubmitManualBill();
  const financeEntities = useEligibleLegalEntities("finance");
  const {
    data: legalEntitiesData,
    workspaceEnabled,
    isLoading: entitiesLoading,
    isError: entitiesError,
  } = useTransactionLegalEntities("finance");
  const legalEntities = legalEntitiesData?.data || [];
  const workspaceEntityId = legalEntities[0]?.legalEntityId;
  const legalEntityId = workspaceEnabled
    ? workspaceEntityId && workspaceEntityId !== "all"
      ? workspaceEntityId
      : ""
    : selectedEntityId ||
      (legalEntities.length === 1 ? legalEntities[0].legalEntityId : "");
  const legalEntity = legalEntities.find(
    (entity) => entity.legalEntityId === legalEntityId,
  );
  const financeEntityEligible = Boolean(
    legalEntityId &&
      financeEntities.data?.some(
        (entity) => entity.legalEntityId === legalEntityId,
      ),
  );
  const vendorId =
    vendorSelection.entityId === legalEntityId ? vendorSelection.vendorId : "";
  const vendorSiteId =
    vendorSelection.entityId === legalEntityId
      ? vendorSelection.vendorSiteId
      : "";
  const externalPayee =
    vendorSelection.entityId === legalEntityId
      ? vendorSelection.externalPayee
      : null;
  const currency = legalEntity?.baseCurrency || "NGN";
  const {
    data: eligibleVendors,
    isLoading: vendorsLoading,
    isError: vendorsError,
    error: vendorsLoadError,
  } = useEligibleInvoiceVendors(legalEntityId);
  const selectedVendor = eligibleVendors?.vendors.find(
    (vendor) => vendor.vendorId === vendorId,
  );

  const prefillExternalPayees = useExternalPayees(
    legalEntityId,
    "",
    Boolean(!invoiceId && prefillExternalPayeeId && legalEntityId),
    { page: 1, limit: 100 },
  );

  useEffect(() => {
    if (
      prefillApplied.current ||
      !prefillExternalPayeeId ||
      !legalEntityId ||
      vendorId ||
      externalPayee
    ) {
      return;
    }
    const match = prefillExternalPayees.data?.data.find(
      (payee) => payee.externalPayeeId === prefillExternalPayeeId,
    );
    if (!match) return;
    prefillApplied.current = true;
    setRawVendorSelection({
      entityId: legalEntityId,
      vendorId: "",
      vendorSiteId: "",
      externalPayee: match,
    });
  }, [
    prefillExternalPayeeId,
    prefillExternalPayees.data?.data,
    legalEntityId,
    vendorId,
    externalPayee,
  ]);

  const selectedPo =
    poSelection?.entityId === legalEntityId &&
    poSelection.vendorId === vendorId &&
    !externalPayee
      ? poSelection.order
      : null;
  const purchaseOrderId = selectedPo?.purchaseOrderId;
  const purchaseOrders = useBillPurchaseOrders(
    legalEntityId,
    vendorId,
    poSearch,
    poPage,
  );
  const departments = useBillDepartments(legalEntityId);
  const paymentTermsDays = selectedPo?.paymentTerms.days ?? manualTermsDays;
  const paymentTermsName =
    selectedPo?.paymentTerms.days != null
      ? selectedPo.paymentTerms.name ||
        selectedPo.paymentTerms.code ||
        `Net ${paymentTermsDays}`
      : paymentTermsDays === 0
        ? "Due on receipt"
        : paymentTermsDays != null
          ? `Net ${paymentTermsDays}`
          : "";
  const calculatedDueDate = calculateBillDueDate(invoiceDate, paymentTermsDays);
  const dueDate = dueDateOverride ?? calculatedDueDate;
  const setDueDate = (date: Date | undefined) => setDueDateOverride(date);
  const selectPurchaseOrder = async (id: string) => {
    const request = ++poRequest.current;
    if (!id || id === "non_po") {
      setPoSelection(null);
      setLineItems([]);
      return;
    }
    try {
      const order = await loadPo.mutateAsync({
        legalEntityId,
        vendorId,
        purchaseOrderId: id,
        vendorInvoiceId: invoiceId,
      });
      if (request !== poRequest.current) return;
      setPoSelection({ entityId: legalEntityId, vendorId, order });
      setLineItems(
        order.lineItems.map((line) => ({
          description: line.name,
          detail: line.description || undefined,
          quantity: Number(line.remainingQuantity),
          remainingQuantity: Number(line.remainingQuantity),
          unitPrice: Number(line.unitPrice),
          taxPerUnit: line.taxRate * Number(line.unitPrice),
          taxAmount: (
            line.taxRate *
            Number(line.unitPrice) *
            Number(line.remainingQuantity)
          ).toFixed(4),
          categoryId: line.categoryId || undefined,
          purchaseOrderLineItemId: line.purchaseOrderLineItemId,
        })),
      );
    } catch (error) {
      if (request === poRequest.current)
        toast.error(getApiErrorMessage(error, "Could not load PO lines."));
    }
  };

  const [initialSignature] = useState(() =>
    draft
      ? JSON.stringify({
          legalEntityId: draft.legalEntity?.legalEntityId || "",
          vendorId: draft.vendor?.vendorId || "",
          vendorSiteId: draft.vendorSiteId || "",
          externalPayeeId: draft.externalPayee?.externalPayeeId || "",
          nonPoReason: draft.nonPoReason || "",
          purchaseOrderId: draft.purchaseOrder?.purchaseOrderId || "",
          billType: draft.billType || "",
          departmentId:
            draft.departmentId ||
            draft.lineItems?.[0]?.department?.departmentId ||
            "",
          paymentTermsDays: draft.paymentTerms?.days ?? null,
          invoiceNumber: draft.invoiceNumber,
          description: draft.notes || "",
          invoiceDate: draft.invoiceDate?.slice(0, 10) || null,
          dueDate: draft.dueDate?.slice(0, 10) || null,
          lineItems: loadedLineItems(draft),
        })
      : null,
  );
  const currentSignature = JSON.stringify({
    legalEntityId,
    vendorId,
    vendorSiteId,
    externalPayeeId: externalPayee?.externalPayeeId || "",
    nonPoReason,
    purchaseOrderId: purchaseOrderId || "",
    billType,
    departmentId,
    paymentTermsDays: paymentTermsDays ?? null,
    invoiceNumber,
    description,
    invoiceDate: invoiceDate ? format(invoiceDate, "yyyy-MM-dd") : null,
    dueDate: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
    lineItems,
  });
  const existingAttachment =
    draft?.intake?.documents?.find(
      (document) =>
        document.documentType === "invoice" &&
        document.malwareScanStatus === "clean",
    ) ?? null;
  const hasAttachment = Boolean(attachmentFile || existingAttachment);
  const submitEligibility = getManualBillSubmitEligibility({
    purchaseOrderId,
    hasAttachment,
    externalPayeeCanSubmitBill: externalPayee?.canSubmitBill,
  });

  const selectAttachmentFile = (file: File | null) => {
    if (!file) {
      setAttachmentFile(null);
      return;
    }
    const validation = validateManualBillAttachment(file);
    if (!validation.ok) {
      toast.error(validation.message);
      return;
    }
    setAttachmentFile(file);
  };

  useWorkspaceUnsavedChanges(
    !saved &&
      (invoiceId
        ? draft?.legalEntity?.legalEntityId === legalEntityId &&
          (currentSignature !== initialSignature || Boolean(attachmentFile))
        : !!(
            billType ||
            departmentId ||
            paymentTermsDays != null ||
            vendorId ||
            externalPayee ||
            nonPoReason ||
            invoiceNumber ||
            description ||
            !sameBillDate(invoiceDate, defaultInvoiceDate) ||
            dueDateOverride ||
            lineItems.length ||
            attachmentFile
          )),
  );

  const prepareBill = () =>
    prepareManualBillSave({
      financeEntityEligible,
      legalEntityId,
      vendorId,
      vendorSelected: Boolean(selectedVendor),
      externalPayeeId: externalPayee?.externalPayeeId,
      nonPoReason,
      purchaseOrderId,
      billType,
      departmentId,
      paymentTermsName,
      paymentTermsDays,
      vendorSiteId,
      siteRequired: Boolean(eligibleVendors?.siteRequired),
      invoiceNumber,
      invoiceDate,
      dueDate,
      description,
      currency,
      lineItems,
      invoiceId,
      draft,
    });

  const handleSaveDraft = async () => {
    const prepared = prepareBill();
    if (!prepared.ok) {
      toast.error(prepared.message);
      return;
    }

    try {
      let result: { vendorInvoiceId: string; attachmentFailed?: boolean };
      if (invoiceId) {
        result = await updateDraft.mutateAsync({
          invoiceIntakeId: draft!.intake!.invoiceIntakeId,
          vendorInvoiceId: invoiceId,
          invoice: prepared.payload,
          file: attachmentFile,
        });
      } else {
        const signature =
          legalEntityId + ":" + invoiceNumber.trim().toLowerCase();
        if (draftKey.current?.signature !== signature) {
          draftKey.current = { signature, key: crypto.randomUUID() };
        }
        result = await saveDraft.mutateAsync({
          legalEntityId,
          ...prepared.payload,
          idempotencyKey: draftKey.current.key,
          file: attachmentFile,
        });
      }
      setSaved(true);
      useEntityWorkspaceStore.getState().setDirty(false);
      if (result.attachmentFailed) {
        toast.warning(
          invoiceId
            ? "Draft updated, but the invoice attachment could not be uploaded. You can attach it from the bill page."
            : "Bill saved as a draft, but the invoice attachment could not be uploaded. You can attach it from the bill page.",
        );
      } else {
        toast.success(invoiceId ? "Draft updated." : "Bill saved as a draft.");
      }
      router.push("/bill-pay/" + result.vendorInvoiceId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save bill."));
    }
  };

  const handleSubmitBill = async () => {
    const prepared = prepareBill();
    if (!prepared.ok) {
      toast.error(prepared.message);
      return;
    }
    if (!submitEligibility.canSubmit) {
      toast.error(
        submitEligibility.reason ||
          "Complete all submission requirements before submitting.",
      );
      return;
    }

    try {
      const invoiceIntakeId = invoiceId
        ? draft?.intake?.invoiceIntakeId
        : undefined;
      let idempotencyKey: string | undefined;
      if (!invoiceIntakeId) {
        const signature =
          legalEntityId + ":" + invoiceNumber.trim().toLowerCase();
        if (directSubmitKey.current?.signature !== signature) {
          directSubmitKey.current = { signature, key: crypto.randomUUID() };
        }
        idempotencyKey = directSubmitKey.current.key;
      }

      const result = await submitBill.mutateAsync({
        legalEntityId,
        invoiceIntakeId,
        idempotencyKey,
        invoice: prepared.payload,
        file: attachmentFile,
      });

      const targetInvoiceId =
        result.vendorInvoiceId ||
        result.invoice?.vendorInvoiceId ||
        invoiceId;

      if (result.submitted === false) {
        toast.error(
          result.blockers?.[0]?.message ||
            "Resolve the invoice blockers before submitting.",
        );
        if (targetInvoiceId) {
          setSaved(true);
          useEntityWorkspaceStore.getState().setDirty(false);
          router.push("/bill-pay/" + targetInvoiceId);
        }
        return;
      }

      setSaved(true);
      useEntityWorkspaceStore.getState().setDirty(false);
      toast.success("Bill submitted for review.");
      router.push(targetInvoiceId ? "/bill-pay/" + targetInvoiceId : "/bill-pay");
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, "Failed to submit bill for review."),
      );
    }
  };

  useEffect(() => {
    setBackHandler(() =>
      router.push(invoiceId ? "/bill-pay/" + invoiceId : "/bill-pay"),
    );
    return () => clearBackHandler();
  }, [setBackHandler, clearBackHandler, router, invoiceId]);

  const addLineItem = () => {
    setLineItems((items) => [
      ...items,
      { description: "", quantity: 1, unitPrice: undefined },
    ]);
  };

  const updateLineItem = (
    index: number,
    changes: Partial<EditableBillLineItem>,
  ) => {
    setLineItems((items) =>
      items.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              ...changes,
              ...(changes.quantity != null && item.taxPerUnit != null
                ? { taxAmount: (changes.quantity * item.taxPerUnit).toFixed(4) }
                : {}),
            }
          : item,
      ),
    );
  };

  const lineSubtotal = lineItems.reduce(
    (total, item) => total + item.quantity * (item.unitPrice || 0),
    0,
  );

  return {
    purchaseOrderId,
    selectedPo,
    selectPurchaseOrder,
    purchaseOrders,
    poSearch,
    setPoSearch,
    poPage,
    setPoPage,
    poLoading: loadPo.isPending,
    billType,
    setBillType,
    departmentId,
    setDepartmentId,
    departments,
    paymentTermsDays,
    paymentTermsName,
    setManualTermsDays,
    calculatedDueDate,
    dueDateOverridden: Boolean(dueDateOverride),
    invoiceId,
    draft,
    selectedEntityId,
    setSelectedEntityId,
    setVendorSelection,
    externalPayee,
    nonPoReason,
    setNonPoReason,
    invoiceNumber,
    setInvoiceNumber,
    description,
    setDescription,
    invoiceDate,
    setInvoiceDate,
    dueDate,
    setDueDate,
    lineItems,
    setLineItems,
    legalEntities,
    legalEntityId,
    workspaceEnabled,
    entitiesLoading,
    entitiesError,
    financeEntityEligible,
    financeEntitiesLoading: financeEntities.isLoading,
    financeEntitiesError: financeEntities.isError,
    refetchFinanceEntities: financeEntities.refetch,
    vendorId,
    vendorSiteId,
    selectedVendor,
    eligibleVendors,
    vendorsLoading,
    vendorsError,
    vendorsLoadError,
    currency,
    lineSubtotal,
    attachmentFile,
    existingAttachment,
    hasAttachment,
    submitEligibility,
    selectAttachmentFile,
    addLineItem,
    updateLineItem,
    handleSaveDraft,
    handleSubmitBill,
    isSavingDraft: saveDraft.isPending || updateDraft.isPending,
    isSubmittingBill: submitBill.isPending,
    isSaving:
      saveDraft.isPending ||
      updateDraft.isPending ||
      submitBill.isPending ||
      loadPo.isPending,
    cancel: () =>
      router.push(invoiceId ? "/bill-pay/" + invoiceId : "/bill-pay"),
  };
}

export type ManualBillEditorState = ReturnType<typeof useManualBillEditor>;
