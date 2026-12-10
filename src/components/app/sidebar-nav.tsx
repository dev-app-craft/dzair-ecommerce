"use client";

import { useTranslations } from "next-intl";
import { Check, Store } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { Brand } from "@/components/brand";
import { NAV_GROUPS, NAV_ITEMS } from "./nav-config";
import { cn } from "@/lib/utils";

export function SidebarNav({
  storeName,
  planName,
  onNavigate,
}: {
  storeName: string;
  planName?: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav");
  const tShell = useTranslations("shell");
  const tCommon = useTranslations("common");
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex h-16 items-center px-5">
        <Link href="/dashboard" onClick={onNavigate} className="rounded-sm">
          <Brand />
        </Link>
      </div>

      <div className="mx-3 flex items-center gap-2.5 rounded-lg border border-border bg-sunken/60 px-3 py-2.5">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-surface text-accent-text shadow-1"
          aria-hidden="true"
        >
          <Store className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-2xs text-muted">{tShell("store")}</p>
          <p className="truncate text-sm font-medium text-ink">{storeName}</p>
        </div>
      </div>

      <nav aria-label={tCommon("appName")} className="flex-1 overflow-y-auto px-3 pb-2">
        {NAV_GROUPS.map((group) => (
          <div key={group} className="mb-4">
            <p className="eyebrow px-2 pb-1.5">{t(`groups.${group}`)}</p>
            <ul className="flex flex-col gap-0.5">
              {NAV_ITEMS.filter((item) => item.groupKey === group).map((item) => {
                const Icon = item.icon;
                const active =
                  item.href !== undefined &&
                  (pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`)));

                if (item.soon || !item.href) {
                  return (
                    <li key={item.id}>
                      <span
                        aria-disabled="true"
                        className="flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-muted/80"
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="flex-1">{t(item.labelKey)}</span>
                        <span className="rounded-sm bg-sunken px-1.5 py-0.5 text-2xs">
                          {tCommon("soon")}
                        </span>
                      </span>
                    </li>
                  );
                }

                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm transition-colors duration-150",
                        active
                          ? "bg-accent-weak font-medium text-accent-text"
                          : "text-ink/85 hover:bg-sunken hover:text-ink",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="flex-1">{t(item.labelKey)}</span>
                      {active ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        <div className="rounded-lg bg-sunken/60 px-3 py-2.5">
          <p className="text-2xs text-muted">{tShell("plan")}</p>
          <p className="text-sm font-medium text-ink">{planName ?? "—"}</p>
        </div>
      </div>
    </div>
  );
}
