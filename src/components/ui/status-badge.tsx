"use client";

import { useTranslations } from "next-intl";
import { Badge } from "./badge";
import {
  ORDER_STATUS_TONE,
  type OrderStatusValue,
  PRODUCT_STATUS_TONE,
  type ProductStatusValue,
} from "@/lib/orders";

export function OrderStatusBadge({ status }: { status: OrderStatusValue }) {
  const t = useTranslations("orders.status");
  return (
    <Badge tone={ORDER_STATUS_TONE[status]} withDot>
      {t(status)}
    </Badge>
  );
}

export function ProductStatusBadge({ status }: { status: ProductStatusValue }) {
  const t = useTranslations("products.status");
  return (
    <Badge tone={PRODUCT_STATUS_TONE[status]} withDot>
      {t(status)}
    </Badge>
  );
}
