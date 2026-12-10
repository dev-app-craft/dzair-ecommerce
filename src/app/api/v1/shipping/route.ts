import { connectShipping, listShipping } from "@/server/api/shipping";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return listShipping(request);
}

export async function POST(request: Request) {
  return connectShipping(request);
}
