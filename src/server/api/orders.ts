import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { canTransition, ORDER_STATUSES, type OrderStatusValue } from "@/lib/orders";
import {
  apiData,
  apiError,
  apiList,
  isResponse,
  pageQuery,
  readJson,
  requireCsrf,
  requireSession,
} from "@/server/api/http";

const statusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
});

function money(value: { toString(): string } | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toString();
}

export async function listOrders(request: Request): Promise<NextResponse> {
  const auth = await requireSession("orders:read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = pageQuery(url);
  if (isResponse(page)) return page;

  const status = url.searchParams.get("status");
  if (status && !ORDER_STATUSES.includes(status as OrderStatusValue)) {
    return apiError(422, "VALIDATION_ERROR", "Unknown order status", {
      fields: { status: `one of ${ORDER_STATUSES.join(", ")}` },
    });
  }

  const rows = await db.order.findMany({
    where: {
      storeId: auth.session.store.id,
      ...(status ? { status: status as OrderStatusValue } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: page.limit + 1,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      number: true,
      status: true,
      paymentStatus: true,
      total: true,
      currency: true,
      customerName: true,
      customerPhone: true,
      createdAt: true,
      _count: { select: { items: true } },
    },
  });

  const hasMore = rows.length > page.limit;
  const visible = hasMore ? rows.slice(0, page.limit) : rows;

  return apiList(
    visible.map((row) => ({
      id: row.id,
      number: row.number,
      status: row.status,
      paymentStatus: row.paymentStatus,
      total: money(row.total),
      currency: row.currency,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      itemsCount: row._count.items,
      createdAt: row.createdAt.toISOString(),
    })),
    hasMore,
    hasMore ? visible[visible.length - 1]?.id ?? null : null,
  );
}

export async function getOrderDetail(
  storeId: string,
  orderId: string,
): Promise<NextResponse> {
  const order = await db.order.findFirst({
    where: { id: orderId, storeId },
    select: {
      id: true,
      number: true,
      status: true,
      paymentStatus: true,
      subtotal: true,
      shippingTotal: true,
      discountTotal: true,
      total: true,
      currency: true,
      note: true,
      source: true,
      wilayaCode: true,
      commune: true,
      addressLine: true,
      customerName: true,
      customerPhone: true,
      customerEmail: true,
      createdAt: true,
      confirmedAt: true,
      deliveredAt: true,
      cancelledAt: true,
      customer: { select: { id: true, name: true, phone: true, email: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          productId: true,
          variantId: true,
          name: true,
          sku: true,
          quantity: true,
          unitPrice: true,
          total: true,
          options: true,
        },
      },
      events: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          from: true,
          to: true,
          note: true,
          createdAt: true,
          user: { select: { name: true } },
        },
      },
    },
  });

  if (!order) return apiError(404, "NOT_FOUND", "Order not found");

  return apiData({
    ...order,
    subtotal: money(order.subtotal),
    shippingTotal: money(order.shippingTotal),
    discountTotal: money(order.discountTotal),
    total: money(order.total),
    createdAt: order.createdAt.toISOString(),
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    items: order.items.map((item) => ({
      ...item,
      unitPrice: money(item.unitPrice),
      total: money(item.total),
    })),
    events: order.events.map((event) => ({
      id: event.id,
      from: event.from,
      to: event.to,
      note: event.note,
      actor: event.user?.name ?? null,
      createdAt: event.createdAt.toISOString(),
    })),
  });
}

export async function getOrder(orderId: string): Promise<NextResponse> {
  const auth = await requireSession("orders:read");
  if (!auth.ok) return auth.response;
  return getOrderDetail(auth.session.store.id, orderId);
}

export async function updateOrderStatus(
  request: Request,
  orderId: string,
): Promise<NextResponse> {
  const auth = await requireSession("orders:write");
  if (!auth.ok) return auth.response;

  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = statusSchema.safeParse(body.value);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Request validation failed", {
      fields: { status: `one of ${ORDER_STATUSES.join(", ")}` },
    });
  }

  const storeId = auth.session.store.id;

  try {
    await db.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId },
        select: { id: true, status: true },
      });
      if (!order) throw new Error("notFound");

      const from = order.status as OrderStatusValue;
      const to = parsed.data.status;
      if (!canTransition(from, to)) throw new Error("invalidTransition");

      const updated = await tx.order.updateMany({
        where: { id: order.id, storeId, status: from },
        data: {
          status: to,
          ...(to === "CONFIRMED" ? { confirmedAt: new Date() } : {}),
          ...(to === "DELIVERED" ? { deliveredAt: new Date() } : {}),
          ...(to === "CANCELLED" ? { cancelledAt: new Date() } : {}),
        },
      });
      if (updated.count === 0) throw new Error("conflict");

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          from,
          to,
          note: parsed.data.note || null,
          userId: auth.session.user.id,
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "notFound") {
      return apiError(404, "NOT_FOUND", "Order not found");
    }
    if (
      error instanceof Error &&
      (error.message === "invalidTransition" || error.message === "conflict")
    ) {
      return apiError(409, "INVALID_TRANSITION", "That status change is not allowed");
    }
    return apiError(500, "INTERNAL_ERROR", "Could not update the order");
  }

  return getOrderDetail(storeId, orderId);
}
