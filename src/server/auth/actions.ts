"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { hashPassword, passwordProblems, verifyPassword } from "@/server/auth/password";
import {
  LOGIN_LIMIT,
  REGISTER_LIMIT,
  clearRateLimit,
  rateLimit,
} from "@/server/auth/rate-limit";
import {
  clientIp,
  createSession,
  destroySession,
  getSessionUser,
  verifyCsrf,
} from "@/server/auth/session";
import { assertSameOrigin } from "@/server/auth/origin";
import { safeNextPath } from "@/lib/redirect";

export type AuthActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: { email?: string; name?: string; storeName?: string };
  retryAfter?: number;
};

const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(1);

const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  password: z.string().min(8).max(200),
  storeName: z.string().trim().min(2).max(80),
});

function localeFrom(formData: FormData): string {
  const locale = formData.get("locale");
  return locale === "fr" || locale === "en" ? locale : "ar";
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 8);
  return base ? `${base}-${suffix}` : `store-${suffix}`;
}

export async function loginAction(
  _previous: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const locale = localeFrom(formData);

  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic" };
  }

  if (!(await verifyCsrf(formData))) {
    return { error: "generic" };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error: "invalidInput",
      fieldErrors: { email: "invalidEmail" },
      values: { email: String(formData.get("email") ?? "") },
    };
  }

  const ip = await clientIp();
  const limitKey = `login:${ip}:${parsed.data.email}`;
  const limit = rateLimit(limitKey, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs);
  if (!limit.ok) {
    return { error: "rateLimited", retryAfter: limit.retryAfterSeconds };
  }

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  const valid = user
    ? await verifyPassword(user.passwordHash, parsed.data.password)
    : false;

  if (!user || !valid) {
    return {
      error: "invalidCredentials",
      values: { email: parsed.data.email },
    };
  }

  if (user.locale !== locale) {
    await db.user.update({ where: { id: user.id }, data: { locale } });
  }

  await createSession(user.id);
  clearRateLimit(limitKey);
  redirect(safeNextPath(formData.get("next")) ?? `/${locale}/dashboard`);
}

export async function registerAction(
  _previous: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const locale = localeFrom(formData);

  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic" };
  }

  if (!(await verifyCsrf(formData))) {
    return { error: "generic" };
  }

  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    storeName: String(formData.get("storeName") ?? ""),
  };

  const values = { email: raw.email, name: raw.name, storeName: raw.storeName };
  const parsed = registerSchema.safeParse(raw);

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      if (field === "email") fieldErrors.email = "invalidEmail";
      else if (field === "password") fieldErrors.password = "tooShort";
      else if (field === "name") fieldErrors.name = "required";
      else if (field === "storeName") fieldErrors.storeName = "required";
    }
    return { error: "invalidInput", fieldErrors, values };
  }

  const weak = passwordProblems(parsed.data.password);
  if (weak) {
    return {
      error: "invalidInput",
      fieldErrors: { password: weak },
      values,
    };
  }

  const ip = await clientIp();
  const limit = rateLimit(
    `register:${ip}:${parsed.data.email}`,
    REGISTER_LIMIT.limit,
    REGISTER_LIMIT.windowMs,
  );
  if (!limit.ok) {
    return { error: "rateLimited", retryAfter: limit.retryAfterSeconds };
  }

  const existing = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    return { error: "invalidInput", fieldErrors: { email: "emailTaken" }, values };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const plan = await db.plan.findUnique({ where: { code: "basic" } });

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        locale,
      },
    });

    const store = await tx.store.create({
      data: {
        slug: slugify(parsed.data.storeName),
        name: parsed.data.storeName,
        settings: { create: {} },
        theme: { create: {} },
      },
    });

    await tx.membership.create({
      data: { userId: user.id, storeId: store.id, role: "OWNER" },
    });

    if (plan) {
      const periodEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      await tx.subscription.create({
        data: {
          storeId: store.id,
          planId: plan.id,
          status: "TRIALING",
          currentPeriodEnd: periodEnd,
          trialEndsAt: periodEnd,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        storeId: store.id,
        userId: user.id,
        action: "auth.register",
        entity: "Store",
        entityId: store.id,
      },
    });

    return { user, store };
  });

  await createSession(created.user.id);
  redirect(`/${locale}/dashboard`);
}

export async function logoutAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  const user = await getSessionUser();
  await destroySession();
  redirect(user ? `/${locale}/login` : `/${locale}/login`);
}
