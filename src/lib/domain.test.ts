import { describe, expect, it } from "vitest";
import {
  formatMoney,
  formatNumber,
  initials,
  orderNumber,
  relativeTime,
  toAppLocale,
} from "@/lib/format";
import {
  ORDER_STATUSES,
  canTransition,
  isTerminal,
  nextStatuses,
} from "@/lib/orders";
import { WILAYAS, wilayaName } from "@/lib/wilayas";
import { PASSWORD_MIN_LENGTH, hashPassword, passwordProblems, verifyPassword } from "@/server/auth/password";
import { LOGIN_LIMIT, clearRateLimit, rateLimit } from "@/server/auth/rate-limit";

describe("money formatting", () => {
  it("drops decimals for whole amounts", () => {
    expect(formatMoney(8900, "fr")).toContain("8");
    expect(formatMoney(8900, "fr")).toContain("900");
  });

  it("keeps two decimals for fractional amounts", () => {
    expect(formatMoney(12.5, "en")).toMatch(/12[.,]5/);
  });

  it("returns a dash for unparseable input", () => {
    expect(formatMoney("not-a-number", "ar")).toBe("—");
    expect(formatMoney(Number.NaN, "en")).toBe("—");
  });

  it("keeps digits latin in the arabic locale", () => {
    const formatted = formatNumber(2024, "ar");
    expect(formatted).not.toMatch(/[\u0660-\u0669]/);
    expect(formatted.replace(/[^0-9]/g, "")).toBe("2024");
  });
});

describe("locale helpers", () => {
  it("falls back to arabic for unknown locales", () => {
    expect(toAppLocale("de")).toBe("ar");
    expect(toAppLocale(undefined)).toBe("ar");
    expect(toAppLocale("fr")).toBe("fr");
    expect(toAppLocale("en")).toBe("en");
  });
});

describe("order numbers", () => {
  it("pads to four digits", () => {
    expect(orderNumber("DZ", 1)).toBe("DZ-0001");
    expect(orderNumber("DZ", 12345)).toBe("DZ-12345");
  });
});

describe("relative time", () => {
  const now = new Date("2026-12-09T12:00:00Z");

  it("describes past and future dates", () => {
    const threeDaysAgo = new Date("2026-12-06T12:00:00Z");
    expect(relativeTime(threeDaysAgo, "en", now)).toMatch(/3 days/);
    const inTwoHours = new Date("2026-12-09T14:00:00Z");
    expect(relativeTime(inTwoHours, "en", now)).toMatch(/2 hours/);
  });
});

describe("initials", () => {
  it("uses at most two words", () => {
    expect(initials("  Amine  Benali ")).toBe("AB");
    expect(initials("Dzair")).toBe("D");
  });
});

describe("order status machine", () => {
  it("allows only the declared transitions", () => {
    expect(canTransition("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransition("PENDING", "DELIVERED")).toBe(false);
    expect(canTransition("DELIVERED", "SHIPPED")).toBe(false);
  });

  it("marks returned and cancelled as terminal", () => {
    expect(isTerminal("RETURNED")).toBe(true);
    expect(isTerminal("CANCELLED")).toBe(true);
    expect(isTerminal("PENDING")).toBe(false);
  });

  it("reaches every status from a non-terminal one or is terminal itself", () => {
    for (const status of ORDER_STATUSES) {
      const targets = nextStatuses(status);
      for (const target of targets) {
        expect(ORDER_STATUSES).toContain(target);
      }
      expect(isTerminal(status)).toBe(targets.length === 0);
    }
  });

  it("returns a copy so callers cannot mutate the transition table", () => {
    const targets = nextStatuses("PENDING");
    targets.push("DELIVERED");
    expect(nextStatuses("PENDING")).not.toContain("DELIVERED");
  });
});

describe("wilayas", () => {
  it("lists the 58 wilayas with unique codes", () => {
    expect(WILAYAS).toHaveLength(58);
    expect(new Set(WILAYAS.map((w) => w.code)).size).toBe(58);
  });

  it("resolves names in arabic and latin, padding the code", () => {
    expect(wilayaName("16", "ar")).toBe("الجزائر");
    expect(wilayaName("16", "fr")).toBe("Alger");
    expect(wilayaName("9", "en")).toBe("Blida");
    expect(wilayaName("99", "ar")).toBe("99");
  });
});

describe("password policy", () => {
  it("rejects short passwords", () => {
    expect(passwordProblems("a1")).toBe("tooShort");
    expect(passwordProblems("a".repeat(PASSWORD_MIN_LENGTH - 1))).toBe("tooShort");
  });

  it("requires a letter and a digit", () => {
    expect(passwordProblems("abcdefghij")).toBe("needsLetterDigit");
    expect(passwordProblems("1234567890")).toBe("needsLetterDigit");
    expect(passwordProblems("dzair2026")).toBeNull();
    expect(passwordProblems("جزائر2026")).toBeNull();
  });

  it("verifies a hash and rejects a wrong password", async () => {
    const hash = await hashPassword("dzair2026");
    expect(hash.startsWith("$argon2")).toBe(true);
    await expect(verifyPassword(hash, "dzair2026")).resolves.toBe(true);
    await expect(verifyPassword(hash, "dzair2027")).resolves.toBe(false);
    await expect(verifyPassword("not-a-hash", "dzair2026")).resolves.toBe(false);
  });
});

describe("rate limiter", () => {
  it("allows up to the limit then blocks inside the window", () => {
    const start = 1_000_000;
    const key = `test-${Math.random()}`;
    for (let i = 0; i < LOGIN_LIMIT.limit; i += 1) {
      expect(rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start).ok).toBe(true);
    }
    const blocked = rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start + 1);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets after the window passes", () => {
    const key = `test-${Math.random()}`;
    const start = 2_000_000;
    for (let i = 0; i < LOGIN_LIMIT.limit; i += 1) {
      rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start);
    }
    const after = rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start + LOGIN_LIMIT.windowMs + 1);
    expect(after.ok).toBe(true);
  });

  it("clears the counter for a key after a successful sign-in", () => {
    const key = `test-${Math.random()}`;
    const start = 3_000_000;
    for (let i = 0; i < LOGIN_LIMIT.limit; i += 1) {
      rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start);
    }
    expect(rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start).ok).toBe(false);
    clearRateLimit(key);
    expect(rateLimit(key, LOGIN_LIMIT.limit, LOGIN_LIMIT.windowMs, start).ok).toBe(true);
  });
});
