import type { NextRequest } from "next/server";
import { localeRedirect } from "@/server/locale-redirect";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return localeRedirect(request, "/dashboard/products/new");
}
