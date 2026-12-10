import { deleteShipping, patchShipping } from "@/server/api/shipping";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  return patchShipping(request, id);
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  return deleteShipping(request, id);
}
