import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getActiveMembership, readCsrfToken } from "@/server/auth/session";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { SettingsForm } from "@/components/app/settings-form";
import { can } from "@/server/auth/rbac";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "settings" });
  return { title: t("title") };
}

export default async function SettingsPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("settings");
  const active = await getActiveMembership();
  if (!active) return null;
  const csrf = await readCsrfToken();
  const writable = can(active.membership.role, "settings:write");

  return (
    <div>
      <PageHeader eyebrow={active.store.name} title={t("title")} subtitle={t("subtitle")} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <SettingsForm
          csrf={csrf}
          disabled={!writable}
          values={{
            name: active.store.name,
            slug: active.store.slug,
            orderPrefix: active.store.settings?.orderPrefix ?? "DZ",
            supportPhone: active.store.settings?.supportPhone ?? "",
            supportEmail: active.store.settings?.supportEmail ?? "",
          }}
        />
      </Card>
    </div>
  );
}
