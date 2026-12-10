"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { assertSameOrigin } from "@/server/auth/origin";
import { rateLimit } from "@/server/auth/rate-limit";
import { readCart, priceCart, writeCart } from "@/server/storefront/cart";
import { addLine, removeLine, setQuantity } from "@/lib/cart";

const CHECKOUT_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };

function localeRedirect(locale: string, href: string): never {
  redirect({ href, locale });
  throw new Error(`redirect to ${href} did not throw`);
}
export async function addToCart(formData: FormData): Promise<void> {
  const variantId = String(formData.get("variantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const quantity = Number(formData.get("quantity") ?? 1);
  const storeSlug = String(formData.get("store") ?? "");

  if (variantId && productId) {
    const cart = await readCart();
    await writeCart(addLine(cart, { variantId, productId, quantity: Number.isFinite(quantity) ? quantity : 1 }));
  }
  localeRedirect(await getLocale(), `/store/${storeSlug}/cart`);
}

export async function updateCartLine(formData: FormData): Promise<void> {
  const variantId = String(formData.get("variantId") ?? "");
  const quantity = Number(formData.get("quantity") ?? 0);
  const storeSlug = String(formData.get("store") ?? "");
  if (variantId) {
    const cart = await readCart();
    await writeCart(quantity > 0 ? setQuantity(cart, variantId, quantity) : removeLine(cart, variantId));
  }
  localeRedirect(await getLocale(), `/store/${storeSlug}/cart`);
}

export async function removeCartLine(formData: FormData): Promise<void> {
  const variantId = String(formData.get("variantId") ?? "");
  const storeSlug = String(formData.get("store") ?? "");
  if (variantId) {
    await writeCart(removeLine(await readCart(), variantId));
  }
  localeRedirect(await getLocale(), `/store/${storeSlug}/cart`);
}

export type CheckoutState = {
  error?: "generic" | "emptyCart" | "rateLimited" | "storeClosed" | "belowMinimum" | "outOfStock";
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

const checkoutSchema = z.object({
  name: z.string().trim().min(3).max(80),
  phone: z
    .string()
    .trim()
    .regex(/^(0|\+213)[5-7][0-9]{8}$/, "invalidPhone"),
  wilayaCode: z.string().trim().regex(/^[0-9]{1,2}$/, "invalidWilaya"),
  commune: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(240),
  note: z.string().trim().max(500).optional(),
});

export async function placeOrder(
  storeSlug: string,
  idempotencyKey: string,
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") values[key] = value;
  }

  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic", values };
  }

  const limit = rateLimit(`checkout:${values.phone ?? "anon"}`, CHECKOUT_LIMIT.limit, CHECKOUT_LIMIT.windowMs);
  if (!limit.ok) return { error: "rateLimited", values };

  const store = await db.store.findUnique({ where: { slug: storeSlug }, include: { settings: true } });
  if (!store) return { error: "storeClosed", values };

  const parsed = checkoutSchema.safeParse({
    name: values.name ?? "",
    phone: values.phone ?? "",
    wilayaCode: values.wilayaCode ?? "",
    commune: values.commune ?? "",
    address: values.address ?? "",
    note: values.note ?? "",
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      if (!fieldErrors[field]) fieldErrors[field] = issue.message === "invalidPhone" ? "invalidPhone" : "required";
    }
    return { error: "generic", fieldErrors, values };
  }

  const cart = await readCart();
  if (cart.length === 0) return { error: "emptyCart", values };

  const priced = await priceCart(store.id, cart);
  if (priced.lines.length === 0) return { error: "emptyCart", values };
  if (priced.totals.belowMinimum) return { error: "belowMinimum", values };

  const data = parsed.data;

  try {
    const order = await db.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { storeId: store.id, idempotencyKey },
        select: { number: true },
      });
      if (existing) return existing;

      const storeRow = await tx.store.update({
        where: { id: store.id },
        data: { orderCounter: { increment: 1 } },
        select: { orderCounter: true },
      });

      const customer =
        (
          await tx.customer.findFirst({
            where: { storeId: store.id, phone: data.phone },
            select: { id: true },
          })
        ) ??
        (await tx.customer.create({
          data: {
            storeId: store.id,
            name: data.name,
            phone: data.phone,
            locale: "ar",
          },
          select: { id: true },
        }));

      const created = await tx.order.create({
        data: {
          storeId: store.id,
          number: storeRow.orderCounter,
          customerId: customer.id,
          status: "PENDING",
          paymentStatus: "UNPAID",
          subtotal: priced.totals.subtotal,
          shippingTotal: priced.totals.shipping,
          discountTotal: priced.totals.discount,
          total: priced.totals.total,
          currency: store.currency,
          note: data.note || null,
          source: "storefront",
          idempotencyKey,
          wilayaCode: data.wilayaCode.padStart(2, "0"),
          commune: data.commune,
          addressLine: data.address,
          customerName: data.name,
          customerPhone: data.phone,
          items: {
            create: priced.lines.map((line) => ({
              productId: line.productId,
              variantId: line.variantId,
              name: line.name,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              total: line.lineTotal,
            })),
          },
          events: { create: { to: "PENDING", note: "storefront" } },
        },
        select: { number: true },
      });

      for (const line of priced.lines) {
        const updated = await tx.inventory.updateMany({
          where: { variantId: line.variantId, quantity: { gte: line.quantity } },
          data: { quantity: { decrement: line.quantity } },
        });
        if (updated.count === 0) {
          throw new OutOfStockError();
        }
        await tx.stockMovement.create({
          data: {
            storeId: store.id,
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

      return created;
    });

    await writeCart([]);
    localeRedirect(await getLocale(), `/store/${store.slug}/order/${order.number}`);
  } catch (error) {
    if (error instanceof OutOfStockError) return { error: "outOfStock", values };
    // A duplicate submission hits the unique idempotency key; send the buyer to the same order.
    const duplicate = await db.order.findFirst({
      where: { storeId: store.id, idempotencyKey },
      select: { number: true },
    });
    if (duplicate) {
      await writeCart([]);
      localeRedirect(await getLocale(), `/store/${store.slug}/order/${duplicate.number}`);
    }
    return { error: "generic", values };
  }
}

class OutOfStockError extends Error {}

export async function clearCart(storeSlug: string): Promise<void> {
  await writeCart([]);
  localeRedirect(await getLocale(), `/store/${storeSlug}`);
}
