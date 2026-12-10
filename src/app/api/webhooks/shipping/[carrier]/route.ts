import { handleCarrierWebhook } from "@/server/shipping/webhooks";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ carrier: string }> };

/**
 * Carrier callbacks carry no session: authentication is the per-account webhook
 * secret, sent as X-Webhook-Token or as an HMAC-SHA256 signature of the body.
 */
export async function POST(request: Request, context: Context) {
  const { carrier } = await context.params;
  return handleCarrierWebhook(carrier, request);
}
