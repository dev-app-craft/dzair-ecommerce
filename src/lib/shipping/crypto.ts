import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { Credentials } from "./types";

const PREFIX = "v1";
const ALGORITHM = "aes-256-gcm";
const DEV_KEY = "dzair-dev-shipping-credentials";

/**
 * Carrier secrets never sit in the database in clear text: they are sealed with
 * AES-256-GCM under SHIPPING_CREDENTIAL_KEY. Production refuses to run without it.
 */
function key(): Buffer {
  const raw = process.env.SHIPPING_CREDENTIAL_KEY?.trim();
  if (raw && raw.length >= 16) return createHash("sha256").update(raw).digest();
  if (process.env.NODE_ENV === "production") {
    throw new Error("SHIPPING_CREDENTIAL_KEY (>=16 chars) is required to store carrier credentials");
  }
  return createHash("sha256").update(DEV_KEY).digest();
}

export type SealedCredentials = { v: 1; ciphertext: string };

export function isSealed(value: unknown): value is SealedCredentials {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as SealedCredentials).v === 1 &&
    typeof (value as SealedCredentials).ciphertext === "string"
  );
}

export function sealCredentials(credentials: Credentials): SealedCredentials {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key(), iv);
  const plaintext = Buffer.from(JSON.stringify(credentials), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    ciphertext: [PREFIX, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(":"),
  };
}

export function openCredentials(value: unknown): Credentials {
  if (!isSealed(value)) return {};
  const parts = value.ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error("Unsupported credential envelope");
  }
  const iv = parts[1];
  const tag = parts[2];
  const payload = parts[3];
  if (!iv || !tag || !payload) throw new Error("Malformed credential envelope");
  const decipher = createDecipheriv(ALGORITHM, key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(payload, "base64url")),
    decipher.final(),
  ]);
  const parsed: unknown = JSON.parse(plaintext.toString("utf8"));
  if (!parsed || typeof parsed !== "object") return {};
  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>)
      .filter(([, v]) => typeof v === "string")
      .map(([k, v]) => [k, v as string]),
  );
}

/** Never render a stored secret; show only whether it is set and its last 4 chars. */
export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "";
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(18).toString("hex")}`;
}
