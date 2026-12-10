import { createProduct, listProducts } from "@/server/api/products";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return listProducts(request);
}

export async function POST(request: Request) {
  return createProduct(request);
}
