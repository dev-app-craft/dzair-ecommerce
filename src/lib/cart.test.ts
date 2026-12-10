import { describe, expect, it } from "vitest";
import {
  addLine,
  cartCount,
  parseCart,
  removeLine,
  serializeCart,
  setQuantity,
  MAX_LINE_QUANTITY,
  type Cart,
} from "@/lib/cart";
import { computeTotals, FLAT_SHIPPING } from "@/lib/pricing";

const line = (variantId: string, quantity = 1): Cart[number] => ({
  variantId,
  productId: `p-${variantId}`,
  quantity,
});

describe("cart parsing", () => {
  it("round-trips a serialized cart", () => {
    const cart = [line("a", 2), line("b", 1)];
    expect(parseCart(serializeCart(cart))).toEqual(cart);
  });

  it("returns an empty cart for junk", () => {
    expect(parseCart(undefined)).toEqual([]);
    expect(parseCart("not-json")).toEqual([]);
    expect(parseCart(encodeURIComponent('{"a":1}'))).toEqual([]);
  });

  it("drops entries without ids and merges duplicate variants", () => {
    const raw = encodeURIComponent(
      JSON.stringify([
        { variantId: "a", productId: "p", quantity: 1 },
        { variantId: "a", productId: "p", quantity: 2 },
        { variantId: "", productId: "p", quantity: 1 },
        { productId: "p", quantity: 1 },
      ]),
    );
    expect(parseCart(raw)).toEqual([{ variantId: "a", productId: "p", quantity: 3 }]);
  });

  it("clamps quantities into the allowed range", () => {
    const raw = encodeURIComponent(
      JSON.stringify([
        { variantId: "a", productId: "p-a", quantity: 0 },
        { variantId: "b", productId: "p-b", quantity: 1000 },
      ]),
    );
    expect(parseCart(raw)).toEqual([line("a", 1), line("b", MAX_LINE_QUANTITY)]);
  });
});

describe("cart operations", () => {
  it("adds new lines and increments existing ones", () => {
    const cart = addLine(addLine([], line("a")), line("a", 2));
    expect(cart).toEqual([line("a", 3)]);
  });

  it("removes a line when quantity drops to zero or below", () => {
    expect(setQuantity([line("a", 2)], "a", 0)).toEqual([]);
    expect(removeLine([line("a"), line("b")], "a")).toEqual([line("b")]);
  });

  it("counts total units, not lines", () => {
    expect(cartCount([line("a", 2), line("b", 3)])).toBe(5);
    expect(cartCount([])).toBe(0);
  });
});

describe("order totals", () => {
  it("adds flat shipping below the free-shipping threshold", () => {
    const totals = computeTotals([{ unitPrice: 4000, quantity: 1 }], {
      freeShippingThreshold: 10000,
    });
    expect(totals.subtotal).toBe(4000);
    expect(totals.shipping).toBe(FLAT_SHIPPING);
    expect(totals.total).toBe(4000 + FLAT_SHIPPING);
    expect(totals.freeShipping).toBe(false);
  });

  it("drops shipping at or above the threshold", () => {
    const totals = computeTotals([{ unitPrice: 5000, quantity: 2 }], {
      freeShippingThreshold: 10000,
    });
    expect(totals.shipping).toBe(0);
    expect(totals.total).toBe(10000);
    expect(totals.freeShipping).toBe(true);
  });

  it("adds the cash-on-delivery fee to shipping", () => {
    const totals = computeTotals([{ unitPrice: 1000, quantity: 1 }], { codFee: 100 });
    expect(totals.shipping).toBe(FLAT_SHIPPING + 100);
    expect(totals.total).toBe(1600);
  });

  it("charges no shipping for an empty cart", () => {
    expect(computeTotals([])).toMatchObject({ subtotal: 0, shipping: 0, total: 0 });
  });

  it("flags carts below the store minimum", () => {
    const totals = computeTotals([{ unitPrice: 900, quantity: 1 }], { minOrderTotal: 1000 });
    expect(totals.belowMinimum).toBe(true);
    const ok = computeTotals([{ unitPrice: 1500, quantity: 1 }], { minOrderTotal: 1000 });
    expect(ok.belowMinimum).toBe(false);
  });

  it("multiplies price by quantity and rounds each line", () => {
    const totals = computeTotals([
      { unitPrice: 1250.5, quantity: 3 },
      { unitPrice: 400, quantity: 2 },
    ]);
    expect(totals.subtotal).toBe(1251 * 3 + 800);
  });
});
