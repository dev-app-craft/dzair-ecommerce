import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import {
  apiData,
  apiError,
  readJson,
  requireCsrf,
  requireSession,
  validationError,
} from "@/server/api/http";
import { shipping } from "@/server/api/insights";
import { createShipmentForOrder, toShipmentView } from "@/server/shipping/ship";
import {
  connectCarrierAccount,
  disconnectCarrierAccount,
  listIntegrations,
  testAccountConnection,
  updateCarrierAccount,
} from "@/server/shipping/accounts";
import { carrierBySlug, isSandboxCredentials, openCredentials } from "@/lib/shipping";
import { formatMoney, formatDate } from "@/lib/format";

const connectSchema = z.object({
  carrier: z.string().trim().min(2).max(40),
  credentials: z.record(z.string(), z.string().max(500)).default({}),
  isDefault: z.boolean().optional(),
});

const updateSchema = z.object({
  credentials: z.record(z.string(), z.string().max(500)).optional(),
  active: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

const shipSchema = z.object({
  accountId: z.string().trim().min(1).max(60).optional(),
  deliveryType: z.enum(["home", "desk"]).optional(),
  note: z.string().trim().max(500).optional(),
});

export async function listShipping(request: Request): Promise<NextResponse> {
  const auth = await requireSession("shipping:read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  if (url.searchParams.get("view") === "accounts") {
    return apiData(await listIntegrations(auth.session.store.id));
  }

  const summary = await shipping();
  const body = (await summary.json()) as { data?: Record<string, unknown> };
  const integrations = await listIntegrations(auth.session.store.id);
  return NextResponse.json({ data: { ...(body.data ?? {}), ...integrations } });
}

export async function connectShipping(request: Request): Promise<NextResponse> {
  const auth = await requireSession("shipping:write");
  if (!auth.ok) return auth.response;
  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = connectSchema.safeParse(body.value);
  if (!parsed.success) return validationError(parsed.error);

  const result = await connectCarrierAccount({
    storeId: auth.session.store.id,
    slug: parsed.data.carrier,
    credentials: parsed.data.credentials,
    isDefault: parsed.data.isDefault ?? false,
  });

  if (!result.ok) {
    const status = result.code === "UNKNOWN_CARRIER" ? 404 : result.code === "CONNECTION_FAILED" ? 422 : 422;
    return apiError(status, result.code, result.message, result.fields ? { fields: result.fields } : undefined);
  }

  return apiData({ account: result.account, webhookSecret: result.webhookSecret }, 201);
}

export async function patchShipping(request: Request, id: string): Promise<NextResponse> {
  const auth = await requireSession("shipping:write");
  if (!auth.ok) return auth.response;
  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = updateSchema.safeParse(body.value);
  if (!parsed.success) return validationError(parsed.error);

  const result = await updateCarrierAccount({
    storeId: auth.session.store.id,
    id,
    credentials: parsed.data.credentials,
    active: parsed.data.active,
    isDefault: parsed.data.isDefault,
  });
  if (result === null) return apiError(404, "ACCOUNT_NOT_FOUND", "Carrier account not found");
  if (!result.ok) {
    return apiError(422, result.code, result.message, result.fields ? { fields: result.fields } : undefined);
  }
  return apiData({ account: result.account });
}

export async function deleteShipping(request: Request, id: string): Promise<NextResponse> {
  const auth = await requireSession("shipping:write");
  if (!auth.ok) return auth.response;
  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const result = await disconnectCarrierAccount(auth.session.store.id, id);
  if (!result) return apiError(404, "ACCOUNT_NOT_FOUND", "Carrier account not found");
  return new NextResponse(null, { status: 204 });
}

export async function testShipping(request: Request, id: string): Promise<NextResponse> {
  const auth = await requireSession("shipping:write");
  if (!auth.ok) return auth.response;
  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const result = await testAccountConnection(auth.session.store.id, id);
  if (!result) return apiError(404, "ACCOUNT_NOT_FOUND", "Carrier account not found");
  if (!result.ok) {
    return apiError(422, "CONNECTION_FAILED", result.message, { sandbox: result.sandbox });
  }
  return apiData({ ok: true, message: result.message, sandbox: result.sandbox });
}

export async function shipOrder(request: Request, orderId: string): Promise<NextResponse> {
  const auth = await requireSession("orders:write");
  if (!auth.ok) return auth.response;
  const csrf = await requireCsrf(request);
  if (csrf) return csrf;

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = shipSchema.safeParse(body.value ?? {});
  if (!parsed.success) return validationError(parsed.error);

  const result = await createShipmentForOrder({
    storeId: auth.session.store.id,
    userId: auth.session.user.id,
    orderId,
    accountId: parsed.data.accountId,
    deliveryType: parsed.data.deliveryType,
    note: parsed.data.note,
  });

  if (!result.ok) return apiError(result.status, result.code, result.message);
  return apiData({ shipment: result.shipment, orderStatus: result.orderStatus }, 201);
}

const esc = (value: string): string =>
  value.replace(/[&<>"']/g, (char) =>
    char === "&" ? "&amp;" : char === "<" ? "&lt;" : char === ">" ? "&gt;" : char === '"' ? "&quot;" : "&#39;",
  );

/** Printable label, served as HTML so any phone browser can print or save as PDF. */
export async function shippingLabel(request: Request, tracking: string): Promise<NextResponse> {
  const auth = await requireSession("shipping:read");
  if (!auth.ok) return auth.response;

  const shipment = await db.shipment.findFirst({
    where: { trackingNumber: tracking, order: { storeId: auth.session.store.id } },
    include: { order: true, account: { include: { company: true } } },
  });
  if (!shipment) return apiError(404, "SHIPMENT_NOT_FOUND", "No shipment with that tracking number");

  const order = shipment.order;
  const locale = (new URL(request.url).searchParams.get("locale") ?? "ar") as "ar" | "fr" | "en";
  const rows: [string, string][] = [
    ["Tracking", tracking],
    ["Order", `${order.number}`],
    ["Customer", order.customerName],
    ["Phone", order.customerPhone],
    ["Wilaya", order.wilayaCode],
    ["Commune", order.commune],
    ["Address", order.addressLine],
    ["COD", formatMoney(Number(order.total), locale, auth.session.store.currency)],
    ["Carrier", shipment.account?.company.name ?? "—"],
    ["Created", formatDate(order.createdAt, locale)],
  ];

  const html = `<!doctype html>
<html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}">
<head><meta charset="utf-8"><title>${esc(tracking)}</title>
<style>
 body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;padding:24px;color:#111}
 .label{max-width:420px;border:2px solid #111;border-radius:12px;padding:20px}
 h1{font-size:18px;margin:0 0 4px}
 .tracking{font-family:ui-monospace,monospace;font-size:22px;font-weight:700;letter-spacing:.04em;margin:8px 0 16px}
 table{width:100%;border-collapse:collapse;font-size:14px}
 td{padding:6px 0;border-bottom:1px solid #e5e5e5;vertical-align:top}
 td:first-child{color:#555;width:38%}
 .barcode{display:flex;gap:2px;height:48px;margin-top:16px;align-items:flex-end}
 .barcode span{display:block;width:3px;background:#111}
 @media print{body{padding:0}.label{border-width:1px}}
</style></head>
<body><div class="label">
<h1>Dzair Ecommerce</h1>
<div class="tracking">${esc(tracking)}</div>
<table>${rows.map(([label, value]) => `<tr><td>${esc(label)}</td><td>${esc(value)}</td></tr>`).join("")}</table>
<div class="barcode" aria-hidden="true">${Array.from(tracking)
    .flatMap((char) => {
      const width = (char.charCodeAt(0) % 3) + 2;
      return Array.from({ length: width }, () => "<span></span>").join("");
    })}</div>
</div></body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function getOrderShipment(storeId: string, orderId: string) {
  const shipment = await db.shipment.findFirst({
    where: { orderId, order: { storeId } },
    include: { account: { include: { company: true } } },
  });
  if (!shipment) return null;
  const carrier = shipment.account ? carrierBySlug(shipment.account.company.slug) : undefined;
  const sandbox = shipment.account ? isSandboxCredentials(openCredentials(shipment.account.credentials)) : false;
  return toShipmentView(shipment, carrier?.code ?? null, sandbox);
}
