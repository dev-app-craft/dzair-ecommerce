import { db } from "@/server/db";

export type ProductRow = {
  id: string;
  name: string;
  slug: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  basePrice: string;
  compareAtPrice: string | null;
  variantId: string | null;
  stock: number;
  lowStockThreshold: number;
  updatedAt: Date;
};

export async function listProducts(storeId: string, take = 100): Promise<ProductRow[]> {
  const products = await db.product.findMany({
    where: { storeId, deletedAt: null },
    orderBy: [{ createdAt: "desc" }],
    take,
    include: {
      variants: {
        orderBy: { position: "asc" },
        take: 1,
        include: { inventory: true },
      },
    },
  });

  return products.map((product) => {
    const variant = product.variants[0] ?? null;
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      status: product.status,
      basePrice: product.basePrice.toString(),
      compareAtPrice: product.compareAtPrice?.toString() ?? null,
      variantId: variant?.id ?? null,
      stock: variant?.inventory?.quantity ?? 0,
      lowStockThreshold: variant?.inventory?.lowStockThreshold ?? 5,
      updatedAt: product.updatedAt,
    };
  });
}

export type ProductDetail = ProductRow & { description: string; sku: string | null };

export async function getProduct(storeId: string, id: string): Promise<ProductDetail | null> {
  const product = await db.product.findFirst({
    where: { id, storeId, deletedAt: null },
    include: {
      variants: { orderBy: { position: "asc" }, take: 1, include: { inventory: true } },
    },
  });
  if (!product) return null;
  const variant = product.variants[0] ?? null;
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    sku: product.sku,
    status: product.status,
    basePrice: product.basePrice.toString(),
    compareAtPrice: product.compareAtPrice?.toString() ?? null,
    variantId: variant?.id ?? null,
    stock: variant?.inventory?.quantity ?? 0,
    lowStockThreshold: variant?.inventory?.lowStockThreshold ?? 5,
    updatedAt: product.updatedAt,
  };
}
