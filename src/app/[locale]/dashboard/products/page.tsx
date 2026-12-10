import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getActiveMembership, readCsrfToken } from "@/server/auth/session";
import { listProducts, type ProductRow } from "@/server/products/queries";
import { toggleProductStatus } from "@/server/products/actions";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { toAppLocale } from "@/lib/format";
import { Plus, Package } from "lucide-react";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "products" });
  return { title: t("title") };
}

export default async function ProductsPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("products");
  const appLocale = toAppLocale(locale);
  const active = await getActiveMembership();
  if (!active) return null;
  const csrfToken = await readCsrfToken();

  let products: ProductRow[] = [];
  let failed = false;
  try {
    products = await listProducts(active.store.id);
  } catch {
    failed = true;
  }

  const published = products.filter((product) => product.status === "ACTIVE").length;

  return (
    <div>
      <PageHeader
        eyebrow={active.store.name}
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            <span className="rounded-sm bg-sunken px-3 py-2 text-sm text-muted">
              {failed ? "—" : t("counts", { total: products.length, published })}
            </span>
            <Link href="/dashboard/products/new" className={buttonClasses("primary", "sm")}>
              <Plus className="size-4" aria-hidden="true" />
              {t("new")}
            </Link>
          </>
        }
      />

      <Card className="overflow-hidden">
        {failed ? (
          <p className="p-6 text-sm text-danger-text">{t("loadFailed")}</p>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <Package className="size-8 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">{t("empty.title")}</p>
            <p className="max-w-sm text-sm text-muted">{t("empty.body")}</p>
            <Link href="/dashboard/products/new" className={buttonClasses("primary", "sm")}>
              {t("new")}
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                    {t("columns.product")}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">
                    {t("columns.price")}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">
                    {t("columns.stock")}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-start font-medium sm:px-5">
                    {t("columns.status")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {products.map((product) => {
                  const low = product.stock <= product.lowStockThreshold;
                  return (
                    <tr key={product.id} className="hover:bg-sunken/50">
                      <td className="px-4 py-3 sm:px-5">
                        <Link
                          href={`/dashboard/products/${product.id}`}
                          className="font-medium text-ink hover:text-accent-text"
                        >
                          {product.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted" dir="ltr">
                          /{product.slug}
                        </p>
                      </td>
                      <td className="nums px-3 py-3 whitespace-nowrap">
                        {formatMoney(product.basePrice, appLocale, active.store.currency)}
                      </td>
                      <td className="nums px-3 py-3">
                        <span className={low ? "text-warning-text" : "text-ink"}>
                          {product.stock}
                        </span>
                      </td>
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={product.status === "ACTIVE" ? "success" : "neutral"}>
                            {product.status === "ACTIVE"
                              ? t("status.published")
                              : t("status.draft")}
                          </Badge>
                          <form action={toggleProductStatus} className="shrink-0">
                            <input type="hidden" name="csrf" value={csrfToken} />
                            <input type="hidden" name="productId" value={product.id} />
                            <input
                              type="hidden"
                              name="next"
                              value={product.status === "ACTIVE" ? "DRAFT" : "ACTIVE"}
                            />
                            <button type="submit" className={buttonClasses("ghost", "sm")}>
                              {product.status === "ACTIVE" ? t("unpublish") : t("publish")}
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
