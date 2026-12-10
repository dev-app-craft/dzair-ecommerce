import type { CarrierCode } from "./types";

export type CredentialField = {
  key: string;
  required: boolean;
  secret: boolean;
};

export type CarrierDefinition = {
  code: CarrierCode;
  /** Matches ShippingCompany.slug in the database. */
  slug: CarrierCode;
  name: string;
  docsUrl: string;
  /** Console/webhook screen where the merchant copies its keys. */
  dashboardUrl: string;
  fields: CredentialField[];
};

export const CARRIERS: CarrierDefinition[] = [
  {
    code: "yalidine",
    slug: "yalidine",
    name: "Yalidine",
    docsUrl: "https://api.yalidine.app",
    dashboardUrl: "https://app.yalidine.app",
    fields: [
      { key: "id", required: true, secret: false },
      { key: "token", required: true, secret: true },
      { key: "from_wilaya", required: false, secret: false },
      { key: "webhook_secret", required: false, secret: true },
    ],
  },
  {
    code: "zr-express",
    slug: "zr-express",
    name: "ZR Express",
    docsUrl: "https://procolis.com/api_v1",
    dashboardUrl: "https://procolis.com",
    fields: [
      { key: "token", required: true, secret: true },
      { key: "key", required: true, secret: true },
    ],
  },
  {
    code: "ecotrack",
    slug: "ecotrack",
    name: "Ecotrack",
    docsUrl: "https://ecotrack.dz",
    dashboardUrl: "https://ecotrack.dz",
    fields: [
      { key: "token", required: true, secret: true },
      { key: "domain", required: true, secret: false },
    ],
  },
];

const ALIASES: Record<string, CarrierCode> = {
  yalidine: "yalidine",
  "zr-express": "zr-express",
  zr_express: "zr-express",
  zrexpress: "zr-express",
  procolis: "zr-express",
  ecotrack: "ecotrack",
};

export function carrierBySlug(slug: string): CarrierDefinition | undefined {
  const key = slug.trim().toLowerCase();
  const code = ALIASES[key];
  return code ? CARRIERS.find((carrier) => carrier.code === code) : undefined;
}

export function isCarrierCode(value: string): value is CarrierCode {
  return CARRIERS.some((carrier) => carrier.code === value);
}

export function webhookPath(code: CarrierCode): string {
  return `/api/webhooks/shipping/${code}`;
}
