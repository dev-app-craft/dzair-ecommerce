export type AppLocale = "ar" | "fr" | "en";

const INTL_LOCALE: Record<AppLocale, string> = {
  ar: "ar-DZ-u-nu-latn",
  fr: "fr-DZ",
  en: "en-DZ",
};

export function toAppLocale(value: string | undefined): AppLocale {
  return value === "fr" || value === "en" ? value : "ar";
}

export function formatMoney(
  amount: number | string,
  locale: AppLocale = "ar",
  currency = "DZD",
  options: { compact?: boolean } = {},
): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: "currency",
    currency,
    maximumFractionDigits: options.compact || value % 1 === 0 ? 0 : 2,
    notation: options.compact ? "compact" : "standard",
  }).format(value);
}

export function formatNumber(value: number, locale: AppLocale = "ar"): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}

export function formatDate(
  value: Date | string,
  locale: AppLocale = "ar",
  style: "short" | "medium" | "long" = "medium",
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: style === "short" ? "short" : style === "long" ? "long" : "medium",
    timeZone: "Africa/Algiers",
  }).format(date);
}

export function formatDateTime(value: Date | string, locale: AppLocale = "ar"): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Africa/Algiers",
  }).format(date);
}

export function relativeTime(
  value: Date | string,
  locale: AppLocale = "ar",
  now: Date = new Date(),
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const diffMs = date.getTime() - now.getTime();
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: "auto" });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31536000000],
    ["month", 2592000000],
    ["day", 86400000],
    ["hour", 3600000],
    ["minute", 60000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diffMs / ms), unit);
  }
  return rtf.format(Math.round(diffMs / 1000), "second");
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("");
}

export function orderNumber(prefix: string, number: number): string {
  return `${prefix}-${String(number).padStart(4, "0")}`;
}
