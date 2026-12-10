"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { DataTableColumn } from "@/components/ui/data-table";
import { DataTable } from "@/components/ui/data-table";
import { formatDateTime, formatMoney, formatNumber, type AppLocale } from "@/lib/format";
import type { CustomerRow } from "@/server/customers/queries";

export function CustomersTable({ rows, failed }: { rows: CustomerRow[]; failed: boolean }) {
  const t = useTranslations("customers");
  const locale = useLocale() as AppLocale;

  const columns = React.useMemo<DataTableColumn<CustomerRow>[]>(
    () => [
      {
        id: "name",
        header: t("table.name"),
        cell: (row) => (
          <div>
            <p className="font-medium text-ink">{row.name}</p>
            {row.email ? <p className="text-xs text-muted" dir="ltr">{row.email}</p> : null}
          </div>
        ),
        sortValue: (row) => row.name,
      },
      {
        id: "phone",
        header: t("table.phone"),
        cell: (row) => (
          <span className="nums whitespace-nowrap" dir="ltr">{row.phone}</span>
        ),
        hideOnMobile: true,
      },
      {
        id: "orders",
        header: t("table.orders"),
        align: "end",
        cell: (row) => <span className="nums">{formatNumber(row.totalOrders, locale)}</span>,
        sortValue: (row) => row.totalOrders,
      },
      {
        id: "spent",
        header: t("table.spent"),
        align: "end",
        cell: (row) => (
          <span className="nums whitespace-nowrap font-medium text-ink">
            {formatMoney(row.totalSpent, locale)}
          </span>
        ),
        sortValue: (row) => Number(row.totalSpent),
        hideOnMobile: true,
      },
      {
        id: "lastOrder",
        header: t("table.lastOrder"),
        align: "end",
        cell: (row) =>
          row.lastOrderAt ? (
            <span className="whitespace-nowrap text-muted">
              {formatDateTime(new Date(row.lastOrderAt), locale)}
            </span>
          ) : (
            <span className="text-muted">—</span>
          ),
        sortValue: (row) => row.lastOrderAt ?? "",
        hideOnMobile: true,
      },
    ],
    [locale, t],
  );

  if (failed) {
    return (
      <div className="rounded-lg border border-border bg-surface p-6 text-center text-sm text-muted">
        {t("error")}
      </div>
    );
  }

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      searchable
      searchPlaceholder={t("searchPlaceholder")}
      searchText={(row) => [row.name, row.phone, row.email ?? ""].join(" ")}
      initialSort={{ id: "lastOrder", direction: "desc" }}
      empty={<span className="text-muted">{t("empty")}</span>}
      caption={t("title")}
    />
  );
}
