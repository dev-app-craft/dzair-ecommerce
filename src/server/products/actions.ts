"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { getActiveMembership, verifyCsrf } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { assertSameOrigin } from "@/server/auth/origin";
import { slugify, withSuffix } from "@/lib/slug";

export type ProductState = {
  error?: "generic" | "forbidden" | "notFound";
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000).default(""),
  price: z.coerce.number().int().min(1).max(100_000_000),
  compareAtPrice: z.union([z.literal(""), z.coerce.number().int().min(0).max(100_000_000)]).optional(),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  lowStockThreshold: z.coerce.number().int().min(0).max(10_000).default(5),
  status: z.enum(["DRAFT", "ACTIVE"]),
});

async function uniqueSlug(storeId: string, name: string, ignoreId?: string): Promise<string> {
  const base = slugify(name) || `p-${Date.now().toString(36)}`;
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = withSuffix(base, attempt);
    const clash = await db.product.findFirst({
      where: { storeId, slug: candidate, NOT: ignoreId ? { id: ignoreId } : undefined },
      select: { id: true },
    });
    if (!clash) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function readForm(formData: FormData) {
  const entries: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") entries[key] = value;
  }
  return entries;
}

export async function saveProduct(
  productId: string | null,
  _prev: ProductState,
  formData: FormData,
): Promise<ProductState> {
  const values = readForm(formData);

  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic", values };
  }
  if (!(await verifyCsrf(formData))) return { error: "generic", values };

  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "products:write")) return { error: "forbidden" };
  const storeId = active.store.id;

  const parsed = schema.safeParse({
    name: values.name ?? "",
    description: values.description ?? "",
    price: values.price,
    compareAtPrice: values.compareAtPrice ?? "",
    stock: values.stock,
    lowStockThreshold: values.lowStockThreshold || "5",
    status: values.status ?? "DRAFT",
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      if (!fieldErrors[field]) {
        fieldErrors[field] =
          field === "name" ? "nameLength" : field === "price" ? "invalidPrice" : "invalidNumber";
      }
    }
    return { error: "generic", fieldErrors, values };
  }

  const data = parsed.data;
  const compareAt = data.compareAtPrice === "" ? null : data.compareAtPrice ?? null;

  if (productId) {
    const existing = await db.product.findFirst({
      where: { id: productId, storeId, deletedAt: null },
      include: { variants: { orderBy: { position: "asc" }, take: 1 } },
    });
    if (!existing) return { error: "notFound" };

    await db.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          description: data.description,
          basePrice: data.price,
          compareAtPrice: compareAt,
          status: data.status,
        },
      });

      const variant = existing.variants[0];
      if (variant) {
        await tx.variant.update({ where: { id: variant.id }, data: { price: data.price } });
        const inventory = await tx.inventory.findUnique({ where: { variantId: variant.id } });
        const before = inventory?.quantity ?? 0;
        await tx.inventory.upsert({
          where: { variantId: variant.id },
          create: {
            storeId,
            variantId: variant.id,
            quantity: data.stock,
            lowStockThreshold: data.lowStockThreshold,
          },
          update: { quantity: data.stock, lowStockThreshold: data.lowStockThreshold },
        });
        if (before !== data.stock) {
          await tx.stockMovement.create({
            data: {
              storeId,
              variantId: variant.id,
              type: "ADJUSTMENT",
              quantity: data.stock - before,
              reason: "product-form",
              userId: active.user.id,
            },
          });
        }
      } else {
        const created = await tx.variant.create({
          data: { productId: existing.id, name: "افتراضي", price: data.price },
        });
        await tx.inventory.create({
          data: {
            storeId,
            variantId: created.id,
            quantity: data.stock,
            lowStockThreshold: data.lowStockThreshold,
          },
        });
      }
    });
  } else {
    const slug = await uniqueSlug(storeId, data.name);
    await db.product.create({
      data: {
        storeId,
        slug,
        name: data.name,
        description: data.description,
        basePrice: data.price,
        compareAtPrice: compareAt,
        status: data.status,
        variants: {
          create: {
            name: "افتراضي",
            price: data.price,
            inventory: {
              create: {
                storeId,
                quantity: data.stock,
                lowStockThreshold: data.lowStockThreshold,
              },
            },
          },
        },
      },
    });
  }

  revalidatePath("/dashboard/products");
  redirect(`/${active.user.locale}/dashboard/products`);
}

export async function setProductStatus(
  productId: string,
  status: "DRAFT" | "ACTIVE" | "ARCHIVED",
): Promise<void> {
  const active = await getActiveMembership();
  if (!active || !can(active.membership.role, "products:write")) return;

  const product = await db.product.findFirst({
    where: { id: productId, storeId: active.store.id, deletedAt: null },
    select: { id: true },
  });
  if (!product) return;

  await db.product.update({ where: { id: product.id }, data: { status } });
  revalidatePath("/dashboard/products");
}

export async function toggleProductStatus(formData: FormData): Promise<void> {
  try {
    await assertSameOrigin();
  } catch {
    return;
  }
  if (!(await verifyCsrf(formData))) return;

  const productId = String(formData.get("productId") ?? "");
  const next = formData.get("next") === "ACTIVE" ? "ACTIVE" : "DRAFT";
  if (!productId) return;
  await setProductStatus(productId, next);
}
