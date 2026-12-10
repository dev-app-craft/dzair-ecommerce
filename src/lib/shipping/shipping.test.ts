import { describe, expect, it } from "vitest";
import {
  canonicalStatus,
  createCarrierParcel,
  isSandboxCredentials,
  missingCredentialFields,
  parseWebhookEvents,
  sandboxTracking,
  signWebhookPayload,
  verifyWebhook,
  webhookPath,
  zonePrice,
} from "@/lib/shipping";
import { buildYalidinePayload } from "@/lib/shipping/adapters/yalidine";
import { buildZrExpressPayload } from "@/lib/shipping/adapters/zr-express";
import { buildEcotrackPayload } from "@/lib/shipping/adapters/ecotrack";
import { maskSecret, openCredentials, sealCredentials } from "@/lib/shipping/crypto";
import { isAlgerianMobile, nationalPhone } from "@/lib/shipping/phone";
import type { ParcelRequest } from "@/lib/shipping/types";

const parcel: ParcelRequest = {
  orderId: "cmorder0001",
  reference: "DZ-0042",
  customerName: "أمين بلقاسم",
  phone: "+213 555 12 34 56",
  address: "حي 200 مسكن، عمارة B",
  wilayaCode: "16",
  commune: "باب الوادي",
  total: 4200,
  productList: "حذاء رياضي ×1",
  weight: 0.8,
  deliveryType: "home",
};

describe("phone normalisation", () => {
  it("turns +213 numbers into the 10-digit local form carriers expect", () => {
    expect(nationalPhone("+213 555 12 34 56")).toBe("0555123456");
    expect(nationalPhone("00213 661 00 11 22")).toBe("0661001122");
    expect(nationalPhone("213770123456")).toBe("0770123456");
    expect(nationalPhone("0555-12-34-56")).toBe("0555123456");
  });

  it("validates Algerian mobile prefixes only", () => {
    expect(isAlgerianMobile("0555123456")).toBe(true);
    expect(isAlgerianMobile("+213661001122")).toBe(true);
    expect(isAlgerianMobile("0212345678")).toBe(false);
    expect(isAlgerianMobile("12345")).toBe(false);
  });
});

describe("credential sealing", () => {
  it("round-trips secrets through AES-256-GCM", () => {
    const sealed = sealCredentials({ token: "live-abc", id: "1234" });
    expect(sealed.v).toBe(1);
    expect(sealed.ciphertext.startsWith("v1:")).toBe(true);
    expect(sealed.ciphertext).not.toContain("live-abc");
    expect(openCredentials(sealed)).toEqual({ token: "live-abc", id: "1234" });
  });

  it("rejects tampered ciphertext instead of returning wrong credentials", () => {
    const sealed = sealCredentials({ token: "live-abc" });
    const parts = sealed.ciphertext.split(":");
    const payload = parts[3] ?? "";
    const flipped = payload.slice(0, -2) + (payload.endsWith("AA") ? "BB" : "AA");
    expect(() => openCredentials({ v: 1, ciphertext: [...parts.slice(0, 3), flipped].join(":") })).toThrow();
  });

  it("returns an empty object for unsealed or empty values", () => {
    expect(openCredentials({})).toEqual({});
    expect(openCredentials(null)).toEqual({});
  });

  it("masks secrets for display", () => {
    expect(maskSecret("live-token-9876")).toBe("••••9876");
    expect(maskSecret("abc")).toBe("••••");
    expect(maskSecret("")).toBe("");
  });
});

describe("sandbox mode", () => {
  it("activates on test_ credentials or an explicit flag", () => {
    expect(isSandboxCredentials({ token: "test_token", id: "test_id" })).toBe(true);
    expect(isSandboxCredentials({ sandbox: "true", token: "whatever" })).toBe(true);
    expect(isSandboxCredentials({ token: "test-token" })).toBe(true);
    expect(isSandboxCredentials({ token: "live-9f8e7d" })).toBe(false);
  });

  it("skips required-field checks in sandbox mode", () => {
    expect(missingCredentialFields("yalidine", { token: "test_x" })).toEqual([]);
    expect(missingCredentialFields("yalidine", { token: "live" })).toEqual(["id"]);
    expect(missingCredentialFields("ecotrack", { token: "live" })).toEqual(["domain"]);
  });

  it("derives a stable tracking number per carrier and order", () => {
    const first = sandboxTracking("yalidine", "order-1");
    expect(first).toBe(sandboxTracking("yalidine", "order-1"));
    expect(first).not.toBe(sandboxTracking("ecotrack", "order-1"));
    expect(first).toMatch(/^YAL-SBX-[0-9A-F]{10}$/);
  });

  it("prices by wilaya zone", () => {
    expect(zonePrice("16")).toBe(500);
    expect(zonePrice("25")).toBe(700);
    expect(zonePrice("31")).toBe(850);
    expect(zonePrice("58")).toBe(1000);
  });

  it("creates a parcel with tracking, label URL and cost, without any network call", async () => {
    const result = await createCarrierParcel("yalidine", { token: "test_token" }, parcel, (() => {
      throw new Error("sandbox must not call the network");
    }) as unknown as typeof fetch);

    expect(result.sandbox).toBe(true);
    expect(result.tracking).toBe(sandboxTracking("yalidine", parcel.orderId));
    expect(result.labelUrl).toContain(`/api/v1/shipping/labels/${result.tracking}`);
    expect(result.cost).toBe(500);
  });
});

