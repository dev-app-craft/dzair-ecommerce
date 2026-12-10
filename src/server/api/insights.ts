import { NextResponse } from "next/server";
import { getOverview } from "@/server/dashboard/queries";
import { listCustomers } from "@/server/customers/queries";
import { getShippingSummary } from "@/server/shipping/queries";
import { getMarketingSummary } from "@/server/marketing/queries";
import { getReportsSummary } from "@/server/reports/queries";
import { apiData, apiList, isResponse, pageQuery, requireSession } from "@/server/api/http";

export async function dashboardOverview(): Promise<NextResponse> {
  const auth = await requireSession("reports:read");
  if (!auth.ok) return auth.response;
  return apiData(await getOverview(auth.session.store.id));
}

export async function customers(request: Request): Promise<NextResponse> {
  const auth = await requireSession("customers:read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = pageQuery(url);
  if (isResponse(page)) return page;

  const all = await listCustomers(auth.session.store.id);
  const start = page.cursor ? Math.max(all.findIndex((row) => row.id === page.cursor) + 1, 0) : 0;
  const visible = all.slice(start, start + page.limit);
  const hasMore = start + visible.length < all.length;
  return apiList(visible, hasMore, hasMore ? visible[visible.length - 1]?.id ?? null : null);
}

export async function shipping(): Promise<NextResponse> {
  const auth = await requireSession("shipping:read");
  if (!auth.ok) return auth.response;
  return apiData(await getShippingSummary(auth.session.store.id));
}

export async function marketing(): Promise<NextResponse> {
  const auth = await requireSession("marketing:read");
  if (!auth.ok) return auth.response;
  return apiData(await getMarketingSummary(auth.session.store.id));
}

export async function reports(): Promise<NextResponse> {
  const auth = await requireSession("reports:read");
  if (!auth.ok) return auth.response;
  return apiData(await getReportsSummary(auth.session.store.id));
}
