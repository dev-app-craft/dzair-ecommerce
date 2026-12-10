import { db } from "@/server/db";

export type CustomerRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  totalOrders: number;
  totalSpent: string;
  lastOrderAt: string | null;
  createdAt: string;
};

export async function listCustomers(storeId: string): Promise<CustomerRow[]> {
  const customers = await db.customer.findMany({
    where: { storeId },
    orderBy: [{ createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      createdAt: true,
    },
  });

  const totals = await db.order.groupBy({
    by: ["customerId"],
    where: { storeId, customerId: { not: null } },
    _count: { _all: true },
    _sum: { total: true },
    _max: { createdAt: true },
  });
  const byCustomer = new Map(
    totals.map((row) => [
      row.customerId,
      {
        orders: row._count._all,
        spent: row._sum.total?.toString() ?? "0",
        lastOrderAt: row._max.createdAt?.toISOString() ?? null,
      },
    ]),
  );

  return customers
    .map((customer) => {
      const stats = byCustomer.get(customer.id);
      return {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        totalOrders: stats?.orders ?? 0,
        totalSpent: stats?.spent ?? "0",
        lastOrderAt: stats?.lastOrderAt ?? null,
        createdAt: customer.createdAt.toISOString(),
      };
    })
    .sort((a, b) => (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? "") || b.totalSpent.localeCompare(a.totalSpent));
}
