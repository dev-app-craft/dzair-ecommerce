import { deleteProduct, getProduct, updateProduct } from "@/server/api/products";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  return getProduct(id);
}

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  return updateProduct(request, id);
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  return deleteProduct(request, id);
}
