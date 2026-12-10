import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deleteObject,
  isR2Configured,
  missingR2Env,
  normalizeKey,
  presignDownload,
  presignUpload,
  publicObjectUrl,
  storageStatus,
  uploadObject,
} from "@/lib/storage/r2";

const R2_ENV = {
  R2_ACCOUNT_ID: "0123456789abcdef",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
  R2_BUCKET_NAME: "dzair-media",
};

function configure(extra: Record<string, string> = {}) {
  for (const [name, value] of Object.entries({ ...R2_ENV, ...extra })) {
    vi.stubEnv(name, value);
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("R2 configuration", () => {
  it("reports every missing variable when nothing is set", () => {
    for (const name of [...Object.keys(R2_ENV), "R2_PUBLIC_URL"]) {
      vi.stubEnv(name, "");
    }
    expect(isR2Configured()).toBe(false);
    expect(missingR2Env()).toEqual(Object.keys(R2_ENV));
    expect(storageStatus()).toEqual({
      configured: false,
      missing: Object.keys(R2_ENV),
    });
    expect(presignDownload("products/a.webp")).toBeNull();
    expect(presignUpload("products/a.webp")).toBeNull();
    expect(publicObjectUrl("products/a.webp")).toBeNull();
  });

  it("is configured once the four required variables are present", () => {
    configure();
    expect(isR2Configured()).toBe(true);
    expect(storageStatus()).toEqual({ configured: true, missing: [] });
  });
});

describe("presigned URLs", () => {
  it("signs a GET against the account host with the bucket in the path", () => {
    configure();
    const url = new URL(presignDownload("products/قميص صيفي.webp")!);
    expect(url.host).toBe("0123456789abcdef.r2.cloudflarestorage.com");
    expect(url.pathname).toBe(
      `/dzair-media/products/${encodeURIComponent("قميص صيفي").replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}.webp`,
    );
    expect(url.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
    expect(url.searchParams.get("X-Amz-Credential")).toMatch(
      /^test-access-key\/\d{8}\/auto\/s3\/aws4_request$/,
    );
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("caps the expiry at seven days and always uses a positive TTL", () => {
    configure();
    const long = new URL(presignDownload("labels/a.pdf", 999999)!);
    expect(long.searchParams.get("X-Amz-Expires")).toBe("604800");
    const zero = new URL(presignUpload("labels/a.pdf", 0)!);
    expect(zero.searchParams.get("X-Amz-Expires")).toBe("1");
  });

  it("uses the public bucket URL when one is configured", () => {
    configure({ R2_PUBLIC_URL: "https://media.example.dz/" });
    expect(publicObjectUrl("products/tee.webp")).toBe(
      "https://media.example.dz/products/tee.webp",
    );
  });
});

describe("object keys", () => {
  it("rejects empty keys and path traversal", () => {
    expect(() => normalizeKey("")).toThrow();
    expect(() => normalizeKey("/")).toThrow();
    expect(() => normalizeKey("a/../b")).toThrow();
    expect(normalizeKey("/products/a.webp")).toBe("products/a.webp");
  });

  it("fails fast instead of pretending an upload happened", async () => {
    vi.stubEnv("R2_ACCOUNT_ID", "");
    await expect(uploadObject("a.txt", new Uint8Array([1]))).rejects.toMatchObject({
      code: "STORAGE_NOT_CONFIGURED",
    });
    await expect(deleteObject("a.txt")).rejects.toMatchObject({
      code: "STORAGE_NOT_CONFIGURED",
    });
  });
});
