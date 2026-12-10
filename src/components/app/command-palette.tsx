"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useLocale, useTranslations } from "next-intl";
import {
  CornerDownLeft,
  Globe,
  LogOut,
  Moon,
  Search,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { NAV_ITEMS } from "./nav-config";
import { setThemePreference } from "./theme-toggle";
import { cn } from "@/lib/utils";

type PaletteItem = {
  id: string;
  label: string;
  group: "pages" | "actions";
  icon: LucideIcon;
  href?: string;
  onSelect?: () => void;
};

export function CommandPalette() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const listRef = React.useRef<HTMLUListElement>(null);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const items = React.useMemo<PaletteItem[]>(() => {
    const pages: PaletteItem[] = NAV_ITEMS.filter((item) => item.href).map((item) => ({
      id: item.id,
      label: t(`nav.${item.labelKey}`),
      group: "pages",
      icon: item.icon,
      href: item.href!,
    }));

    const actions: PaletteItem[] = [
      {
        id: "theme-light",
        label: `${t("shell.theme")}: ${t("shell.themeLight")}`,
        group: "actions",
        icon: Sun,
        onSelect: () => setThemePreference("light"),
      },
      {
        id: "theme-dark",
        label: `${t("shell.theme")}: ${t("shell.themeDark")}`,
        group: "actions",
        icon: Moon,
        onSelect: () => setThemePreference("dark"),
      },
      ...(["ar", "fr", "en"] as const)
        .filter((code) => code !== locale)
        .map<PaletteItem>((code) => ({
          id: `locale-${code}`,
          label: `${t("shell.language")}: ${code.toUpperCase()}`,
          group: "actions",
          icon: Globe,
          onSelect: () => router.replace(pathname, { locale: code }),
        })),
      {
        id: "logout",
        label: t("shell.logout"),
        group: "actions",
        icon: LogOut,
        onSelect: () => {
          const form = document.getElementById("dz-logout-form");
          if (form instanceof HTMLFormElement) form.requestSubmit();
        },
      },
    ];

    return [...pages, ...actions];
  }, [t, locale, router, pathname]);

  const filtered = React.useMemo(() => {
    if (!query.trim()) return items;
    const needle = query.trim().toLowerCase();
    return items.filter((item) => item.label.toLowerCase().includes(needle));
  }, [items, query]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  React.useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  function choose(item: PaletteItem | undefined) {
    if (!item) return;
    setOpen(false);
    if (item.href) router.push(item.href);
    item.onSelect?.();
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(Math.max(filtered.length - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(filtered[activeIndex]);
    }
  }

  React.useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const grouped = (["pages", "actions"] as const).map((group) => ({
    group,
    entries: filtered.filter((item) => item.group === group),
  }));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex h-10 w-full items-center gap-2 rounded-sm border border-border bg-surface px-3 text-sm text-muted shadow-1 transition-colors hover:border-border-strong hover:text-ink md:w-64"
        aria-label={t("shell.search")}
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden flex-1 truncate text-start md:block">{t("shell.search")}</span>
        <kbd className="nums hidden rounded-sm border border-border bg-sunken px-1.5 py-0.5 text-2xs text-muted md:block">
          ⌘K
        </kbd>
      </button>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="dz-overlay-in fixed inset-0 z-50 bg-overlay" />
          <Dialog.Content
            className="dz-enter fixed inset-x-3 top-[10vh] z-50 mx-auto max-w-lg overflow-hidden rounded-xl border border-border bg-raised shadow-2 focus:outline-none"
            aria-describedby={undefined}
          >
            <Dialog.Title className="sr-only">{t("shell.search")}</Dialog.Title>
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="size-4 text-muted" aria-hidden="true" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder={t("shell.search")}
                aria-label={t("shell.search")}
                aria-controls="dz-command-list"
                aria-activedescendant={
                  filtered[activeIndex] ? `dz-cmd-${filtered[activeIndex].id}` : undefined
                }
                role="combobox"
                aria-expanded="true"
                className="h-12 w-full bg-transparent text-base text-ink placeholder:text-muted/80 focus:outline-none"
              />
              <kbd className="rounded-sm border border-border bg-sunken px-1.5 py-0.5 text-2xs text-muted">
                Esc
              </kbd>
            </div>

            <ul
              id="dz-command-list"
              ref={listRef}
              role="listbox"
              aria-label={t("shell.search")}
              className="max-h-[52vh] overflow-y-auto p-2"
            >
              {filtered.length === 0 ? (
                <li className="px-3 py-8 text-center text-sm text-muted">{t("shell.noResults")}</li>
              ) : (
                grouped.map(({ group, entries }) =>
                  entries.length === 0 ? null : (
                    <li key={group} className="mb-1">
                      <p className="eyebrow px-2 py-1.5">{t(`shell.commandGroups.${group}`)}</p>
                      <ul role="group" aria-label={t(`shell.commandGroups.${group}`)}>
                        {entries.map((item) => {
                          const index = filtered.indexOf(item);
                          const Icon = item.icon;
                          return (
                            <li
                              key={item.id}
                              id={`dz-cmd-${item.id}`}
                              data-index={index}
                              role="option"
                              aria-selected={index === activeIndex}
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => choose(item)}
                              className={cn(
                                "flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm",
                                index === activeIndex
                                  ? "bg-sunken text-ink"
                                  : "text-ink/90 hover:bg-sunken",
                              )}
                            >
                              <Icon className="size-4 text-muted" aria-hidden="true" />
                              <span className="flex-1 truncate">{item.label}</span>
                              {index === activeIndex ? (
                                <CornerDownLeft className="size-3.5 text-muted" aria-hidden="true" />
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ),
                )
              )}
            </ul>

            <div className="border-t border-border px-3 py-2 text-2xs text-muted">
              {t("shell.commandHint")}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
