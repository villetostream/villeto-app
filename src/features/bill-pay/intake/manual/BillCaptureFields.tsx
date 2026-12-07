"use client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BILL_TYPES } from "./bill-details";
import type { ManualBillEditorState } from "./useManualBillEditor";

export function BillCaptureFields({
  editor: e,
}: {
  editor: ManualBillEditorState;
}) {
  return (
    <>
      <div className="space-y-2 sm:col-span-2 rounded-lg border p-4">
        <label htmlFor="bill-po" className="text-[13px] font-medium">
          Link an existing purchase order (optional)
        </label>
        <Input
          disabled={!e.vendorId || e.poLoading}
          aria-label="Search purchase orders"
          placeholder={
            e.vendorId ? "Search PO number" : "Select a vendor first"
          }
          value={e.poSearch}
          onChange={(event) => {
            e.setPoSearch(event.target.value);
            e.setPoPage(1);
          }}
        />
        <Select
          value={e.purchaseOrderId || "non_po"}
          onValueChange={(id) => void e.selectPurchaseOrder(id)}
          disabled={!e.vendorId || e.poLoading}
        >
          <SelectTrigger
            id="bill-po"
            aria-describedby={!e.vendorId ? "bill-po-help" : undefined}
          >
            <SelectValue placeholder="Choose a purchase order" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="non_po">
              No purchase order — Non-PO bill
            </SelectItem>
            {e.selectedPo &&
              !e.purchaseOrders.data?.data.some(
                (po) => po.purchaseOrderId === e.purchaseOrderId,
              ) && (
                <SelectItem value={e.selectedPo.purchaseOrderId}>
                  {e.selectedPo.poNumber}
                </SelectItem>
              )}
            {e.purchaseOrders.data?.data.map((po) => (
              <SelectItem key={po.purchaseOrderId} value={po.purchaseOrderId}>
                {po.poNumber} · {po.currency}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!e.vendorId && (
          <p id="bill-po-help" className="text-xs text-[#68726d]">
            {e.externalPayee
              ? "External suppliers use Non-PO bills. Select a registered vendor to link an existing purchase order."
              : "Select a registered vendor above to see purchase orders for that vendor and legal entity."}
          </p>
        )}
        {e.vendorId && e.purchaseOrders.isLoading && (
          <p role="status" className="text-xs">
            Loading purchase orders…
          </p>
        )}
        {e.purchaseOrders.isError && (
          <button
            type="button"
            onClick={() => void e.purchaseOrders.refetch()}
            className="text-xs text-red-700 underline"
          >
            Could not load purchase orders. Retry
          </button>
        )}
        {e.purchaseOrders.data && !e.purchaseOrders.data.data.length && (
          <p className="text-xs text-[#68726d]">
            No eligible issued purchase orders found for this supplier.
          </p>
        )}
        {(e.purchaseOrders.data?.meta.totalPages ?? 0) > 1 && (
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={e.poPage <= 1}
              onClick={() => e.setPoPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-xs">Page {e.poPage}</span>
            <Button
              type="button"
              variant="outline"
              disabled={
                e.poPage >= (e.purchaseOrders.data?.meta.totalPages ?? 1)
              }
              onClick={() => e.setPoPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
        {e.poLoading && (
          <p role="status" className="text-xs">
            Loading PO lines and payment terms…
          </p>
        )}
        {e.purchaseOrderId && (
          <Button
            type="button"
            variant="outline"
            disabled={e.poLoading}
            onClick={() => void e.selectPurchaseOrder(e.purchaseOrderId!)}
          >
            Reload PO lines
          </Button>
        )}
        {e.purchaseOrderId && (
          <p className="text-xs text-[#68726d]">
            PO lines are populated below. Remove items you are not billing and
            reduce quantities for a partial invoice.
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <label
          htmlFor="bill-classification"
          className="text-[13px] font-medium"
        >
          Bill classification
        </label>
        <Input
          id="bill-classification"
          value={e.purchaseOrderId ? "PO-backed" : "Non-PO"}
          readOnly
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="bill-type" className="text-[13px] font-medium">
          Bill type *
        </label>
        <Select value={e.billType} onValueChange={e.setBillType}>
          <SelectTrigger id="bill-type">
            <SelectValue placeholder="Select bill type" />
          </SelectTrigger>
          <SelectContent>
            {BILL_TYPES.map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="bill-department" className="text-[13px] font-medium">
          Department *
        </label>
        <Select
          value={e.departmentId}
          onValueChange={e.setDepartmentId}
          disabled={e.departments.isLoading || !e.legalEntityId}
        >
          <SelectTrigger id="bill-department">
            <SelectValue
              placeholder={
                e.departments.isLoading
                  ? "Loading departments…"
                  : "Select department"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {e.departments.data?.map((d) => (
              <SelectItem key={d.departmentId} value={d.departmentId}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-[#68726d]">
          Applies to every line on this bill.
        </p>
        {e.departments.isError && (
          <button
            type="button"
            onClick={() => void e.departments.refetch()}
            className="text-xs text-red-700 underline"
          >
            Could not load departments. Retry
          </button>
        )}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="bill-payment-terms" className="text-[13px] font-medium">
          Payment terms *
        </label>
        {e.selectedPo?.paymentTerms.days != null ? (
          <>
            <Input
              id="bill-payment-terms"
              readOnly
              value={`${e.paymentTermsName} (${e.paymentTermsDays} days)`}
            />
            <p className="text-xs text-[#68726d]">
              Inherited from the linked PO.
            </p>
          </>
        ) : (
          <>
            <Input
              id="bill-payment-terms"
              type="number"
              min={0}
              max={3650}
              step={1}
              list="bill-terms-options"
              value={e.paymentTermsDays ?? ""}
              placeholder="Enter number of days"
              onChange={(event) =>
                e.setManualTermsDays(
                  event.target.value === ""
                    ? undefined
                    : Number(event.target.value),
                )
              }
            />
            <datalist id="bill-terms-options">
              {[0, 7, 15, 30, 45, 60, 90].map((days) => (
                <option key={days} value={days}>
                  {days === 0 ? "Due on receipt" : `Net ${days}`}
                </option>
              ))}
            </datalist>
            <p className="text-xs text-[#68726d]">
              Days from the invoice date. Enter 0 for Due on receipt, or 30 for
              Net 30.
            </p>
          </>
        )}
      </div>
    </>
  );
}
