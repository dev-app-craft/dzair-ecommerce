import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { CSRF_COOKIE, CSRF_HEADER, CSRF_MAX_AGE } from "@/lib/csrf";
import { SESSION_COOKIE } from "@/lib/session-cookie";

const intlMiddleware = createMiddleware(routing);
const DASHBOARD_PATH = /^\/(ar|fr|en)\/dashboard(?:\/|$)/;

function loginRedirectForDeepLink(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  if (!DASHBOARD_PATH.test(pathname)) return null;
  if (request.cookies.get(SESSION_COOKIE)?.value) return null;

  const url = request.nextUrl.clone();
  const locale = pathname.split("/")[1];
  url.pathname = `/${locale}/login`;
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export default function middleware(request: NextRequest) {
  const deepLinkRedirect = loginRedirectForDeepLink(request);
  if (deepLinkRedirect) return deepLinkRedirect;

  const existing = request.cookies.get(CSRF_COOKIE)?.value;
  if (existing) return intlMiddleware(request);

  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");

  request.cookies.set(CSRF_COOKIE, token);
  request.headers.set(CSRF_HEADER, token);

  const response = intlMiddleware(request);
  response.cookies.set(CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: CSRF_MAX_AGE,
  });
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
