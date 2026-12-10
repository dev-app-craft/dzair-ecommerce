import type { OrderStatus } from "@prisma/client";
import { db } from "@/server/db";

const EXCLUDED: OrderStatus[] = ["CANCELLED", "RETURNED"];
const isExcluded = (status: OrderStatus) =>
  status === "CANCELLED" || status === "RETURNED";

export type ReportDay = { date: string; orders: number; revenue: string };
export type StatusRow = { status: string; orders: number; revenue: string };
export type ProductRow = { name: string; units: number; revenue: string };
export type WilayaRow = { code: string; orders: number; revenue: string };

export type ReportsSummary = {
  orders30: number;
  revenue30: string;
  averageOrder: string;
  deliveredRate: number;
  statuses: StatusRow[];
  days: ReportDay[];
  topProducts: ProductRow[];
  topWilayas: WilayaRow[];
};

export async function getReportsSummary(storeId: string): Promise<ReportsSummary> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [recent, statusGroups, topProducts, wilayaGroups] = await Promise.all([
    db.order.findMany({
      where: { storeId, createdAt: { gte: since } },
      select: { createdAt: true, total: true, status: true },
    }),
    db.order.groupBy({
      by: ["status"],
      where: { storeId },
      _count: true,
      _sum: { total: true },
    }),
    db.orderItem.groupBy({
      by: ["name"],
      where: { order: { storeId, createdAt: { gte: since }, status: { notIn: EXCLUDED } } },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { total: "desc" } },
      take: 5,
    }),
    db.order.groupBy({
      by: ["wilayaCode"],
      where: { storeId, status: { notIn: [...EXCLUDED] } },
      _count: true,
      _sum: { total: true },
      orderBy: { _sum: { total: "desc" } },
      take: 5,
    }),
  ]);

  const counts = new Map(statusGroups.map((row) => [row.status, row._count]));
  const sales = recent.filter((order) => !isExcluded(order.status));
  const revenue = sales.reduce((sum, order) => sum + Number(order.total), 0);
  const delivered = counts.get("DELIVERED") ?? 0;
  const allOrders = statusGroups.reduce((sum, row) => sum + row._count, 0);

  const days: ReportDay[] = [];
  for (let index = 6; index >= 0; index -= 1) {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() - index);
    const key = day.toISOString().slice(0, 10);
    const dayOrders = recent.filter(
      (order) => order.createdAt.toISOString().slice(0, 10) === key,
    );
    days.push({
      date: key,
      orders: dayOrders.length,
      revenue: dayOrders
        .filter((order) => !isExcluded(order.status))
        .reduce((sum, order) => sum + Number(order.total), 0)
        .toFixed(2),
    });
  }

  return {
    orders30: sales.length,
    revenue30: revenue.toFixed(2),
    averageOrder: (sales.length === 0 ? 0 : revenue / sales.length).toFixed(2),
    deliveredRate: allOrders === 0 ? 0 : Math.round((delivered / allOrders) * 100),
    statuses: statusGroups
      .map((row) => ({
        status: row.status,
        orders: row._count,
        revenue: (row._sum?.total ?? 0).toString(),
      }))
      .sort((a, b) => b.orders - a.orders),
    days,
    topProducts: topProducts.map((row) => ({
      name: row.name,
      units: row._sum?.quantity ?? 0,
      revenue: (row._sum?.total ?? 0).toString(),
    })),
    topWilayas: wilayaGroups.map((row) => ({
      code: row.wilayaCode,
      orders: row._count,
      revenue: (row._sum?.total ?? 0).toString(),
    })),
  };
}
