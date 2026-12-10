"use client";

import * as React from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, ChevronDown, FlaskConical, PlugZap, ShieldCheck, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  connectShippingAccount,
  disconnectShippingAccount,
  testShippingAccount,
  toggleShippingAccount,
  type ShippingAccountState,
} from "@/server/shipping/actions";
import type { AccountSummary } from "@/server/shipping/accounts";

export type CarrierOption = {
  code: string;
  name: string;
  docsUrl: string;
  connected: boolean;
  fields: { key: string; required: boolean; secret: boolean }[];
};

const initialState: ShippingAccountState = {};

function AccountRow({ account, csrf, canWrite }: { account: AccountSummary; csrf: string; canWrite: boolean }) {
  const t = useTranslations("shipping.accounts");
  const [testState, testAction, testPending] = useActionState(testShippingAccount.bind(null, account.id), initialState);
  const [defaultState, defaultAction, defaultPending] = useActionState(
    toggleShippingAccount.bind(null, account.id),
    initialState,
  );
  const [disconnectState, disconnectAction, disconnectPending] = useActionState(
    disconnectShippingAccount.bind(null, account.id),
    initialState,
  );

  return (
    <li className="rounded-md border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-ink">{account.companyName}</h3>
            <Badge tone={account.active ? "success" : "neutral"} withDot>
              {account.active ? t("status.connected") : t("status.notConnected")}
            </Badge>
            {account.sandbox ? (
              <Badge tone="info">
                <FlaskConical className="me-1 size-3" aria-hidden="true" />
                {t("sandbox")}
              </Badge>
            ) : null}
            {account.isDefault ? <Badge tone="info">{t("default")}</Badge> : null}
          </div>
          <dl className="mt-2 grid gap-1 text-xs text-muted">
            {account.fields.map((field) => (
              <div key={field.key} className="flex items-center gap-2">
                <dt className="min-w-24 font-mono text-[11px] uppercase tracking-wide" dir="ltr">
                  {field.label}
                </dt>
                <dd className="truncate font-mono" dir="ltr">
                  {field.hint || "—"}
                </dd>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <dt className="min-w-24 font-mono text-[11px] uppercase tracking-wide" dir="ltr">
                webhook
              </dt>
              <dd className="truncate font-mono text-[11px]" dir="ltr">
                {account.webhookUrl}
              </dd>
            </div>
          </dl>
        </div>

        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <form action={testAction}>
              <input type="hidden" name="csrf" value={csrf} />
              <Button type="submit" variant="secondary" size="sm" loading={testPending}>
                <ShieldCheck className="size-4" aria-hidden="true" />
                {t("test")}
              </Button>
            </form>
            {account.active && !account.isDefault ? (
              <form action={defaultAction}>
                <input type="hidden" name="csrf" value={csrf} />
                <input type="hidden" name="isDefault" value="on" />
                <Button type="submit" variant="secondary" size="sm" loading={defaultPending}>
                  {t("setDefault")}
                </Button>
              </form>
            ) : null}
            <form action={disconnectAction}>
              <input type="hidden" name="csrf" value={csrf} />
              <Button type="submit" variant="danger" size="sm" loading={disconnectPending}>
                <Trash2 className="size-4" aria-hidden="true" />
                {t("disconnect")}
              </Button>
            </form>
          </div>
        ) : null}
      </div>

      {testState.success ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-success-text">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          {t("testOk")}
        </p>
      ) : null}
      {testState.error ? (
        <p className="mt-3 text-xs text-danger-text">
          {testState.message ? t("errors.connectionDetail", { message: testState.message }) : t("errors.connection")}
        </p>
      ) : null}
      {defaultState.error || disconnectState.error ? (
        <p className="mt-3 text-xs text-danger-text">{t("errors.generic")}</p>
      ) : null}
    </li>
  );
}

