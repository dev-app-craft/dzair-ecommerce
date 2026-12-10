import { me } from "@/server/api/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  return me();
}
