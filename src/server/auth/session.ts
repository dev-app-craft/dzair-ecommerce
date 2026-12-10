import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "@/server/db";
import { CSRF_COOKIE, CSRF_HEADER } from "@/lib/csrf";
import { SESSION_COOKIE } from "@/lib/session-cookie";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isProd(): boolean {
  return process.env.NODE_ENV === "production";
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const headerList = await headers();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt,
      ip: clientIpFrom(headerList),
      userAgent: headerList.get("user-agent")?.slice(0, 255) ?? null,
    },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd(),
    expires: expiresAt,
  });
  store.set(CSRF_COOKIE, randomBytes(24).toString("base64url"), {
    httpOnly: false,
    sameSite: "lax",
    secure: isProd(),
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(SESSION_COOKIE);
  store.delete(CSRF_COOKIE);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  locale: string;
  sessionId: string;
};

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  if (session.expiresAt.getTime() - Date.now() < REFRESH_THRESHOLD_MS) {
    await db.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);
  }

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    locale: session.user.locale,
    sessionId: session.id,
  };
});

export async function getActiveMembership() {
  const user = await getSessionUser();
  if (!user) return null;

  const membership = await db.membership.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    include: { store: { include: { settings: true, subscription: { include: { plan: true } } } } },
  });
  if (!membership) return null;

  return { user, membership, store: membership.store };
}

export async function requireMembership() {
  const active = await getActiveMembership();
  return active;
}

export function clientIpFrom(headerList: Headers): string {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "local";
  return headerList.get("x-real-ip")?.trim() ?? "local";
}

export async function clientIp(): Promise<string> {
  return clientIpFrom(await headers());
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function verifyCsrf(formData: FormData): Promise<boolean> {
  const store = await cookies();
  const cookieToken = store.get(CSRF_COOKIE)?.value;
  const formToken = formData.get("csrf");
  if (typeof formToken !== "string" || !cookieToken) return false;
  return safeEqual(cookieToken, formToken);
}

export function csrfCookieName(): string {
  return CSRF_COOKIE;
}

export async function readCsrfToken(): Promise<string> {
  const headerToken = (await headers()).get(CSRF_HEADER);
  if (headerToken) return headerToken;
  const store = await cookies();
  return store.get(CSRF_COOKIE)?.value ?? "";
}
