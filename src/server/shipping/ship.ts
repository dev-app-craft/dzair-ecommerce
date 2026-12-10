import { db } from "@/server/db";
import { canTransition, type OrderStatusValue } from "@/lib/orders";
import { carrierBySlug, createCarrierParcel, openCredentials } from "@/lib/shipping";
import type { DeliveryType, ParcelRequest } from "@/lib/shipping/types";
import { ShippingAdapterError } from "@/lib/shipping/types";

export type ShipmentView = {
  id: string;
  orderId: string;
  accountId: string | null;
  carrier: string | null;
  tracking: string | null;
  labelUrl: string | null;
  status: string;
  cost: number | null;
  sandbox: boolean;
  createdAt: string;
};

export type ShipErrorCode =
  | "ORDER_NOT_FOUND"
  | "ORDER_NOT_CONFIRMED"
  | "ALREADY_SHIPPED"
  | "NO_SHIPPING_ACCOUNT"
  | "INVALID_CREDENTIALS"
  | "CARRIER_REJECTED"
  | "CARRIER_UNREACHABLE"
  | "UNSUPPORTED";

export type ShipResult =
  | { ok: true; shipment: ShipmentView; orderStatus: OrderStatusValue }
  | { ok: false; code: ShipErrorCode; message: string; status: number };

const STATUS_BY_CODE: Record<ShipErrorCode, number> = {
  ORDER_NOT_FOUND: 404,
  ORDER_NOT_CONFIRMED: 409,
  ALREADY_SHIPPED: 409,
  NO_SHIPPING_ACCOUNT: 422,
  INVALID_CREDENTIALS: 422,
  CARRIER_REJECTED: 502,
  CARRIER_UNREACHABLE: 502,
  UNSUPPORTED: 422,
};

function fail(code: ShipErrorCode, message: string): ShipResult {
  return { ok: false, code, message, status: STATUS_BY_CODE[code] };
}

export function toShipmentView(
  shipment: {
    id: string;
    orderId: string;
    accountId: string | null;
    trackingNumber: string | null;
    labelUrl: string | null;
    status: string;
    cost: unknown;
    createdAt: Date;
  },
  carrier: string | null,
  sandbox: boolean,
): ShipmentView {
  return {
    id: shipment.id,
    orderId: shipment.orderId,
    accountId: shipment.accountId,
    carrier,
    tracking: shipment.trackingNumber,
    labelUrl: shipment.labelUrl,
    status: shipment.status,
    cost: shipment.cost === null || shipment.cost === undefined ? null : Number(shipment.cost),
    sandbox,
    createdAt: shipment.createdAt.toISOString(),
  };
}

function productList(items: { name: string; quantity: number }[]): string {
  return items.map((item) => `${item.name} ×${item.quantity}`).join(" | ").slice(0, 500);
}

/**
 * Pushes a confirmed order to the selected carrier, stores the tracking number and
 * label URL, and moves the order to SHIPPED with a status event — all in one step.
 */
export async function createShipmentForOrder(input: {
  storeId: string;
  userId: string;
  orderId: string;
  accountId?: string;
  deliveryType?: DeliveryType;
  note?: string;
  fetchImpl?: typeof fetch;
}): Promise<ShipResult> {
  const order = await db.order.findFirst({
    where: { id: input.orderId, storeId: input.storeId },
    include: {
      items: true,
      shipment: true,
      store: { include: { settings: true } },
    },
  });
  if (!order) return fail("ORDER_NOT_FOUND", "Order not found");
  if (order.shipment) return fail("ALREADY_SHIPPED", "This order already has a shipment");

  const status = order.status as OrderStatusValue;
  if (status !== "CONFIRMED") {
    return fail("ORDER_NOT_CONFIRMED", `Only confirmed orders can be shipped (order is ${status})`);
  }

  const account = input.accountId
    ? await db.shippingAccount.findFirst({
        where: { id: input.accountId, storeId: input.storeId, active: true },
        include: { company: true },
      })
    : await db.shippingAccount.findFirst({
        where: { storeId: input.storeId, active: true },
        include: { company: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      });
  if (!account) {
    return fail("NO_SHIPPING_ACCOUNT", "Connect a carrier account before shipping this order");
  }

  const carrier = carrierBySlug(account.company.slug);
  if (!carrier) return fail("UNSUPPORTED", `Unsupported carrier "${account.company.slug}"`);

  const credentials = openCredentials(account.credentials);
  const prefix = order.store.settings?.orderPrefix ?? "DZ";
  const parcel: ParcelRequest = {
    orderId: order.id,
    reference: `${prefix}-${String(order.number).padStart(4, "0")}`,
    customerName: order.customerName,
    phone: order.customerPhone,
    address: order.addressLine,
    wilayaCode: order.wilayaCode,
    commune: order.commune,
    total: Number(order.total),
    productList: productList(order.items),
    weight: Math.max(0.5, order.items.reduce((sum, item) => sum + item.quantity, 0) * 0.5),
    deliveryType: input.deliveryType ?? "home",
    note: input.note ?? order.note ?? undefined,
    fromWilayaName: credentials.from_wilaya || undefined,
  };

  let created;
  try {
    created = await createCarrierParcel(carrier.code, credentials, parcel, input.fetchImpl);
  } catch (error) {
    if (error instanceof ShippingAdapterError) {
      const code: ShipErrorCode =
        error.code === "INVALID_CREDENTIALS" || error.code === "UNSUPPORTED"
          ? error.code
          : error.code === "CARRIER_UNREACHABLE"
            ? "CARRIER_UNREACHABLE"
            : "CARRIER_REJECTED";
      return fail(code, error.message);
    }
    return fail("CARRIER_REJECTED", error instanceof Error ? error.message : "The carrier rejected the parcel");
  }

  try {
    const { shipment, nextStatus } = await db.$transaction(async (tx) => {
      const createdShipment = await tx.shipment.create({
        data: {
          orderId: order.id,
          accountId: account.id,
          trackingNumber: created.tracking,
          labelUrl: created.labelUrl,
          status: "in_transit",
          cost: created.cost,
        },
      });

      const next: OrderStatusValue = canTransition(status, "SHIPPED") ? "SHIPPED" : status;

      if (next !== status) {
        await tx.order.update({ where: { id: order.id }, data: { status: next } });
        await tx.orderStatusEvent.create({
          data: {
            orderId: order.id,
            from: status,
            to: next,
            note: `${carrier.name} ${created.tracking}`,
            userId: input.userId,
          },
        });
      }

      return { shipment: createdShipment, nextStatus: next };
    });

    return {
      ok: true,
      shipment: toShipmentView(shipment, carrier.code, created.sandbox),
      orderStatus: nextStatus,
    };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") return fail("ALREADY_SHIPPED", "This order already has a shipment");
    throw error;
  }
}
