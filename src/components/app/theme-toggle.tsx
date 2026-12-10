"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";

type Theme = "light" | "dark" | "system";
const COOKIE = "dz_theme";

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  if (theme === "system") {
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    return;
  }
  document.documentElement.dataset.theme = theme;
}

function persistTheme(theme: Theme) {
  document.cookie = `${COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export function setThemePreference(theme: Theme) {
  persistTheme(theme);
  applyTheme(theme);
}

export function ThemeToggle() {
  const t = useTranslations("shell");
  const [mounted, setMounted] = React.useState(false);
  const [theme, setTheme] = React.useState<Theme>("light");

  React.useEffect(() => {
    setMounted(true);
    const stored = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${COOKIE}=`))
      ?.split("=")[1];
    const current = (stored as Theme | undefined) ?? "light";
    setTheme(current === "dark" || current === "system" ? current : "light");

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      if (theme === "system") applyTheme("system");
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  function choose(next: Theme) {
    setTheme(next);
    persistTheme(next);
    applyTheme(next);
  }

  const Icon = theme === "dark" ? Moon : theme === "system" ? Monitor : Sun;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-sm text-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          aria-label={t("theme")}
        >
          <Icon className="size-[18px]" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-44 rounded-lg border border-border bg-raised p-1 shadow-2"
        >
          {(
            [
              ["light", t("themeLight"), Sun],
              ["dark", t("themeDark"), Moon],
              ["system", t("themeSystem"), Monitor],
            ] as const
          ).map(([value, label, OptionIcon]) => (
            <DropdownMenu.Item
              key={value}
              onSelect={() => choose(value)}
              className="flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-sm text-ink outline-none data-[highlighted]:bg-sunken"
            >
              <OptionIcon className="size-4 text-muted" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {mounted && theme === value ? (
                <Check className="size-4 text-accent-text" aria-hidden="true" />
              ) : null}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
