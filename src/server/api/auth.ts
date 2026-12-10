import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { CSRF_COOKIE } from "@/lib/csrf";
import { db } from "@/server/db";
import { verifyPassword } from "@/server/auth/password";
import { LOGIN_LIMIT, clearRateLimit, rateLimit } from "@/server/auth/rate-limit";
import { permissionsFor } from "@/server/auth/rbac";
import { clientIp, createSession, destroySession } from "@/server/auth/session";
import {
  apiData,
  apiError,
  readJson,
  requireCsrf,
  requireSession,
} from "@/server/api/http";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  locale: z.enum(["ar", "fr", "en"]).optional(),
});

export async function login(request: Request): Promise<NextResponse> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = loginSchema.safeParse(body.value);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Request validation failed", {
      fields: { email: "invalidEmail" },
    });
  }

  const ip = await clientIp();
  const limitKey = `api-login:${ip}:${parsed.data.email}`;
  const limit = rateLimit(limitKey, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs);
  if (!limit.ok) {
    return apiError(429, "RATE_LIMITED", "Too many sign-in attempts", {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  const valid = user ? await verifyPassword(user.passwordHash, parsed.data.password) : false;
  if (!user || !valid) {
    return apiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }

  if (parsed.data.locale && parsed.data.locale !== user.locale) {
    await db.user.update({ where: { id: user.id }, data: { locale: parsed.data.locale } });
  }

  await createSession(user.id);
  clearRateLimit(limitKey);

  const csrfToken = (await cookies()).get(CSRF_COOKIE)?.value ?? "";
  return apiData({
    user: { id: user.id, name: user.name, email: user.email, locale: parsed.data.locale ?? user.locale },
    csrfToken,
    permissions: permissionsFor("OWNER"),
  });
}

export async function me(): Promise<NextResponse> {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;
  return apiData({
    user: auth.session.user,
    store: auth.session.store,
    role: auth.session.role,
    permissions: permissionsFor(auth.session.role),
  });
}

export async function logout(request: Request): Promise<NextResponse> {
  const csrf = await requireCsrf(request);
  if (csrf) return csrf;
  await destroySession();
  return new NextResponse(null, { status: 204 });
}
