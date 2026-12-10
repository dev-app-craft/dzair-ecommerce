import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getStoreBySlug, getStorefrontProduct } from "@/server/storefront/queries";
import { formatMoney, toAppLocale } from "@/lib/format";
import { addToCart } from "@/server/storefront/actions";
import { buttonClasses } from "@/components/ui/button";
import { ChevronLeft, PackageSearch } from "lucide-react";

type PageProps = { params: Promise<{ locale: string; slug: string; product: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, product } = await params;
  const store = await getStoreBySlug(slug);
  if (!store) return {};
  const item = await getStorefrontProduct(store.id, product);
  return { title: item?.name ?? store.name, description: item?.description.slice(0, 150) };
}

export default async function ProductPage({ params }: PageProps) {
  const { locale, slug, product } = await params;
  setRequestLocale(locale);

  const store = await getStoreBySlug(slug);
  if (!store) notFound();
  const item = await getStorefrontProduct(store.id, product);
  if (!item) notFound();

  const t = await getTranslations("storefront");
  const appLocale = toAppLocale(locale);
  const maxQuantity = Math.min(10, item.stock);

  return (
    <div className="py-8">
      <Link
        href={`/store/${slug}`}
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        {t("backToStore")}
      </Link>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="grid aspect-square place-items-center rounded-lg border border-border bg-sunken text-muted">
          <PackageSearch className="size-12" aria-hidden="true" />
        </div>

        <div>
          <h1 className="text-2xl font-semibold text-balance text-ink sm:text-3xl">{item.name}</h1>

          <div className="mt-3 flex items-baseline gap-3">
            <span className="nums text-2xl font-semibold text-ink">
              {formatMoney(item.price, appLocale, store.currency)}
            </span>
            {item.compareAtPrice ? (
              <span className="nums text-sm text-muted line-through">
                {formatMoney(item.compareAtPrice, appLocale, store.currency)}
              </span>
            ) : null}
          </div>

          {item.description ? (
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">
              {item.description}
            </p>
          ) : null}

          <div className="mt-5 text-sm">
            {item.stock > 0 ? (
              <p className="text-success-text">
                {t("inStock", { count: item.stock })}
              </p>
            ) : (
              <p className="text-danger-text">{t("outOfStock")}</p>
            )}
          </div>

          {item.stock > 0 && item.variantId ? (
            <form action={addToCart} className="mt-5 flex flex-wrap items-end gap-3">
              <input type="hidden" name="variantId" value={item.variantId} />
              <input type="hidden" name="productId" value={item.id} />
              <input type="hidden" name="store" value={slug} />
              <label className="text-sm text-muted">
                <span className="mb-1.5 block">{t("quantity")}</span>
                <input
                  type="number"
                  name="quantity"
                  min={1}
                  max={maxQuantity}
                  defaultValue={1}
                  className="nums h-11 w-24 rounded-sm border border-border bg-surface px-3 text-sm text-ink"
                />
              </label>
              <button type="submit" className={buttonClasses("primary", "md")}>
                {t("addToCart")}
              </button>
            </form>
          ) : null}

          <ul className="mt-6 space-y-1.5 text-xs text-muted">
            <li>{t("badges.cod")}</li>
            <li>{t("badges.delivery")}</li>
            <li>{t("badges.returns")}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
