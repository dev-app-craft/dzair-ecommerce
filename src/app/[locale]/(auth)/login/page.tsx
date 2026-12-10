import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSessionUser, readCsrfToken } from "@/server/auth/session";
import { AuthForm } from "@/components/auth/auth-form";
import { DEMO_EMAIL, demoPassword } from "@/lib/demo";
import { Link } from "@/i18n/navigation";
import { safeNextPath } from "@/lib/redirect";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("loginTitle") };
}

export default async function LoginPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const next = safeNextPath((await searchParams).next);

  const user = await getSessionUser();
  if (user) redirect({ href: next ?? "/dashboard", locale });

  const t = await getTranslations("auth");
  const csrf = await readCsrfToken();
  const demo = demoPassword();

  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink">{t("loginTitle")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("loginSubtitle")}</p>

      <div className="mt-7">
        <AuthForm mode="login" locale={locale} csrf={csrf} next={next ?? undefined} />
      </div>

      <p className="mt-5 text-sm text-muted">
        {t("noAccount")}{" "}
        <Link href="/register" className="font-medium text-accent-text underline-offset-4 hover:underline">
          {t("toRegister")}
        </Link>
      </p>

      {demo ? (
        <div className="mt-8 rounded-lg border border-border bg-sunken/60 p-3.5">
          <p className="text-xs font-medium text-ink">{t("demoTitle")}</p>
          <p className="mt-1 text-xs text-muted">{t("demoHint")}</p>
          <p className="nums mt-2 text-xs text-ink" dir="ltr">
            {DEMO_EMAIL}
          </p>
          <p className="mt-2 text-xs text-muted">{t("demoPasswordLabel")}</p>
          <p className="nums text-xs text-ink" dir="ltr">
            {demo}
          </p>
        </div>
      ) : null}
    </div>
  );
}
