import { db } from "@/server/db";

export type Overview = {
  ordersToday: number;
  ordersYesterday: number;
  pendingConfirm: number;
  revenueMonth: string;
  deliveryRate: number | null;
  recentOrders: Array<{
    id: string;
    number: number;
    customerName: string;
    customerPhone: string;
    wilayaCode: string;
    total: string;
    status: "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "RETURNED" | "CANCELLED";
    createdAt: string;
    items: number;
  }>;
  lowStock: Array<{
    id: string;
    productName: string;
    variantName: string;
    quantity: number;
    threshold: number;
  }>;
};

const REVENUE_STATUSES = ["CONFIRMED", "SHIPPED", "DELIVERED"] as const;

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

export async function getOverview(storeId: string): Promise<Overview> {
  const now = new Date();
  const todayStart = startOfDay(now);
  const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const last30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    ordersToday,
    ordersYesterday,
    pendingConfirm,
    revenueAgg,
    deliveredLast30,
    returnedLast30,
    recent,
    lowStock,
  ] = await Promise.all([
    db.order.count({ where: { storeId, createdAt: { gte: todayStart } } }),
    db.order.count({
      where: { storeId, createdAt: { gte: yesterdayStart, lt: todayStart } },
    }),
    db.order.count({ where: { storeId, status: "PENDING" } }),
    db.order.aggregate({
      where: {
        storeId,
        status: { in: [...REVENUE_STATUSES] },
        createdAt: { gte: monthStart },
      },
      _sum: { total: true },
    }),
    db.order.count({
      where: { storeId, status: "DELIVERED", deliveredAt: { gte: last30 } },
    }),
    db.order.count({
      where: { storeId, status: "RETURNED", updatedAt: { gte: last30 } },
    }),
    db.order.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { _count: { select: { items: true } } },
    }),
    db.inventory.findMany({
      where: {
        storeId,
        quantity: { lte: db.inventory.fields.lowStockThreshold },
      },
      orderBy: { quantity: "asc" },
      take: 5,
      include: { variant: { include: { product: true } } },
    }),
  ]);

  const deliveredTotal = deliveredLast30 + returnedLast30;

  return {
    ordersToday,
    ordersYesterday,
    pendingConfirm,
    revenueMonth: revenueAgg._sum.total?.toString() ?? "0",
    deliveryRate: deliveredTotal > 0 ? Math.round((deliveredLast30 / deliveredTotal) * 100) : null,
    recentOrders: recent.map((order) => ({
      id: order.id,
      number: order.number,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      wilayaCode: order.wilayaCode,
      total: order.total.toString(),
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      items: order._count.items,
    })),
    lowStock: lowStock.map((row) => ({
      id: row.id,
      productName: row.variant.product.name,
      variantName: row.variant.name,
      quantity: row.quantity,
      threshold: row.lowStockThreshold,
    })),
  };
}

export type OrderRow = Overview["recentOrders"][number] & { commune: string };

export async function getOrders(storeId: string, take = 100): Promise<OrderRow[]> {
  const orders = await db.order.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    take,
    include: { _count: { select: { items: true } } },
  });

  return orders.map((order) => ({
    id: order.id,
    number: order.number,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    wilayaCode: order.wilayaCode,
    commune: order.commune,
    total: order.total.toString(),
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    items: order._count.items,
  }));
}
