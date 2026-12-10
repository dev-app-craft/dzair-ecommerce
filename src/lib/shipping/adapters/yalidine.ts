import { wilayaName } from "@/lib/wilayas";
import { carrierPhone } from "../phone";
import type {
  AdapterInput,
  CarrierAdapter,
  ConnectionResult,
  ParcelRequest,
  ParcelResult,
} from "../types";
import { ShippingAdapterError } from "../types";

const API_BASE = "https://api.yalidine.app";

function headers(credentials: Record<string, string>): Record<string, string> {
  return {
    "X-API-ID": credentials.id ?? "",
    "X-API-TOKEN": credentials.token ?? "",
    "content-type": "application/json",
    accept: "application/json",
  };
}

function splitName(name: string): [string, string] {
  const trimmed = name.trim() || "Client";
  const parts = trimmed.split(/\s+/);
  const first = parts[0] ?? "Client";
  return [first, parts.slice(1).join(" ") || "."];
}

/** Yalidine keys wilaya/commune by Latin name and wants a 10-digit local phone. */
export function buildYalidinePayload(parcel: ParcelRequest, originWilaya?: string): Record<string, unknown> {
  const [firstname, familyname] = splitName(parcel.customerName);
  const toWilaya = wilayaName(parcel.wilayaCode, "fr");
  return {
    order_id: parcel.orderId,
    from_wilaya_name: parcel.fromWilayaName || originWilaya || "Alger",
    firstname,
    familyname,
    contact_phone: carrierPhone(parcel.phone),
    address: parcel.address || parcel.commune,
    to_commune_name: parcel.commune,
    to_wilaya_name: toWilaya,
    product_list: parcel.productList,
    price: parcel.total,
    do_insurance: false,
    declared_value: parcel.total,
    length: 10,
    width: 10,
    height: 10,
    weight: parcel.weight,
    freeshipping: false,
    is_stopdesk: parcel.deliveryType === "desk",
    stopdesk_id: null,
    has_exchange: false,
    product_to_collect: null,
  };
}

async function call(input: AdapterInput, path: string, init: RequestInit) {
  const doFetch = input.fetchImpl ?? fetch;
  try {
    return await doFetch(`${API_BASE}${path}`, {
      ...init,
      headers: { ...headers(input.credentials), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (error) {
    throw new ShippingAdapterError(
      "CARRIER_UNREACHABLE",
      `Yalidine is unreachable: ${error instanceof Error ? error.message : "network error"}`,
    );
  }
}

export const yalidineAdapter: CarrierAdapter = {
  code: "yalidine",

  async testConnection(input: AdapterInput): Promise<ConnectionResult> {
    const response = await call(input, "/v1/wilayas/?page_size=1", { method: "GET" });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: "INVALID_CREDENTIALS", sandbox: false };
    }
    return {
      ok: response.ok,
      message: response.ok ? "CONNECTED" : `HTTP ${response.status}`,
      sandbox: false,
    };
  },

  async createParcel(input: AdapterInput, parcel: ParcelRequest): Promise<ParcelResult> {
    const payload = buildYalidinePayload(parcel, input.credentials.from_wilaya);
    const response = await call(input, "/v1/parcels/", {
      method: "POST",
      body: JSON.stringify([payload]),
    });
    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const entry =
      (data?.[String(payload.order_id)] as Record<string, unknown> | undefined) ??
      (data ? (Object.values(data)[0] as Record<string, unknown> | undefined) : undefined);

    if (!entry || entry.success !== true) {
      const message = entry && typeof entry.message === "string" ? entry.message : `HTTP ${response.status}`;
      throw new ShippingAdapterError("CARRIER_REJECTED", `Yalidine rejected the parcel: ${message}`);
    }

    const tracking = String(entry.tracking ?? "");
    if (!tracking) {
      throw new ShippingAdapterError("CARRIER_REJECTED", "Yalidine returned no tracking number");
    }
    return {
      tracking,
      labelUrl: (entry.label as string) || (entry.label_url as string) || null,
      cost: null,
      sandbox: false,
      raw: entry,
    };
  },

  labelUrl(_input: AdapterInput, tracking: string): string | null {
    return `${API_BASE}/v1/parcels/${encodeURIComponent(tracking)}/label.pdf`;
  },
};
