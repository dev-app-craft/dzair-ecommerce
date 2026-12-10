import { createHash } from "node:crypto";
import type {
  AdapterInput,
  CarrierAdapter,
  CarrierCode,
  ConnectionResult,
  Credentials,
  ParcelRequest,
  ParcelResult,
} from "./types";

/** Yalidine-style zone pricing used by the sandbox so totals look realistic. */
export function zonePrice(wilayaCode: string): number {
  const code = Number.parseInt(wilayaCode, 10);
  if (!Number.isFinite(code)) return 700;
  if (code <= 16) return 500;
  if (code <= 30) return 700;
  if (code <= 45) return 850;
  return 1000;
}

export function labelPath(tracking: string): string {
  return `/api/v1/shipping/labels/${encodeURIComponent(tracking)}`;
}

export function absoluteLabelUrl(tracking: string): string {
  const base = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  return `${base}${labelPath(tracking)}`;
}

/**
 * Sandbox mode activates on an explicit flag or on test credentials (`test_*`),
 * exactly like the carrier SDKs' fixture mode: no live key, no network call.
 */
export function isSandboxCredentials(credentials: Credentials): boolean {
  if ((credentials.sandbox ?? "").trim().toLowerCase() === "true") return true;
  return Object.entries(credentials).some(
    ([key, value]) => key !== "sandbox" && key !== "webhook_secret" && /^test[_-]/i.test(value.trim()),
  );
}

const TRACKING_PREFIX: Record<CarrierCode, string> = {
  yalidine: "YAL",
  "zr-express": "ZRE",
  ecotrack: "ECO",
};

export function sandboxTracking(code: CarrierCode, orderId: string): string {
  const digest = createHash("sha256").update(`${code}:${orderId}`).digest("hex");
  return `${TRACKING_PREFIX[code]}-SBX-${digest.slice(0, 10).toUpperCase()}`;
}

export function sandboxAdapter(code: CarrierCode): CarrierAdapter {
  return {
    code,
    async testConnection(): Promise<ConnectionResult> {
      return { ok: true, message: "SANDBOX", sandbox: true };
    },
    async createParcel(_input: AdapterInput, parcel: ParcelRequest): Promise<ParcelResult> {
      const tracking = sandboxTracking(code, parcel.orderId);
      return {
        tracking,
        labelUrl: absoluteLabelUrl(tracking),
        cost: zonePrice(parcel.wilayaCode),
        sandbox: true,
        raw: {
          sandbox: true,
          carrier: code,
          tracking,
          reference: parcel.reference,
          wilaya: parcel.wilayaCode,
          commune: parcel.commune,
        },
      };
    },
    labelUrl(_input: AdapterInput, tracking: string): string {
      return absoluteLabelUrl(tracking);
    },
  };
}
