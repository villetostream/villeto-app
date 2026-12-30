"use client";

import Link from "next/link";
import { ListPagination } from "@/components/ui/list-pagination";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ChevronsUpDown,
  CircleDollarSign,
  FileText,
  FlaskConical,
  Landmark,
  Loader2,
  RefreshCcw,
  Scale,
  Settings2,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { OwnershipScopeBadge } from "@/components/accounting/OwnershipScopeBadge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTransactionLegalEntities } from "@/features/entity-workspace/hooks";
import { useEntityWorkspaceStore } from "@/features/entity-workspace/store";
import {
  useAccountingData,
  useProvisionAccounting,
} from "@/queries/accounting";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { useAuthorizationPolicies } from "@/features/auth/use-authorization-policies";

const money = (value: string | number, currency = "USD") =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(value))
    : "Not set";

function AccountingPage() {
  const policies = useAuthorizationPolicies();
  const entitiesQuery = useTransactionLegalEntities("accounting");
  const workspaceSelection = useEntityWorkspaceStore(
    (state) => state.selection,
  );
  const allMode =
    entitiesQuery.workspaceEnabled && workspaceSelection === "all";
  const entities = entitiesQuery.data?.data || [];
  const [selectedId, setSelectedId] = useState("");
  const legalEntityId = entitiesQuery.workspaceEnabled
    ? workspaceSelection || undefined
    : selectedId ||
      entities.find((item) => item.isDefault)?.legalEntityId ||
      (entities.length === 1 ? entities[0].legalEntityId : undefined);
  const entity = entities.find((item) => item.legalEntityId === legalEntityId);
  const [accountingTab, setAccountingTab] = useState("accounts");
  const [pages, setPages] = useState({ entity: legalEntityId, journal: 1, obligation: 1 });
  const journalPage = pages.entity === legalEntityId ? pages.journal : 1;
  const obligationPage = pages.entity === legalEntityId ? pages.obligation : 1;
  const setJournalPage = (journal: number) => setPages({ entity: legalEntityId, journal, obligation: obligationPage });
  const setObligationPage = (obligation: number) => setPages({ entity: legalEntityId, journal: journalPage, obligation });
  const data = useAccountingData(legalEntityId, { journalPage, obligationPage, activeTab: accountingTab });
  const provision = useProvisionAccounting();

  const accounts = data.accounts.data || [];
  const periods = data.periods.data || [];
  const journals = data.journals.data?.data || [];
  const obligations = useMemo(
    () => data.obligations.data?.data || [],
    [data.obligations.data],
  );
  const trialBalance = useMemo(() => {
    const result = data.trialBalance.data;
    return Array.isArray(result)
      ? result
      : result?.entityBreakdowns.flatMap((group) =>
          group.accounts.map((account) => ({
            ...account,
            legalEntity: group.legalEntity,
          })),
        ) || [];
  }, [data.trialBalance.data]);
  const outstandingByCurrency = useMemo(() => {
    const totals = new Map<string, number>();
    for (const bucket of data.obligationStatistics.data ?? []) {
      const currency = bucket.currency || "Unspecified";
      totals.set(currency, (totals.get(currency) ?? 0) + bucket.totalAmount);
    }
    return [...totals.entries()];
  }, [data.obligationStatistics.data]);
  const currency = entity?.baseCurrency || "USD";
  const outstanding = outstandingByCurrency.find(([code]) => code === currency)?.[1] ?? 0;
  const openObligationCount = useMemo(
    () =>
      (data.obligationStatistics.data ?? [])
        .filter((bucket) => bucket.status !== "settled")
        .reduce((sum, bucket) => sum + bucket.count, 0),
    [data.obligationStatistics.data],
  );
  const postedJournalCount = data.journalCount.data ?? 0;
  const openPeriods = periods.filter((item) => item.status === "open");
  const trialTotals = useMemo(
    () =>
      (allMode ? [] : trialBalance).reduce(
        (totals, item) => ({
          debit: totals.debit + Number(item.debitTotal || 0),
          credit: totals.credit + Number(item.creditTotal || 0),
        }),
        { debit: 0, credit: 0 },
      ),
    [trialBalance, allMode],
  );
  const isBalanced = Math.abs(trialTotals.debit - trialTotals.credit) < 0.01;
  const isLoading = entitiesQuery.isLoading || data.accounts.isLoading;

  const provisionChart = async () => {
    if (!legalEntityId) return;
    try {
      await provision.mutateAsync(legalEntityId);
      toast.success(
        accounts.length
          ? "Accounting configuration refreshed"
          : "AP subledger configured",
      );
    } catch {
      toast.error("Could not configure the AP subledger");
    }
  };

  const refresh = () => {
    void Promise.all([
      data.accounts.refetch(),
      data.periods.refetch(),
      accountingTab === "journals" ? data.journals.refetch() : Promise.resolve(),
      data.journalCount.refetch(),
      data.obligationStatistics.refetch(),
      accountingTab === "obligations" ? data.obligations.refetch() : Promise.resolve(),
      accountingTab === "trial" ? data.trialBalance.refetch() : Promise.resolve(),
    ]);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {!entitiesQuery.workspaceEnabled && (
          <Select value={legalEntityId || ""} onValueChange={setSelectedId}>
            <SelectTrigger className="h-9 w-full rounded-[8px] border-black/[0.08] bg-white px-3 text-[13px] shadow-none sm:w-72">
              <SelectValue placeholder="Select legal entity" />
            </SelectTrigger>
            <SelectContent className="rounded-[10px] border-black/[0.08]">
              {entities.map((item) => (
                <SelectItem
                  key={item.legalEntityId}
                  value={item.legalEntityId}
                  className="rounded-[7px]"
                >
                  {item.legalName} · {item.baseCurrency}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button
          variant="outline"
          size="icon"
          onClick={refresh}
          disabled={!legalEntityId}
          className="h-9 w-9 rounded-[8px] border-black/[0.08] bg-white text-[#68726d] shadow-none hover:bg-[#f9faf9] hover:text-[#087f70]"
        >
          <RefreshCcw className="size-3.5" />
          <span className="sr-only">Refresh accounting data</span>
        </Button>
        <Button
          variant="outlinePrimary"
          size="md"
          asChild
          className="h-9 rounded-[8px] px-3.5 text-[13px] font-semibold"
        >
          <Link href="/accounting/demo">
            <FlaskConical className="size-3.5" />
            Accounting Setup Demo
          </Link>
        </Button>
        {policies.accounting.canManageConfiguration && (
          <Button
            onClick={provisionChart}
            disabled={!legalEntityId || provision.isPending}
            className="h-9 rounded-[8px] bg-[#087f70] hover:bg-[#076b5e] text-white px-4 text-[13px] font-semibold shadow-none"
          >
            {provision.isPending ? (
              <Loader2 className="mr-2 size-3.5 animate-spin" />
            ) : (
              <Settings2 className="mr-2 size-3.5" />
            )}
            {accounts.length
              ? "Refresh configuration"
              : "Configure subledger"}
          </Button>
        )}
      </div>

      {!legalEntityId ? (
        <AccountingEmpty
          icon={<Landmark />}
          title="A legal entity is required"
          detail="Complete legal-entity setup before configuring accounts, fiscal periods, and invoice posting."
        />
      ) : (
        <>
          <section className="overflow-hidden rounded-[14px] border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
            <div className="grid lg:grid-cols-[1.35fr_repeat(3,0.65fr)]">
              <div className="border-b border-black/[0.06] p-5 lg:border-b-0 lg:border-r">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#087f70]/10 text-[#087f70]">
                      <Landmark className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-[14px] font-semibold text-[#15251f]">
                          {entity?.legalName}
                        </h2>
                        {entity?.isDefault && (
                          <span className="rounded-full bg-[#edf7f4] px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-[#087f70]">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] text-[#82908a]">
                        {allMode
                          ? "Authorized entities · totals by currency below"
                          : [
                              entity?.code,
                              entity?.countryOfRegistration,
                              `Functional currency: ${currency}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    status={entity?.readinessStatus || "provisional"}
                  />
                </div>
                {entity?.readinessBlockers?.length ? (
                  <div className="mt-4 flex items-start gap-2 rounded-[9px] bg-[#fff8e8] px-3 py-2 text-[10px] leading-4 text-[#94620d]">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                    <span>{entity.readinessBlockers[0]}</span>
                  </div>
                ) : null}
              </div>
              <OverviewMetric
                label="Chart accounts"
                value={String(accounts.length)}
                detail={`${accounts.filter((item) => item.isActive).length} active`}
                icon={<BookOpen />}
                isLoading={isLoading}
              />
              <OverviewMetric
                label="Open periods"
                value={String(openPeriods.length)}
                detail={`${periods.length} configured`}
                icon={<CalendarRange />}
                isLoading={isLoading}
              />
              <OverviewMetric
                label="Outstanding AP shown"
                value={
                  allMode ? "By currency below" : money(outstanding, currency)
                }
                detail={`${openObligationCount} obligations`}
                icon={<CircleDollarSign />}
                isLoading={isLoading}
              />
            </div>
          </section>

          {allMode && (
            <section className="grid gap-3 sm:grid-cols-2">
              {outstandingByCurrency.map(([currency, amount]) => (
                <div key={currency} className="rounded-xl border bg-white p-4">
                  <p className="text-sm">Outstanding AP shown · {currency}</p>
                  <strong>{money(amount, currency)}</strong>
                </div>
              ))}
            </section>
          )}
          <Tabs value={accountingTab} onValueChange={setAccountingTab} className="gap-4">
            <div className="overflow-x-auto">
              <TabsList className="inline-flex h-auto min-w-max rounded-[12px] border border-black/[0.06] bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                <AccountingTab value="accounts" icon={<BookOpen />}>
                  Chart of accounts
                </AccountingTab>
                <AccountingTab value="periods" icon={<CalendarRange />}>
                  Fiscal periods
                </AccountingTab>
                <AccountingTab value="journals" icon={<FileText />}>
                  Journals
                </AccountingTab>
                <AccountingTab value="obligations" icon={<WalletCards />}>
                  Obligations
                </AccountingTab>
                <AccountingTab value="trial" icon={<Scale />}>
                  Trial balance
                </AccountingTab>
              </TabsList>
            </div>

            <TabsContent value="accounts">
              <AccountingPanel
                title="Chart of accounts"
                description="Master COA codes, names, classifications, and hierarchy are shared at the Organization level; posting availability is controlled per Legal Entity."
                isLoading={isLoading}
                empty="Configure the subledger to seed the required accounts."
                aside={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <OwnershipScopeBadge
                      scope="organization"
                      label="Organization · Master COA"
                    />
                    <OwnershipScopeBadge
                      scope="legal_entity"
                      label="Legal entity · Availability"
                    />
                  </div>
                }
              >
                <AccountingTable
                  headers={["Account", "Classification", "Purpose", "Availability"]}
                >
                  {accounts.map((item) => (
                    <tr
                      key={item.ledgerAccountId}
                      className="border-t border-black/[0.05] first:border-t-0 hover:bg-[#f9fbfa]"
                    >
                      <PrimaryCell
                        title={item.name}
                        detail={[
                          item.code,
                          allMode ? item.legalEntity?.legalName : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                      <TextCell value={item.accountType} capitalize />
                      <TextCell
                        value={item.purpose.replaceAll("_", " ")}
                        capitalize
                      />
                      <td className="px-5 py-3.5">
                        <StatusPill
                          value={item.isActive ? "active" : "inactive"}
                        />
                      </td>
                    </tr>
                  ))}
                </AccountingTable>
              </AccountingPanel>
            </TabsContent>

            <TabsContent value="periods">
              <AccountingPanel
                title="Fiscal periods"
                description="Posting windows that control when journals may be recorded"
                isLoading={data.periods.isLoading}
                empty="No fiscal periods configured."
                aside={<OwnershipScopeBadge scope="entity_or_shared" />}
              >
                <AccountingTable
                  headers={["Period", "Start date", "End date", "Status"]}
                >
                  {periods.map((item) => (
                    <tr
                      key={item.fiscalPeriodId}
                      className="border-t border-black/[0.05] first:border-t-0 hover:bg-[#f9fbfa]"
                    >
                      <PrimaryCell
                        title={item.name}
                        detail={
                          allMode
                            ? item.legalEntity?.legalName || "Fiscal period"
                            : "Fiscal period"
                        }
                      />
                      <TextCell value={formatDate(item.startDate)} />
                      <TextCell value={formatDate(item.endDate)} />
                      <td className="px-5 py-3.5">
                        <StatusPill value={item.status} />
                      </td>
                    </tr>
                  ))}
                </AccountingTable>
              </AccountingPanel>
            </TabsContent>

            <TabsContent value="journals">
              <AccountingPanel
                title="Immutable journals"
                description={`${postedJournalCount} posted entries · corrections are recorded by reversal`}
                isLoading={data.journals.isLoading}
                empty="No invoice approvals have posted yet."
                aside={<OwnershipScopeBadge scope="legal_entity" />}
              >
                <AccountingTable
                  headers={[
                    "Entry",
                    "Posting date",
                    "Lines",
                    "Currency",
                    "Status",
                  ]}
                >
                  {journals.map((item) => (
                    <tr
                      key={item.journalEntryId}
                      className="border-t border-black/[0.05] first:border-t-0 hover:bg-[#f9fbfa]"
                    >
                      <PrimaryCell
                        title={item.entryNumber}
                        detail={[
                          item.description,
                          allMode ? item.legalEntity?.legalName : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                      <TextCell value={formatDate(item.postingDate)} />
                      <TextCell value={`${item.lineCount ?? 0} lines`} />
                      <TextCell value={item.currency} />
                      <td className="px-5 py-3.5">
                        <StatusPill value={item.status} />
                      </td>
                    </tr>
                  ))}
                </AccountingTable>
              <ListPagination page={journalPage} totalPages={data.journals.data?.meta.totalPages ?? 0} totalCount={data.journals.data?.meta.totalCount ?? 0} onPageChange={setJournalPage} isFetching={data.journals.isFetching} />
              </AccountingPanel>
            </TabsContent>

            <TabsContent value="obligations">
              <AccountingPanel
                title="Financial obligations"
                description="Approved invoices awaiting full or partial settlement"
                isLoading={data.obligations.isLoading}
                empty="Approved invoice obligations will appear here."
                aside={<OwnershipScopeBadge scope="legal_entity" />}
              >
                <AccountingTable
                  headers={[
                    "Vendor",
                    "Original",
                    "Outstanding",
                    "Due date",
                    "Status",
                  ]}
                >
                  {obligations.map((item) => (
                    <tr
                      key={item.financialObligationId}
                      className="border-t border-black/[0.05] first:border-t-0 hover:bg-[#f9fbfa]"
                    >
                      <PrimaryCell
                        title={
                          item.vendor?.displayName ||
                          item.vendor?.legalName ||
                          "Vendor"
                        }
                        detail={[
                          item.financialObligationId.slice(0, 8).toUpperCase(),
                          allMode ? item.legalEntity?.legalName : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                      <TextCell
                        value={money(item.originalAmount, item.currency)}
                        strong
                      />
                      <TextCell
                        value={money(item.outstandingAmount, item.currency)}
                        strong
                      />
                      <TextCell value={formatDate(item.dueDate)} />
                      <td className="px-5 py-3.5">
                        <StatusPill value={item.status} />
                      </td>
                    </tr>
                  ))}
                </AccountingTable>
              <ListPagination page={obligationPage} totalPages={data.obligations.data?.meta.totalPages ?? 0} totalCount={data.obligations.data?.meta.totalCount ?? 0} onPageChange={setObligationPage} isFetching={data.obligations.isFetching} />
              </AccountingPanel>
            </TabsContent>

            <TabsContent value="trial">
              <AccountingPanel
                title="Trial balance"
                description={
                  allMode
                    ? "Balances by legal entity and currency"
                    : `${money(trialTotals.debit, currency)} debit · ${money(trialTotals.credit, currency)} credit`
                }
                isLoading={data.trialBalance.isLoading}
                empty="No posted balances."
                aside={
                  <div className="flex flex-wrap items-center gap-2">
                    <OwnershipScopeBadge scope="legal_entity" />
                    {!allMode && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold ${isBalanced ? "bg-[#e8f8f5] text-[#087f70]" : "bg-[#fff0f1] text-[#b93643]"}`}
                      >
                        {isBalanced ? (
                          <CheckCircle2 className="size-3" />
                        ) : (
                          <AlertCircle className="size-3" />
                        )}
                        {isBalanced ? "Balanced" : "Out of balance"}
                      </span>
                    )}
                  </div>
                }
              >
                <AccountingTable
                  headers={["Account", "Debit", "Credit", "Net movement"]}
                >
                  {trialBalance.map((item) => {
                    const net =
                      Number(item.debitTotal || 0) -
                      Number(item.creditTotal || 0);
                    return (
                      <tr
                        key={item.ledgerAccountId}
                        className="border-t border-black/[0.05] first:border-t-0 hover:bg-[#f9fbfa]"
                      >
                        <PrimaryCell
                          title={item.name}
                          detail={[
                            item.code,
                            allMode ? item.legalEntity?.legalName : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        />
                        <TextCell
                          value={money(
                            item.debitTotal,
                            item.legalEntity?.baseCurrency || currency,
                          )}
                          strong
                        />
                        <TextCell
                          value={money(
                            item.creditTotal,
                            item.legalEntity?.baseCurrency || currency,
                          )}
                          strong
                        />
                        <TextCell
                          value={money(
                            Math.abs(net),
                            item.legalEntity?.baseCurrency || currency,
                          )}
                        />
                      </tr>
                    );
                  })}
                </AccountingTable>
              </AccountingPanel>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}

function OverviewMetric({
  label,
  value,
  detail,
  icon,
  isLoading,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  isLoading?: boolean;
}) {
  return (
    <div className="flex flex-col justify-between border-b border-black/[0.06] p-5 last:border-b-0 lg:border-b-0 lg:border-r lg:last:border-r-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#68726d]">{label}</p>
          {isLoading ? (
            <div className="mt-2 h-7 w-16 animate-pulse rounded-[6px] bg-[#f0f2f1]" />
          ) : (
            <p className="mt-2 text-[26px] font-bold leading-none text-[#0b100e] truncate">
              {value}
            </p>
          )}
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#087f70]/10 text-[#087f70] [&>svg]:size-5">
          {icon}
        </span>
      </div>
      {isLoading ? (
        <div className="mt-4 h-3 w-24 animate-pulse rounded-[4px] bg-[#f0f2f1]" />
      ) : (
        <p className="mt-4 text-[12px] text-[#84908a]">{detail}</p>
      )}
    </div>
  );
}

function AccountingTab({
  value,
  icon,
  children,
}: {
  value: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <TabsTrigger
      value={value}
      className="flex-none rounded-[9px] px-4 py-2 text-[13px] font-semibold text-[#68726d] hover:text-[#10231d] data-[state=active]:bg-[#087f70] data-[state=active]:text-white data-[state=active]:shadow-xs transition-colors cursor-pointer [&>svg]:size-4"
    >
      {icon}
      {children}
    </TabsTrigger>
  );
}

function AccountingPanel({
  title,
  description,
  empty,
  isLoading,
  aside,
  children,
}: {
  title: string;
  description: string;
  empty: string;
  isLoading: boolean;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const hasRows = Array.isArray(
    (children as React.ReactElement<{ children?: React.ReactNode }>).props
      ?.children,
  )
    ? ((children as React.ReactElement<{ children?: React.ReactNode[] }>).props
        .children?.length || 0) > 0
    : Boolean(
        (children as React.ReactElement<{ children?: React.ReactNode }>).props
          ?.children,
      );
  return (
    <section className="overflow-hidden rounded-[16px] border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] p-4 sm:p-5">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0b100e]">{title}</h2>
          <p className="mt-0.5 text-[12px] text-[#84908a]">{description}</p>
        </div>
        {aside}
      </div>
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-[#68726d]">
          <Loader2 className="size-4 animate-spin text-[#087f70]" /> Loading
          accounting data
        </div>
      ) : hasRows ? (
        children
      ) : (
        <div className="flex flex-col items-center py-20 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5f7f6] text-[#84908a]">
            <FileText className="size-5" />
          </span>
          <p className="mt-3 text-[13px] font-medium text-[#68726d]">{empty}</p>
        </div>
      )}
    </section>
  );
}

function extractCellText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractCellText).join(" ").trim();
  if (typeof node === "object" && "props" in node) {
    const props = (node as React.ReactElement<{ title?: string; value?: string; children?: React.ReactNode }>).props;
    if (typeof props.title === "string") return props.title;
    if (typeof props.value === "string") return props.value;
    return extractCellText(props.children);
  }
  return "";
}

function AccountingTable({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  const [sort, setSort] = useState<{ col: number; dir: "asc" | "desc" } | null>(
    null,
  );

  const sortedRows = useMemo(() => {
    const rows = Array.isArray(children) ? children : [children];
    if (!sort) return rows;
    return [...rows].sort((a, b) => {
      const cellsA = Array.isArray(a?.props?.children)
        ? a.props.children
        : [a?.props?.children];
      const cellsB = Array.isArray(b?.props?.children)
        ? b.props.children
        : [b?.props?.children];
      const rawA = extractCellText(cellsA[sort.col]).toLowerCase();
      const rawB = extractCellText(cellsB[sort.col]).toLowerCase();
      const numA = parseFloat(rawA.replace(/[^0-9.-]/g, ""));
      const numB = parseFloat(rawB.replace(/[^0-9.-]/g, ""));
      if (!Number.isNaN(numA) && !Number.isNaN(numB) && /^[\s₦$€£0-9.,+-]+$/.test(rawA) && /^[\s₦$€£0-9.,+-]+$/.test(rawB)) {
        return sort.dir === "asc" ? numA - numB : numB - numA;
      }
      if (rawA < rawB) return sort.dir === "asc" ? -1 : 1;
      if (rawA > rawB) return sort.dir === "asc" ? 1 : -1;
      return 0;
    });
  }, [children, sort]);

  const handleSort = (col: number) => {
    setSort((curr) =>
      curr?.col === col
        ? curr.dir === "asc"
          ? { col, dir: "desc" }
          : null
        : { col, dir: "asc" },
    );
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-left border-collapse">
        <thead>
          <tr className="border-b border-black/[0.06] text-[11px] font-bold uppercase tracking-wider text-[#84908a]">
            {headers.map((header, idx) => {
              const isSorted = sort?.col === idx;
              return (
                <th
                  key={header}
                  onClick={() => handleSort(idx)}
                  className="px-5 py-3.5 bg-white sticky top-0 z-10 whitespace-nowrap select-none cursor-pointer group hover:text-[#0b100e] transition-colors"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span className={isSorted ? "text-[#0b100e]" : ""}>
                      {header}
                    </span>
                    {isSorted ? (
                      sort.dir === "asc" ? (
                        <ArrowUp className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-[#087f70] shrink-0" />
                      )
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-[#84908a]/50 group-hover:text-[#0b100e] transition-colors shrink-0" />
                    )}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-black/[0.04]">{sortedRows}</tbody>
      </table>
    </div>
  );
}

function PrimaryCell({ title, detail }: { title: string; detail: string }) {
  return (
    <td className="max-w-xs px-5 py-3.5">
      <p className="truncate text-[13px] font-semibold text-[#0b100e]">
        {title}
      </p>
      <p className="mt-0.5 truncate text-[12px] text-[#84908a]">{detail}</p>
    </td>
  );
}

function TextCell({
  value,
  capitalize = false,
  strong = false,
}: {
  value: string;
  capitalize?: boolean;
  strong?: boolean;
}) {
  return (
    <td
      className={`px-5 py-3.5 text-[13px] ${capitalize ? "capitalize" : ""} ${strong ? "font-semibold text-[#0b100e]" : "font-normal text-[#68726d]"}`}
    >
      {value}
    </td>
  );
}

function StatusPill({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const positive = [
    "active",
    "open",
    "posted",
    "settled",
    "paid",
    "completed",
  ].includes(normalized);
  const warning = [
    "pending",
    "draft",
    "partially_paid",
    "outstanding",
  ].includes(normalized);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${positive ? "bg-[#e7f6f2] text-[#087f70]" : warning ? "bg-[#fff9e6] text-[#b27b00]" : "bg-[#f5f7f6] text-[#68726d]"}`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

function AccountingEmpty({
  icon,
  title,
  detail,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <section className="flex flex-col items-center rounded-[16px] border border-dashed border-black/[0.09] bg-white px-6 py-20 text-center">
      <span className="flex size-12 items-center justify-center rounded-[14px] bg-[#e8f8f5] text-[#087f70] [&>svg]:size-5">
        {icon}
      </span>
      <h2 className="mt-4 text-[16px] font-semibold text-[#16251f]">{title}</h2>
      <p className="mt-1.5 max-w-md text-[13px] leading-5 text-[#7b8782]">
        {detail}
      </p>
    </section>
  );
}

export default withPermissions(AccountingPage, [
  { resource: "accounting.account", action: "view" },
  { resource: "accounting.journal", action: "view" },
  { resource: "accounting.configuration", action: "manage" },
]);