function ConnectForm({ carrier, csrf, canWrite }: { carrier: CarrierOption; csrf: string; canWrite: boolean }) {
  const t = useTranslations("shipping.accounts");
  const [state, formAction, pending] = useActionState(connectShippingAccount, initialState);
  const [open, setOpen] = React.useState(false);
  const panelId = React.useId();

  return (
    <div className="rounded-md border border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start text-sm font-medium text-ink"
      >
        <span className="flex items-center gap-2">
          <PlugZap className="size-4 text-muted" aria-hidden="true" />
          {carrier.connected ? t("reconnect", { carrier: carrier.name }) : t("connectCarrier", { carrier: carrier.name })}
        </span>
        <span className="flex items-center gap-2">
          {carrier.connected ? <Badge tone="success">{t("status.connected")}</Badge> : null}
          <ChevronDown
            className={["size-4 text-muted transition-transform", open ? "rotate-180" : ""].join(" ")}
            aria-hidden="true"
          />
        </span>
      </button>

      {open ? (
        <form id={panelId} action={formAction} className="grid gap-3 border-t border-border px-4 py-4">
          <input type="hidden" name="csrf" value={csrf} />
          <input type="hidden" name="carrier" value={carrier.code} />

          {carrier.fields.map((field) => (
            <label key={field.key} className="grid gap-1 text-sm">
              <span className="text-muted">{t(`fields.${field.key}`)}</span>
              <Input
                name={`cred_${field.key}`}
                type={field.secret ? "password" : "text"}
                dir="ltr"
                autoComplete="off"
                required={field.required && !carrier.connected}
                placeholder={field.secret ? "••••••••" : ""}
                disabled={!canWrite}
              />
              {state.fieldErrors?.[field.key] ? (
                <span className="text-xs text-danger-text">{t("errors.required")}</span>
              ) : null}
            </label>
          ))}

          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="sandbox" className="size-4 accent-[var(--accent)]" disabled={!canWrite} />
            {t("sandboxMode")}
          </label>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="isDefault" className="size-4 accent-[var(--accent)]" disabled={!canWrite} />
            {t("isDefault")}
          </label>

          <p className="text-xs text-muted">{t("sandboxHint")}</p>

          {state.error === "connection" ? (
            <p className="text-sm text-danger-text">
              {state.message ? t("errors.connectionDetail", { message: state.message }) : t("errors.connection")}
            </p>
          ) : null}
          {state.error === "validation" ? <p className="text-sm text-danger-text">{t("errors.required")}</p> : null}
          {state.error === "forbidden" ? <p className="text-sm text-danger-text">{t("errors.forbidden")}</p> : null}
          {state.error && !["connection", "validation", "forbidden"].includes(state.error) ? (
            <p className="text-sm text-danger-text">{t("errors.generic")}</p>
          ) : null}

          {state.success ? (
            <div className="rounded-sm border border-success/30 bg-success-weak p-3 text-sm text-success-text">
              <p className="font-medium">{t("success.connected")}</p>
              {state.webhookSecret ? (
                <>
                  <p className="mt-2 text-xs">{t("webhookSecretHint")}</p>
                  <code className="mt-1 block break-all font-mono text-xs" dir="ltr">
                    {state.webhookSecret}
                  </code>
                </>
              ) : null}
            </div>
          ) : null}

          <div>
            <Button type="submit" size="sm" loading={pending} disabled={!canWrite}>
              {t("save")}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function ShippingAccounts({
  accounts,
  carriers,
  csrf,
  canWrite,
}: {
  accounts: AccountSummary[];
  carriers: CarrierOption[];
  csrf: string;
  canWrite: boolean;
}) {
  const t = useTranslations("shipping.accounts");

  return (
    <section className="grid gap-4">
      <div>
        <h2 className="text-md font-semibold text-ink">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("description")}</p>
      </div>

      {accounts.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : null}
      {accounts.length > 0 ? (
        <ul className="grid gap-3">
          {accounts.map((account) => (
            <AccountRow key={account.id} account={account} csrf={csrf} canWrite={canWrite} />
          ))}
        </ul>
      ) : null}

      <div className="grid gap-2">
        {carriers.map((carrier) => (
          <ConnectForm key={carrier.code} carrier={carrier} csrf={csrf} canWrite={canWrite} />
        ))}
      </div>
    </section>
  );
}
