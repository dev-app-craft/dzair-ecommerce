import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, CheckCircle2, PackageSearch, Truck } from "lucide-react";
import { getActiveMembership, readCsrfToken } from "@/server/auth/session";
import { getShippingSummary, type ShippingSummary } from "@/server/shipping/queries";
import { listIntegrations } from "@/server/shipping/accounts";
import { can } from "@/server/auth/rbac";
import { ShippingAccounts } from "@/components/app/shipping-accounts";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiStat } from "@/components/ui/kpi-stat";
import { formatNumber, type AppLocale } from "@/lib/format";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "shipping" });
  return { title: t("title") };
}

export default async function ShippingPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("shipping");
  const active = await getActiveMembership();
  if (!active) return null;

  const appLocale = locale as AppLocale;
  let summary: ShippingSummary | null = null;
  try {
    summary = await getShippingSummary(active.store.id);
  } catch {
    summary = null;
  }

  const [integrations, csrf] = await Promise.all([
    listIntegrations(active.store.id),
    readCsrfToken(),
  ]);
  const canWrite = can(active.membership.role, "shipping:write");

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
              label={t("kpis.connected")}
              value={`${formatNumber(summary.accounts, appLocale)} / ${formatNumber(summary.companies.length, appLocale)}`}
              hint={t("kpis.connectedHint")}
              icon={<CheckCircle2 className="size-4" />}
            />
            <KpiStat
              label={t("kpis.toShip")}
              value={formatNumber(summary.ordersToShip, appLocale)}
              hint={t("kpis.toShipHint")}
              icon={<PackageSearch className="size-4" />}
            />
            <KpiStat
              label={t("kpis.inTransit")}
              value={formatNumber(summary.shipments.inTransit, appLocale)}
              hint={t("kpis.inTransitHint")}
              icon={<Truck className="size-4" />}
            />
            <KpiStat
              label={t("kpis.delivered")}
              value={formatNumber(summary.shipments.delivered, appLocale)}
              hint={t("kpis.deliveredHint")}
              icon={<CheckCircle2 className="size-4" />}
            />
          </section>

          <div className="mt-6">
            <ShippingAccounts
              accounts={integrations.accounts}
              carriers={integrations.carriers}
              csrf={csrf}
              canWrite={canWrite}
            />
          </div>

          <Card className="mt-6 overflow-hidden">
            <CardHeader title={t("providers.title")} description={t("providers.description")} />
            {summary.companies.length === 0 ? (
              <CardBody>
                <p className="text-sm text-muted">{t("empty")}</p>
              </CardBody>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-sunken text-start text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("providers.company")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("providers.api")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("providers.status")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {summary.companies.map((company) => (
                      <tr key={company.id} className="hover:bg-sunken/50">
                        <td className="px-4 py-3 font-medium text-ink sm:px-5">{company.name}</td>
                        <td className="px-4 py-3 text-muted sm:px-5">
                          {company.apiType === "api" ? t("providers.apiType") : t("providers.manualType")}
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={company.connected ? "success" : "neutral"} withDot>
                              {company.connected ? t("providers.connected") : t("providers.notConnected")}
                            </Badge>
                            {company.isDefault ? (
                              <Badge tone="info">{t("providers.default")}</Badge>
                            ) : null}
                          </div>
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
