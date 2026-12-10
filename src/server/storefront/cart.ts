import { cookies } from "next/headers";
import { db } from "@/server/db";
import {
  CART_COOKIE,
  MAX_LINE_QUANTITY,
  parseCart,
  type Cart,
  type CartLine,
} from "@/lib/cart";
import { computeTotals, type Totals } from "@/lib/pricing";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export async function readCart(): Promise<Cart> {
  const store = await cookies();
  return parseCart(store.get(CART_COOKIE)?.value);
}

export async function writeCart(cart: Cart): Promise<void> {
  const store = await cookies();
  if (cart.length === 0) {
    store.delete(CART_COOKIE);
    return;
  }
  store.set(CART_COOKIE, encodeURIComponent(JSON.stringify(cart)), {
    httpOnly: true,
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE,
  });
}

export type PricedCartLine = {
  variantId: string;
  productId: string;
  productSlug: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  stock: number;
  imageUrl: string | null;
};

export type PricedCart = {
  lines: PricedCartLine[];
  totals: Totals;
};

export async function priceCart(storeId: string, cart: Cart): Promise<PricedCart> {
  const settings = await db.storeSettings.findUnique({ where: { storeId } });

  if (cart.length === 0) {
    return {
      lines: [],
      totals: computeTotals([], settings ?? {}),
    };
  }

  const variants = await db.variant.findMany({
    where: { id: { in: cart.map((line: CartLine) => line.variantId) }, product: { storeId, deletedAt: null } },
    include: { inventory: true, product: { include: { media: { orderBy: { position: "asc" }, take: 1 } } } },
  });

  const lines: PricedCartLine[] = [];
  for (const line of cart) {
    const variant = variants.find((candidate) => candidate.id === line.variantId);
    if (!variant) continue;
    if (variant.product.status !== "ACTIVE") continue;
    const stock = variant.inventory?.quantity ?? 0;
    const quantity = Math.min(line.quantity, stock);
    if (quantity <= 0) continue;
    const unitPrice = Math.round(Number(variant.price));
    lines.push({
      variantId: variant.id,
      productId: variant.productId,
      productSlug: variant.product.slug,
      name: variant.product.name,
      quantity: Math.min(quantity, MAX_LINE_QUANTITY),
      unitPrice,
      lineTotal: unitPrice * Math.min(quantity, MAX_LINE_QUANTITY),
      stock,
      imageUrl: variant.product.media[0]?.url ?? null,
    });
  }

  return {
    lines,
    totals: computeTotals(
      lines.map((line) => ({ unitPrice: line.unitPrice, quantity: line.quantity })),
      settings ?? {},
    ),
  };
}
