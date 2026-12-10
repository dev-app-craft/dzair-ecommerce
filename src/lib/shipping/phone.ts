/**
 * Algerian mobile normalisation, following shipping-dz's Phone helper: carriers
 * want the local 10-digit form (0X XX XX XX XX), not +213.
 */
export function nationalPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+213")) return `0${digits.slice(4)}`;
  if (digits.startsWith("00213")) return `0${digits.slice(5)}`;
  if (digits.startsWith("213")) return `0${digits.slice(3)}`;
  return digits.replace(/^\+/, "");
}

export function isAlgerianMobile(raw: string): boolean {
  return /^0[5-7]\d{8}$/.test(nationalPhone(raw));
}

/** Procolis/ZR accepts a national mobile in MobileA; Ecotrack and Yalidine too. */
export function carrierPhone(raw: string): string {
  return nationalPhone(raw);
}
