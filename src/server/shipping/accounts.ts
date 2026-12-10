import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { can, type Permission } from "@/server/auth/rbac";
import {
  CARRIERS,
  carrierBySlug,
  generateWebhookSecret,
  isSandboxCredentials,
  missingCredentialFields,
  openCredentials,
  sealCredentials,
  testCarrierConnection,
  webhookPath,
} from "@/lib/shipping";
import { maskSecret } from "@/lib/shipping/crypto";
import type { CarrierCode, Credentials } from "@/lib/shipping/types";

export type AccountField = {
  key: string;
  label: string;
  required: boolean;
  secret: boolean;
  hint: string;
};

export type AccountSummary = {
  id: string;
  carrier: CarrierCode;
  companyName: string;
  active: boolean;
  sandbox: boolean;
  isDefault: boolean;
  fields: AccountField[];
  webhookUrl: string;
};

export type IntegrationsView = {
  accounts: AccountSummary[];
  carriers: {
    code: CarrierCode;
    name: string;
    docsUrl: string;
    connected: boolean;
    fields: { key: string; required: boolean; secret: boolean }[];
  }[];
};

function absolutePath(path: string): string {
  const base = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  return `${base}${path}`;
}

export function summarizeAccount(account: {
  id: string;
  company: { name: string; slug: string };
  credentials: unknown;
  active: boolean;
  isDefault: boolean;
}): AccountSummary | null {
  const carrier = carrierBySlug(account.company.slug);
  if (!carrier) return null;
  const credentials = openCredentials(account.credentials);
  return {
    id: account.id,
    carrier: carrier.code,
    companyName: account.company.name,
    active: account.active,
    sandbox: isSandboxCredentials(credentials),
    isDefault: account.isDefault,
    fields: carrier.fields.map((field) => ({
      key: field.key,
      label: field.key,
      required: field.required,
      secret: field.secret,
      hint: maskSecret(credentials[field.key] ?? ""),
    })),
    webhookUrl: absolutePath(webhookPath(carrier.code)),
  };
}

export async function listIntegrations(storeId: string): Promise<IntegrationsView> {
  const accounts = await db.shippingAccount.findMany({
    where: { storeId },
    include: { company: true },
    orderBy: { createdAt: "asc" },
  });
  const summaries = accounts
    .map((account) => summarizeAccount(account))
    .filter((account): account is AccountSummary => account !== null);
  return {
    accounts: summaries,
    carriers: CARRIERS.map((carrier) => ({
      code: carrier.code,
      name: carrier.name,
      docsUrl: carrier.docsUrl,
      connected: summaries.some((account) => account.carrier === carrier.code && account.active),
      fields: carrier.fields.map((field) => ({ key: field.key, required: field.required, secret: field.secret })),
    })),
  };
}

export function canManageShipping(role: string): boolean {
  return can(role as Parameters<typeof can>[0], "shipping:write" as Permission);
}

function cleanCredentials(input: Record<string, unknown> | undefined): Credentials {
  const out: Credentials = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    if (!/^[a-z0-9_]{1,40}$/i.test(key)) continue;
    if (key === "webhook_secret") continue;
    if (typeof value === "string") out[key] = value.trim();
  }
  const sandbox = out.sandbox?.toLowerCase();
  if (sandbox === "true" || sandbox === "false") out.sandbox = sandbox;
  else delete out.sandbox;
  return out;
}

export type ConnectFailure = {
  ok: false;
  code: "UNKNOWN_CARRIER" | "VALIDATION_ERROR" | "CONNECTION_FAILED";
  message: string;
  fields?: Record<string, string>;
};

export type ConnectSuccess = {
  ok: true;
  account: AccountSummary;
  /** Returned once, so the merchant can paste it into the carrier portal. */
  webhookSecret: string | null;
};

async function ensureCompany(slug: CarrierCode, name: string): Promise<string> {
  const company = await db.shippingCompany.upsert({
    where: { slug },
    create: { slug, name, apiType: "api" },
    update: {},
  });
  return company.id;
}

