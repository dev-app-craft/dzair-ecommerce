import { headers } from "next/headers";

export async function assertSameOrigin(): Promise<void> {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (!origin) return;

  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  if (!host) throw new Error("missing-host");

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new Error("invalid-origin");
  }
  if (originHost !== host) throw new Error("cross-origin-request");
}
