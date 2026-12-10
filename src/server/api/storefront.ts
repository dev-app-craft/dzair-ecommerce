import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { rateLimit } from "@/server/auth/rate-limit";
import { priceCart, type PricedCartLine } from "@/server/storefront/cart";
import { getStoreBySlug, getStorefrontProduct } from "@/server/storefront/queries";
import {
  apiData,
  apiError,
  apiList,
  isResponse,
  pageQuery,
  readJson,
} from "@/server/api/http";

const CHECKOUT_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };
const phonePattern = /^(0|\+213)[5-7][0-9]{8}$/;

const checkoutSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(3).max(80),
    phone: z.string().trim().regex(phonePattern, "invalidPhone"),
    wilayaCode: z.string().trim().regex(/^[0-9]{1,2}$/, "invalidWilaya"),
    commune: z.string().trim().min(2).max(80),
    address: z.string().trim().min(5).max(240),
    note: z.string().trim().max(500).optional(),
  }),
  items: z
    .array(
      z.object({
        variantId: z.string().trim().min(1).max(64),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(20),
});

function money(value: { toString(): string } | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toString();
}

async function storefrontOrder(storeId: string, number: number) {
  const order = await db.order.findFirst({
    where: { storeId, number },
    select: {
      id: true,
      number: true,
      status: true,
      paymentStatus: true,
      currency: true,
      subtotal: true,
      shippingTotal: true,
      discountTotal: true,
      total: true,
      note: true,
      customerName: true,
      customerPhone: true,
      wilayaCode: true,
      commune: true,
      addressLine: true,
      createdAt: true,
      items: {
        orderBy: { id: "asc" },
        select: { id: true, productId: true, variantId: true, name: true, quantity: true, unitPrice: true, total: true },
      },
    },
  });
  if (!order) return null;
  return {
    ...order,
    subtotal: money(order.subtotal),
    shippingTotal: money(order.shippingTotal),
    discountTotal: money(order.discountTotal),
    total: money(order.total),
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      ...item,
      unitPrice: money(item.unitPrice),
      total: money(item.total),
    })),
  };
}

export async function store(slug: string): Promise<NextResponse> {
  const found = await getStoreBySlug(slug);
  if (!found) return apiError(404, "STORE_NOT_FOUND", "Store not found");
  return apiData(found);
}

export async function products(slug: string, request: Request): Promise<NextResponse> {
  const found = await getStoreBySlug(slug);
  if (!found) return apiError(404, "STORE_NOT_FOUND", "Store not found");

  const url = new URL(request.url);
  const page = pageQuery(url);
  if (isResponse(page)) return page;

  const rows = await db.product.findMany({
    where: { storeId: found.id, status: "ACTIVE", deletedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: page.limit + 1,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      basePrice: true,
      compareAtPrice: true,
      media: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
      variants: {
        orderBy: { position: "asc" },
        take: 1,
        select: { id: true, inventory: { select: { quantity: true } } },
      },
    },
  });

  const hasMore = rows.length > page.limit;
  const visible = hasMore ? rows.slice(0, page.limit) : rows;

  return apiList(
    visible.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      price: row.basePrice.toString(),
      compareAtPrice: row.compareAtPrice?.toString() ?? null,
      imageUrl: row.media[0]?.url ?? null,
      variantId: row.variants[0]?.id ?? null,
      stock: row.variants[0]?.inventory?.quantity ?? 0,
    })),
    hasMore,
    hasMore ? visible[visible.length - 1]?.id ?? null : null,
  );
}

export async function product(slug: string, productSlug: string): Promise<NextResponse> {
  const found = await getStoreBySlug(slug);
  if (!found) return apiError(404, "STORE_NOT_FOUND", "Store not found");
  const item = await getStorefrontProduct(found.id, productSlug);
  if (!item) return apiError(404, "PRODUCT_NOT_FOUND", "Product not found");
  return apiData(item);
}

