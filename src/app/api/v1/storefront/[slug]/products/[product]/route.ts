import { product } from "@/server/api/storefront";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string; product: string }> };

export async function GET(_request: Request, context: Context) {
  const { slug, product: productSlug } = await context.params;
  return product(slug, productSlug);
}
