export const CARRIER_CODES = ["yalidine", "zr-express", "ecotrack"] as const;

export type CarrierCode = (typeof CARRIER_CODES)[number];

export type DeliveryType = "home" | "desk";

/** Carrier-agnostic parcel order, mirroring shipping-dz's ParcelRequest. */
export type ParcelRequest = {
  /** Stable reference sent to the carrier (our order id). */
  orderId: string;
  /** Human reference shown on labels, e.g. DZ-0031. */
  reference: string;
  customerName: string;
  phone: string;
  address: string;
  /** Two-digit Algerian wilaya code, "01".."58". */
  wilayaCode: string;
  commune: string;
  /** Cash-on-delivery amount in DZD. */
  total: number;
  productList: string;
  weight: number;
  deliveryType: DeliveryType;
  note?: string;
  /** Origin wilaya (Latin name); defaults to the account's configured origin. */
  fromWilayaName?: string;
};

export type ParcelResult = {
  tracking: string;
  labelUrl: string | null;
  cost: number | null;
  sandbox: boolean;
  raw: unknown;
};

export type Credentials = Record<string, string>;

export type ConnectionResult = {
  ok: boolean;
  message: string;
  sandbox: boolean;
};

export type AdapterInput = {
  credentials: Credentials;
  fetchImpl?: typeof fetch;
};

export type CarrierAdapter = {
  code: CarrierCode;
  testConnection(input: AdapterInput): Promise<ConnectionResult>;
  createParcel(input: AdapterInput, parcel: ParcelRequest): Promise<ParcelResult>;
  labelUrl(input: AdapterInput, tracking: string): string | null;
};

export class ShippingAdapterError extends Error {
  readonly code:
    | "INVALID_CREDENTIALS"
    | "CARRIER_REJECTED"
    | "CARRIER_UNREACHABLE"
    | "UNSUPPORTED";

  constructor(code: ShippingAdapterError["code"], message: string) {
    super(message);
    this.name = "ShippingAdapterError";
    this.code = code;
  }
}
