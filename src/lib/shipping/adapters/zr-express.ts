import type {
  AdapterInput,
  CarrierAdapter,
  ConnectionResult,
  ParcelRequest,
  ParcelResult,
} from "../types";
import { ShippingAdapterError } from "../types";

const API_BASE = "https://procolis.com/api_v1";

function headers(credentials: Record<string, string>): Record<string, string> {
  return {
    token: credentials.token ?? "",
    key: credentials.key ?? "",
    "content-type": "application/json",
    accept: "application/json",
  };
}

/** Procolis/ZR Express: one parcel per Colis entry, keyed by tracking. */
export function buildZrExpressPayload(parcel: ParcelRequest): Record<string, unknown> {
  const wilaya = Number.parseInt(parcel.wilayaCode, 10);
  return {
    Colis: [
      {
        Tracking: parcel.orderId,
        TypeLivraison: parcel.deliveryType === "home" ? 1 : 0,
        TypeColis: "1",
        Confirme: 1,
        Client: parcel.customerName,
        MobileA: parcel.phone,
        MobileB: "",
        Adresse: parcel.address || parcel.commune,
        IDWilaya: Number.isFinite(wilaya) ? String(wilaya) : parcel.wilayaCode,
        Commune: parcel.commune,
        Total: parcel.total,
        Note: parcel.note ?? "",
        TProduit: parcel.productList,
        id_Externe: parcel.orderId,
        Source: "",
      },
    ],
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
      `ZR Express is unreachable: ${error instanceof Error ? error.message : "network error"}`,
    );
  }
}

export const zrExpressAdapter: CarrierAdapter = {
  code: "zr-express",

  async testConnection(input: AdapterInput): Promise<ConnectionResult> {
    const response = await call(input, "/token", { method: "POST", body: "{}" });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: "INVALID_CREDENTIALS", sandbox: false };
    }
    const statut = typeof body?.Statut === "string" ? body.Statut : "";
    const ok = response.ok && /activ|valid/i.test(statut || "activ");
    return { ok, message: ok ? "CONNECTED" : statut || `HTTP ${response.status}`, sandbox: false };
  },

  async createParcel(input: AdapterInput, parcel: ParcelRequest): Promise<ParcelResult> {
    const payload = buildZrExpressPayload(parcel);
    const response = await call(input, "/add_colis", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const first = Array.isArray(body?.Colis) ? (body?.Colis[0] as Record<string, unknown>) : undefined;
    const message = String(first?.MessageRetour ?? body?.MessageRetour ?? "");

    if (!response.ok || !/good|ok|succ/i.test(message)) {
      throw new ShippingAdapterError(
        "CARRIER_REJECTED",
        `ZR Express rejected the parcel: ${message || `HTTP ${response.status}`}`,
      );
    }

    const tracking = String(first?.Tracking ?? first?.tracking ?? parcel.orderId);
    return {
      tracking,
      labelUrl: (first?.Label as string) || null,
      cost: null,
      sandbox: false,
      raw: first ?? body,
    };
  },

  labelUrl(_input: AdapterInput, tracking: string): string | null {
    return `${API_BASE}/get_label?tracking=${encodeURIComponent(tracking)}`;
  },
};
