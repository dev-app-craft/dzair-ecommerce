import { createOrder } from "@/server/api/storefront";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, context: Context) {
  const { slug } = await context.params;
  return createOrder(slug, request);
}
