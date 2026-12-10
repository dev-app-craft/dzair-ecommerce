import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  | "neutral"
  | "info"
  | "accent"
  | "success"
  | "warning"
  | "danger";

const TONES: Record<BadgeTone, { wrap: string; dot: string }> = {
  neutral: { wrap: "bg-sunken text-ink", dot: "bg-muted" },
  info: { wrap: "bg-info-weak text-info-text", dot: "bg-info" },
  accent: { wrap: "bg-accent-weak text-accent-text", dot: "bg-accent" },
  success: { wrap: "bg-success-weak text-success-text", dot: "bg-success" },
  warning: { wrap: "bg-warning-weak text-warning-text", dot: "bg-warning" },
  danger: { wrap: "bg-danger-weak text-danger-text", dot: "bg-danger" },
};

export function Badge({
  tone = "neutral",
  children,
  withDot = false,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  withDot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-medium",
        TONES[tone].wrap,
        className,
      )}
    >
      {withDot ? (
        <span className={cn("size-1.5 rounded-full", TONES[tone].dot)} aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}
