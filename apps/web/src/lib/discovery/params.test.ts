import { describe, expect, it } from "vitest";
import {
  discoverHref,
  durationMatchesBucket,
  hasDiscoverFilters,
  parseDiscoverFilters,
  questionCountMatchesBucket,
} from "./params";

describe("discover filter parsing", () => {
  it("defaults to newest for a blank search and relevance for a query", () => {
    expect(parseDiscoverFilters({}).sort).toBe("newest");
    expect(parseDiscoverFilters({ q: "physics" }).sort).toBe("relevance");
  });

  it("normalises unknown values and bounds the page", () => {
    const filters = parseDiscoverFilters({
      q: "  physics  ",
      difficulty: "impossible",
      duration: "forever",
      questions: "some",
      sort: "random",
      page: "999",
    });

    expect(filters.q).toBe("physics");
    expect(filters.difficulty).toBe("");
    expect(filters.duration).toBe("");
    expect(filters.questions).toBe("");
    expect(filters.sort).toBe("relevance");
    expect(filters.page).toBe(100);
  });

  it("keeps supported filters and reports active state", () => {
    const filters = parseDiscoverFilters({
      exam: "CBSE",
      subject: "Physics",
      difficulty: "hard",
      language: "en",
      tag: "kinematics",
      duration: "30-60",
      questions: "20-50",
      sort: "popular",
      page: "2",
    });

    expect(filters).toMatchObject({
      examType: "CBSE",
      subject: "Physics",
      difficulty: "hard",
      language: "en",
      tag: "kinematics",
      duration: "30-60",
      questions: "20-50",
      sort: "popular",
      page: 2,
    });
    expect(hasDiscoverFilters(filters)).toBe(true);
    expect(hasDiscoverFilters(parseDiscoverFilters({}))).toBe(false);
  });
});

describe("discover buckets", () => {
  it("matches duration boundaries", () => {
    expect(durationMatchesBucket(20, "under-30")).toBe(true);
    expect(durationMatchesBucket(30, "under-30")).toBe(false);
    expect(durationMatchesBucket(30, "30-60")).toBe(true);
    expect(durationMatchesBucket(60, "60-120")).toBe(false);
    expect(durationMatchesBucket(61, "60-120")).toBe(true);
    expect(durationMatchesBucket(121, "120-plus")).toBe(true);
    expect(durationMatchesBucket(90, "")).toBe(true);
  });

  it("matches question count boundaries", () => {
    expect(questionCountMatchesBucket(19, "under-20")).toBe(true);
    expect(questionCountMatchesBucket(20, "20-50")).toBe(true);
    expect(questionCountMatchesBucket(50, "20-50")).toBe(true);
    expect(questionCountMatchesBucket(51, "50-plus")).toBe(true);
    expect(questionCountMatchesBucket(10, "")).toBe(true);
  });
});

describe("discover hrefs", () => {
  it("omits defaults and encodes shared filter state", () => {
    const filters = parseDiscoverFilters({
      q: "class 12 physics",
      subject: "Physics",
      tag: "rotational motion",
      sort: "popular",
      page: "3",
    });

    const href = discoverHref(filters, { page: 2 });
    expect(href).toContain("q=class+12+physics");
    expect(href).toContain("subject=Physics");
    expect(href).toContain("tag=rotational+motion");
    expect(href).toContain("sort=popular");
    expect(href).toContain("page=2");
    expect(href).not.toContain("page=3");
  });

  it("returns the bare route when everything is defaulted", () => {
    expect(discoverHref(parseDiscoverFilters({}))).toBe("/discover");
  });
});
