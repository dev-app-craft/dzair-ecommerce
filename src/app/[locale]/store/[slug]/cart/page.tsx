import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getStoreBySlug } from "@/server/storefront/queries";
import { priceCart, readCart } from "@/server/storefront/cart";
import { removeCartLine, updateCartLine } from "@/server/storefront/actions";
import { formatMoney, toAppLocale } from "@/lib/format";
import { buttonClasses } from "@/components/ui/button";
import { ShoppingBag, Trash2 } from "lucide-react";

type PageProps = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "cart" });
  return { title: t("title") };
}

export default async function CartPage({ params }: PageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const t = await getTranslations("cart");
  const appLocale = toAppLocale(locale);
  const cart = await readCart();
  const priced = await priceCart(store.id, cart);

  return (
    <div className="py-8">
      <h1 className="text-2xl font-semibold text-ink">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>

      {priced.lines.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-lg border border-border bg-surface p-10 text-center">
          <ShoppingBag className="size-8 text-muted" aria-hidden="true" />
          <p className="text-sm font-medium text-ink">{t("empty.title")}</p>
          <p className="max-w-sm text-sm text-muted">{t("empty.body")}</p>
          <Link href={`/store/${slug}`} className={buttonClasses("primary", "sm")}>
            {t("empty.action")}
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {priced.lines.map((line) => (
              <li key={line.variantId} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/store/${slug}/p/${line.productSlug}`}
                    className="text-sm font-medium text-ink hover:text-accent-text"
                  >
                    {line.name}
                  </Link>
                  <p className="nums mt-0.5 text-xs text-muted">
                    <span className="text-ink">{t("lineQuantity", { count: line.quantity })}</span>
                    {" · "}
                    {formatMoney(line.unitPrice, appLocale, store.currency)}
                  </p>
                </div>

                <form action={updateCartLine} className="flex items-center gap-1.5">
                  <input type="hidden" name="store" value={slug} />
                  <input type="hidden" name="variantId" value={line.variantId} />
                  <input
                    type="number"
                    name="quantity"
                    min={1}
                    max={line.stock}
                    defaultValue={line.quantity}
                    aria-label={t("quantity")}
                    className="nums h-10 w-16 rounded-sm border border-border bg-surface px-2 text-sm text-ink"
                  />
                  <button type="submit" className={buttonClasses("ghost", "sm")}>
                    {t("update")}
                  </button>
                </form>

                <span className="nums w-24 text-end text-sm font-semibold text-ink">
                  {formatMoney(line.lineTotal, appLocale, store.currency)}
                </span>

                <form action={removeCartLine}>
                  <input type="hidden" name="store" value={slug} />
                  <input type="hidden" name="variantId" value={line.variantId} />
                  <button
                    type="submit"
                    aria-label={t("remove")}
                    className="inline-flex size-10 items-center justify-center rounded-sm text-muted hover:bg-danger-weak hover:text-danger-text"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </form>
              </li>
            ))}
          </ul>

          <aside className="h-fit rounded-lg border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-ink">{t("summary")}</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("subtotal")}</dt>
                <dd className="nums text-ink">{formatMoney(priced.totals.subtotal, appLocale, store.currency)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("shipping")}</dt>
                <dd className="nums text-ink">
                  {priced.totals.shipping === 0
                    ? t("freeShipping")
                    : formatMoney(priced.totals.shipping, appLocale, store.currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-border pt-2 text-base font-semibold">
                <dt className="text-ink">{t("total")}</dt>
                <dd className="nums text-ink">{formatMoney(priced.totals.total, appLocale, store.currency)}</dd>
              </div>
            </dl>

            {priced.totals.belowMinimum ? (
              <p className="mt-3 text-xs text-warning-text">{t("belowMinimum")}</p>
            ) : null}

            <Link
              href={`/store/${slug}/checkout`}
              aria-disabled={priced.totals.belowMinimum || undefined}
              className={buttonClasses(
                "primary",
                "md",
                priced.totals.belowMinimum ? "pointer-events-none mt-4 w-full opacity-50" : "mt-4 w-full",
              )}
            >
              {t("checkout")}
            </Link>
            <Link
              href={`/store/${slug}`}
              className="mt-2 block text-center text-xs text-muted hover:text-ink"
            >
              {t("continue")}
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
