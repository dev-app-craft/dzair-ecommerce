import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getActiveMembership, readCsrfToken } from "@/server/auth/session";
import { getProduct } from "@/server/products/queries";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { ProductForm } from "@/components/app/product-form";

type PageProps = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "products" });
  return { title: t("form.editTitle") };
}

export default async function EditProductPage({ params }: PageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("products");
  const active = await getActiveMembership();
  if (!active) return null;

  const product = await getProduct(active.store.id, id);
  if (!product) notFound();
  const csrf = await readCsrfToken();

  return (
    <div>
      <PageHeader eyebrow={active.store.name} title={product.name} subtitle={`/${product.slug}`} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <ProductForm
          csrf={csrf}
          initial={{
            id: product.id,
            name: product.name,
            description: product.description,
            price: String(Math.round(Number(product.basePrice))),
            compareAtPrice: product.compareAtPrice
              ? String(Math.round(Number(product.compareAtPrice)))
              : "",
            stock: String(product.stock),
            lowStockThreshold: String(product.lowStockThreshold),
            status: product.status === "ACTIVE" ? "ACTIVE" : "DRAFT",
          }}
        />
      </Card>
    </div>
  );
}
