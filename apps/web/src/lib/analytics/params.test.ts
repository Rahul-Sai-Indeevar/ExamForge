import { describe, expect, it } from "vitest";
import { analyticsHref, hasAnalyticsFilters, parseAnalyticsFilters } from "./params";

const testId = "5d7d1f7c-2f1d-4a2e-a3c4-1b2c3d4e5f60";

describe("analytics filter parsing", () => {
  it("defaults to all time and ignores malformed test or range values", () => {
    const filters = parseAnalyticsFilters({ test: "not-a-uuid", range: "forever" });

    expect(filters).toEqual({ testId: undefined, range: "all", days: null });
    expect(hasAnalyticsFilters(filters)).toBe(false);
  });

  it("keeps a valid test, range and day count", () => {
    const filters = parseAnalyticsFilters({ test: testId, range: "90" });

    expect(filters).toEqual({ testId, range: "90", days: 90 });
    expect(hasAnalyticsFilters(filters)).toBe(true);
  });

  it("builds stable links and drops defaults", () => {
    const filters = parseAnalyticsFilters({ test: testId, range: "30" });

    expect(analyticsHref(filters)).toBe(`/dashboard/analytics?test=${testId}&range=30`);
    expect(analyticsHref(filters, { range: "all", testId: undefined })).toBe(
      "/dashboard/analytics",
    );
  });
});
