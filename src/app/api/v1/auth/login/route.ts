import { login } from "@/server/api/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return login(request);
}
