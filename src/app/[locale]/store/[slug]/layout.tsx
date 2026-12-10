import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getStoreBySlug } from "@/server/storefront/queries";
import { readCart } from "@/server/storefront/cart";
import { cartCount } from "@/lib/cart";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { ShoppingBag } from "lucide-react";

type LayoutProps = {
  children: ReactNode;
  params: Promise<{ locale: string; slug: string }>;
};

export default async function StorefrontLayout({ children, params }: LayoutProps) {
  const { slug } = await params;
  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const t = await getTranslations("storefront.shell");
  const cart = await readCart();
  const count = cartCount(cart);

  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link
            href={`/store/${slug}`}
            className="min-w-0 truncate text-base font-semibold text-ink"
          >
            {store.name}
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <LocaleSwitcher />
            <Link
              href={`/store/${slug}/cart`}
              aria-label={t("cart")}
              className="ms-1 inline-flex h-10 items-center gap-2 rounded-sm bg-accent px-3 text-sm font-medium text-accent-fg hover:bg-accent-hover"
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              <span className="nums">{count}</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted sm:px-6">
          <span>{store.name}</span>
          <span>{t("codNote")}</span>
        </div>
      </footer>
    </div>
  );
}
