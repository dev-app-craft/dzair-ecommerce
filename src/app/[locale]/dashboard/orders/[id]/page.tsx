import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getActiveMembership, readCsrfToken } from "@/server/auth/session";
import { db } from "@/server/db";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { OrderStatusBadge } from "@/components/ui/status-badge";
import { OrderStatusActions } from "@/components/app/order-status-actions";
import { CreateShipment } from "@/components/app/create-shipment";
import { getOrderShipment } from "@/server/api/shipping";
import { listAccountSummaries } from "@/server/shipping/accounts";
import { can } from "@/server/auth/rbac";
import { getTranslations as getShippingTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatMoney, type AppLocale } from "@/lib/format";
import { wilayaName } from "@/lib/wilayas";

type PageProps = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "orders" });
  return { title: t("title") };
}

export default async function OrderDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("orders");
  const active = await getActiveMembership();
  if (!active) return null;

  const order = await db.order.findFirst({
    where: { id, storeId: active.store.id },
    include: {
      items: { orderBy: { id: "asc" } },
      events: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } },
    },
  });
  if (!order) notFound();
  const csrf = await readCsrfToken();

  const [shipment, shipAccounts] = await Promise.all([
    getOrderShipment(active.store.id, order.id),
    listAccountSummaries(active.store.id),
  ]);
  const canShip = can(active.membership.role, "orders:write");
  const activeAccounts = shipAccounts.filter((account) => account.active);
  const tShip = await getShippingTranslations("shipping.ship");

  const details: Array<[string, string]> = [
    [t("detail.customer"), order.customerName],
    [t("detail.phone"), order.customerPhone],
    [t("detail.address"), order.addressLine],
    [t("detail.wilaya"), `${wilayaName(order.wilayaCode, locale as AppLocale)} — ${order.commune}`],
    [t("detail.placed"), formatDateTime(order.createdAt, locale as AppLocale)],
  ];

  return (
    <div>
      <PageHeader
        eyebrow={active.store.name}
        title={`${active.store.settings?.orderPrefix ?? "DZ"}-${String(order.number).padStart(4, "0")}`}
        subtitle={`${order.customerName} · ${formatDateTime(order.createdAt, locale as AppLocale)}`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">{t("detail.items")}</h2>
            <OrderStatusBadge status={order.status} />
          </div>
          <ul className="mt-4 divide-y divide-border">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-baseline justify-between gap-4 py-3">
                <div>
                  <p className="font-medium text-ink">{item.name}</p>
                  <p className="nums text-xs text-muted">
                    × {item.quantity} · {formatMoney(item.unitPrice.toString(), locale as AppLocale)}
                  </p>
                </div>
                <span className="nums font-medium whitespace-nowrap text-ink">
                  {formatMoney(item.total.toString(), locale as AppLocale)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
            <span className="text-sm text-muted">{t("table.total")}</span>
            <span className="nums text-lg font-semibold text-ink">
              {formatMoney(order.total.toString(), locale as AppLocale)}
            </span>
          </div>
        </Card>

        <div className="grid gap-4">
          <Card className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-ink">{t("detail.info")}</h2>
            <dl className="mt-4 grid gap-3">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="text-sm font-medium text-ink" dir={label === t("detail.phone") ? "ltr" : undefined}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-5 sm:p-6">
            <OrderStatusActions
              csrf={csrf}
              orderId={order.id}
              current={order.status}
            />
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-ink">{tShip("title")}</h2>
            {shipment ? (
              <div className="mt-3 grid gap-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success">{tShip(`status.${shipment.status}`)}</Badge>
                  {shipment.sandbox ? <Badge tone="info">{tShip("sandbox")}</Badge> : null}
                  {shipment.carrier ? <span className="text-muted">{shipment.carrier}</span> : null}
                </div>
                <p className="text-muted">
                  {tShip("tracking")}:{" "}
                  <code className="font-mono text-ink" dir="ltr">
                    {shipment.tracking}
                  </code>
                </p>
                {shipment.labelUrl ? (
                  <a
                    href={shipment.labelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-fit items-center gap-1 text-accent-text underline underline-offset-4"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    {tShip("label")}
                  </a>
                ) : null}
              </div>
            ) : order.status !== "CONFIRMED" ? (
              <p className="mt-3 text-sm text-muted">{tShip("needsConfirm")}</p>
            ) : (
              <div className="mt-3">
                <CreateShipment
                  orderId={order.id}
                  accounts={activeAccounts.map((account) => ({
                    id: account.id,
                    companyName: account.companyName,
                    sandbox: account.sandbox,
                    isDefault: account.isDefault,
                  }))}
                  csrf={csrf}
                  canWrite={canShip}
                />
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card className="mt-4 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-ink">{t("detail.history")}</h2>
        {order.events.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("detail.noHistory")}</p>
        ) : (
          <ol className="mt-4 grid gap-3">
            {order.events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="nums text-xs text-muted">
                  {formatDateTime(event.createdAt, locale as AppLocale)}
                </span>
                <OrderStatusBadge status={event.to} />
                {event.from ? (
                  <span className="nums text-xs text-muted" dir="ltr">
                    {t(`status.${event.from}`)} → {t(`status.${event.to}`)}
                  </span>
                ) : null}
                {event.note ? <span className="text-xs text-muted">{event.note}</span> : null}
                {event.user?.name ? (
                  <span className="text-xs text-muted">{event.user.name}</span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
