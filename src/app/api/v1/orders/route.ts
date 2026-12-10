import { listOrders } from "@/server/api/orders";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return listOrders(request);
}
