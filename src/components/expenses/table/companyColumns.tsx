"use client";

import { CompanyExpenseReport } from "@/lib/react-query/expenses";
import { ExpenseStatusBadge } from "@/components/expenses/ExpenseStatusBadge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ColumnDef, Row } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-stores";

// Helper for initials
const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

// Helper for formatted date
const formatDate = (dateString: string) => {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateString;
  }
};

function ActionsCell({ row, scope }: { row: Row<CompanyExpenseReport>; scope: string }) {
  const expense = row.original;
  const router = useRouter();

  return (
    <Button 
      variant="ghost" 
      size="icon" 
      className="cursor-pointer"
      onClick={() => router.push(`/expenses/company/${expense.reportId}?scope=${scope}`)}
    >
      <Eye className="w-4 h-4 text-muted-foreground" />
    </Button>
  );
}

export const getCompanyColumns = (scope: string): ColumnDef<CompanyExpenseReport>[] => [
  {
    accessorKey: "reportedBy",
    header: "REQUESTED BY",
    cell: ({ row }) => {
      const report = row.original;
      return (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8 shrink-0">
            <AvatarFallback className="bg-[#f5f7f6] text-[#5d6b64] text-[11px] font-semibold">
              {getInitials(report.reportedBy)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="font-semibold text-[#0b100e] leading-snug">
              {report.reportedBy}
            </div>
            <div className="text-[12px] font-normal text-[#84908a] leading-snug truncate max-w-[220px]">
              {report.reportTitle}
            </div>
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "costCenter",
    header: "COST CENTER",
    cell: ({ row }) => {
      const costCenter = row.getValue("costCenter") as string;
      return (
        <span className="font-normal text-[#68726d]">
          {costCenter || "Uncategorized"}
        </span>
      );
    },
  },
  {
    accessorKey: "totalAmount",
    header: "AMOUNT",
    cell: ({ row }) => {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        const getCurrencySymbol = useAuthStore((state) => state.getCurrencySymbol);
        const currencySymbol = getCurrencySymbol();
        const amount = row.getValue("totalAmount") as number;
        return (
          <span className="font-semibold text-[#0b100e]">
            {currencySymbol}{amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        );
    },
  },
  {
    accessorKey: "status",
    header: "STATUS",
    cell: ({ row }) => {
      const report = row.original as CompanyExpenseReport;
      // Managers see approvalStatus — where the report sits in the approval chain.
      // Fall back to status if approvalStatus isn't yet returned by the API.
      const displayStatus = report.approvalStatus ?? report.status;
      return (
        <ExpenseStatusBadge
          status={displayStatus}
          context="manager"
          className="border-transparent"
        />
      );
    },
  },
  {
    accessorKey: "updatedAt",
    header: "MODIFIED DATE",
    cell: ({ row }) => {
        const updatedAt = row.getValue("updatedAt") as string;
        return <span className="font-normal text-[#68726d]">{formatDate(updatedAt)}</span>;
    }
  },
  {
    accessorKey: "createdAt",
    header: "CREATED DATE",
    cell: ({ row }) => {
      const createdAt = row.getValue("createdAt") as string;
      return <span className="font-normal text-[#68726d]">{formatDate(createdAt)}</span>;
    },
    enableHiding: true,
  },
  {
    id: "actions",
    enableSorting: false,
    cell: ({ row }) => <ActionsCell row={row} scope={scope} />,
  },
];