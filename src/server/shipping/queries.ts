import { db } from "@/server/db";

export type ShippingCompanyRow = {
  id: string;
  name: string;
  slug: string;
  apiType: string;
  active: boolean;
  connected: boolean;
  isDefault: boolean;
};

export type ShippingSummary = {
  companies: ShippingCompanyRow[];
  accounts: number;
  shipments: { total: number; inTransit: number; delivered: number; failed: number };
  ordersToShip: number;
};

export async function getShippingSummary(storeId: string): Promise<ShippingSummary> {
  const [companies, accounts, shipmentGroups, ordersToShip] = await Promise.all([
    db.shippingCompany.findMany({ orderBy: { name: "asc" } }),
    db.shippingAccount.findMany({
      where: { storeId },
      select: { companyId: true, isDefault: true, active: true },
    }),
    db.shipment.groupBy({
      by: ["status"],
      where: { order: { storeId } },
      _count: { _all: true },
    }),
    db.order.count({
      where: { storeId, status: { in: ["CONFIRMED", "SHIPPED"] } },
    }),
  ]);

  const byCompany = new Map(
    accounts.filter((account) => account.active).map((account) => [account.companyId, account]),
  );
  const counts = new Map(shipmentGroups.map((row) => [row.status, row._count._all]));
  const total = shipmentGroups.reduce((sum, row) => sum + row._count._all, 0);

  return {
    companies: companies.map((company) => {
      const account = byCompany.get(company.id);
      return {
        id: company.id,
        name: company.name,
        slug: company.slug,
        apiType: company.apiType,
        active: company.active,
        connected: Boolean(account),
        isDefault: account?.isDefault ?? false,
      };
    }),
    accounts: byCompany.size,
    shipments: {
      total,
      inTransit: counts.get("in_transit") ?? counts.get("shipped") ?? 0,
      delivered: counts.get("delivered") ?? 0,
      failed: (counts.get("failed") ?? 0) + (counts.get("returned") ?? 0),
    },
    ordersToShip,
  };
}
