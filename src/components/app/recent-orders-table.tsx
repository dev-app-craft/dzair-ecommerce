"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatMoney, relativeTime, type AppLocale } from "@/lib/format";
import { wilayaName } from "@/lib/wilayas";
import { OrderStatusBadge } from "@/components/ui/status-badge";
import type { Overview } from "@/server/dashboard/queries";

export function RecentOrdersTable({
  orders,
  emptyLabel,
  now,
}: {
  orders: Overview["recentOrders"];
  emptyLabel: string;
  now: number;
}) {
  const t = useTranslations("orders.table");
  const locale = useLocale() as AppLocale;

  if (orders.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-full text-sm sm:min-w-[34rem]">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
              {t("number")}
            </th>
            <th scope="col" className="px-3 py-2.5 text-start font-medium">
              {t("customer")}
            </th>
            <th scope="col" className="hidden px-3 py-2.5 text-start font-medium sm:table-cell">
              {t("wilaya")}
            </th>
            <th scope="col" className="px-3 py-2.5 text-end font-medium">
              {t("total")}
            </th>
            <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
              {t("status")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.map((order) => (
            <tr key={order.id} className="transition-colors hover:bg-sunken/40">
              <td className="nums px-4 py-3 font-medium whitespace-nowrap text-ink sm:px-5">
                DZ-{String(order.number).padStart(4, "0")}
              </td>
              <td className="px-3 py-3">
                <p className="font-medium text-ink">{order.customerName}</p>
                <p className="nums text-xs text-muted" dir="ltr">
                  {order.customerPhone}
                </p>
              </td>
              <td className="hidden px-3 py-3 whitespace-nowrap text-muted sm:table-cell">
                {wilayaName(order.wilayaCode, locale)}
              </td>
              <td className="nums px-3 py-3 text-end font-medium whitespace-nowrap text-ink">
                {formatMoney(order.total, locale)}
              </td>
              <td className="px-4 py-3 sm:px-5">
                <div className="flex flex-col items-start gap-1">
                  <OrderStatusBadge status={order.status} />
                  <span className="text-2xs whitespace-nowrap text-muted">
                    {relativeTime(order.createdAt, locale, new Date(now))}
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
