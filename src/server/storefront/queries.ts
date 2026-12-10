import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";

type ProductWithCardRelations = Prisma.ProductGetPayload<{
  include: { media: true; variants: { include: { inventory: true } } };
}>;

export type StorefrontStore = {
  id: string;
  slug: string;
  name: string;
  currency: string;
  settings: {
    supportPhone: string | null;
    codFee: string;
    freeShippingThreshold: string | null;
    minOrderTotal: string | null;
    orderPrefix: string;
  } | null;
};

export async function getStoreBySlug(slug: string): Promise<StorefrontStore | null> {
  const store = await db.store.findUnique({
    where: { slug },
    include: { settings: true },
  });
  if (!store) return null;
  return {
    id: store.id,
    slug: store.slug,
    name: store.name,
    currency: store.currency,
    settings: store.settings
      ? {
          supportPhone: store.settings.supportPhone,
          codFee: store.settings.codFee.toString(),
          freeShippingThreshold: store.settings.freeShippingThreshold?.toString() ?? null,
          minOrderTotal: store.settings.minOrderTotal?.toString() ?? null,
          orderPrefix: store.settings.orderPrefix,
        }
      : null,
  };
}

export type StorefrontProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: string;
  compareAtPrice: string | null;
  imageUrl: string | null;
  variantId: string | null;
  stock: number;
};

function toCard(product: ProductWithCardRelations): StorefrontProduct {
  const variant = product.variants[0] ?? null;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    price: product.basePrice.toString(),
    compareAtPrice: product.compareAtPrice?.toString() ?? null,
    imageUrl: product.media[0]?.url ?? null,
    variantId: variant?.id ?? null,
    stock: variant?.inventory?.quantity ?? 0,
  };
}

export async function listStorefrontProducts(storeId: string): Promise<StorefrontProduct[]> {
  const products = await db.product.findMany({
    where: { storeId, status: "ACTIVE", deletedAt: null },
    orderBy: [{ createdAt: "desc" }],
    take: 60,
    include: {
      media: { orderBy: { position: "asc" }, take: 1 },
      variants: {
        orderBy: { position: "asc" },
        take: 1,
        include: { inventory: true },
      },
    },
  });
  return products.map(toCard);
}

export async function getStorefrontProduct(
  storeId: string,
  slug: string,
): Promise<StorefrontProduct | null> {
  const product = await db.product.findFirst({
    where: { storeId, slug, status: "ACTIVE", deletedAt: null },
    include: {
      media: { orderBy: { position: "asc" }, take: 4 },
      variants: {
        orderBy: { position: "asc" },
        take: 1,
        include: { inventory: true },
      },
    },
  });
  return product ? toCard(product) : null;
}