describe("carrier payloads", () => {
  it("maps a parcel to Yalidine's field names", () => {
    const payload = buildYalidinePayload(parcel, "Alger");
    expect(payload.order_id).toBe("cmorder0001");
    expect(payload.contact_phone).toBe("0555123456");
    expect(payload.to_wilaya_name).toBe("Alger");
    expect(payload.from_wilaya_name).toBe("Alger");
    expect(payload.is_stopdesk).toBe(false);
    expect(payload.price).toBe(4200);
    expect(payload.product_list).toBe("حذاء رياضي ×1");
  });

  it("switches Yalidine to stop-desk delivery", () => {
    const payload = buildYalidinePayload({ ...parcel, deliveryType: "desk" });
    expect(payload.is_stopdesk).toBe(true);
  });

  it("maps a parcel to ZR Express / Procolis Colis shape", () => {
    const payload = buildZrExpressPayload(parcel) as { Colis: Record<string, unknown>[] };
    const colis = payload.Colis[0] ?? {};
    expect(payload.Colis).toHaveLength(1);
    expect(colis.Tracking).toBe("cmorder0001");
    expect(colis.TypeLivraison).toBe(1);
    expect(colis.IDWilaya).toBe("16");
    expect(colis.Total).toBe(4200);
    const deskPayload = buildZrExpressPayload({ ...parcel, deliveryType: "desk" }) as {
      Colis: Record<string, unknown>[];
    };
    expect(deskPayload.Colis[0]?.TypeLivraison).toBe(0);
  });

  it("maps a parcel to Ecotrack's order fields", () => {
    const payload = buildEcotrackPayload(parcel);
    expect(payload.code_wilaya).toBe(16);
    expect(payload.type).toBe(1);
    expect(payload.stop_desk).toBe(false);
    expect(buildEcotrackPayload({ ...parcel, deliveryType: "desk" }).type).toBe(2);
  });
});

describe("webhook verification", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ type: "parcel.status", events: [] });

  it("accepts the shared token header", () => {
    expect(verifyWebhook(secret, body, { "x-webhook-token": secret })).toBe("token");
    expect(verifyWebhook(secret, body, { "x-webhook-token": "nope" })).toBeNull();
  });

  it("accepts an HMAC-SHA256 signature and its sha256= prefix", () => {
    const signature = signWebhookPayload(secret, body);
    expect(verifyWebhook(secret, body, { "x-yalidine-signature": signature })).toBe("signature");
    expect(verifyWebhook(secret, body, { "x-dzair-signature": `sha256=${signature}` })).toBe("signature");
    expect(verifyWebhook(secret, body, { "x-yalidine-signature": signature.slice(0, -1) })).toBeNull();
  });

  it("rejects everything when no secret is configured", () => {
    expect(verifyWebhook("", body, { "x-webhook-token": "" })).toBeNull();
  });
});

describe("webhook payloads", () => {
  it("parses Yalidine's events envelope into tracking + status", () => {
    const events = parseWebhookEvents(
      JSON.stringify({
        type: "parcel.status",
        events: [
          {
            event_id: "evt_1",
            occurred_at: "2026-12-10T09:15:00Z",
            data: { tracking: "YAL-0001", status: "Livré", wilaya: "Alger" },
          },
        ],
      }),
    );
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event?.tracking).toBe("YAL-0001");
    expect(event?.status).toBe("delivered");
    expect(event?.eventId).toBe("evt_1");
    expect(event?.occurredAt?.toISOString()).toBe("2026-12-10T09:15:00.000Z");
  });

  it("parses ZR Express Colis updates and Ecotrack single updates", () => {
    const zr = parseWebhookEvents(JSON.stringify({ Colis: [{ Tracking: "ZR-9", Situation: "Retourné" }] }));
    expect(zr[0]).toMatchObject({ tracking: "ZR-9", status: "returned" });

    const eco = parseWebhookEvents(JSON.stringify({ tracking: "ECO-7", status: "En cours de livraison" }));
    expect(eco[0]).toMatchObject({ tracking: "ECO-7", status: "shipped" });
  });

  it("ignores malformed payloads and entries without a tracking number", () => {
    expect(parseWebhookEvents("not json")).toEqual([]);
    expect(parseWebhookEvents(JSON.stringify({ status: "Livré" }))).toEqual([]);
  });

  it("maps carrier vocabulary to canonical statuses, checking returns first", () => {
    expect(canonicalStatus("Livré")).toBe("delivered");
    expect(canonicalStatus("En cours de livraison")).toBe("shipped");
    expect(canonicalStatus("Retourné")).toBe("returned");
    expect(canonicalStatus("En cours de retour")).toBe("returned");
    expect(canonicalStatus("Annulé")).toBe("cancelled");
    expect(canonicalStatus("Expédié")).toBe("shipped");
    expect(canonicalStatus("تم التسليم")).toBe("delivered");
    expect(canonicalStatus("something else")).toBeNull();
  });

  it("exposes one webhook path per carrier", () => {
    expect(webhookPath("yalidine")).toBe("/api/webhooks/shipping/yalidine");
    expect(webhookPath("zr-express")).toBe("/api/webhooks/shipping/zr-express");
  });
});
