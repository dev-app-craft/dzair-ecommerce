"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { getActiveMembership, verifyCsrf } from "@/server/auth/session";
import { assertSameOrigin } from "@/server/auth/origin";
import { can } from "@/server/auth/rbac";
import { canTransition, ORDER_STATUSES, type OrderStatusValue } from "@/lib/orders";
import { slugify } from "@/lib/slug";

export type OrderState = {
  error?: "generic" | "forbidden" | "notFound" | "invalidTransition";
};

export type SettingsState = {
  success?: boolean;
  error?: "generic" | "forbidden" | "slugTaken";
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

const statusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
});

function readForm(formData: FormData) {
  const entries: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") entries[key] = value;
  }
  return entries;
}

export async function updateOrderStatus(
  orderId: string,
  _prev: OrderState,
  formData: FormData,
): Promise<OrderState> {
  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic" };
  }
  if (!(await verifyCsrf(formData))) return { error: "generic" };

  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "orders:write")) return { error: "forbidden" };

  const parsed = statusSchema.safeParse({
    status: formData.get("status") ?? "",
    note: (formData.get("note") as string | null) ?? undefined,
  });
  if (!parsed.success) return { error: "generic" };

  try {
    await db.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId: active.store.id },
        select: { id: true, status: true },
      });
      if (!order) throw new Error("notFound");
      const from = order.status as OrderStatusValue;
      const to = parsed.data.status;
      if (!canTransition(from, to)) throw new Error("invalidTransition");

      const updated = await tx.order.updateMany({
        where: { id: order.id, storeId: active.store.id, status: from },
        data: {
          status: to,
          ...(to === "CONFIRMED" ? { confirmedAt: new Date() } : {}),
          ...(to === "DELIVERED" ? { deliveredAt: new Date() } : {}),
          ...(to === "CANCELLED" ? { cancelledAt: new Date() } : {}),
        },
      });
      if (updated.count === 0) throw new Error("conflict");
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          from,
          to,
          note: parsed.data.note || null,
          userId: active.user.id,
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "notFound") return { error: "notFound" };
    if (error instanceof Error && error.message === "invalidTransition") {
      return { error: "invalidTransition" };
    }
    if (error instanceof Error && error.message === "conflict") {
      return { error: "invalidTransition" };
    }
    return { error: "generic" };
  }

  revalidatePath(`/dashboard/orders`);
  revalidatePath(`/dashboard/orders/${orderId}`);
  return {};
}

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(60),
  orderPrefix: z.string().trim().min(1).max(8),
  supportPhone: z.union([z.literal(""), z.string().trim().min(6).max(20)]).optional(),
  supportEmail: z
    .union([z.literal(""), z.string().trim().email().max(120)])
    .optional(),
});

export async function saveStoreSettings(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const values = readForm(formData);

  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic", values };
  }
  if (!(await verifyCsrf(formData))) return { error: "generic", values };

  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "settings:write")) return { error: "forbidden" };

  const parsed = settingsSchema.safeParse({
    name: values.name ?? "",
    slug: values.slug ?? "",
    orderPrefix: (values.orderPrefix ?? "").toUpperCase(),
    supportPhone: values.supportPhone ?? "",
    supportEmail: values.supportEmail ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      if (!fieldErrors[field]) fieldErrors[field] = "invalid";
    }
    return { error: "generic", fieldErrors, values };
  }

  const slug = slugify(parsed.data.slug);
  if (slug.length < 2) return { error: "generic", fieldErrors: { slug: "invalid" }, values };

  const clash = await db.store.findFirst({
    where: { slug, NOT: { id: active.store.id } },
    select: { id: true },
  });
  if (clash) return { error: "slugTaken", values };

  try {
    await db.$transaction([
      db.store.update({
        where: { id: active.store.id },
        data: { name: parsed.data.name, slug },
      }),
      db.storeSettings.upsert({
        where: { storeId: active.store.id },
        create: {
          storeId: active.store.id,
          orderPrefix: parsed.data.orderPrefix,
          supportPhone: parsed.data.supportPhone || null,
          supportEmail: parsed.data.supportEmail || null,
        },
        update: {
          orderPrefix: parsed.data.orderPrefix,
          supportPhone: parsed.data.supportPhone || null,
          supportEmail: parsed.data.supportEmail || null,
        },
      }),
    ]);
  } catch {
    return { error: "generic", values };
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  return { success: true };
}
