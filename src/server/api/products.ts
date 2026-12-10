import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { slugify, withSuffix } from "@/lib/slug";
import {
  apiData,
  apiError,
  apiList,
  isResponse,
  pageQuery,
  readJson,
  requireCsrf,
  requireSession,
} from "@/server/api/http";

const statusValues = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000).default(""),
  price: z.number().int().min(1).max(100_000_000),
  compareAtPrice: z.number().int().min(0).max(100_000_000).nullable().optional(),
  stock: z.number().int().min(0).max(1_000_000).default(0),
  lowStockThreshold: z.number().int().min(0).max(10_000).default(5),
  status: z.enum(["DRAFT", "ACTIVE"]).default("DRAFT"),
});

const patchSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(4000).optional(),
    price: z.number().int().min(1).max(100_000_000).optional(),
    compareAtPrice: z.number().int().min(0).max(100_000_000).nullable().optional(),
    stock: z.number().int().min(0).max(1_000_000).optional(),
    lowStockThreshold: z.number().int().min(0).max(10_000).optional(),
    status: z.enum(statusValues).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Send at least one field",
  });

async function uniqueSlug(storeId: string, name: string): Promise<string> {
  const base = slugify(name) || `p-${Date.now().toString(36)}`;
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = withSuffix(base, attempt);
    const clash = await db.product.findFirst({
      where: { storeId, slug: candidate },
      select: { id: true },
    });
    if (!clash) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function productSelect(storeId: string) {
  return {
    id: true,
    name: true,
    slug: true,
    description: true,
    status: true,
    basePrice: true,
    compareAtPrice: true,
    createdAt: true,
    updatedAt: true,
    variants: {
      orderBy: { position: "asc" as const },
      select: {
        id: true,
        name: true,
        sku: true,
        price: true,
        inventory: {
          select: { quantity: true, lowStockThreshold: true, storeId: true },
        },
      },
    },
  };
}

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: string;
  basePrice: { toString(): string };
  compareAtPrice: { toString(): string } | null;
  createdAt: Date;
  updatedAt: Date;
  variants: {
    id: string;
    name: string;
    sku: string | null;
    price: { toString(): string };
    inventory: { quantity: number; lowStockThreshold: number; storeId: string } | null;
  }[];
};

