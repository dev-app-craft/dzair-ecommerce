import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { CSRF_COOKIE, CSRF_HEADER } from "@/lib/csrf";
import { can, type Permission } from "@/server/auth/rbac";
import { getActiveMembership, safeEqual } from "@/server/auth/session";

export const API_VERSION = "v1";

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code, message, ...(details === undefined ? {} : { details }) } },
    { status },
  );
}

export function apiData<T>(data: T, status = 200, headers?: HeadersInit): NextResponse {
  return NextResponse.json({ data }, { status, headers });
}

export function apiList<T>(
  data: T[],
  hasMore: boolean,
  nextCursor: string | null,
): NextResponse {
  return NextResponse.json({ data, page: { hasMore, nextCursor } });
}

export function validationError(error: z.ZodError): NextResponse<ApiErrorBody> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "body";
    if (!fields[key]) fields[key] = issue.message;
  }
  return apiError(422, "VALIDATION_ERROR", "Request validation failed", { fields });
}

export async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return {
      ok: false,
      response: apiError(400, "INVALID_JSON", "Request body must be valid JSON"),
    };
  }
  return { ok: true, value };
}

export type ApiSession = {
  user: { id: string; name: string; email: string; locale: string };
  store: { id: string; slug: string; name: string; currency: string };
  role: "OWNER" | "ADMIN" | "AGENT" | "VIEWER";
};

export async function requireSession(
  permission?: Permission,
): Promise<{ ok: true; session: ApiSession } | { ok: false; response: NextResponse }> {
  const active = await getActiveMembership();
  if (!active) {
    return {
      ok: false,
      response: apiError(401, "UNAUTHORIZED", "A valid session is required"),
    };
  }
  if (permission && !can(active.membership.role, permission)) {
    return {
      ok: false,
      response: apiError(403, "FORBIDDEN", `This role lacks ${permission}`),
    };
  }
  return {
    ok: true,
    session: {
      user: {
        id: active.user.id,
        name: active.user.name,
        email: active.user.email,
        locale: active.user.locale,
      },
      store: {
        id: active.store.id,
        slug: active.store.slug,
        name: active.store.name,
        currency: active.store.currency,
      },
      role: active.membership.role,
    },
  };
}

export async function requireCsrf(request: Request): Promise<NextResponse | null> {
  const store = await cookies();
  const cookieToken = store.get(CSRF_COOKIE)?.value;
  const headerToken = request.headers.get(CSRF_HEADER);
  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    return apiError(403, "CSRF_FAILED", `Send the ${CSRF_HEADER} header matching the ${CSRF_COOKIE} cookie`);
  }
  return null;
}

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export type PageQuery = {
  limit: number;
  cursor: string | null;
};

export function pageQuery(url: URL): PageQuery | NextResponse<ApiErrorBody> {
  const rawLimit = url.searchParams.get("limit");
  if (rawLimit !== null && !/^\d+$/.test(rawLimit)) {
    return apiError(422, "VALIDATION_ERROR", "limit must be a positive integer");
  }
  const limit = rawLimit === null ? DEFAULT_LIMIT : Math.min(Math.max(Number(rawLimit), 1), MAX_LIMIT);
  const cursor = url.searchParams.get("cursor");
  return { limit, cursor: cursor && cursor.length > 0 ? cursor : null };
}

export function isResponse(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}

export function emptyPage<T>(): NextResponse {
  return apiList<T>([], false, null);
}
