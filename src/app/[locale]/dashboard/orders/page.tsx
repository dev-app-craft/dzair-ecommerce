import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getActiveMembership } from "@/server/auth/session";
import { getOrders, type OrderRow } from "@/server/dashboard/queries";
import { PageHeader } from "@/components/app/page-header";
import { OrdersTable } from "@/components/app/orders-table";
import { OrdersLive } from "@/components/app/orders-live";
import { Card } from "@/components/ui/card";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "orders" });
  return { title: t("title") };
}

export default async function OrdersPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("orders");
  const active = await getActiveMembership();
  if (!active) return null;

  let orders: OrderRow[] = [];
  let failed = false;
  try {
    orders = await getOrders(active.store.id);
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
          <div className="flex items-center gap-2">
            <OrdersLive />
            <span className="rounded-sm bg-sunken px-3 py-2 text-sm text-muted">
              {failed ? "—" : t("count", { count: orders.length })}
            </span>
          </div>
        }
      />

      <Card className="overflow-hidden">
        <OrdersTable
          orders={orders}
          failed={failed}
          orderPrefix={active.store.settings?.orderPrefix ?? "DZ"}
        />
      </Card>
    </div>
  );
}
