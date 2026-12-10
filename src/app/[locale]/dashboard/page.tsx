import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import {
  AlertTriangle,
  Clock,
  ShoppingBag,
  Truck,
  Wallet,
} from "lucide-react";
import { getActiveMembership } from "@/server/auth/session";
import { getOverview } from "@/server/dashboard/queries";
import { PageHeader } from "@/components/app/page-header";
import { RecentOrdersTable } from "@/components/app/recent-orders-table";
import { Card, CardHeader } from "@/components/ui/card";
import { KpiStat } from "@/components/ui/kpi-stat";
import { Link } from "@/i18n/navigation";
import { formatMoney, formatNumber, type AppLocale } from "@/lib/format";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "dashboard" });
  return { title: t("title") };
}

export default async function DashboardPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("dashboard");
  const tOrders = await getTranslations("orders");
  const active = await getActiveMembership();
  const appLocale = locale as AppLocale;

  if (!active) return null;

  let overview;
  const now = Date.now();
  let failed = false;
  try {
    overview = await getOverview(active.store.id);
  } catch {
    failed = true;
  }

  const diff = overview ? overview.ordersToday - overview.ordersYesterday : 0;
  const diffLabel = `${diff > 0 ? "+" : ""}${formatNumber(diff, appLocale)}`;

  return (
    <div>
      <PageHeader
        eyebrow={t("greeting", { name: active.user.name })}
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Link
            href="/dashboard/orders"
            className="inline-flex h-11 items-center rounded-sm border border-border-strong bg-surface px-4 text-base font-medium text-ink shadow-1 transition-colors hover:bg-sunken"
          >
            {t("viewAll")}
          </Link>
        }
      />

      {failed ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-weak px-4 py-3 text-sm text-danger-text"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">{tOrders("error.title")}</p>
            <p className="text-xs opacity-90">{tOrders("error.description")}</p>
          </div>
        </div>
      ) : null}

      <section aria-label={t("title")} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiStat
          label={t("kpis.ordersToday")}
          value={overview ? formatNumber(overview.ordersToday, appLocale) : "—"}
          delta={{ value: diff, label: diffLabel }}
          hint={t("today")}
          icon={<ShoppingBag className="size-4" />}
        />
        <KpiStat
          label={t("kpis.revenueMonth")}
          value={overview ? formatMoney(overview.revenueMonth, appLocale, "DZD", { compact: true }) : "—"}
          hint={t("kpis.revenueMonthHint")}
          icon={<Wallet className="size-4" />}
        />
        <KpiStat
          label={t("kpis.pendingConfirm")}
          value={overview ? formatNumber(overview.pendingConfirm, appLocale) : "—"}
          hint={t("kpis.pendingConfirmHint")}
          icon={<Clock className="size-4" />}
        />
        <KpiStat
          label={t("kpis.deliveryRate")}
          value={
            overview?.deliveryRate === null || overview === undefined
              ? "—"
              : `${formatNumber(overview.deliveryRate, appLocale)}%`
          }
          hint={t("kpis.deliveryRateHint")}
          icon={<Truck className="size-4" />}
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader
            title={t("recentOrders")}
            action={
              <Link
                href="/dashboard/orders"
                className="text-sm font-medium text-accent-text underline-offset-4 hover:underline"
              >
                {t("viewAll")}
              </Link>
            }
          />
          <RecentOrdersTable
            orders={overview?.recentOrders ?? []}
            emptyLabel={t("noOrders")}
            now={now}
          />
        </Card>

        <Card>
          <CardHeader
            title={t("lowStock")}
            description={t("needsAction")}
            action={
              <span className="flex size-8 items-center justify-center rounded-sm bg-warning-weak text-warning-text">
                <AlertTriangle className="size-4" aria-hidden="true" />
              </span>
            }
          />
          <div className="p-5">
            {!overview ? (
              <p className="text-sm text-muted">{t("emptyInventory")}</p>
            ) : overview.lowStock.length === 0 ? (
              <p className="text-sm text-muted">{t("noLowStock")}</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {overview.lowStock.map((item) => {
                  const ratio = Math.min(
                    100,
                    Math.round((item.quantity / Math.max(item.threshold, 1)) * 100),
                  );
                  return (
                    <li key={item.id}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-sm font-medium text-ink">
                          {item.productName}
                          <span className="text-muted"> · {item.variantName}</span>
                        </p>
                        <span className="nums text-xs whitespace-nowrap text-warning-text">
                          {t("unitsLeft", { count: item.quantity })}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
                        <div
                          className="h-full rounded-full bg-warning"
                          style={{ width: `${Math.max(ratio, 4)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
