"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import { useActionState } from "react";
import { loginAction, registerAction, type AuthActionState } from "@/server/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

const INITIAL: AuthActionState = {};

export function AuthForm({
  mode,
  locale,
  csrf,
  next,
}: {
  mode: "login" | "register";
  locale: string;
  csrf: string;
  next?: string;
}) {
  const t = useTranslations("auth");
  const action = mode === "login" ? loginAction : registerAction;
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const [showPassword, setShowPassword] = React.useState(false);

  const errorMessage = React.useMemo(() => {
    if (!state.error) return null;
    if (state.error === "rateLimited") {
      return t("errors.rateLimited", { seconds: state.retryAfter ?? 60 });
    }
    const known = [
      "required",
      "invalidEmail",
      "tooShort",
      "needsLetterDigit",
      "emailTaken",
      "invalidCredentials",
      "generic",
      "invalidInput",
    ];
    return known.includes(state.error)
      ? t(`errors.${state.error}`)
      : t("errors.generic");
  }, [state.error, state.retryAfter, t]);

  function fieldError(field: string): string | undefined {
    const key = state.fieldErrors?.[field];
    if (!key) return undefined;
    const known = ["required", "invalidEmail", "tooShort", "needsLetterDigit", "emailTaken"];
    return known.includes(key) ? t(`errors.${key}`) : key;
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {mode === "register" ? (
        <>
          <Field label={t("name")} htmlFor="name" error={fieldError("name")}>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              required
              defaultValue={state.values?.name}
              aria-invalid={fieldError("name") ? true : undefined}
            />
          </Field>
          <Field label={t("storeName")} htmlFor="storeName" error={fieldError("storeName")}>
            <Input
              id="storeName"
              name="storeName"
              autoComplete="organization"
              required
              defaultValue={state.values?.storeName}
              aria-invalid={fieldError("storeName") ? true : undefined}
            />
          </Field>
        </>
      ) : null}

      <Field label={t("email")} htmlFor="email" error={fieldError("email")}>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          dir="ltr"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
          placeholder="you@store.dz"
          aria-invalid={fieldError("email") ? true : undefined}
        />
      </Field>

      <Field label={t("password")} htmlFor="password" error={fieldError("password")}>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={8}
            dir="ltr"
            className="pe-11"
            aria-invalid={fieldError("password") ? true : undefined}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-e-sm text-muted transition-colors hover:text-ink"
            aria-label={showPassword ? t("hidePassword") : t("showPassword")}
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </Field>

      <div aria-live="polite" className="min-h-0">
        {errorMessage ? (
          <p
            role="alert"
            className="rounded-sm border border-danger/30 bg-danger-weak px-3 py-2 text-sm text-danger-text"
          >
            {errorMessage}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" loading={pending} className="w-full">
        {pending
          ? mode === "login"
            ? t("pendingLogin")
            : t("pendingRegister")
          : mode === "login"
            ? t("loginButton")
            : t("registerButton")}
      </Button>
    </form>
  );
}
