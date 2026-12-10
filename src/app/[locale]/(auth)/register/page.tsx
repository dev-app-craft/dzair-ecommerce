import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSessionUser, readCsrfToken } from "@/server/auth/session";
import { AuthForm } from "@/components/auth/auth-form";
import { Link } from "@/i18n/navigation";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("registerTitle") };
}

export default async function RegisterPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getSessionUser();
  if (user) redirect({ href: "/dashboard", locale });

  const t = await getTranslations("auth");
  const csrf = await readCsrfToken();

  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink">{t("registerTitle")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("registerSubtitle")}</p>

      <div className="mt-7">
        <AuthForm mode="register" locale={locale} csrf={csrf} />
      </div>

      <p className="mt-5 text-sm text-muted">
        {t("haveAccount")}{" "}
        <Link href="/login" className="font-medium text-accent-text underline-offset-4 hover:underline">
          {t("toLogin")}
        </Link>
      </p>
    </div>
  );
}
