"use client";

import { useTranslations, useLocale } from "next-intl";
import { useActionState } from "react";
import { placeOrder, type CheckoutState } from "@/server/storefront/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { WILAYAS, wilayaName } from "@/lib/wilayas";
import type { AppLocale } from "@/lib/format";

const INITIAL: CheckoutState = {};

export function CheckoutForm({
  storeSlug,
  idempotencyKey,
}: {
  storeSlug: string;
  idempotencyKey: string;
}) {
  const t = useTranslations("checkout");
  const locale = useLocale() as AppLocale;
  const [state, formAction, pending] = useActionState(
    placeOrder.bind(null, storeSlug, idempotencyKey),
    INITIAL,
  );
  const errors = state.fieldErrors ?? {};

  const messages: Record<string, string> = {
    emptyCart: t("errors.emptyCart"),
    rateLimited: t("errors.rateLimited"),
    storeClosed: t("errors.storeClosed"),
    belowMinimum: t("errors.belowMinimum"),
    outOfStock: t("errors.outOfStock"),
    generic: t("errors.generic"),
  };

  return (
    <form action={formAction} className="grid gap-4">
      {state.error ? (
        <p role="alert" className="rounded-sm bg-danger-weak px-3 py-2 text-sm text-danger-text">
          {messages[state.error] ?? messages.generic}
        </p>
      ) : null}

      <Field htmlFor="name" label={t("name")} error={errors.name ? t("errors.required") : undefined}>
        <Input
          id="name"
          name="name"
          autoComplete="name"
          defaultValue={state.values?.name ?? ""}
          required
          minLength={3}
        />
      </Field>

      <Field
        htmlFor="phone"
        label={t("phone")}
        error={errors.phone ? t("errors.invalidPhone") : undefined}
      >
        <Input
          id="phone"
          name="phone"
          type="tel"
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0555 12 34 56"
          defaultValue={state.values?.phone ?? ""}
          required
        />
      </Field>

      <Field htmlFor="wilayaCode" label={t("wilaya")}>
        <select
          id="wilayaCode"
          name="wilayaCode"
          defaultValue={state.values?.wilayaCode ?? "16"}
          className="h-11 w-full rounded-sm border border-border bg-surface px-3 text-sm text-ink"
        >
          {WILAYAS.map((wilaya) => (
            <option key={wilaya.code} value={wilaya.code}>
              {wilaya.code} — {wilayaName(wilaya.code, locale)}
            </option>
          ))}
        </select>
      </Field>

      <Field htmlFor="commune" label={t("commune")} error={errors.commune ? t("errors.required") : undefined}>
        <Input
          id="commune"
          name="commune"
          autoComplete="address-level2"
          defaultValue={state.values?.commune ?? ""}
          required
          minLength={2}
        />
      </Field>

      <Field
        htmlFor="address"
        label={t("address")}
        error={errors.address ? t("errors.required") : undefined}
      >
        <Textarea
          id="address"
          name="address"
          rows={2}
          autoComplete="street-address"
          defaultValue={state.values?.address ?? ""}
          required
          minLength={5}
        />
      </Field>

      <Field htmlFor="note" label={t("note")}>
        <Textarea id="note" name="note" rows={2} defaultValue={state.values?.note ?? ""} maxLength={500} />
      </Field>

      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? t("placing") : t("placeOrder")}
      </Button>
      <p className="text-center text-xs text-muted">{t("codNotice")}</p>
    </form>
  );
}
