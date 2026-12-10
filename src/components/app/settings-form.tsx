"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { saveStoreSettings, type SettingsState } from "@/server/orders/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const initialState: SettingsState = {};

export function SettingsForm({
  csrf,
  disabled,
  values,
}: {
  csrf: string;
  disabled: boolean;
  values: Record<string, string>;
}) {
  const t = useTranslations("settings");
  const [state, formAction, pending] = useActionState(saveStoreSettings, initialState);
  const v = { ...values, ...(state.values ?? {}) };
  const fieldError = (field: string) =>
    state.fieldErrors?.[field] ? t(`errors.${state.fieldErrors[field]}`) : null;

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="csrf" value={csrf} />
      <label className="grid gap-1 text-sm">
        <span className="text-muted">{t("fields.name")}</span>
        <Input name="name" defaultValue={v.name} disabled={disabled} required maxLength={80} />
        {fieldError("name") ? <span className="text-xs text-danger-text">{fieldError("name")}</span> : null}
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-muted">{t("fields.slug")}</span>
        <Input name="slug" defaultValue={v.slug} disabled={disabled} required maxLength={60} dir="ltr" />
        {state.error === "slugTaken" ? (
          <span className="text-xs text-danger-text">{t("errors.slugTaken")}</span>
        ) : null}
        {fieldError("slug") ? <span className="text-xs text-danger-text">{fieldError("slug")}</span> : null}
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-muted">{t("fields.orderPrefix")}</span>
        <Input
          name="orderPrefix"
          defaultValue={v.orderPrefix}
          disabled={disabled}
          required
          maxLength={8}
          dir="ltr"
          className="nums"
        />
        {fieldError("orderPrefix") ? (
          <span className="text-xs text-danger-text">{fieldError("orderPrefix")}</span>
        ) : null}
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-muted">{t("fields.supportPhone")}</span>
        <Input name="supportPhone" defaultValue={v.supportPhone} disabled={disabled} dir="ltr" className="nums" />
        {fieldError("supportPhone") ? (
          <span className="text-xs text-danger-text">{fieldError("supportPhone")}</span>
        ) : null}
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-muted">{t("fields.supportEmail")}</span>
        <Input name="supportEmail" type="email" defaultValue={v.supportEmail} disabled={disabled} dir="ltr" />
        {fieldError("supportEmail") ? (
          <span className="text-xs text-danger-text">{fieldError("supportEmail")}</span>
        ) : null}
      </label>
      {disabled ? (
        <p className="text-sm text-muted">{t("readOnly")}</p>
      ) : (
        <Button type="submit" disabled={pending}>
          {t("save")}
        </Button>
      )}
      {state.error === "generic" || state.error === "forbidden" ? (
        <p role="alert" className="text-sm text-danger-text">
          {state.error === "forbidden" ? t("readOnly") : t("errors.invalid")}
        </p>
      ) : null}
      {state.success ? <p role="status" className="text-sm text-success-text">{t("saved")}</p> : null}
    </form>
  );
}
