import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getActiveMembership } from "@/server/auth/session";

export const dynamic = "force-dynamic";

const POLL_MS = 5000;

async function storeVersion(storeId: string) {
  const result = await db.order.aggregate({
    where: { storeId },
    _count: { _all: true },
    _max: { updatedAt: true },
  });
  return `${result._count._all}:${result._max.updatedAt?.getTime() ?? 0}`;
}

export async function GET(request: Request) {
  const active = await getActiveMembership();
  if (!active) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const storeId = active.store.id;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let version = "";

      const send = (chunk: string) => {
        if (closed) return;
        controller.enqueue(encoder.encode(chunk));
      };

      const tick = async () => {
        try {
          const next = await storeVersion(storeId);
          if (next !== version) {
            version = next;
            send(`event: orders\ndata: ${next}\n\n`);
          } else {
            send(`: ping\n\n`);
          }
        } catch {
          send(`event: error\ndata: retry\n\n`);
        }
      };

      await tick();
      const timer = setInterval(tick, POLL_MS);
      const stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // already closed by the client
        }
      };

      request.signal.addEventListener("abort", stop);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
