"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  Lock,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  NIGERIAN_BANKS,
  OTHER_BANK_VALUE,
  maskAccountNumber,
} from "@/features/bill-pay/shared/nigerian-banks";

const ENDPOINT = "/api/bff/bill-pay/external-supplier-details";
const SESSION_TOKEN_KEY = "villeto_ext_supplier_token";
const UNAVAILABLE_MESSAGE =
  "This link is unavailable. Ask the requesting company for a new link.";
const LOAD_ERROR_MESSAGE =
  "Villeto could not load your invitation right now. Please try again or reopen the link from your email.";

type Invitation = {
  supplierName: string;
  requestingEntityName: string;
  expiresAt?: string;
};

type SubmittedSummary = {
  bankName: string;
  accountHolderName: string;
  maskedAccountNumber: string;
};

function sendDetails(
  action: "preview" | "submit",
  body: Record<string, string | undefined>,
  signal?: AbortSignal,
) {
  return fetch(`${ENDPOINT}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    body: JSON.stringify(body),
    signal,
  });
}

async function extractErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const json = (await response.json()) as {
      message?: string | string[];
      error?: string;
    };
    if (Array.isArray(json.message) && json.message.length > 0) {
      return String(json.message[0]);
    }
    if (typeof json.message === "string" && json.message.trim()) {
      return json.message.trim();
    }
  } catch {
    // Ignore unparseable error body
  }
  return fallback;
}

function readStoredToken(): string {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function storeToken(value: string) {
  try {
    if (value) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, value);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage unavailability in strict privacy contexts
  }
}

export default function ExternalSupplierDetailsPage() {
  const tokenRef = useRef<string | undefined>(undefined);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [initialError, setInitialError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [submittedSummary, setSubmittedSummary] =
    useState<SubmittedSummary | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Bank Details
  const [selectedBank, setSelectedBank] = useState<string>("");
  const [customBankName, setCustomBankName] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  // Optional Business Details
  const [contactName, setContactName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [taxId, setTaxId] = useState("");
  const [registeredAddress, setRegisteredAddress] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (tokenRef.current === undefined) {
      const hashToken = window.location.hash.slice(1).trim();
      if (hashToken) {
        tokenRef.current = hashToken;
        storeToken(hashToken);
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname,
        );
      } else {
        tokenRef.current = readStoredToken();
      }
    }

    if (!tokenRef.current) {
      const frame = window.requestAnimationFrame(() =>
        setInitialError(UNAVAILABLE_MESSAGE),
      );
      return () => window.cancelAnimationFrame(frame);
    }

    const controller = new AbortController();
    sendDetails("preview", { token: tokenRef.current }, controller.signal)
      .then(async (response) => {
        if (response.status === 404 || response.status === 400) {
          tokenRef.current = "";
          storeToken("");
          setInitialError(UNAVAILABLE_MESSAGE);
          return;
        }
        if (!response.ok) throw new Error();
        const payload = (await response.json()) as { data: Invitation };
        setInvitation(payload.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setInitialError(LOAD_ERROR_MESSAGE);
        }
      });

    return () => controller.abort();
  }, []);

  const expiryState = (() => {
    if (!invitation?.expiresAt) {
      return { expired: false, label: "72-hour secure link" };
    }
    const expiresMs = new Date(invitation.expiresAt).getTime();
    if (Number.isNaN(expiresMs)) {
      return { expired: false, label: "72-hour secure link" };
    }
    const diffMs = expiresMs - nowMs;
    if (diffMs <= 0) {
      return { expired: true, label: "Link expired" };
    }
    const totalMinutes = Math.floor(diffMs / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return {
      expired: false,
      label:
        hours > 0
          ? `Expires in ${hours}h ${minutes}m`
          : `Expires in ${Math.max(1, minutes)}m`,
    };
  })();

  const resolvedBankName =
    selectedBank === OTHER_BANK_VALUE ? customBankName.trim() : selectedBank;

  const isFormComplete =
    Boolean(resolvedBankName.trim()) &&
    accountNumber.replace(/\D/g, "").length === 10 &&
    Boolean(accountHolderName.trim());

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tokenRef.current || saving) return;

    const cleanBankName = resolvedBankName.trim();
    const cleanAccountHolder = accountHolderName.trim();
    const cleanAccountNumber = accountNumber.replace(/\D/g, "");

    if (!cleanBankName) {
      setFormError("Select or enter your settlement bank name.");
      return;
    }
    if (!cleanAccountHolder) {
      setFormError("Enter the account holder name.");
      return;
    }
    if (cleanAccountNumber.length !== 10) {
      setFormError("Enter a valid 10-digit Nigerian NUBAN account number.");
      return;
    }

    setFormError("");
    setSaving(true);

    const payload: Record<string, string | undefined> = {
      token: tokenRef.current,
      bankName: cleanBankName,
      accountHolderName: cleanAccountHolder,
      accountNumber: cleanAccountNumber,
    };

    if (contactName.trim()) payload.contactName = contactName.trim();
    if (registrationNumber.trim()) {
      payload.registrationNumber = registrationNumber.trim();
    }
    if (taxId.trim()) payload.taxId = taxId.trim();
    if (registeredAddress.trim()) {
      payload.registeredAddress = registeredAddress.trim();
    }

    try {
      const response = await sendDetails("submit", payload);
      if (response.status === 404) {
        tokenRef.current = "";
        storeToken("");
        setInitialError(UNAVAILABLE_MESSAGE);
        return;
      }
      if (response.status === 400) {
        const message = await extractErrorMessage(
          response,
          "Please check your bank and business details and try again.",
        );
        setFormError(message);
        return;
      }
      if (!response.ok) throw new Error();

      tokenRef.current = "";
      storeToken("");
      setAccountNumber("");
      setSubmittedSummary({
        bankName: cleanBankName,
        accountHolderName: cleanAccountHolder,
        maskedAccountNumber: maskAccountNumber(cleanAccountNumber),
      });
    } catch {
      setFormError(
        "Villeto could not save your details right now. Please try again with the same information.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="h-svh overflow-hidden bg-[#f4f7f5] flex flex-col">
      {/* Top Security Header (fixed at top of viewport) */}
      <header className="shrink-0 z-20 border-b border-black/[0.06] bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/[0.08] bg-white shadow-xs">
              <Image
                src="/images/villeto-logo-v.png"
                alt="Villeto"
                width={22}
                height={20}
                className="object-contain"
                priority
              />
            </div>
            <div>
              <p className="text-[14px] font-bold leading-none text-[#10231d]">
                Villeto
              </p>
              <p className="mt-0.5 text-[11px] text-[#68726d]">
                Secure Supplier Details Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {invitation && !submittedSummary && !initialError && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  expiryState.expired
                    ? "bg-rose-100 text-rose-800"
                    : "bg-[#e7f6f2] text-[#087f70]"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {expiryState.label}
              </span>
            )}
            <span className="hidden items-center gap-1 rounded-full border border-black/[0.08] bg-[#f8fafa] px-2.5 py-1 text-[11px] font-medium text-[#52605b] sm:inline-flex">
              <Lock className="h-3 w-3 text-[#087f70]" />
              Encrypted
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col overflow-hidden px-4 py-5 sm:px-6 sm:py-7">
        {submittedSummary ? (
          <div className="rounded-[16px] border border-black/[0.06] bg-white p-6 shadow-sm sm:p-8 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e7f6f2] text-[#087f70]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-[20px] font-bold text-[#10231d]">
                  Bank details received
                </h1>
                <p
                  role="status"
                  className="mt-1 text-[13px] leading-relaxed text-[#52605b]"
                >
                  Thank you. Your settlement bank details have been securely
                  submitted for{" "}
                  <strong>{invitation?.requestingEntityName}</strong> and are
                  now awaiting Finance verification. You can safely close this
                  page.
                </p>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#c8ece4] bg-[#f7fbfa] p-4 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#087f70]">
                Submitted Account Summary
              </p>
              <dl className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-[#68726d]">Bank</dt>
                  <dd className="font-semibold text-[#10231d]">
                    {submittedSummary.bankName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#68726d]">Account Holder</dt>
                  <dd className="font-semibold text-[#10231d]">
                    {submittedSummary.accountHolderName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#68726d]">Account Number</dt>
                  <dd className="font-mono font-semibold text-[#10231d]">
                    {submittedSummary.maskedAccountNumber}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        ) : initialError || expiryState.expired ? (
          <div className="rounded-[16px] border border-rose-200 bg-white p-6 shadow-sm sm:p-8 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-[20px] font-bold text-[#10231d]">
                  {expiryState.expired
                    ? "This secure link has expired"
                    : "Invitation unavailable"}
                </h1>
                <p
                  role="alert"
                  className="text-[13px] leading-relaxed text-[#52605b]"
                >
                  {initialError || UNAVAILABLE_MESSAGE}
                </p>
              </div>
            </div>
            <div className="rounded-[10px] border border-black/[0.06] bg-[#f8fafa] px-4 py-3 text-[12px] text-[#68726d]">
              For security, supplier details links expire after 72 hours and can
              only be submitted once. Contact the Finance team that invited you
              to request a new link.
            </div>
          </div>
        ) : !invitation ? (
          <div className="rounded-[16px] border border-black/[0.06] bg-white p-8 shadow-sm text-center space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#087f70]" />
            <p role="status" className="text-[13px] font-medium text-[#52605b]">
              Loading your secure supplier invitation...
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[16px] border border-black/[0.06] bg-white shadow-sm">
            {/* Pinned Invitation Context Banner */}
            <div className="shrink-0 space-y-2 border-b border-black/[0.06] px-6 py-5 sm:px-8">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f6f2] px-2.5 py-1 text-[11px] font-semibold text-[#087f70]">
                <ShieldCheck className="h-3.5 w-3.5" />
                One-Time Settlement Verification
              </div>
              <h1 className="text-[20px] font-bold text-[#10231d] sm:text-[22px]">
                Provide supplier payment details
              </h1>
              <p className="text-[13px] leading-relaxed text-[#52605b]">
                <strong className="text-[#10231d]">
                  {invitation.requestingEntityName}
                </strong>{" "}
                has requested corporate bank details for{" "}
                <strong className="text-[#10231d]">
                  {invitation.supplierName}
                </strong>
                . No Villeto account is required.
              </p>
            </div>

            <form
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
              onSubmit={(event) => void handleSubmit(event)}
              autoComplete="off"
              noValidate
            >
              {/* Scrollable Form Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6">
                <fieldset disabled={saving} className="space-y-6">
                {/* Section 1: Settlement Bank Details */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-[#087f70]" />
                    <h2 className="text-[14px] font-bold text-[#10231d]">
                      Settlement Bank Account (NGN)
                    </h2>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="supplier-bank-select"
                      className="text-[12px] font-semibold text-[#10231d]"
                    >
                      Bank Name <span className="text-[#d33d44]">*</span>
                    </Label>
                    <Select
                      value={selectedBank}
                      onValueChange={(value) => {
                        setSelectedBank(value);
                        if (value !== OTHER_BANK_VALUE) setCustomBankName("");
                      }}
                    >
                      <SelectTrigger
                        id="supplier-bank-select"
                        className="h-10 rounded-[10px] border-black/[0.08] bg-white text-[13px]"
                      >
                        <SelectValue placeholder="Select your bank" />
                      </SelectTrigger>
                      <SelectContent className="rounded-[10px]">
                        {NIGERIAN_BANKS.map((bank) => (
                          <SelectItem
                            key={bank.code}
                            value={bank.name}
                            className="text-[13px]"
                          >
                            {bank.name}
                          </SelectItem>
                        ))}
                        <SelectItem
                          value={OTHER_BANK_VALUE}
                          className="text-[13px]"
                        >
                          Other Bank (Enter manually)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedBank === OTHER_BANK_VALUE && (
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="custom-bank-name"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Enter Bank Name{" "}
                        <span className="text-[#d33d44]">*</span>
                      </Label>
                      <Input
                        id="custom-bank-name"
                        value={customBankName}
                        onChange={(e) => setCustomBankName(e.target.value)}
                        maxLength={120}
                        placeholder="e.g. Globus Bank Limited"
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="accountNumber"
                          className="text-[12px] font-semibold text-[#10231d]"
                        >
                          10-Digit NUBAN Account Number{" "}
                          <span className="text-[#d33d44]">*</span>
                        </Label>
                        <span className="text-[11px] text-[#68726d]">
                          {accountNumber.length}/10
                        </span>
                      </div>
                      <Input
                        id="accountNumber"
                        name="accountNumber"
                        inputMode="numeric"
                        maxLength={10}
                        value={accountNumber}
                        onChange={(e) =>
                          setAccountNumber(
                            e.target.value.replace(/\D/g, "").slice(0, 10),
                          )
                        }
                        placeholder="0123456789"
                        className="h-10 rounded-[10px] border-black/[0.08] font-mono text-[13px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="accountHolderName"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Account Holder Name{" "}
                        <span className="text-[#d33d44]">*</span>
                      </Label>
                      <Input
                        id="accountHolderName"
                        name="accountHolderName"
                        maxLength={180}
                        value={accountHolderName}
                        onChange={(e) => setAccountHolderName(e.target.value)}
                        placeholder={invitation.supplierName}
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Optional Business Details */}
                <div className="space-y-4 border-t border-black/[0.06] pt-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-[#087f70]" />
                      <h2 className="text-[14px] font-bold text-[#10231d]">
                        Business &amp; Contact Information
                      </h2>
                    </div>
                    <span className="rounded-full bg-[#f3f5f4] px-2 py-0.5 text-[10px] font-semibold text-[#68726d]">
                      Optional
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="contactName"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Primary Contact Name
                      </Label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#84908a]" />
                        <Input
                          id="contactName"
                          name="contactName"
                          maxLength={180}
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="e.g. Adeola Ogunleye"
                          className="h-10 rounded-[10px] border-black/[0.08] pl-9 text-[13px]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="registrationNumber"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        RC / Registration Number
                      </Label>
                      <Input
                        id="registrationNumber"
                        name="registrationNumber"
                        maxLength={64}
                        value={registrationNumber}
                        onChange={(e) => setRegistrationNumber(e.target.value)}
                        placeholder="e.g. RC-1492038"
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="taxId"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Federal Tax ID / TIN
                      </Label>
                      <Input
                        id="taxId"
                        name="taxId"
                        maxLength={64}
                        value={taxId}
                        onChange={(e) => setTaxId(e.target.value)}
                        placeholder="e.g. 28941022-0001"
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="registeredAddress"
                        className="text-[12px] font-semibold text-[#10231d]"
                      >
                        Registered Business Address
                      </Label>
                      <Input
                        id="registeredAddress"
                        name="registeredAddress"
                        maxLength={500}
                        value={registeredAddress}
                        onChange={(e) => setRegisteredAddress(e.target.value)}
                        placeholder="e.g. 14 Adeola Odeku St, Victoria Island, Lagos"
                        className="h-10 rounded-[10px] border-black/[0.08] text-[13px]"
                      />
                    </div>
                  </div>
                </div>
              </fieldset>
              </div>

              {/* Pinned Bottom Action Bar */}
              <div className="shrink-0 space-y-3 border-t border-black/[0.06] bg-white px-6 py-4 sm:px-8">
                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={saving || !isFormComplete}
                  className="h-11 w-full rounded-[10px] bg-[#087f70] text-[13px] font-semibold text-white hover:bg-[#076b5e] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Submitting securely...
                    </>
                  ) : (
                    "Submit Settlement Details"
                  )}
                </Button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
