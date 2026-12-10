import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, CircleDollarSign, Package, Percent, ShoppingBag } from "lucide-react";
import { getActiveMembership } from "@/server/auth/session";
import { getReportsSummary, type ReportsSummary } from "@/server/reports/queries";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiStat } from "@/components/ui/kpi-stat";
import { formatDate, formatMoney, formatNumber, type AppLocale } from "@/lib/format";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports" });
  return { title: t("title") };
}

export default async function ReportsPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("reports");
  const tOrders = await getTranslations("orders");
  const active = await getActiveMembership();
  if (!active) return null;

  const appLocale = locale as AppLocale;
  const currency = active.store.currency;
  let summary: ReportsSummary | null = null;
  try {
    summary = await getReportsSummary(active.store.id);
  } catch {
    summary = null;
  }

  const maxDayRevenue = summary
    ? Math.max(...summary.days.map((day) => Number(day.revenue)), 1)
    : 1;

  return (
    <div>
      <PageHeader eyebrow={active.store.name} title={t("title")} subtitle={t("subtitle")} />

      {summary === null ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-weak px-4 py-3 text-sm text-danger-text"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">{t("error")}</p>
        </div>
      ) : (
        <>
          <section
            aria-label={t("title")}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiStat
              label={t("kpis.orders")}
              value={formatNumber(summary.orders30, appLocale)}
              hint={t("last30")}
              icon={<ShoppingBag className="size-4" />}
            />
            <KpiStat
              label={t("kpis.revenue")}
              value={formatMoney(summary.revenue30, appLocale, currency, { compact: true })}
              hint={t("last30")}
              icon={<CircleDollarSign className="size-4" />}
            />
            <KpiStat
              label={t("kpis.average")}
              value={formatMoney(summary.averageOrder, appLocale, currency, { compact: true })}
              hint={t("last30")}
              icon={<Package className="size-4" />}
            />
            <KpiStat
              label={t("kpis.delivered")}
              value={formatNumber(summary.deliveredRate, appLocale) + "%"}
              hint={t("kpis.deliveredHint")}
              icon={<Percent className="size-4" />}
            />
          </section>

          <Card className="mt-6">
            <CardHeader title={t("daily.title")} description={t("daily.description")} />
            <CardBody>
              <ul className="flex flex-col gap-3">
                {summary.days.map((day) => {
                  const percent = Math.max(
                    4,
                    Math.round((Number(day.revenue) / maxDayRevenue) * 100),
                  );
                  return (
                    <li key={day.date} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-sm">
                      <span className="text-muted">{formatDate(day.date, appLocale)}</span>
                      <span className="h-2.5 overflow-hidden rounded-sm bg-sunken" aria-hidden="true">
                        <span
                          className="block h-full rounded-sm bg-accent"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                      <span className="nums font-medium text-ink">
                        {formatMoney(day.revenue, appLocale, currency, { compact: true })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader title={t("statuses.title")} description={t("statuses.description")} />
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {summary.statuses.map((row) => (
                      <tr key={row.status}>
                        <td className="px-4 py-3 text-ink sm:px-5">
                          {tOrders(`status.${row.status}`)}
                        </td>
                        <td className="nums px-4 py-3 text-end text-muted sm:px-5">
                          {formatNumber(row.orders, appLocale)}
                        </td>
                        <td className="nums px-4 py-3 text-end font-medium text-ink sm:px-5">
                          {formatMoney(row.revenue, appLocale, currency, { compact: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title={t("products.title")} description={t("products.description")} />
              {summary.topProducts.length === 0 ? (
                <CardBody>
                  <p className="text-sm text-muted">{t("products.empty")}</p>
                </CardBody>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-border">
                      {summary.topProducts.map((row) => (
                        <tr key={row.name}>
                          <td className="px-4 py-3 text-ink sm:px-5">{row.name}</td>
                          <td className="nums px-4 py-3 text-end text-muted sm:px-5">
                            {t("products.units", { count: row.units })}
                          </td>
                          <td className="nums px-4 py-3 text-end font-medium text-ink sm:px-5">
                            {formatMoney(row.revenue, appLocale, currency, { compact: true })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden">
            <CardHeader title={t("wilayas.title")} description={t("wilayas.description")} />
            {summary.topWilayas.length === 0 ? (
              <CardBody>
                <p className="text-sm text-muted">{t("wilayas.empty")}</p>
              </CardBody>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {summary.topWilayas.map((row) => (
                      <tr key={row.code}>
                        <td className="nums px-4 py-3 text-ink sm:px-5">{row.code}</td>
                        <td className="nums px-4 py-3 text-end text-muted sm:px-5">
                          {formatNumber(row.orders, appLocale)}
                        </td>
                        <td className="nums px-4 py-3 text-end font-medium text-ink sm:px-5">
                          {formatMoney(row.revenue, appLocale, currency, { compact: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
