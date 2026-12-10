export const ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "SHIPPED",
  "DELIVERED",
  "RETURNED",
  "CANCELLED",
] as const;

export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export type StatusTone = "neutral" | "info" | "accent" | "success" | "warning" | "danger";

export const ORDER_STATUS_TONE: Record<OrderStatusValue, StatusTone> = {
  PENDING: "warning",
  CONFIRMED: "info",
  SHIPPED: "accent",
  DELIVERED: "success",
  RETURNED: "danger",
  CANCELLED: "neutral",
};

const TRANSITIONS: Record<OrderStatusValue, OrderStatusValue[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  RETURNED: [],
  CANCELLED: [],
};

export function canTransition(from: OrderStatusValue, to: OrderStatusValue): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: OrderStatusValue): OrderStatusValue[] {
  return [...TRANSITIONS[from]];
}

export function isTerminal(status: OrderStatusValue): boolean {
  return TRANSITIONS[status].length === 0;
}

export const PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
export type ProductStatusValue = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_STATUS_TONE: Record<ProductStatusValue, StatusTone> = {
  DRAFT: "warning",
  ACTIVE: "success",
  ARCHIVED: "neutral",
};
