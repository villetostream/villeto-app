"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { useAxios } from "@/hooks/useAxios";
import { getApiErrorMessage } from "@/lib/types/api-error";
import { unwrap } from "../shared/query-utils";

type InvitationStatus =
  | { enabled: boolean; status: "not_requested" }
  | { enabled: boolean; status: "sent" | "expired"; expiresAt: string }
  | { enabled: boolean; status: "submitted" | "manually_confirmed"; maskedIdentifier: string | null };
type BankReview = { destinationId: string; supplierName: string; bankName: string; accountHolderName: string; accountNumber: string };

export function ExternalSupplierDetailsRequest({ externalPayeeId, legalEntityId, className = "", onConfirmed }: {
  externalPayeeId: string; legalEntityId: string; className?: string; onConfirmed?: () => void;
}) {
  const axios = useAxios();
  const client = useQueryClient();
  const [review, setReview] = useState<BankReview | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const path = `/bill-pay/external-payees/${externalPayeeId}`;
  const queryKey = workspaceQueryKey(["bill-pay", "external-supplier-details", legalEntityId, externalPayeeId]);
  const invitation = useQuery<InvitationStatus>({
    queryKey,
    refetchOnWindowFocus: "always",
    refetchInterval: (query) => query.state.data?.status === "sent" ? 15_000 : false,
    queryFn: async ({ signal }) => unwrap<InvitationStatus>((await axios.get(`${path}/details-invitations`, { params: { legalEntityId }, signal, _skipErrorToast: true })).data),
  });
  const send = useMutation({
    mutationFn: async () => { await axios.post(`${path}/details-invitations`, { legalEntityId }, { _skipErrorToast: true }); },
    onSuccess: () => toast.success("Supplier details link emailed."),
    onError: (error) => toast.error(getApiErrorMessage(error, "Could not email the supplier details link.")),
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  const closeReview = () => { setReview(null); setMethod(""); setNote(""); };
  const loadReview = async () => {
    setLoadingReview(true);
    try {
      const response = await axios.post(`${path}/bank-details/review`, { legalEntityId }, { _skipErrorToast: true });
      setReview(unwrap<BankReview>(response.data));
    } catch (error) { toast.error(getApiErrorMessage(error, "Could not load supplier bank details.")); }
    finally { setLoadingReview(false); }
  };
  const confirm = async () => {
    if (!review || !method) return;
    setConfirming(true);
    try {
      await axios.post(`${path}/manual-confirmation`, { legalEntityId, destinationId: review.destinationId, confirmationMethod: method, note: note.trim() || undefined }, { _skipErrorToast: true });
      closeReview();
      onConfirmed?.();
      await client.invalidateQueries({ queryKey: workspaceQueryKey(["bill-pay"]) });
      toast.success("Supplier manually confirmed. Bills can now be submitted for review.");
    } catch (error) { toast.error(getApiErrorMessage(error, "Could not confirm supplier details.")); }
    finally { setConfirming(false); }
  };

  const details = invitation.data;
  if (!details || (!details.enabled && details.status !== "submitted" && details.status !== "manually_confirmed")) return null;
  const submitted = details.status === "submitted";
  const confirmed = details.status === "manually_confirmed";
  const message = submitted
    ? `Bank details received${details.maskedIdentifier ? ` (${details.maskedIdentifier})` : ""}. Awaiting Finance confirmation.`
    : confirmed ? "Supplier bank details manually confirmed."
    : details.status === "sent" ? `Invitation sent. The link expires ${new Date(details.expiresAt).toLocaleString()}.`
    : details.status === "expired" ? "The supplier details link expired."
    : "Email the supplier a secure link to provide their bank details.";
  return (
    <section className={`flex flex-wrap items-center justify-between gap-3 rounded-md border bg-white px-4 py-3 ${className}`}>
      <div role="status"><h2 className="text-sm font-semibold">External supplier details</h2><p className="mt-1 text-sm text-muted-foreground">{message}</p></div>
      {submitted ? <Button variant="outline" type="button" disabled={loadingReview} onClick={() => void loadReview()}>{loadingReview ? "Loading…" : "Review bank details"}</Button> : !confirmed && <Button variant="outline" type="button" disabled={send.isPending} onClick={() => send.mutate()}>{send.isPending ? "Sending…" : details.status === "not_requested" ? "Request supplier details" : "Send a new link"}</Button>}
      <Dialog open={Boolean(review)} onOpenChange={(open) => { if (!open && !confirming) closeReview(); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Review supplier bank details</DialogTitle><DialogDescription>Confirm these details with the supplier through an independent channel before approving. Mono verification is not active.</DialogDescription></DialogHeader>
          {review && <div className="space-y-3 text-sm"><dl className="space-y-2 rounded-md border p-3"><div><dt className="text-muted-foreground">Supplier</dt><dd>{review.supplierName}</dd></div><div><dt className="text-muted-foreground">Bank</dt><dd>{review.bankName}</dd></div><div><dt className="text-muted-foreground">Account holder</dt><dd>{review.accountHolderName}</dd></div><div><dt className="text-muted-foreground">Account number</dt><dd>{review.accountNumber}</dd></div></dl>
            <div><label htmlFor="supplier-confirmation-method" className="font-medium">How did you confirm these details?</label><select id="supplier-confirmation-method" value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1 w-full rounded-md border bg-white p-2"><option value="">Select a method</option><option value="supplier_call">Call with supplier</option><option value="bank_document">Bank document</option><option value="other">Other independent check</option></select></div>
            <div><label htmlFor="supplier-confirmation-note" className="font-medium">Note (optional)</label><textarea id="supplier-confirmation-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-md border p-2" rows={2} /></div>
          </div>}
          <DialogFooter><Button variant="outline" type="button" disabled={confirming} onClick={closeReview}>Cancel</Button><Button type="button" disabled={!method || confirming} onClick={() => void confirm()}>{confirming ? "Confirming…" : "Confirm supplier"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
