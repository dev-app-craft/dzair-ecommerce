const ARABIC_MAP: Record<string, string> = {
  ء: "a", آ: "a", أ: "a", إ: "i", ا: "a", ب: "b", ت: "t", ث: "th", ج: "j",
  ح: "h", خ: "kh", د: "d", ذ: "dh", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s",
  ض: "d", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k", ل: "l",
  م: "m", ن: "n", ه: "h", و: "w", ي: "y", ى: "a", ة: "a", ئ: "y", ؤ: "w", لا: "la",
};

export function slugify(input: string): string {
  const transliterated = [...input.toLowerCase()]
    .map((char) => ARABIC_MAP[char] ?? char)
    .join("");

  return transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function withSuffix(base: string, attempt: number): string {
  if (attempt <= 1) return base;
  const suffix = `-${attempt}`;
  return `${base.slice(0, 60 - suffix.length)}${suffix}`;
}

export function fallbackSlug(id: string): string {
  return `p-${id.slice(0, 8)}`;
}