function serializeProduct(row: ProductRow) {
  const variants = row.variants;
  const stock = variants.reduce((sum, variant) => sum + (variant.inventory?.quantity ?? 0), 0);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status,
    price: row.basePrice.toString(),
    compareAtPrice: row.compareAtPrice?.toString() ?? null,
    stock,
    lowStockThreshold: variants[0]?.inventory?.lowStockThreshold ?? 0,
    defaultVariantId: variants[0]?.id ?? null,
    variants: variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      sku: variant.sku,
      price: variant.price.toString(),
      stock: variant.inventory?.quantity ?? 0,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listProducts(request: Request): Promise<NextResponse> {
  const auth = await requireSession("products:read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = pageQuery(url);
  if (isResponse(page)) return page;

  const status = url.searchParams.get("status");
  if (status && !statusValues.includes(status as (typeof statusValues)[number])) {
    return apiError(422, "VALIDATION_ERROR", "Unknown product status", {
      fields: { status: `one of ${statusValues.join(", ")}` },
    });
  }

  const rows = await db.product.findMany({
    where: {
      storeId: auth.session.store.id,
      deletedAt: null,
      ...(status ? { status: status as (typeof statusValues)[number] } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: page.limit + 1,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    select: productSelect(auth.session.store.id),
  });

  const hasMore = rows.length > page.limit;
  const visible = hasMore ? rows.slice(0, page.limit) : rows;

  return apiList(
    visible.map(serializeProduct),
    hasMore,
    hasMore ? visible[visible.length - 1]?.id ?? null : null,
  );
}

export async function createProduct(request: Request): Promise<NextResponse> {
  const auth = await requireSession("products:write");
  if (!auth.ok) return auth.response;

  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = createSchema.safeParse(body.value);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "body";
      if (!fields[key]) fields[key] = issue.message;
    }
    return apiError(422, "VALIDATION_ERROR", "Request validation failed", { fields });
  }

  const storeId = auth.session.store.id;
  const data = parsed.data;
  const slug = await uniqueSlug(storeId, data.name);

  const product = await db.product.create({
    data: {
      storeId,
      slug,
      name: data.name,
      description: data.description,
      basePrice: data.price,
      compareAtPrice: data.compareAtPrice ?? null,
      status: data.status,
      variants: {
        create: {
          name: "Default",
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
    select: productSelect(storeId),
  });

  return apiData(serializeProduct(product), 201, {
    Location: `/api/v1/products/${product.id}`,
  });
}

export async function getProduct(productId: string): Promise<NextResponse> {
  const auth = await requireSession("products:read");
  if (!auth.ok) return auth.response;

  const product = await db.product.findFirst({
    where: { id: productId, storeId: auth.session.store.id, deletedAt: null },
    select: productSelect(auth.session.store.id),
  });
  if (!product) return apiError(404, "NOT_FOUND", "Product not found");
  return apiData(serializeProduct(product));
}

export async function updateProduct(
  request: Request,
  productId: string,
): Promise<NextResponse> {
  const auth = await requireSession("products:write");
  if (!auth.ok) return auth.response;

  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = patchSchema.safeParse(body.value);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "body";
      if (!fields[key]) fields[key] = issue.message;
    }
    return apiError(422, "VALIDATION_ERROR", "Request validation failed", { fields });
  }

  const storeId = auth.session.store.id;
  const existing = await db.product.findFirst({
    where: { id: productId, storeId, deletedAt: null },
    select: { id: true, variants: { orderBy: { position: "asc" }, take: 1, select: { id: true } } },
  });
  if (!existing) return apiError(404, "NOT_FOUND", "Product not found");

  const data = parsed.data;
  const variant = existing.variants[0];

  try {
    await db.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.price !== undefined ? { basePrice: data.price } : {}),
          ...(data.compareAtPrice !== undefined ? { compareAtPrice: data.compareAtPrice } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
        },
      });

      if (data.price !== undefined || data.stock !== undefined || data.lowStockThreshold !== undefined) {
        const target =
          variant ??
          (await tx.variant.create({
            data: { productId: existing.id, name: "Default", price: data.price ?? 0 },
            select: { id: true },
          }));

        if (data.price !== undefined) {
          await tx.variant.update({ where: { id: target.id }, data: { price: data.price } });
        }

        const inventory = await tx.inventory.findUnique({ where: { variantId: target.id } });
        const before = inventory?.quantity ?? 0;
        const nextQuantity = data.stock ?? before;
        await tx.inventory.upsert({
          where: { variantId: target.id },
          create: {
            storeId,
            variantId: target.id,
            quantity: nextQuantity,
            lowStockThreshold: data.lowStockThreshold ?? 5,
          },
          update: {
            ...(data.stock !== undefined ? { quantity: data.stock } : {}),
            ...(data.lowStockThreshold !== undefined
              ? { lowStockThreshold: data.lowStockThreshold }
              : {}),
          },
        });
        if (data.stock !== undefined && before !== data.stock) {
          await tx.stockMovement.create({
            data: {
              storeId,
              variantId: target.id,
              type: "ADJUSTMENT",
              quantity: data.stock - before,
              reason: "api-patch",
              userId: auth.session.user.id,
            },
          });
        }
      }
    });
  } catch {
    return apiError(500, "INTERNAL_ERROR", "Could not update the product");
  }

  const updated = await db.product.findFirst({
    where: { id: existing.id, storeId },
    select: productSelect(storeId),
  });
  if (!updated) return apiError(404, "NOT_FOUND", "Product not found");
  return apiData(serializeProduct(updated));
}

export async function deleteProduct(
  request: Request,
  productId: string,
): Promise<NextResponse> {
  const auth = await requireSession("products:write");
  if (!auth.ok) return auth.response;

  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const existing = await db.product.findFirst({
    where: { id: productId, storeId: auth.session.store.id, deletedAt: null },
    select: { id: true },
  });
  if (!existing) return apiError(404, "NOT_FOUND", "Product not found");

  await db.product.update({
    where: { id: existing.id },
    data: { status: "ARCHIVED", deletedAt: new Date() },
  });
  return new NextResponse(null, { status: 204 });
}
