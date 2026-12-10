import type {
  AdapterInput,
  CarrierAdapter,
  ConnectionResult,
  ParcelRequest,
  ParcelResult,
} from "../types";
import { ShippingAdapterError } from "../types";

function baseUrl(credentials: Record<string, string>): string {
  const raw = (credentials.domain ?? "").trim().replace(/\/$/, "");
  if (!raw) {
    throw new ShippingAdapterError("INVALID_CREDENTIALS", "Ecotrack needs the store domain, e.g. https://dhd.ecotrack.dz");
  }
  return /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
}

function headers(credentials: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${credentials.token ?? ""}`,
    "content-type": "application/json",
    accept: "application/json",
  };
}

/** Ecotrack is multi-tenant: every merchant has its own sub-domain. */
export function buildEcotrackPayload(parcel: ParcelRequest): Record<string, unknown> {
  const wilaya = Number.parseInt(parcel.wilayaCode, 10);
  return {
    reference: parcel.orderId,
    nom_client: parcel.customerName,
    telephone: parcel.phone,
    adresse: parcel.address || parcel.commune,
    code_wilaya: Number.isFinite(wilaya) ? wilaya : parcel.wilayaCode,
    commune: parcel.commune,
    montant: parcel.total,
    produit: parcel.productList,
    type: parcel.deliveryType === "home" ? 1 : 2,
    stop_desk: parcel.deliveryType === "desk",
    remarque: parcel.note ?? "",
  };
}

async function call(input: AdapterInput, path: string, init: RequestInit) {
  const doFetch = input.fetchImpl ?? fetch;
  try {
    return await doFetch(`${baseUrl(input.credentials)}${path}`, {
      ...init,
      headers: { ...headers(input.credentials), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof ShippingAdapterError) throw error;
    throw new ShippingAdapterError(
      "CARRIER_UNREACHABLE",
      `Ecotrack is unreachable: ${error instanceof Error ? error.message : "network error"}`,
    );
  }
}

export const ecotrackAdapter: CarrierAdapter = {
  code: "ecotrack",

  async testConnection(input: AdapterInput): Promise<ConnectionResult> {
    const response = await call(input, "/api/v1/get/wilayas", { method: "GET" });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: "INVALID_CREDENTIALS", sandbox: false };
    }
    return { ok: response.ok, message: response.ok ? "CONNECTED" : `HTTP ${response.status}`, sandbox: false };
  },

  async createParcel(input: AdapterInput, parcel: ParcelRequest): Promise<ParcelResult> {
    const payload = buildEcotrackPayload(parcel);
    const response = await call(input, "/api/v1/create/order", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const data = (body?.data as Record<string, unknown> | undefined) ?? body ?? {};
    const tracking = String(data.tracking ?? data.Tracking ?? data.code ?? "");

    if (!response.ok || !tracking) {
      const message = String(data.message ?? body?.message ?? `HTTP ${response.status}`);
      throw new ShippingAdapterError("CARRIER_REJECTED", `Ecotrack rejected the parcel: ${message}`);
    }
    return {
      tracking,
      labelUrl: String(data.label ?? data.labelUrl ?? "") || null,
      cost: null,
      sandbox: false,
      raw: data,
    };
  },

  labelUrl(input: AdapterInput, tracking: string): string | null {
    return `${baseUrl(input.credentials)}/api/v1/get/order/label?tracking=${encodeURIComponent(tracking)}`;
  },
};
