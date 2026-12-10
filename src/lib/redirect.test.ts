import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("keeps an internal path with its query string", () => {
    expect(safeNextPath("/en/dashboard/shipping?page=2")).toBe(
      "/en/dashboard/shipping?page=2",
    );
  });

  it("rejects absolute URLs", () => {
    expect(safeNextPath("https://example.com/evil")).toBeNull();
  });

  it("rejects protocol-relative URLs", () => {
    expect(safeNextPath("//example.com/evil")).toBeNull();
  });

  it("rejects backslash tricks", () => {
    expect(safeNextPath("/\\example.com")).toBeNull();
  });

  it("rejects empty and non-string values", () => {
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(42)).toBeNull();
  });

  it("rejects relative paths that do not start at the root", () => {
    expect(safeNextPath("dashboard/orders")).toBeNull();
  });
});
