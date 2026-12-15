import { describe, expect, it } from "vitest";
import { credentialsSchema, signUpSchema, usernameSchema } from "./validation";

describe("credentialsSchema", () => {
  it("accepts a valid email and password", () => {
    const result = credentialsSchema.safeParse({
      email: "Student@Example.com ",
      password: "correct-horse",
    });

    expect(result.success).toBe(true);
    expect(result.success && result.data.email).toBe("student@example.com");
  });

  it("rejects an invalid email", () => {
    const result = credentialsSchema.safeParse({ email: "not-an-email", password: "longenough" });

    expect(result.success).toBe(false);
    expect(result.success ? "" : result.error.flatten().fieldErrors.email?.[0]).toMatch(
      /valid email/i,
    );
  });

  it("rejects short passwords", () => {
    const result = credentialsSchema.safeParse({ email: "a@b.com", password: "short" });

    expect(result.success).toBe(false);
    expect(result.success ? "" : result.error.flatten().fieldErrors.password?.[0]).toMatch(
      /at least 8/i,
    );
  });
});

describe("usernameSchema", () => {
  it("accepts letters, numbers and underscores", () => {
    expect(usernameSchema.safeParse("rahul_2026").success).toBe(true);
  });

  it("rejects spaces, dashes and symbols", () => {
    expect(usernameSchema.safeParse("rahul sharma").success).toBe(false);
    expect(usernameSchema.safeParse("rahul-sharma").success).toBe(false);
    expect(usernameSchema.safeParse("rahul!").success).toBe(false);
  });

  it("enforces length limits", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("a".repeat(31)).success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("accepts a complete signup payload", () => {
    const result = signUpSchema.safeParse({
      username: "phase_one",
      email: "phase@example.com",
      password: "a-good-password",
    });

    expect(result.success).toBe(true);
  });
});
