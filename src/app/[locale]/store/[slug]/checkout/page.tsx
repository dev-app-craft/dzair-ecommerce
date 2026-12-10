import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getStoreBySlug } from "@/server/storefront/queries";
import { priceCart, readCart } from "@/server/storefront/cart";
import { formatMoney, toAppLocale } from "@/lib/format";
import { CheckoutForm } from "@/components/storefront/checkout-form";

type PageProps = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "checkout" });
  return { title: t("title") };
}

export default async function CheckoutPage({ params }: PageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const t = await getTranslations("checkout");
  const appLocale = toAppLocale(locale);
  const cart = await readCart();
  const priced = await priceCart(store.id, cart);

  if (priced.lines.length === 0) redirect({ href: `/store/${slug}/cart`, locale });

  return (
    <div className="py-8">
      <h1 className="text-2xl font-semibold text-ink">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="rounded-lg border border-border bg-surface p-5">
          <CheckoutForm storeSlug={slug} idempotencyKey={randomUUID()} />
        </div>

        <aside className="h-fit rounded-lg border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">{t("summary")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {priced.lines.map((line) => (
              <li key={line.variantId} className="flex justify-between gap-3">
                <span className="min-w-0 text-muted">
                  {line.name}
                  <span className="nums"> × {line.quantity}</span>
                </span>
                <span className="nums shrink-0 text-ink">
                  {formatMoney(line.lineTotal, appLocale, store.currency)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">{t("shipping")}</dt>
              <dd className="nums text-ink">
                {priced.totals.shipping === 0
                  ? t("freeShipping")
                  : formatMoney(priced.totals.shipping, appLocale, store.currency)}
              </dd>
            </div>
            <div className="flex justify-between gap-2 text-base font-semibold">
              <dt className="text-ink">{t("total")}</dt>
              <dd className="nums text-ink">
                {formatMoney(priced.totals.total, appLocale, store.currency)}
              </dd>
            </div>
          </dl>
          <Link
            href={`/store/${slug}/cart`}
            className="mt-3 block text-center text-xs text-muted hover:text-ink"
          >
            {t("editCart")}
          </Link>
        </aside>
      </div>
    </div>
  );
}
