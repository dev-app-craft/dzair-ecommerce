import { getOrder } from "@/server/api/storefront";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string; number: string }> };

export async function GET(request: Request, context: Context) {
  const { slug, number } = await context.params;
  return getOrder(slug, number, request);
}
