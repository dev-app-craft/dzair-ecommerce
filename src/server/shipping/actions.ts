"use server";

import { revalidatePath } from "next/cache";
import { getActiveMembership, verifyCsrf } from "@/server/auth/session";
import { assertSameOrigin } from "@/server/auth/origin";
import { can } from "@/server/auth/rbac";
import {
  connectCarrierAccount,
  disconnectCarrierAccount,
  testAccountConnection,
  updateCarrierAccount,
} from "@/server/shipping/accounts";
import { createShipmentForOrder } from "@/server/shipping/ship";
import type { DeliveryType } from "@/lib/shipping/types";

export type ShippingAccountState = {
  success?: boolean;
  error?:
    | "generic"
    | "forbidden"
    | "notFound"
    | "validation"
    | "connection"
    | "unknownCarrier";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Shown once, right after connecting, so the merchant can paste it into the carrier portal. */
  webhookSecret?: string;
  accountId?: string;
};

export type ShipOrderState = {
  success?: boolean;
  error?:
    | "generic"
    | "forbidden"
    | "notFound"
    | "notConfirmed"
    | "alreadyShipped"
    | "noAccount"
    | "carrier";
  message?: string;
  tracking?: string;
  labelUrl?: string | null;
};

function readCredentials(formData: FormData): Record<string, string> {
  const credentials: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("cred_") || typeof value !== "string") continue;
    credentials[key.slice(5)] = value;
  }
  if (formData.get("sandbox") === "on") credentials.sandbox = "true";
  return credentials;
}

export async function connectShippingAccount(
  _prev: ShippingAccountState,
  formData: FormData,
): Promise<ShippingAccountState> {
  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic" };
  }
  if (!(await verifyCsrf(formData))) return { error: "generic" };

  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "shipping:write")) return { error: "forbidden" };

  const carrier = String(formData.get("carrier") ?? "");
  const result = await connectCarrierAccount({
    storeId: active.store.id,
    slug: carrier,
    credentials: readCredentials(formData),
    isDefault: formData.get("isDefault") === "on",
  });

  if (!result.ok) {
    if (result.code === "UNKNOWN_CARRIER") return { error: "unknownCarrier" };
    if (result.code === "VALIDATION_ERROR") {
      return { error: "validation", fieldErrors: result.fields, message: result.message };
    }
    return { error: "connection", message: result.message };
  }

  revalidatePath("/dashboard/shipping");
  return {
    success: true,
    accountId: result.account.id,
    webhookSecret: result.webhookSecret ?? undefined,
  };
}

export async function testShippingAccount(
  accountId: string,
  _prev: ShippingAccountState,
  formData: FormData,
): Promise<ShippingAccountState> {
  if (!(await verifyCsrf(formData))) return { error: "generic" };
  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "shipping:write")) return { error: "forbidden" };

  const result = await testAccountConnection(active.store.id, accountId);
  if (!result) return { error: "notFound" };
  if (!result.ok) return { error: "connection", message: result.message };
  revalidatePath("/dashboard/shipping");
  return { success: true, message: result.message, accountId };
}

export async function toggleShippingAccount(
  accountId: string,
  _prev: ShippingAccountState,
  formData: FormData,
): Promise<ShippingAccountState> {
  if (!(await verifyCsrf(formData))) return { error: "generic" };
  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "shipping:write")) return { error: "forbidden" };

  const makeDefault = formData.get("isDefault") === "on";
  const result = await updateCarrierAccount({
    storeId: active.store.id,
    id: accountId,
    isDefault: makeDefault,
  });
  if (!result) return { error: "notFound" };
  if (!result.ok) return { error: "validation", message: result.message };
  revalidatePath("/dashboard/shipping");
  return { success: true, accountId };
}

export async function disconnectShippingAccount(
  accountId: string,
  _prev: ShippingAccountState,
  formData: FormData,
): Promise<ShippingAccountState> {
  if (!(await verifyCsrf(formData))) return { error: "generic" };
  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "shipping:write")) return { error: "forbidden" };

  const result = await disconnectCarrierAccount(active.store.id, accountId);
  if (!result) return { error: "notFound" };
  revalidatePath("/dashboard/shipping");
  return { success: true, accountId };
}

export async function shipOrder(
  orderId: string,
  _prev: ShipOrderState,
  formData: FormData,
): Promise<ShipOrderState> {
  try {
    await assertSameOrigin();
  } catch {
    return { error: "generic" };
  }
  if (!(await verifyCsrf(formData))) return { error: "generic" };

  const active = await getActiveMembership();
  if (!active) return { error: "forbidden" };
  if (!can(active.membership.role, "orders:write")) return { error: "forbidden" };

  const deliveryType: DeliveryType = formData.get("deliveryType") === "desk" ? "desk" : "home";
  const accountId = String(formData.get("accountId") ?? "") || undefined;

  const result = await createShipmentForOrder({
    storeId: active.store.id,
    userId: active.user.id,
    orderId,
    accountId,
    deliveryType,
  });

  if (!result.ok) {
    switch (result.code) {
      case "ORDER_NOT_FOUND":
        return { error: "notFound" };
      case "ORDER_NOT_CONFIRMED":
        return { error: "notConfirmed" };
      case "ALREADY_SHIPPED":
        return { error: "alreadyShipped" };
      case "NO_SHIPPING_ACCOUNT":
        return { error: "noAccount" };
      case "CARRIER_REJECTED":
      case "CARRIER_UNREACHABLE":
      case "INVALID_CREDENTIALS":
      case "UNSUPPORTED":
        return { error: "carrier", message: result.message };
      default:
        return { error: "generic" };
    }
  }

  revalidatePath("/dashboard/orders");
  revalidatePath(`/dashboard/orders/${orderId}`);
  revalidatePath("/dashboard/shipping");
  return {
    success: true,
    tracking: result.shipment.tracking ?? undefined,
    labelUrl: result.shipment.labelUrl,
  };
}
