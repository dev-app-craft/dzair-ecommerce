import { createHmac, timingSafeEqual } from "node:crypto";
import { carrierBySlug, webhookPath, type CarrierDefinition } from "./carriers";
import { ecotrackAdapter } from "./adapters/ecotrack";
import { yalidineAdapter } from "./adapters/yalidine";
import { zrExpressAdapter } from "./adapters/zr-express";
import { isSandboxCredentials, sandboxAdapter } from "./sandbox";
import type {
  AdapterInput,
  CarrierAdapter,
  CarrierCode,
  ConnectionResult,
  Credentials,
  ParcelRequest,
  ParcelResult,
} from "./types";
import { ShippingAdapterError } from "./types";

export * from "./types";
export { CARRIERS, carrierBySlug, webhookPath } from "./carriers";
export type { CarrierDefinition } from "./carriers";
export {
  absoluteLabelUrl,
  isSandboxCredentials,
  labelPath,
  sandboxTracking,
  zonePrice,
} from "./sandbox";
export { generateWebhookSecret, maskSecret, openCredentials, sealCredentials } from "./crypto";

const LIVE_ADAPTERS: Record<CarrierCode, CarrierAdapter> = {
  yalidine: yalidineAdapter,
  "zr-express": zrExpressAdapter,
  ecotrack: ecotrackAdapter,
};

export function adapterFor(slug: string, credentials: Credentials): CarrierAdapter | null {
  const carrier = carrierBySlug(slug);
  if (!carrier) return null;
  if (isSandboxCredentials(credentials)) return sandboxAdapter(carrier.code);
  return LIVE_ADAPTERS[carrier.code];
}

export function missingCredentialFields(
  slug: string,
  credentials: Credentials,
): string[] {
  const carrier = carrierBySlug(slug);
  if (!carrier) return ["carrier"];
  if (isSandboxCredentials(credentials)) return [];
  return carrier.fields
    .filter((field) => field.required && (credentials[field.key] ?? "").trim() === "")
    .map((field) => field.key);
}

export async function testCarrierConnection(
  slug: string,
  credentials: Credentials,
  fetchImpl?: typeof fetch,
): Promise<ConnectionResult> {
  const adapter = adapterFor(slug, credentials);
  if (!adapter) throw new ShippingAdapterError("UNSUPPORTED", `Unknown carrier "${slug}"`);
  const missing = missingCredentialFields(slug, credentials);
  if (missing.length > 0) {
    return { ok: false, message: `MISSING_FIELDS:${missing.join(",")}`, sandbox: false };
  }
  const input: AdapterInput = { credentials, fetchImpl };
  return adapter.testConnection(input);
}

