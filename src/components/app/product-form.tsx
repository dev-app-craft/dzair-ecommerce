"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { saveProduct, type ProductState } from "@/server/products/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";

const INITIAL: ProductState = {};

export type ProductFormValues = {
  id: string | null;
  name: string;
  description: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  lowStockThreshold: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
};

export function ProductForm({ initial, csrf }: { initial: ProductFormValues; csrf: string }) {
  const t = useTranslations("products.form");
  const bound = React.useMemo(
    () => saveProduct.bind(null, initial.id),
    [initial.id],
  );
  const [state, formAction, pending] = useActionState(bound, INITIAL);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-5">
      <input type="hidden" name="csrf" value={csrf} />

      {state.error === "forbidden" ? (
        <p className="rounded-sm bg-danger-weak px-3 py-2 text-sm text-danger-text">
          {t("errors.forbidden")}
        </p>
      ) : null}
      {state.error === "generic" && !state.fieldErrors ? (
        <p className="rounded-sm bg-danger-weak px-3 py-2 text-sm text-danger-text">
          {t("errors.generic")}
        </p>
      ) : null}

      <Field htmlFor="name" label={t("name")} error={errors.name ? t(`errors.${errors.name}`) : undefined}>
        <Input
          id="name"
          name="name"
          defaultValue={state.values?.name ?? initial.name}
          required
          minLength={2}
          maxLength={120}
        />
      </Field>

      <Field htmlFor="description" label={t("description")}>
        <Textarea
          id="description"
          name="description"
          rows={4}
          defaultValue={state.values?.description ?? initial.description}
          maxLength={4000}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          htmlFor="price"
          label={t("price")}
          error={errors.price ? t(`errors.${errors.price}`) : undefined}
        >
          <Input
            id="price"
            name="price"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            defaultValue={state.values?.price ?? initial.price}
            required
          />
        </Field>

        <Field htmlFor="compareAtPrice" label={t("compareAtPrice")}>
          <Input
            id="compareAtPrice"
            name="compareAtPrice"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={state.values?.compareAtPrice ?? initial.compareAtPrice}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          htmlFor="stock"
          label={t("stock")}
          error={errors.stock ? t(`errors.${errors.stock}`) : undefined}
        >
          <Input
            id="stock"
            name="stock"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={state.values?.stock ?? initial.stock}
            required
          />
        </Field>

        <Field htmlFor="lowStockThreshold" label={t("lowStockThreshold")}>
          <Input
            id="lowStockThreshold"
            name="lowStockThreshold"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={state.values?.lowStockThreshold ?? initial.lowStockThreshold}
          />
        </Field>
      </div>

      <Field htmlFor="status" label={t("status")}>
        <select
          id="status"
          name="status"
          defaultValue={state.values?.status ?? initial.status}
          className="h-11 w-full rounded-sm border border-border bg-surface px-3 text-sm text-ink"
        >
          <option value="DRAFT">{t("statusDraft")}</option>
          <option value="ACTIVE">{t("statusPublished")}</option>
        </select>
      </Field>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
        <p className="text-xs text-muted">{t("hint")}</p>
      </div>
    </form>
  );
}
