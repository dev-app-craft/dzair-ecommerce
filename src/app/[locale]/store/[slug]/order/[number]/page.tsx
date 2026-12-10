import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/server/db";
import { getStoreBySlug } from "@/server/storefront/queries";
import { orderNumber, formatMoney, toAppLocale } from "@/lib/format";
import { wilayaName } from "@/lib/wilayas";
import { buttonClasses } from "@/components/ui/button";
import { CheckCircle2 } from "lucide-react";

type PageProps = { params: Promise<{ locale: string; slug: string; number: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "orderPlaced" });
  return { title: t("title") };
}

export default async function OrderPlacedPage({ params }: PageProps) {
  const { locale, slug, number } = await params;
  setRequestLocale(locale);

  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const prefix = store.settings?.orderPrefix ?? "DZ";
  const orderNo = Number(number.replace(/[^0-9]/g, ""));
  if (!Number.isInteger(orderNo) || orderNo <= 0) notFound();

  const order = await db.order.findFirst({
    where: { storeId: store.id, number: orderNo },
    include: { items: true },
  });
  if (!order) notFound();

  const t = await getTranslations("orderPlaced");
  const appLocale = toAppLocale(locale);

  return (
    <div className="mx-auto max-w-2xl py-10">
      <div className="flex items-center gap-3">
        <CheckCircle2 className="size-8 text-success-text" aria-hidden="true" />
        <h1 className="text-2xl font-semibold text-ink">{t("title")}</h1>
      </div>
      <p className="mt-2 text-sm text-muted">{t("subtitle")}</p>

      <dl className="mt-6 grid gap-3 rounded-lg border border-border bg-surface p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">{t("number")}</dt>
          <dd className="nums mt-0.5 font-semibold text-ink" dir="ltr">
            {orderNumber(prefix, order.number)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t("status")}</dt>
          <dd className="mt-0.5 font-medium text-ink">{t("statusPending")}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t("customer")}</dt>
          <dd className="mt-0.5 text-ink">{order.customerName ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t("phone")}</dt>
          <dd className="nums mt-0.5 text-ink" dir="ltr">
            {order.customerPhone}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t("wilaya")}</dt>
          <dd className="mt-0.5 text-ink">
            {wilayaName(order.wilayaCode, appLocale)} · {order.commune}
          </dd>
        </div>
      </dl>

      <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-surface text-sm">
        {order.items.map((item) => (
          <li key={item.id} className="flex justify-between gap-3 p-4">
            <span className="min-w-0 text-muted">
              {item.name}
              <span className="nums"> × {item.quantity}</span>
            </span>
            <span className="nums shrink-0 text-ink">
              {formatMoney(item.total.toString(), appLocale, order.currency)}
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-4 space-y-2 rounded-lg border border-border bg-surface p-5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">{t("total")}</dt>
          <dd className="nums text-base font-semibold text-ink">
            {formatMoney(order.total.toString(), appLocale, order.currency)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">{t("payment")}</dt>
          <dd className="text-ink">{t("paymentCod")}</dd>
        </div>
      </dl>

      <p className="mt-4 text-xs text-muted">{t("callNote")}</p>

      <Link href={`/store/${slug}`} className={buttonClasses("secondary", "md", "mt-5")}>
        {t("back")}
      </Link>
    </div>
  );
}
