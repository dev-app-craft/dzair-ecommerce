import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getActiveMembership, readCsrfToken } from "@/server/auth/session";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { ProductForm } from "@/components/app/product-form";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "products" });
  return { title: t("form.createTitle") };
}

export default async function NewProductPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("products");
  const active = await getActiveMembership();
  if (!active) return null;
  const csrf = await readCsrfToken();

  return (
    <div>
      <PageHeader eyebrow={active.store.name} title={t("form.createTitle")} subtitle={t("form.createSubtitle")} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <ProductForm
          csrf={csrf}
          initial={{
            id: null,
            name: "",
            description: "",
            price: "",
            compareAtPrice: "",
            stock: "0",
            lowStockThreshold: "5",
            status: "DRAFT",
          }}
        />
      </Card>
    </div>
  );
}