export async function createCarrierParcel(
  slug: string,
  credentials: Credentials,
  parcel: ParcelRequest,
  fetchImpl?: typeof fetch,
): Promise<ParcelResult> {
  const adapter = adapterFor(slug, credentials);
  if (!adapter) throw new ShippingAdapterError("UNSUPPORTED", `Unknown carrier "${slug}"`);
  const missing = missingCredentialFields(slug, credentials);
  if (missing.length > 0) {
    throw new ShippingAdapterError(
      "INVALID_CREDENTIALS",
      `Missing carrier credentials: ${missing.join(", ")}`,
    );
  }
  const result = await adapter.createParcel({ credentials, fetchImpl }, parcel);
  if (!result.labelUrl) {
    const fallback = adapter.labelUrl({ credentials, fetchImpl }, result.tracking);
    if (fallback) result.labelUrl = fallback;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

export const WEBHOOK_TOKEN_HEADER = "x-webhook-token";
export const WEBHOOK_SIGNATURE_HEADERS = ["x-yalidine-signature", "x-dzair-signature"] as const;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function signWebhookPayload(secret: string, rawBody: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

/**
 * Two accepted schemes, matching what the carriers send: a shared token header
 * (ZR Express / Ecotrack portals) or an HMAC-SHA256 of the raw body (Yalidine,
 * which allows the `sha256=` prefix).
 */
export function verifyWebhook(
  secret: string,
  rawBody: string,
  headers: Headers | Record<string, string | undefined>,
): "token" | "signature" | null {
  if (!secret) return null;
  const read = (name: string): string | undefined =>
    headers instanceof Headers ? (headers.get(name) ?? undefined) : headers[name] ?? headers[name.toLowerCase()];

  const token = read(WEBHOOK_TOKEN_HEADER);
  if (token && safeEqual(token, secret)) return "token";

  for (const name of WEBHOOK_SIGNATURE_HEADERS) {
    const header = read(name);
    if (!header) continue;
    const provided = header.replace(/^sha256=/i, "").trim();
    if (safeEqual(provided, signWebhookPayload(secret, rawBody))) return "signature";
  }
  return null;
}

export type CanonicalStatus = "shipped" | "delivered" | "returned" | "cancelled";

/** Orders matter: a returned parcel must never read as "en cours de livraison". */
export function canonicalStatus(raw: string): CanonicalStatus | null {
  const value = raw.toLowerCase();
  if (/retour|return|restit|رفض|مرتجع/.test(value)) return "returned";
  if (/annul|cancel|ملغ/.test(value)) return "cancelled";
  // "En cours de livraison" is in transit, not delivered — check progress first.
  if (/en cours|cours de|expéd|exped|transit|shipped|ramass|sorti|prépar|prepar|vers |arriv|stopdesk|prêt|pret|قيد|شحن/.test(value)) {
    return "shipped";
  }
  if (/livr|delivered|remis|تم التسليم|تسليم/.test(value)) return "delivered";
  return null;
}

export type NormalizedEvent = {
  tracking: string;
  status: CanonicalStatus | null;
  rawStatus: string;
  eventId: string | null;
  occurredAt: Date | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function stringField(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

function toEvent(record: Record<string, unknown>): NormalizedEvent | null {
  const tracking = stringField(record, ["tracking", "Tracking", "tracking_number", "TrackingNumber", "code"]);
  const rawStatus = stringField(record, ["status", "Status", "Situation", "situation", "state", "etat", "Statut"]);
  if (!tracking) return null;
  const occurred = stringField(record, ["occurred_at", "occurredAt", "date", "Date", "updated_at"]);
  const parsed = occurred ? new Date(occurred) : null;
  return {
    tracking,
    status: canonicalStatus(rawStatus),
    rawStatus,
    eventId: stringField(record, ["event_id", "eventId", "id"]) || null,
    occurredAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed : null,
  };
}

/** Normalises the three carriers' webhook bodies into tracking + status events. */
export function parseWebhookEvents(rawBody: string): NormalizedEvent[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return [];
  }
  const root = asRecord(parsed);
  if (!root) return [];

  const buckets: unknown[] = [];
  if (Array.isArray(root.events)) buckets.push(...root.events);
  if (Array.isArray(root.Colis)) buckets.push(...root.Colis);
  if (Array.isArray(root.data)) buckets.push(...root.data);

  const candidates: Record<string, unknown>[] = [];
  for (const bucket of buckets) {
    const record = asRecord(bucket);
    if (!record) continue;
    const nested = asRecord(record.data);
    candidates.push(nested ? { ...nested, ...record, data: undefined } : record);
  }
  if (candidates.length === 0) {
    const single = asRecord(root.data) ?? root;
    candidates.push(single);
  }

  return candidates
    .map(toEvent)
    .filter((event): event is NormalizedEvent => event !== null);
}

export type WebhookVerificationContext = {
  carrier: CarrierDefinition;
  path: string;
};

export function webhookContext(slug: string): WebhookVerificationContext | null {
  const carrier = carrierBySlug(slug);
  return carrier ? { carrier, path: webhookPath(carrier.code) } : null;
}