export async function connectCarrierAccount(input: {
  storeId: string;
  slug: string;
  credentials: Record<string, unknown> | undefined;
  isDefault: boolean;
  skipTest?: boolean;
}): Promise<ConnectSuccess | ConnectFailure> {
  const carrier = carrierBySlug(input.slug);
  if (!carrier) {
    return { ok: false, code: "UNKNOWN_CARRIER", message: `Unknown carrier "${input.slug}"` };
  }

  const companyId = await ensureCompany(carrier.code, carrier.name);
  const existing = await db.shippingAccount.findUnique({
    where: { storeId_companyId: { storeId: input.storeId, companyId } },
  });

  const provided = cleanCredentials(input.credentials);
  const merged = { ...openCredentials(existing?.credentials), ...provided };

  const missing = missingCredentialFields(carrier.code, merged);
  if (missing.length > 0) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Carrier credentials are incomplete",
      fields: Object.fromEntries(missing.map((key) => [key, "required"])),
    };
  }

  if (!input.skipTest) {
    const test = await testCarrierConnection(carrier.code, merged);
    if (!test.ok) {
      return {
        ok: false,
        code: "CONNECTION_FAILED",
        message: test.message,
        fields: { credentials: test.message },
      };
    }
  }

  const existingSecret = openCredentials(existing?.credentials).webhook_secret;
  const webhookSecret = existingSecret || generateWebhookSecret();
  const sealed = sealCredentials({ ...merged, webhook_secret: webhookSecret });

  const account = await db.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.shippingAccount.updateMany({
        where: { storeId: input.storeId, isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.shippingAccount.upsert({
      where: { storeId_companyId: { storeId: input.storeId, companyId } },
      create: {
        storeId: input.storeId,
        companyId,
        credentials: sealed,
        isDefault: input.isDefault,
        active: true,
      },
      update: { credentials: sealed, active: true, isDefault: input.isDefault || undefined },
      include: { company: true },
    });
  });

  const summary = summarizeAccount(account);
  if (!summary) return { ok: false, code: "UNKNOWN_CARRIER", message: "Unknown carrier" };
  return { ok: true, account: summary, webhookSecret: existingSecret ? null : webhookSecret };
}

export async function updateCarrierAccount(input: {
  storeId: string;
  id: string;
  credentials?: Record<string, unknown>;
  active?: boolean;
  isDefault?: boolean;
}): Promise<{ ok: true; account: AccountSummary } | ConnectFailure | null> {
  const account = await db.shippingAccount.findFirst({
    where: { id: input.id, storeId: input.storeId },
    include: { company: true },
  });
  if (!account) return null;

  const carrier = carrierBySlug(account.company.slug);
  if (!carrier) return { ok: false, code: "UNKNOWN_CARRIER", message: "Unknown carrier" };

  let sealed: Prisma.InputJsonValue = (account.credentials ?? {}) as Prisma.InputJsonValue;
  if (input.credentials) {
    const merged = { ...openCredentials(account.credentials), ...cleanCredentials(input.credentials) };
    const missing = missingCredentialFields(carrier.code, merged);
    if (missing.length > 0) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: "Carrier credentials are incomplete",
        fields: Object.fromEntries(missing.map((key) => [key, "required"])),
      };
    }
    const test = await testCarrierConnection(carrier.code, merged);
    if (!test.ok) {
      return { ok: false, code: "CONNECTION_FAILED", message: test.message, fields: { credentials: test.message } };
    }
    sealed = sealCredentials(merged);
  }

  const updated = await db.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.shippingAccount.updateMany({
        where: { storeId: input.storeId, isDefault: true, NOT: { id: account.id } },
        data: { isDefault: false },
      });
    }
    return tx.shippingAccount.update({
      where: { id: account.id },
      data: {
        credentials: sealed,
        ...(input.active === undefined ? {} : { active: input.active }),
        ...(input.isDefault === undefined ? {} : { isDefault: input.isDefault }),
      },
      include: { company: true },
    });
  });

  const summary = summarizeAccount(updated);
  if (!summary) return { ok: false, code: "UNKNOWN_CARRIER", message: "Unknown carrier" };
  return { ok: true, account: summary };
}

/**
 * Accounts that already shipped parcels cannot be deleted without orphaning
 * tracking history, so they are disconnected instead (secrets wiped, inactive).
 */
export async function disconnectCarrierAccount(
  storeId: string,
  id: string,
): Promise<{ ok: true; soft: boolean } | null> {
  const account = await db.shippingAccount.findFirst({
    where: { id, storeId },
    include: { _count: { select: { shipments: true } } },
  });
  if (!account) return null;

  if (account._count.shipments > 0) {
    await db.shippingAccount.update({
      where: { id: account.id },
      data: { active: false, isDefault: false, credentials: sealCredentials({}) },
    });
    return { ok: true, soft: true };
  }

  await db.shippingAccount.delete({ where: { id: account.id } });
  return { ok: true, soft: false };
}

export async function testAccountConnection(
  storeId: string,
  id: string,
): Promise<{ ok: boolean; message: string; sandbox: boolean } | null> {
  const account = await db.shippingAccount.findFirst({
    where: { id, storeId },
    include: { company: true },
  });
  if (!account) return null;
  const carrier = carrierBySlug(account.company.slug);
  if (!carrier) return { ok: false, message: "UNKNOWN_CARRIER", sandbox: false };
  return testCarrierConnection(carrier.code, openCredentials(account.credentials));
}

export function rotateWebhookSecret(): string {
  return `whsec_${randomBytes(18).toString("hex")}`;
}

export async function getDefaultAccount(storeId: string) {
  return db.shippingAccount.findFirst({
    where: { storeId, active: true },
    include: { company: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function listAccountSummaries(storeId: string): Promise<AccountSummary[]> {
  const accounts = await db.shippingAccount.findMany({
    where: { storeId },
    include: { company: true },
    orderBy: { createdAt: "asc" },
  });
  return accounts
    .map((account) => summarizeAccount(account))
    .filter((account): account is AccountSummary => account !== null);
}
