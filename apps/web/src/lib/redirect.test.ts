import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("keeps safe same-origin paths", () => {
    expect(safeNextPath("/dashboard/attempts")).toBe("/dashboard/attempts");
    expect(safeNextPath("/reset-password")).toBe("/reset-password");
  });

  it("rejects external and protocol-relative targets", () => {
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example/path")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
  });

  it("rejects control characters and empty values", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath("/dashboard\nSet-Cookie: x")).toBe("/dashboard");
    expect(safeNextPath("", "/login")).toBe("/login");
  });
});
