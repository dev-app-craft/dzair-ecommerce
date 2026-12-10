import { shippingLabel } from "@/server/api/shipping";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ tracking: string }> };

export async function GET(request: Request, context: Context) {
  const { tracking } = await context.params;
  return shippingLabel(request, decodeURIComponent(tracking));
}
