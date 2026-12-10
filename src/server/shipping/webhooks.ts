import { db } from "@/server/db";
import type { OrderStatusValue } from "@/lib/orders";
import { canTransition } from "@/lib/orders";
import { carrierBySlug, openCredentials, parseWebhookEvents, verifyWebhook } from "@/lib/shipping";
import type { CanonicalStatus } from "@/lib/shipping";
import { apiError, apiData } from "@/server/api/http";
import type { NextResponse } from "next/server";

const ORDER_STATUS: Record<CanonicalStatus, OrderStatusValue> = {
  shipped: "SHIPPED",
  delivered: "DELIVERED",
  returned: "RETURNED",
  cancelled: "CANCELLED",
};

const SHIPMENT_STATUS: Record<CanonicalStatus, string> = {
  shipped: "in_transit",
  delivered: "delivered",
  returned: "returned",
  cancelled: "cancelled",
};

export type WebhookResult = { processed: number; ignored: number; accounts: number };

/**
 * Carrier → us. Authentication is per account: the merchant's webhook secret is
 * checked as a shared token or as an HMAC of the raw body, so an unsigned request
 * cannot move an order.
 */
export async function handleCarrierWebhook(
  carrierSlug: string,
  request: Request,
): Promise<NextResponse> {
  const carrier = carrierBySlug(carrierSlug);
  if (!carrier) {
    return apiError(404, "UNKNOWN_CARRIER", `No webhook handler for "${carrierSlug}"`);
  }

  const rawBody = await request.text();
  if (rawBody.length === 0) {
    return apiError(400, "EMPTY_BODY", "Webhook body is empty");
  }

  const accounts = await db.shippingAccount.findMany({
    where: { active: true, company: { slug: carrier.code } },
    include: { company: true },
  });

  const verified = accounts.filter((account) => {
    const secret = openCredentials(account.credentials).webhook_secret ?? "";
    return verifyWebhook(secret, rawBody, request.headers) !== null;
  });

  if (verified.length === 0) {
    return apiError(401, "INVALID_SIGNATURE", "Webhook signature or token does not match a connected account");
  }

  const events = parseWebhookEvents(rawBody);
  const result: WebhookResult = { processed: 0, ignored: 0, accounts: verified.length };

  for (const event of events) {
    if (!event.status) {
      result.ignored += 1;
      continue;
    }

    let touched = false;
    for (const account of verified) {
      const shipment = await db.shipment.findFirst({
        where: { trackingNumber: event.tracking, accountId: account.id },
        include: { order: true },
      });
      if (!shipment) continue;

      const current = shipment.order.status as OrderStatusValue;
      const target: OrderStatusValue = ORDER_STATUS[event.status];
      const shipmentStatus = SHIPMENT_STATUS[event.status];
      const shipmentChanged = shipment.status !== shipmentStatus;

      await db.$transaction(async (tx) => {
        await tx.shipment.update({
          where: { id: shipment.id },
          data: {
            status: shipmentStatus,
            ...(event.status === "delivered" ? { deliveredAt: event.occurredAt ?? new Date() } : {}),
          },
        });

        if (current !== target && canTransition(current, target)) {
          await tx.order.update({
            where: { id: shipment.orderId },
            data: {
              status: target,
              ...(target === "DELIVERED" ? { deliveredAt: event.occurredAt ?? new Date() } : {}),
              ...(target === "CANCELLED" ? { cancelledAt: event.occurredAt ?? new Date() } : {}),
            },
          });
          await tx.orderStatusEvent.create({
            data: {
              orderId: shipment.orderId,
              from: current,
              to: target,
              note: `${carrier.name} ${event.rawStatus || event.status}`,
            },
          });
        }
      });

      touched = true;
      if (shipmentChanged) result.processed += 1;
      else result.ignored += 1;
    }

    if (!touched) result.ignored += 1;
  }

  return apiData(result);
}
