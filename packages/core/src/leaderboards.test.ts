import { describe, expect, it } from "vitest";
import {
  compareLeaderboardRows,
  isBetterLeaderboardResult,
  rankLeaderboard,
  type LeaderboardRankingRow,
} from "./leaderboards";

const at = (iso: string) => new Date(iso);

function row(
  userId: string,
  bestPercentage: number,
  durationSeconds: number,
  iso: string,
): LeaderboardRankingRow & { userId: string } {
  return { userId, displayName: userId, bestPercentage, durationSeconds, achievedAt: at(iso) };
}

describe("leaderboard ordering", () => {
  it("ranks a faster attempt above an equal percentage", () => {
    const ranked = rankLeaderboard([
      row("slow", 80, 900, "2026-01-01T10:00:00Z"),
      row("fast", 80, 600, "2026-01-02T10:00:00Z"),
      row("lower", 70, 120, "2026-01-03T10:00:00Z"),
    ]);

    expect(ranked.map((entry) => entry.userId)).toEqual(["fast", "slow", "lower"]);
    expect(ranked.map((entry) => entry.rank)).toEqual([1, 2, 3]);
  });

  it("uses the earlier achievement when percentage and duration tie", () => {
    const ranked = rankLeaderboard([
      row("later", 80, 600, "2026-01-02T10:00:00Z"),
      row("earlier", 80, 600, "2026-01-01T10:00:00Z"),
    ]);

    expect(ranked.map((entry) => entry.userId)).toEqual(["earlier", "later"]);
  });

  it("shares a rank for an exact tie and skips the next position", () => {
    const ranked = rankLeaderboard([
      row("first", 80, 600, "2026-01-01T10:00:00Z"),
      row("same", 80, 600, "2026-01-01T10:00:00Z"),
      row("next", 70, 500, "2026-01-01T10:00:00Z"),
    ]);

    expect(ranked.map((entry) => entry.rank)).toEqual([1, 1, 3]);
  });
});

describe("retake replacement", () => {
  const current = {
    bestPercentage: 80,
    durationSeconds: 600,
    achievedAt: at("2026-01-01T10:00:00Z"),
  };

  it("replaces a best with a higher percentage", () => {
    expect(
      isBetterLeaderboardResult({ ...current, bestPercentage: 90, durationSeconds: 900 }, current),
    ).toBe(true);
  });

  it("replaces an equal percentage with a faster time", () => {
    expect(
      isBetterLeaderboardResult(
        { ...current, durationSeconds: 500, achievedAt: at("2026-01-02T10:00:00Z") },
        current,
      ),
    ).toBe(true);
  });

  it("does not replace an equal result or a worse one", () => {
    expect(isBetterLeaderboardResult(current, current)).toBe(false);
    expect(
      isBetterLeaderboardResult({ ...current, bestPercentage: 75, durationSeconds: 100 }, current),
    ).toBe(false);
  });

  it("compares rows in the documented order", () => {
    const a = row("a", 90, 600, "2026-01-02T10:00:00Z");
    const b = row("b", 90, 700, "2026-01-01T10:00:00Z");
    expect(compareLeaderboardRows(a, b)).toBeLessThan(0);
  });
});
