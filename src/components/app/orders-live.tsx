"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Radio } from "lucide-react";

export function OrdersLive() {
  const router = useRouter();
  const t = useTranslations("orders.live");
  const [connected, setConnected] = React.useState(false);

  React.useEffect(() => {
    const source = new EventSource("/api/orders/stream");
    source.addEventListener("open", () => setConnected(true));
    source.addEventListener("orders", () => router.refresh());
    source.addEventListener("error", () => setConnected(false));
    return () => source.close();
  }, [router]);

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-muted"
      role="status"
    >
      <Radio
        aria-hidden
        className={connected ? "size-3.5 text-success-text" : "size-3.5 text-muted"}
      />
      {connected ? t("on") : t("connecting")}
    </span>
  );
}
