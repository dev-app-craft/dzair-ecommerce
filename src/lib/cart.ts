export const CART_COOKIE = "dz_cart";
export const MAX_LINE_QUANTITY = 99;
export const MAX_LINES = 30;

export type CartLine = {
  variantId: string;
  productId: string;
  quantity: number;
};

export type Cart = CartLine[];

function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_LINE_QUANTITY, Math.max(1, Math.trunc(value)));
}

export function parseCart(raw: string | undefined | null): Cart {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const lines: CartLine[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== "object") continue;
    const line = entry as Partial<CartLine>;
    if (typeof line.variantId !== "string" || line.variantId.length === 0) continue;
    if (typeof line.productId !== "string" || line.productId.length === 0) continue;
    const quantity = clampQuantity(Number(line.quantity));
    const existing = lines.find((item) => item.variantId === line.variantId);
    if (existing) {
      existing.quantity = clampQuantity(existing.quantity + quantity);
      continue;
    }
    if (lines.length >= MAX_LINES) break;
    lines.push({ variantId: line.variantId, productId: line.productId, quantity });
  }
  return lines;
}

export function serializeCart(cart: Cart): string {
  const clean = cart
    .filter((line) => line.variantId && line.productId && line.quantity > 0)
    .slice(0, MAX_LINES);
  return encodeURIComponent(JSON.stringify(clean));
}

export function addLine(cart: Cart, line: CartLine): Cart {
  const quantity = clampQuantity(line.quantity);
  const existing = cart.find((item) => item.variantId === line.variantId);
  if (existing) {
    return cart.map((item) =>
      item.variantId === line.variantId
        ? { ...item, quantity: clampQuantity(item.quantity + quantity) }
        : item,
    );
  }
  if (cart.length >= MAX_LINES) return cart;
  return [...cart, { variantId: line.variantId, productId: line.productId, quantity }];
}

export function setQuantity(cart: Cart, variantId: string, quantity: number): Cart {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return cart.filter((line) => line.variantId !== variantId);
  }
  return cart.map((line) =>
    line.variantId === variantId ? { ...line, quantity: clampQuantity(quantity) } : line,
  );
}

export function removeLine(cart: Cart, variantId: string): Cart {
  return cart.filter((line) => line.variantId !== variantId);
}

export function cartCount(cart: Cart): number {
  return cart.reduce((sum, line) => sum + line.quantity, 0);
}
