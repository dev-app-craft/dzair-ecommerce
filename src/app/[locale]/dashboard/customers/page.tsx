import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getActiveMembership } from "@/server/auth/session";
import { listCustomers, type CustomerRow } from "@/server/customers/queries";
import { PageHeader } from "@/components/app/page-header";
import { CustomersTable } from "@/components/app/customers-table";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "customers" });
  return { title: t("title") };
}

export default async function CustomersPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("customers");
  const active = await getActiveMembership();
  if (!active) return null;

  let customers: CustomerRow[] = [];
  let failed = false;
  try {
    customers = await listCustomers(active.store.id);
  } catch {
    failed = true;
  }

  return (
    <div>
      <PageHeader
        eyebrow={active.store.name}
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <span className="rounded-sm bg-sunken px-3 py-2 text-sm text-muted">
            {failed ? "—" : t("count", { count: customers.length })}
          </span>
        }
      />
      <CustomersTable rows={customers} failed={failed} />
    </div>
  );
}
