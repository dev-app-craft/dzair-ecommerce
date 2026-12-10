"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { OrderStatusBadge } from "@/components/ui/status-badge";
import { formatDateTime, formatMoney, type AppLocale } from "@/lib/format";
import { wilayaName } from "@/lib/wilayas";
import { ORDER_STATUSES, type OrderStatusValue } from "@/lib/orders";
import type { OrderRow } from "@/server/dashboard/queries";
import { Link } from "@/i18n/navigation";

type Filter = "ALL" | OrderStatusValue;

export function OrdersTable({
  orders,
  failed,
  orderPrefix,
}: {
  orders: OrderRow[];
  failed: boolean;
  orderPrefix: string;
}) {
  const t = useTranslations("orders");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const [status, setStatus] = React.useState<Filter>("ALL");

  const filtered = React.useMemo(
    () => (status === "ALL" ? orders : orders.filter((order) => order.status === status)),
    [orders, status],
  );

  const columns = React.useMemo<DataTableColumn<OrderRow>[]>(
    () => [
      {
        id: "number",
        header: t("table.number"),
        cell: (row) => (
          <Link
            href={`/dashboard/orders/${row.id}`}
            className="nums -mx-4 -my-3 block px-4 py-3 font-medium whitespace-nowrap text-ink hover:text-accent"
          >
            {orderPrefix}-{String(row.number).padStart(4, "0")}
          </Link>
        ),
        sortValue: (row) => row.number,
      },
      {
        id: "customer",
        header: t("table.customer"),
        cell: (row) => (
          <div className="min-w-32">
            <p className="font-medium text-ink">{row.customerName}</p>
            <p className="nums text-xs text-muted" dir="ltr">
              {row.customerPhone}
            </p>
          </div>
        ),
        sortValue: (row) => row.customerName,
      },
      {
        id: "wilaya",
        header: t("table.wilaya"),
        cell: (row) => (
          <div className="min-w-24">
            <p className="text-ink">{wilayaName(row.wilayaCode, locale)}</p>
            <p className="text-xs text-muted">{row.commune}</p>
          </div>
        ),
        sortValue: (row) => row.wilayaCode,
        hideOnMobile: true,
      },
      {
        id: "items",
        header: "#",
        cell: (row) => <span className="nums text-muted">{row.items}</span>,
        sortValue: (row) => row.items,
        hideOnMobile: true,
      },
      {
        id: "total",
        header: t("table.total"),
        cell: (row) => (
          <span className="nums font-medium whitespace-nowrap text-ink">
            {formatMoney(row.total, locale)}
          </span>
        ),
        sortValue: (row) => Number(row.total),
        align: "end",
      },
      {
        id: "status",
        header: t("table.status"),
        cell: (row) => <OrderStatusBadge status={row.status} />,
      },
      {
        id: "date",
        header: t("table.date"),
        cell: (row) => (
          <span className="text-xs whitespace-nowrap text-muted">
            {formatDateTime(row.createdAt, locale)}
          </span>
        ),
        sortValue: (row) => new Date(row.createdAt).getTime(),
        hideOnMobile: true,
      },
    ],
    [t, locale, orderPrefix],
  );

  return (
    <DataTable
      columns={columns}
      rows={filtered}
      rowKey={(row) => row.id}
      searchable
      searchPlaceholder={t("searchPlaceholder")}
      searchText={(row) =>
        [
          `${orderPrefix}-${String(row.number).padStart(4, "0")}`,
          row.customerName,
          row.customerPhone,
          wilayaName(row.wilayaCode, locale),
          row.commune,
        ].join(" ")
      }
      initialSort={{ id: "date", direction: "desc" }}
      rowHref={(row) => `/dashboard/orders/${row.id}`}
      loading={false}
      error={
        failed ? (
          <EmptyState
            tone="danger"
            title={t("error.title")}
            description={t("error.description")}
          />
        ) : undefined
      }
      empty={
        <EmptyState
          title={status === "ALL" ? t("empty.title") : t("emptyFiltered.title")}
          description={
            status === "ALL" ? t("empty.description") : t("emptyFiltered.description")
          }
          action={
            status === "ALL" ? undefined : (
              <button
                type="button"
                onClick={() => setStatus("ALL")}
                className="text-sm font-medium text-accent-text underline-offset-4 hover:underline"
              >
                {tCommon("all")}
              </button>
            )
          }
        />
      }
      toolbarExtra={
        <div className="flex items-center gap-2">
          <label htmlFor="status-filter" className="sr-only">
            {t("filter")}
          </label>
          <div className="relative">
            <SlidersHorizontal
              className="pointer-events-none absolute inset-y-0 start-2.5 my-auto size-4 text-muted"
              aria-hidden="true"
            />
            <select
              id="status-filter"
              value={status}
              onChange={(event) => setStatus(event.target.value as Filter)}
              className="h-10 appearance-none rounded-sm border border-border-strong bg-surface ps-9 pe-8 text-sm text-ink shadow-1 focus:border-accent focus:ring-2 focus:ring-accent/25 focus:outline-none"
            >
              <option value="ALL">{tCommon("all")}</option>
              {ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`status.${value}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
      }
      caption={t("title")}
    />
  );
}
