"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateOrderStatus, type OrderState } from "@/server/orders/actions";
import { Button } from "@/components/ui/button";
import { canTransition, ORDER_STATUSES, type OrderStatusValue } from "@/lib/orders";

const initialState: OrderState = {};

export function OrderStatusActions({
  csrf,
  orderId,
  current,
}: {
  csrf: string;
  orderId: string;
  current: OrderStatusValue;
}) {
  const t = useTranslations("orders");
  const [state, formAction, pending] = useActionState(updateOrderStatus.bind(null, orderId), initialState);

  const targets = ORDER_STATUSES.filter((status) => canTransition(current, status));

  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="csrf" value={csrf} />
      <h2 className="text-base font-semibold text-ink">{t("detail.changeStatus")}</h2>
      {targets.length === 0 ? (
        <p className="text-sm text-muted">{t("detail.noTransition")}</p>
      ) : (
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">{t("detail.nextStatus")}</span>
            <select
              name="status"
              defaultValue={targets[0]}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-ink"
            >
              {targets.map((status) => (
                <option key={status} value={status}>
                  {t(`status.${status}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted">{t("detail.note")}</span>
            <input
              name="note"
              maxLength={500}
              placeholder={t("detail.notePlaceholder")}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-ink"
            />
          </label>
          <Button type="submit" disabled={pending}>
            {t("detail.saveStatus")}
          </Button>
        </div>
      )}
      {state.error === "invalidTransition" ? (
        <p className="text-sm text-danger-text">{t("errors.transition")}</p>
      ) : null}
      {state.error === "forbidden" ? (
        <p className="text-sm text-danger-text">{t("errors.forbidden")}</p>
      ) : null}
      {state.error === "notFound" ? (
        <p className="text-sm text-danger-text">{t("errors.notFound")}</p>
      ) : null}
      {state.error === "generic" ? (
        <p className="text-sm text-danger-text">{t("errors.generic")}</p>
      ) : null}
    </form>
  );
}
