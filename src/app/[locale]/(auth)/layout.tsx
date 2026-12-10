import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { ShieldCheck, Languages, Moon } from "lucide-react";
import { Brand } from "@/components/brand";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("auth");
  const tNav = await getTranslations("nav");
  const tDash = await getTranslations("dashboard");

  const points = [
    { icon: ShieldCheck, label: t("points.secure") },
    { icon: Languages, label: t("points.languages") },
    { icon: Moon, label: t("points.theme") },
  ];

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main id="main" className="flex flex-col px-5 py-6 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between">
          <Brand />
          <span className="text-xs text-muted">{t("eyebrow")}</span>
        </header>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[26rem]">{children}</div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>© {new Date().getFullYear()} Dzair Ecommerce</span>
          <span>{tNav("design")}</span>
        </footer>
      </main>

      <aside
        aria-hidden="true"
        className="relative hidden overflow-hidden bg-accent p-12 text-white lg:flex lg:flex-col lg:justify-between"
        style={
          {
            "--ink": "#ffffff",
            "--ink-muted": "#dbe4ff",
            "--border": "rgba(255,255,255,0.18)",
            "--surface": "rgba(255,255,255,0.10)",
            "--surface-raised": "rgba(255,255,255,0.14)",
            "--shadow-1": "none",
          } as React.CSSProperties
        }
      >
        <div
          className="flex items-center gap-3"
          style={{ "--accent": "#ffffff", "--accent-fg": "#1b4dd8" } as React.CSSProperties}
        >
          <Brand />
        </div>

        <div className="max-w-md">
          <p className="eyebrow">{t("eyebrow")}</p>
          <p className="mt-4 text-3xl font-semibold text-balance">{tDash("title")}</p>
          <p className="mt-4 text-base text-[#dbe4ff]">{tDash("subtitle")}</p>
        </div>

        <ul className="flex flex-col gap-3">
          {points.map((point) => {
            const Icon = point.icon;
            return (
              <li
                key={point.label}
                className="flex items-center gap-3 rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-sm"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="line-clamp-1">{point.label}</span>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
