import { dashboardOverview } from "@/server/api/insights";

export const dynamic = "force-dynamic";

export async function GET() {
  return dashboardOverview();
}
