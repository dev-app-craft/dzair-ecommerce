import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, BadgePercent, FileText, Sparkles } from "lucide-react";
import { getActiveMembership } from "@/server/auth/session";
import { getMarketingSummary, type MarketingSummary } from "@/server/marketing/queries";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiStat } from "@/components/ui/kpi-stat";
import { formatMoney, formatNumber, type AppLocale } from "@/lib/format";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "marketing" });
  return { title: t("title") };
}

export default async function MarketingPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("marketing");
  const active = await getActiveMembership();
  if (!active) return null;

  const appLocale = locale as AppLocale;
  const currency = active.store.currency;
  let summary: MarketingSummary | null = null;
  try {
    summary = await getMarketingSummary(active.store.id);
  } catch {
    summary = null;
  }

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
              label={t("kpis.promos")}
              value={formatNumber(summary.promos.length, appLocale)}
              hint={t("kpis.activeHint", { count: summary.activePromos })}
              icon={<BadgePercent className="size-4" />}
            />
            <KpiStat
              label={t("kpis.redemptions")}
              value={formatNumber(summary.redemptions, appLocale)}
              hint={t("kpis.redemptionsHint")}
              icon={<Sparkles className="size-4" />}
            />
            <KpiStat
              label={t("kpis.pages")}
              value={formatNumber(summary.pages.length, appLocale)}
              hint={t("kpis.publishedHint", { count: summary.publishedPages })}
              icon={<FileText className="size-4" />}
            />
          </section>

          <Card className="mt-6 overflow-hidden">
            <CardHeader title={t("promos.title")} description={t("promos.description")} />
            {summary.promos.length === 0 ? (
              <CardBody>
                <p className="text-sm text-muted">{t("promos.empty")}</p>
              </CardBody>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-sunken text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("promos.code")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("promos.value")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("promos.uses")}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                        {t("promos.status")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {summary.promos.map((promo) => (
                      <tr key={promo.id} className="hover:bg-sunken/50">
                        <td className="px-4 py-3 font-medium text-ink sm:px-5">{promo.code}</td>
                        <td className="nums px-4 py-3 text-muted sm:px-5">
                          {promo.type === "percent"
                            ? `${formatNumber(Number(promo.value), appLocale)}%`
                            : formatMoney(promo.value, appLocale, currency, { compact: true })}
                        </td>
                        <td className="nums px-4 py-3 text-muted sm:px-5">
                          {promo.maxUses === null
                            ? formatNumber(promo.uses, appLocale)
                            : `${formatNumber(promo.uses, appLocale)} / ${formatNumber(promo.maxUses, appLocale)}`}
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          <Badge tone={promo.active ? "success" : "neutral"} withDot>
                            {promo.active ? t("promos.on") : t("promos.off")}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-6 overflow-hidden">
            <CardHeader title={t("pages.title")} description={t("pages.description")} />
            {summary.pages.length === 0 ? (
              <CardBody>
                <p className="text-sm text-muted">{t("pages.empty")}</p>
              </CardBody>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {summary.pages.map((page) => (
                      <tr key={page.id} className="hover:bg-sunken/50">
                        <td className="px-4 py-3 font-medium text-ink sm:px-5">{page.title}</td>
                        <td className="px-4 py-3 text-muted sm:px-5">/{page.slug}</td>
                        <td className="px-4 py-3 sm:px-5">
                          <Badge tone={page.status === "PUBLISHED" ? "success" : "neutral"} withDot>
                            {page.status === "PUBLISHED" ? t("pages.live") : t("pages.draft")}
                          </Badge>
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
