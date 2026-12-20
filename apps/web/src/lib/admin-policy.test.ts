import { describe, expect, it } from "vitest";
import { isAdminEmail, parseAdminEmails } from "./admin-policy";

describe("admin allowlist", () => {
  it("parses comma, whitespace and semicolon separated emails", () => {
    expect(parseAdminEmails("Owner@Example.com, ops@example.com;owner@example.com")).toEqual([
      "owner@example.com",
      "ops@example.com",
    ]);
  });

  it("matches case-insensitively and ignores missing configuration", () => {
    expect(isAdminEmail("Owner@Example.com", "owner@example.com")).toBe(true);
    expect(isAdminEmail("student@example.com", "owner@example.com")).toBe(false);
    expect(isAdminEmail("owner@example.com", "")).toBe(false);
    expect(isAdminEmail(null, "owner@example.com")).toBe(false);
  });
});
