export const FLAT_SHIPPING = 500;
export const MAX_LINE_QUANTITY = 99;

export type PricingSettings = {
  codFee?: PriceLike;
  freeShippingThreshold?: PriceLike;
  minOrderTotal?: PriceLike;
};

export type PricedLine = { unitPrice: number; quantity: number };

export type Totals = {
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
  freeShipping: boolean;
  belowMinimum: boolean;
};

export type PriceLike = number | string | { toString(): string } | null | undefined;

function toNumber(value: PriceLike): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === "number" ? value : Number(value.toString());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function computeTotals(
  lines: PricedLine[],
  settings: PricingSettings = {},
): Totals {
  const subtotal = lines.reduce(
    (sum, line) => sum + Math.round(line.unitPrice) * Math.max(0, line.quantity),
    0,
  );

  const threshold = toNumber(settings.freeShippingThreshold);
  const freeShipping = threshold > 0 && subtotal >= threshold;
  const shipping = lines.length === 0 || freeShipping ? 0 : FLAT_SHIPPING + toNumber(settings.codFee);

  const minimum = toNumber(settings.minOrderTotal);
  const belowMinimum = minimum > 0 && subtotal < minimum;

  return {
    subtotal,
    shipping,
    discount: 0,
    total: subtotal + shipping,
    freeShipping,
    belowMinimum,
  };
}

export function formatDzd(amount: number): string {
  return new Intl.NumberFormat("fr-DZ", {
    style: "decimal",
    maximumFractionDigits: 2,
  }).format(amount);
}
