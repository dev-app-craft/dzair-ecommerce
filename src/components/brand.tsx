import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-8", className)}
      role="img"
      aria-label="Dzair Ecommerce"
    >
      <mask id="dzair-logo-cut">
        <rect width="32" height="32" fill="white" />
        <circle cx="27" cy="16" r="7.5" fill="black" />
      </mask>
      <g transform="rotate(-9 16 16)" opacity="0.35">
        <rect x="6" y="7" width="19" height="21" rx="3.5" fill="var(--accent)" mask="url(#dzair-logo-cut)" />
      </g>
      <g transform="rotate(4 16 16)">
        <rect
          x="7"
          y="4"
          width="19"
          height="21"
          rx="3.5"
          fill="var(--accent)"
          mask="url(#dzair-logo-cut)"
        />
        <path d="M11 8h3v13h-3z" fill="var(--accent-fg)" opacity="0.9" />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-baseline gap-2", className)}>
      <span className="text-md leading-none font-semibold tracking-tight text-ink">DZAIR</span>
      <span className="text-2xs leading-none font-medium tracking-[0.2em] text-muted uppercase">
        Ecommerce
      </span>
    </span>
  );
}

export function Brand({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <Logo />
      {compact ? null : <Wordmark />}
    </span>
  );
}
