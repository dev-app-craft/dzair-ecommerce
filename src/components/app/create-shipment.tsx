"use client";

import * as React from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ExternalLink, PackageCheck, Send, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { shipOrder, type ShipOrderState } from "@/server/shipping/actions";

export type ShipAccountOption = {
  id: string;
  companyName: string;
  sandbox: boolean;
  isDefault: boolean;
};

const initialState: ShipOrderState = {};

export function CreateShipment({
  orderId,
  accounts,
  csrf,
  canWrite,
}: {
  orderId: string;
  accounts: ShipAccountOption[];
  csrf: string;
  canWrite: boolean;
}) {
  const t = useTranslations("shipping.ship");
  const [state, formAction, pending] = useActionState(shipOrder.bind(null, orderId), initialState);

  if (accounts.length === 0) {
    return (
      <div className="rounded-md border border-border bg-sunken p-4 text-sm text-muted">
        <p className="font-medium text-ink">{t("noAccounts")}</p>
        <p className="mt-1">{t("noAccountsHint")}</p>
      </div>
    );
  }

  const primary = accounts[0];
  if (!primary) return null;

  if (state.success) {
    return (
      <div className="rounded-md border border-success/30 bg-success-weak p-4 text-sm text-success-text">
        <p className="flex items-center gap-2 font-medium">
          <PackageCheck className="size-4" aria-hidden="true" />
          {t("success")}
        </p>
        {state.tracking ? (
          <p className="mt-2 text-xs">
            {t("tracking")}:{" "}
            <code className="font-mono" dir="ltr">
              {state.tracking}
            </code>
          </p>
        ) : null}
        {state.labelUrl ? (
          <a
            href={state.labelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-sm underline underline-offset-4"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {t("label")}
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="csrf" value={csrf} />

      {accounts.length > 1 ? (
        <label className="grid gap-1 text-sm">
          <span className="text-muted">{t("account")}</span>
          <select
            name="accountId"
            defaultValue={accounts.find((account) => account.isDefault)?.id ?? primary.id}
            disabled={!canWrite}
            className="h-11 w-full rounded-sm border border-border-strong bg-surface px-3 text-ink"
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.companyName}
                {account.sandbox ? ` · ${t("sandbox")}` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="accountId" value={primary.id} />
      )}

      <fieldset className="grid gap-2">
        <legend className="text-sm text-muted">{t("deliveryType")}</legend>
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="deliveryType"
              value="home"
              defaultChecked
              disabled={!canWrite}
              className="size-4 accent-[var(--accent)]"
            />
            {t("home")}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="deliveryType"
              value="desk"
              disabled={!canWrite}
              className="size-4 accent-[var(--accent)]"
            />
            {t("desk")}
          </label>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        {accounts.length === 1 ? (
          <Badge tone={primary.sandbox ? "info" : "neutral"}>
            <Truck className="me-1 size-3" aria-hidden="true" />
            {primary.companyName}
            {primary.sandbox ? ` · ${t("sandbox")}` : ""}
          </Badge>
        ) : null}
        <Button type="submit" loading={pending} disabled={!canWrite} size="sm">
          <Send className="size-4" aria-hidden="true" />
          {t("submit")}
        </Button>
      </div>

      {state.error === "notConfirmed" ? <p className="text-sm text-danger-text">{t("errors.notConfirmed")}</p> : null}
      {state.error === "alreadyShipped" ? <p className="text-sm text-danger-text">{t("errors.alreadyShipped")}</p> : null}
      {state.error === "noAccount" ? <p className="text-sm text-danger-text">{t("errors.noAccount")}</p> : null}
      {state.error === "forbidden" ? <p className="text-sm text-danger-text">{t("errors.forbidden")}</p> : null}
      {state.error === "notFound" ? <p className="text-sm text-danger-text">{t("errors.notFound")}</p> : null}
      {state.error === "carrier" ? (
        <p className="text-sm text-danger-text">{state.message ? t("errors.carrierDetail", { message: state.message }) : t("errors.carrier")}</p>
      ) : null}
      {state.error && !["notConfirmed", "alreadyShipped", "noAccount", "forbidden", "notFound", "carrier"].includes(state.error) ? (
        <p className="text-sm text-danger-text">{t("errors.generic")}</p>
      ) : null}
    </form>
  );
}
