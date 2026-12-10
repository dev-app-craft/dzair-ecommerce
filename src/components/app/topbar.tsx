"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTranslations } from "next-intl";
import { ChevronDown, LogOut, Menu, Palette } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { logoutAction } from "@/server/auth/actions";
import { Sheet } from "@/components/ui/sheet";
import { SidebarNav } from "./sidebar-nav";
import { CommandPalette } from "./command-palette";
import { ThemeToggle } from "./theme-toggle";
import { LocaleSwitcher } from "./locale-switcher";
import { initials } from "@/lib/format";

export function Topbar({
  locale,
  userName,
  userEmail,
  storeName,
  planName,
}: {
  locale: string;
  userName: string;
  userEmail: string;
  storeName: string;
  planName?: string;
}) {
  const t = useTranslations("shell");
  const tNav = useTranslations("nav");
  const [menuOpen, setMenuOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="flex size-11 items-center justify-center rounded-sm text-ink transition-colors hover:bg-sunken lg:hidden"
          aria-label={t("menu")}
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1 md:flex md:items-center md:gap-3">
          <CommandPalette />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <LocaleSwitcher />

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="flex h-11 items-center gap-2 rounded-sm px-1.5 transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                aria-label={t("account")}
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-accent-weak text-xs font-semibold text-accent-text">
                  {initials(userName)}
                </span>
                <span className="hidden max-w-28 truncate text-sm font-medium text-ink sm:block">
                  {userName}
                </span>
                <ChevronDown className="hidden size-3.5 text-muted sm:block" aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="z-50 min-w-56 rounded-lg border border-border bg-raised p-1 shadow-2"
              >
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-medium text-ink">{userName}</p>
                  <p className="truncate text-xs text-muted" dir="ltr">
                    {userEmail}
                  </p>
                </div>
                <DropdownMenu.Separator className="my-1 h-px bg-border" />
                <DropdownMenu.Item asChild>
                  <Link
                    href="/design"
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-sm text-ink outline-none data-[highlighted]:bg-sunken"
                  >
                    <Palette className="size-4 text-muted" aria-hidden="true" />
                    {tNav("design")}
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild>
                  <button
                    type="submit"
                    form="dz-logout-form"
                    className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-start text-sm text-danger-text outline-none data-[highlighted]:bg-sunken"
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    {t("logout")}
                  </button>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      <form id="dz-logout-form" action={logoutAction} className="hidden">
        <input type="hidden" name="locale" value={locale} />
      </form>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen} title={t("menu")}>
        <SidebarNav
          storeName={storeName}
          planName={planName}
          onNavigate={() => setMenuOpen(false)}
        />
      </Sheet>
    </header>
  );
}
