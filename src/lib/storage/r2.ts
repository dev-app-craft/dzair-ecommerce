import { createHash, createHmac } from "node:crypto";

const REQUIRED_ENV = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

const REGION = "auto";
const SERVICE = "s3";
const MAX_EXPIRES_SECONDS = 604800;

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string | null;
};

export class StorageNotConfiguredError extends Error {
  readonly code = "STORAGE_NOT_CONFIGURED";
  readonly missing: string[];

  constructor(missing: string[]) {
    super(`Object storage is not configured (missing: ${missing.join(", ")})`);
    this.name = "StorageNotConfiguredError";
    this.missing = missing;
  }
}

export class StorageRequestError extends Error {
  readonly code = "STORAGE_REQUEST_FAILED";
  readonly status: number;

  constructor(action: string, status: number) {
    super(`R2 ${action} failed with HTTP ${status}`);
    this.name = "StorageRequestError";
    this.status = status;
  }
}

function readEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function missingR2Env(): string[] {
  return REQUIRED_ENV.filter((name) => readEnv(name) === "");
}

export function isR2Configured(): boolean {
  return missingR2Env().length === 0;
}

export function r2Config(): R2Config | null {
  const missing = missingR2Env();
  if (missing.length > 0) return null;
  const publicUrl = readEnv("R2_PUBLIC_URL").replace(/\/+$/, "");
  return {
    accountId: readEnv("R2_ACCOUNT_ID"),
    accessKeyId: readEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey: readEnv("R2_SECRET_ACCESS_KEY"),
    bucket: readEnv("R2_BUCKET_NAME"),
    publicUrl: publicUrl === "" ? null : publicUrl,
  };
}

function requireConfig(): R2Config {
  const config = r2Config();
  if (!config) throw new StorageNotConfiguredError(missingR2Env());
  return config;
}

function hmac(key: string | Buffer, value: string): Buffer {
  return createHmac("sha256", key).update(value, "utf8").digest();
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function encodeSegment(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function normalizeKey(key: string): string {
  const trimmed = key.replace(/^\/+/, "");
  if (trimmed === "" || trimmed.split("/").some((part) => part === "..")) {
    throw new Error(`Invalid object key: ${key}`);
  }
  return trimmed;
}

function objectPath(config: R2Config, key: string): string {
  return `/${encodeSegment(config.bucket)}/${normalizeKey(key)
    .split("/")
    .map(encodeSegment)
    .join("/")}`;
}

function presign(method: "GET" | "PUT" | "DELETE", key: string, expiresIn: number): string {
  const config = requireConfig();
  const ttl = Math.min(Math.max(Math.trunc(expiresIn), 1), MAX_EXPIRES_SECONDS);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const path = objectPath(config, key);
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;

  const params: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${config.accessKeyId}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(ttl)],
    ["X-Amz-SignedHeaders", "host"],
  ];
  const query = params
    .map(([name, value]) => `${encodeSegment(name)}=${encodeSegment(value)}`)
    .sort()
    .join("&");

  const canonicalRequest = [
    method,
    path,
    query,
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), REGION), SERVICE),
    "aws4_request",
  );
  const signature = createHmac("sha256", signingKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  return `https://${host}${path}?${query}&X-Amz-Signature=${signature}`;
}

export function presignDownload(key: string, expiresIn = 900): string | null {
  if (!isR2Configured()) return null;
  return presign("GET", key, expiresIn);
}

export function presignUpload(key: string, expiresIn = 900): string | null {
  if (!isR2Configured()) return null;
  return presign("PUT", key, expiresIn);
}

export function publicObjectUrl(key: string): string | null {
  const config = r2Config();
  if (!config) return null;
  if (config.publicUrl) {
    return `${config.publicUrl}/${normalizeKey(key)
      .split("/")
      .map(encodeSegment)
      .join("/")}`;
  }
  return presign("GET", key, 3600);
}

export async function uploadObject(
  key: string,
  body: Uint8Array | ArrayBuffer | Blob,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string | null }> {
  const url = presign("PUT", key, 300);
  if (!url) throw new StorageNotConfiguredError(missingR2Env());

  const payload =
    body instanceof Blob
      ? body
      : new Blob([body as unknown as BlobPart], { type: contentType });

  const response = await fetch(url, {
    method: "PUT",
    headers: { "content-type": contentType },
    body: payload,
  });
  if (!response.ok) throw new StorageRequestError("upload", response.status);

  return { key: normalizeKey(key), url: publicObjectUrl(key) };
}

export async function deleteObject(key: string): Promise<void> {
  const url = presign("DELETE", key, 300);
  if (!url) throw new StorageNotConfiguredError(missingR2Env());

  const response = await fetch(url, { method: "DELETE" });
  if (!response.ok && response.status !== 404) {
    throw new StorageRequestError("delete", response.status);
  }
}

export function storageStatus(): { configured: boolean; missing: string[] } {
  const missing = missingR2Env();
  return { configured: missing.length === 0, missing };
}
