/**
 * Pure leaderboard ordering shared by the database queries and tests.
 *
 * A faster submission breaks a percentage tie. If percentage and duration are
 * both equal, the earlier achievement wins. Exact ties share a rank and the
 * next competitor skips the used positions (1, 1, 3).
 */
export interface LeaderboardRankingRow {
  bestPercentage: number;
  durationSeconds: number;
  achievedAt: Date | string;
  displayName?: string;
  userId?: string;
}

function timeValue(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function tieBreakText(row: LeaderboardRankingRow): string {
  return `${row.displayName ?? ""}\u0000${row.userId ?? ""}`;
}

export function compareLeaderboardRows(
  left: LeaderboardRankingRow,
  right: LeaderboardRankingRow,
): number {
  if (left.bestPercentage !== right.bestPercentage) {
    return right.bestPercentage - left.bestPercentage;
  }
  if (left.durationSeconds !== right.durationSeconds) {
    return left.durationSeconds - right.durationSeconds;
  }
  const timeDelta = timeValue(left.achievedAt) - timeValue(right.achievedAt);
  if (timeDelta !== 0) return timeDelta;
  return tieBreakText(left).localeCompare(tieBreakText(right));
}

export function isBetterLeaderboardResult(
  candidate: Pick<LeaderboardRankingRow, "bestPercentage" | "durationSeconds" | "achievedAt">,
  current: Pick<LeaderboardRankingRow, "bestPercentage" | "durationSeconds" | "achievedAt">,
): boolean {
  return compareLeaderboardRows(candidate, current) < 0;
}

function hasSameRank(left: LeaderboardRankingRow, right: LeaderboardRankingRow): boolean {
  return (
    left.bestPercentage === right.bestPercentage &&
    left.durationSeconds === right.durationSeconds &&
    timeValue(left.achievedAt) === timeValue(right.achievedAt)
  );
}

export function rankLeaderboard<T extends LeaderboardRankingRow>(
  rows: T[],
): Array<T & { rank: number }> {
  const sorted = [...rows].sort(compareLeaderboardRows);
  let currentRank = 0;

  return sorted.map((row, index) => {
    if (index === 0 || !hasSameRank(row, sorted[index - 1]!)) {
      currentRank = index + 1;
    }
    return { ...row, rank: currentRank };
  });
}
