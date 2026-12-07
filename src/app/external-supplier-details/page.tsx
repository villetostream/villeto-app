"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const endpoint = "/api/bff/bill-pay/external-supplier-details";
const unavailable = "This link is unavailable. Ask the company that invited you for a new link.";
const loadError = "Villeto could not load your invitation. Reopen the link from your email to try again.";

type Invitation = {
  supplierName: string;
  requestingEntityName: string;
};

function sendDetails(action: "preview" | "submit", body: object, signal?: AbortSignal) {
  return fetch(`${endpoint}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    body: JSON.stringify(body),
    signal,
  });
}

export default function ExternalSupplierDetailsPage() {
  const token = useRef<string | undefined>(undefined);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [initialError, setInitialError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (token.current === undefined) {
      token.current = window.location.hash.slice(1);
      if (window.location.hash) {
        window.history.replaceState(window.history.state, "", window.location.pathname);
      }
    }
    if (!token.current) {
      void Promise.resolve().then(() => setInitialError(unavailable));
      return;
    }

    const controller = new AbortController();
    sendDetails("preview", { token: token.current }, controller.signal)
      .then(async (response) => {
        if (response.status === 404 || response.status === 400) {
          setInitialError(unavailable);
          return;
        }
        if (!response.ok) throw new Error();
        const { data } = await response.json() as { data: Invitation };
        setInvitation(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setInitialError(loadError);
      });

    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token.current || saving) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setFormError("");
    setSaving(true);
    try {
      const response = await sendDetails("submit", { ...fields, token: token.current });
      if (response.status === 404) {
        token.current = "";
        form.reset();
        setInitialError(unavailable);
        return;
      }
      if (response.status === 400) {
        setFormError("Check the bank details and try again.");
        return;
      }
      if (!response.ok) throw new Error();
      token.current = "";
      form.reset();
      setSubmitted(true);
    } catch {
      setFormError("Villeto could not save your details. Try again with the same information.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-svh bg-[#f4f7f5] px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-lg rounded-xl border bg-white p-6 shadow-sm sm:p-8">
        <p className="mb-3 font-semibold text-[#087f70]">Villeto</p>
        {submitted ? (
          <>
            <h1 className="text-2xl font-semibold">Bank details received</h1>
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              Your bank details are awaiting verification. You can close this page.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">Provide supplier details</h1>
            {initialError ? (
              <p role="alert" className="mt-2 text-sm text-muted-foreground">{initialError}</p>
            ) : invitation ? (
              <>
                <p className="mt-2 text-sm text-muted-foreground">
                  <strong>{invitation.requestingEntityName}</strong> requested bank details for{" "}
                  <strong>{invitation.supplierName}</strong>.
                </p>
                <form className="mt-6 space-y-5" onSubmit={submit} autoComplete="off">
                  <fieldset disabled={saving} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="bankName">Bank name</Label>
                      <Input id="bankName" name="bankName" required maxLength={120} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="accountHolderName">Account holder name</Label>
                      <Input id="accountHolderName" name="accountHolderName" required maxLength={180} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="accountNumber">Nigerian bank account number</Label>
                      <Input id="accountNumber" name="accountNumber" required inputMode="numeric"
                        pattern="[0-9]{10}" maxLength={10} aria-describedby="account-number-help" />
                      <p id="account-number-help" className="text-xs text-muted-foreground">Enter 10 digits.</p>
                    </div>
                    <details className="rounded-md border px-3 py-2">
                      <summary className="cursor-pointer text-sm font-medium">Optional business information</summary>
                      <div className="mt-4 space-y-3">
                        <div className="space-y-2">
                          <Label htmlFor="contactName">Contact name</Label>
                          <Input id="contactName" name="contactName" maxLength={180} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="registrationNumber">Registration number</Label>
                          <Input id="registrationNumber" name="registrationNumber" maxLength={64} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="taxId">Tax ID / TIN</Label>
                          <Input id="taxId" name="taxId" maxLength={64} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="registeredAddress">Registered address</Label>
                          <Input id="registeredAddress" name="registeredAddress" maxLength={500} />
                        </div>
                      </div>
                    </details>
                  </fieldset>
                  {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
                  <Button type="submit" disabled={saving} className="w-full">
                    {saving ? "Saving…" : "Submit details"}
                  </Button>
                </form>
              </>
            ) : (
              <p role="status" className="mt-2 text-sm text-muted-foreground">Loading invitation…</p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