export async function createOrder(slug: string, request: Request): Promise<NextResponse> {
  const idempotencyKey = (request.headers.get("idempotency-key") ?? "").trim();
  if (!idempotencyKey || idempotencyKey.length > 100) {
    return apiError(400, "IDEMPOTENCY_REQUIRED", "Send an Idempotency-Key header (1-100 characters)");
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = checkoutSchema.safeParse(body.value);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "body";
      if (!fields[key]) fields[key] = issue.message;
    }
    return apiError(422, "VALIDATION_ERROR", "Request validation failed", { fields });
  }

  const found = await getStoreBySlug(slug);
  if (!found) return apiError(404, "STORE_NOT_FOUND", "Store not found");

  const data = parsed.data;
  const limit = rateLimit(`api-checkout:${data.customer.phone}`, CHECKOUT_LIMIT.limit, CHECKOUT_LIMIT.windowMs);
  if (!limit.ok) {
    return apiError(429, "RATE_LIMITED", "Too many checkout attempts", {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const priced = await priceCart(
    found.id,
    data.items.map((item) => ({ variantId: item.variantId, productId: "", quantity: item.quantity })),
  );
  if (priced.lines.length === 0) {
    return apiError(422, "EMPTY_CART", "None of the requested items are available");
  }
  if (priced.totals.belowMinimum) {
    return apiError(422, "BELOW_MINIMUM", "Order total is below the store minimum");
  }

  let number: number;
  let replayed = false;
  try {
    const result = await db.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { storeId: found.id, idempotencyKey },
        select: { number: true },
      });
      if (existing) return { number: existing.number, replayed: true };

      const storeRow = await tx.store.update({
        where: { id: found.id },
        data: { orderCounter: { increment: 1 } },
        select: { orderCounter: true },
      });

      const customer =
        (await tx.customer.findFirst({
          where: { storeId: found.id, phone: data.customer.phone },
          select: { id: true },
        })) ??
        (await tx.customer.create({
          data: { storeId: found.id, name: data.customer.name, phone: data.customer.phone, locale: "ar" },
          select: { id: true },
        }));

      const created = await tx.order.create({
        data: {
          storeId: found.id,
          number: storeRow.orderCounter,
          customerId: customer.id,
          status: "PENDING",
          paymentStatus: "UNPAID",
          subtotal: priced.totals.subtotal,
          shippingTotal: priced.totals.shipping,
          discountTotal: priced.totals.discount,
          total: priced.totals.total,
          currency: found.currency,
          note: data.customer.note || null,
          source: "storefront",
          idempotencyKey,
          wilayaCode: data.customer.wilayaCode.padStart(2, "0"),
          commune: data.customer.commune,
          addressLine: data.customer.address,
          customerName: data.customer.name,
          customerPhone: data.customer.phone,
          items: {
            create: priced.lines.map((line: PricedCartLine) => ({
              productId: line.productId,
              variantId: line.variantId,
              name: line.name,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              total: line.lineTotal,
            })),
          },
          events: { create: { to: "PENDING", note: "api" } },
        },
        select: { number: true },
      });

      for (const line of priced.lines) {
        const updated = await tx.inventory.updateMany({
          where: { variantId: line.variantId, quantity: { gte: line.quantity } },
          data: { quantity: { decrement: line.quantity } },
        });
        if (updated.count === 0) throw new Error("outOfStock");
        await tx.stockMovement.create({
          data: {
            storeId: found.id,
            variantId: line.variantId,
            type: "SALE",
            quantity: -line.quantity,
            reason: `order ${created.number}`,
          },
        });
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: { totalOrders: { increment: 1 } },
      });

      return { number: created.number, replayed: false };
    });
    number = result.number;
    replayed = result.replayed;
  } catch (error) {
    if (error instanceof Error && error.message === "outOfStock") {
      return apiError(409, "OUT_OF_STOCK", "An item sold out before the order was placed");
    }
    const duplicate = await db.order.findFirst({
      where: { storeId: found.id, idempotencyKey },
      select: { number: true },
    });
    if (duplicate) {
      number = duplicate.number;
      replayed = true;
    } else {
      return apiError(500, "INTERNAL_ERROR", "Could not place the order");
    }
  }

  const order = await storefrontOrder(found.id, number);
  if (!order) return apiError(500, "INTERNAL_ERROR", "Order could not be loaded");
  return apiData(order, replayed ? 200 : 201, {
    Location: `/api/v1/storefront/${found.slug}/orders/${number}`,
  });
}

export async function getOrder(slug: string, rawNumber: string, request: Request): Promise<NextResponse> {
  if (!/^\d{1,12}$/.test(rawNumber)) {
    return apiError(422, "VALIDATION_ERROR", "Order number must be numeric");
  }
  const phone = new URL(request.url).searchParams.get("phone")?.trim() ?? "";
  if (!phonePattern.test(phone)) {
    return apiError(422, "VALIDATION_ERROR", "Send the buyer phone as ?phone=", {
      fields: { phone: "invalidPhone" },
    });
  }

  const found = await getStoreBySlug(slug);
  if (!found) return apiError(404, "STORE_NOT_FOUND", "Store not found");

  const order = await db.order.findFirst({
    where: { storeId: found.id, number: Number(rawNumber), customerPhone: phone },
    select: { number: true },
  });
  if (!order) return apiError(404, "NOT_FOUND", "Order not found");

  const detail = await storefrontOrder(found.id, order.number);
  if (!detail) return apiError(404, "NOT_FOUND", "Order not found");
  return apiData(detail);
}
