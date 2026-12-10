import { customers } from "@/server/api/insights";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return customers(request);
}
