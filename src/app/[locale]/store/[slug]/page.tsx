import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getStoreBySlug, listStorefrontProducts } from "@/server/storefront/queries";
import { formatMoney, toAppLocale } from "@/lib/format";
import { addToCart } from "@/server/storefront/actions";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { PackageSearch } from "lucide-react";

type PageProps = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const store = await getStoreBySlug(slug);
  return { title: store?.name ?? locale };
}

export default async function StorefrontHome({ params }: PageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const t = await getTranslations("storefront");
  const appLocale = toAppLocale(locale);

  let products: Awaited<ReturnType<typeof listStorefrontProducts>> = [];
  let failed = false;
  try {
    products = await listStorefrontProducts(store.id);
  } catch {
    failed = true;
  }

  return (
    <div>
      <section className="border-b border-border py-10 sm:py-14">
        <p className="eyebrow">{t("eyebrow")}</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold text-balance text-ink sm:text-4xl">
          {store.name}
        </h1>
        <p className="mt-3 max-w-xl text-sm text-muted">{t("intro")}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs text-muted">
          <span className="rounded-full bg-surface px-3 py-1.5 shadow-1">{t("badges.cod")}</span>
          <span className="rounded-full bg-surface px-3 py-1.5 shadow-1">{t("badges.delivery")}</span>
          <span className="rounded-full bg-surface px-3 py-1.5 shadow-1">
            {t("badges.returns")}
          </span>
        </div>
      </section>

      <section className="py-8">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-lg font-semibold text-ink">{t("productsTitle")}</h2>
          <span className="text-xs text-muted">
            {failed ? "—" : t("productsCount", { count: products.length })}
          </span>
        </div>

        {failed ? (
          <p className="mt-4 text-sm text-danger-text">{t("loadFailed")}</p>
        ) : products.length === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-lg border border-border bg-surface p-10 text-center">
            <PackageSearch className="size-8 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">{t("empty.title")}</p>
            <p className="max-w-sm text-sm text-muted">{t("empty.body")}</p>
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <li key={product.id}>
                <Card className="flex h-full flex-col overflow-hidden">
                  <Link href={`/store/${slug}/p/${product.slug}`} className="block">
                    <div className="grid aspect-square place-items-center bg-sunken text-muted">
                      <PackageSearch className="size-8" aria-hidden="true" />
                    </div>
                  </Link>
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <Link
                      href={`/store/${slug}/p/${product.slug}`}
                      className="line-clamp-2 text-sm font-medium text-ink hover:text-accent-text"
                    >
                      {product.name}
                    </Link>
                    <p className="nums mt-auto text-sm font-semibold text-ink">
                      {formatMoney(product.price, appLocale, store.currency)}
                    </p>
                    {product.stock === 0 ? (
                      <p className="text-xs text-danger-text">{t("outOfStock")}</p>
                    ) : (
                      <form action={addToCart}>
                        <input type="hidden" name="variantId" value={product.variantId ?? ""} />
                        <input type="hidden" name="productId" value={product.id} />
                        <input type="hidden" name="quantity" value="1" />
                        <input type="hidden" name="store" value={slug} />
                        <button type="submit" className={buttonClasses("primary", "sm", "w-full")}>
                          {t("addToCart")}
                        </button>
                      </form>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
