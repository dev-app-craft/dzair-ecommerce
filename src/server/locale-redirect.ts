import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";

type Locale = (typeof routing.locales)[number];

export function localeRedirect(request: NextRequest, pathname: string) {
  const cookieLocale = request.cookies.get("NEXT_LOCALE")?.value;
  const locale: Locale =
    cookieLocale && routing.locales.includes(cookieLocale as Locale)
      ? (cookieLocale as Locale)
      : routing.defaultLocale;

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname}`;
  return NextResponse.redirect(url, 307);
}
