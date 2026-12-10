import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function KpiStat({
  label,
  value,
  hint,
  delta,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  delta?: { value: number; label: string };
  icon?: ReactNode;
  className?: string;
}) {
  const positive = (delta?.value ?? 0) >= 0;
  return (
    <div className={cn("surface-card flex flex-col gap-3 p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted">{label}</span>
        {icon ? (
          <span
            className="flex size-8 items-center justify-center rounded-sm bg-sunken text-muted"
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="nums text-2xl font-semibold leading-none text-ink">{value}</div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {delta ? (
          <span
            className={cn(
              "nums inline-flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 font-medium",
              positive ? "bg-success-weak text-success-text" : "bg-danger-weak text-danger-text",
            )}
          >
            {positive ? (
              <ArrowUpRight className="size-3" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="size-3" aria-hidden="true" />
            )}
            {delta.label}
          </span>
        ) : null}
        {hint ? <span>{hint}</span> : null}
      </div>
    </div>
  );
}
