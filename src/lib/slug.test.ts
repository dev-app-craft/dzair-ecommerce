import { describe, expect, it } from "vitest";
import { fallbackSlug, slugify, withSuffix } from "@/lib/slug";

describe("slugify", () => {
  it("lowercases and hyphenates latin names", () => {
    expect(slugify("Djellaba  Femme – Été")).toBe("djellaba-femme-ete");
    expect(slugify("T-Shirt  100% cotton")).toBe("t-shirt-100-cotton");
  });

  it("transliterates arabic names", () => {
    expect(slugify("قندورة صيفية")).toBe("qndwra-syfya");
    expect(slugify("عطر")).toBe("atr");
  });

  it("never returns leading, trailing or doubled hyphens", () => {
    const slug = slugify("  -- مرحبا --  ");
    expect(slug).not.toMatch(/^-|-$|--/);
  });

  it("caps the length at 60 characters", () => {
    expect(slugify("a".repeat(200)).length).toBeLessThanOrEqual(60);
  });
});

describe("slug helpers", () => {
  it("keeps the first attempt unchanged and suffixes later ones", () => {
    expect(withSuffix("chemise", 1)).toBe("chemise");
    expect(withSuffix("chemise", 2)).toBe("chemise-2");
    expect(withSuffix("x".repeat(60), 12).length).toBeLessThanOrEqual(60);
  });

  it("derives a stable fallback from an id", () => {
    expect(fallbackSlug("clx1234567890")).toBe("p-clx12345");
  });
});
