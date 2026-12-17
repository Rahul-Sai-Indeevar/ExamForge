import { describe, expect, it } from "vitest";
import {
  rankSimilarTests,
  type RecommendationCandidate,
  type RecommendationSeed,
} from "./recommendations";

const now = new Date("2026-12-16T00:00:00Z");

const seed: RecommendationSeed = {
  id: "seed",
  title: "Kinematics practice",
  examType: "JEE",
  subject: "Physics",
  difficulty: "medium",
  language: "en",
  tags: ["Kinematics", "Mechanics"],
};

function candidate(overrides: Partial<RecommendationCandidate>): RecommendationCandidate {
  return {
    id: "candidate",
    slug: "candidate",
    title: "Candidate test",
    description: null,
    examType: null,
    subject: null,
    difficulty: "medium",
    language: "en",
    tags: [],
    questionCount: 20,
    durationMinutes: 60,
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    attemptCount: 0,
    participantCount: 0,
    popularity: 0,
    ratingAverage: null,
    ratingCount: 0,
    ...overrides,
  };
}

describe("similar-test recommendations", () => {
  it("ranks tag overlap above an unrelated test", () => {
    const ranked = rankSimilarTests(
      seed,
      [
        candidate({
          id: "unrelated",
          title: "Biology basics",
          tags: ["Cells"],
          subject: "Biology",
        }),
        candidate({
          id: "related",
          title: "Mechanics drill",
          tags: ["kinematics", "mechanics"],
          subject: "Physics",
          examType: "JEE",
        }),
      ],
      { now },
    );

    expect(ranked[0]?.id).toBe("related");
    expect(ranked[0]?.reasons.join(" ")).toContain("kinematics");
  });

  it("uses time-decayed popularity when content signals tie", () => {
    const ranked = rankSimilarTests(
      seed,
      [
        candidate({ id: "quiet", title: "Quiet set", popularity: 1, attemptCount: 2 }),
        candidate({ id: "popular", title: "Popular set", popularity: 25, attemptCount: 25 }),
      ],
      { now },
    );

    expect(ranked[0]?.id).toBe("popular");
  });

  it("excludes the seed and attempts the user has already made", () => {
    const ranked = rankSimilarTests(
      seed,
      [candidate({ id: "seed" }), candidate({ id: "tried" }), candidate({ id: "fresh" })],
      { now, excludeTestIds: ["tried"] },
    );

    expect(ranked.map((item) => item.id)).toEqual(["fresh"]);
  });

  it("respects the limit and gives every result a reason", () => {
    const ranked = rankSimilarTests(
      seed,
      [candidate({ id: "one" }), candidate({ id: "two" }), candidate({ id: "three" })],
      { now, limit: 2 },
    );

    expect(ranked).toHaveLength(2);
    expect(ranked.every((item) => item.reasons.length > 0)).toBe(true);
  });

  it("uses a smoothed rating rather than a single outlier", () => {
    const ranked = rankSimilarTests(
      seed,
      [
        candidate({ id: "outlier", ratingAverage: 5, ratingCount: 1 }),
        candidate({ id: "proven", ratingAverage: 4.6, ratingCount: 20 }),
      ],
      { now },
    );

    expect(ranked[0]?.id).toBe("proven");
  });
});
