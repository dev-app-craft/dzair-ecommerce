import type { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getActiveMembership } from "@/server/auth/session";
import { SidebarNav } from "@/components/app/sidebar-nav";
import { Topbar } from "@/components/app/topbar";

export default async function DashboardLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const active = await getActiveMembership();
  if (!active) return redirect({ href: "/login", locale });

  const planName = active.store.subscription?.plan.name ?? undefined;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-e border-border bg-surface lg:block">
        <SidebarNav storeName={active.store.name} planName={planName} />
      </aside>

      <div className="flex min-w-0 flex-col">
        <Topbar
          locale={locale}
          userName={active.user.name}
          userEmail={active.user.email}
          storeName={active.store.name}
          planName={planName}
        />
        <main id="main" className="mx-auto w-full max-w-[84rem] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
