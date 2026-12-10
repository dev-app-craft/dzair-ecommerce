import { getOrder, updateOrderStatus } from "@/server/api/orders";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  return getOrder(id);
}

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  return updateOrderStatus(request, id);
}
