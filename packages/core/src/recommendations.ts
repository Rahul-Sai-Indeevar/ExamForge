export interface RecommendationSeed {
  id: string;
  title: string;
  examType: string | null;
  subject: string | null;
  difficulty: string;
  language: string;
  tags: string[];
}

export interface RecommendationCandidate {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  examType: string | null;
  subject: string | null;
  difficulty: string;
  language: string;
  tags: string[];
  questionCount: number;
  durationMinutes: number;
  publishedAt: Date | string | null;
  attemptCount: number;
  participantCount: number;
  popularity: number;
  ratingAverage: number | null;
  ratingCount: number;
}

export type RankedRecommendation<T extends RecommendationCandidate> = T & {
  score: number;
  reasons: string[];
};

export interface RankRecommendationsOptions {
  limit?: number;
  excludeTestIds?: Iterable<string>;
  now?: Date;
}

function normalise(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function normaliseTags(tags: string[]): Set<string> {
  return new Set(tags.map((tag) => normalise(tag)).filter(Boolean));
}

function ageInDays(value: Date | string | null, now: Date): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (!Number.isFinite(time)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (now.getTime() - time) / 86_400_000);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function ratingContribution(candidate: RecommendationCandidate): number {
  if (candidate.ratingCount <= 0 || candidate.ratingAverage === null) return 0;

  // Bayesian smoothing keeps a single five-star rating from outranking a
  // consistently well-rated test with many votes.
  const priorAverage = 3.8;
  const priorWeight = 4;
  const average =
    (candidate.ratingAverage * candidate.ratingCount + priorAverage * priorWeight) /
    (candidate.ratingCount + priorWeight);

  return 8 * Math.max(0, Math.min(1, (average - 1) / 4));
}

/**
 * Content-based v1 recommender:
 *
 * - tag overlap (Jaccard) is the strongest signal
 * - same subject / exam / difficulty / language add context
 * - popularity is time-decayed at query time and normalised within the pool
 * - freshness and Bayesian-smoothed ratings break the cold-start problem
 */
export function rankSimilarTests<T extends RecommendationCandidate>(
  seed: RecommendationSeed,
  candidates: T[],
  options: RankRecommendationsOptions = {},
): Array<RankedRecommendation<T>> {
  const now = options.now ?? new Date();
  const limit = Math.max(0, options.limit ?? 3);
  const excluded = new Set(options.excludeTestIds ?? []);
  const seedTags = normaliseTags(seed.tags);
  const maxPopularity = Math.max(0, ...candidates.map((candidate) => candidate.popularity));

  const scored = candidates
    .filter((candidate) => candidate.id !== seed.id && !excluded.has(candidate.id))
    .map((candidate) => {
      const candidateTags = normaliseTags(candidate.tags);
      const sharedTags = [...seedTags].filter((tag) => candidateTags.has(tag));
      const unionSize = new Set([...seedTags, ...candidateTags]).size;
      const tagOverlap = unionSize === 0 ? 0 : sharedTags.length / unionSize;

      const sameSubject =
        normalise(seed.subject).length > 0 &&
        normalise(seed.subject) === normalise(candidate.subject);
      const sameExam =
        normalise(seed.examType).length > 0 &&
        normalise(seed.examType) === normalise(candidate.examType);
      const sameDifficulty = normalise(seed.difficulty) === normalise(candidate.difficulty);
      const sameLanguage = normalise(seed.language) === normalise(candidate.language);
      const popularity =
        maxPopularity > 0
          ? Math.log1p(Math.max(0, candidate.popularity)) / Math.log1p(maxPopularity)
          : 0;
      const freshness = Number.isFinite(ageInDays(candidate.publishedAt, now))
        ? Math.exp(-ageInDays(candidate.publishedAt, now) / 90)
        : 0;

      const score =
        40 * tagOverlap +
        (sameSubject ? 20 : 0) +
        (sameExam ? 14 : 0) +
        (sameDifficulty ? 3 : 0) +
        (sameLanguage ? 2 : 0) +
        10 * popularity +
        6 * freshness +
        ratingContribution(candidate);

      const reasons: string[] = [];
      if (sharedTags.length > 0) {
        reasons.push(`Shares ${sharedTags.slice(0, 2).join(", ")}`);
      }
      if (sameSubject && candidate.subject) reasons.push(`Same subject: ${candidate.subject}`);
      if (sameExam && candidate.examType) reasons.push(`Same exam: ${candidate.examType}`);
      if (candidate.ratingCount >= 2 && candidate.ratingAverage !== null) {
        reasons.push(`Rated ${candidate.ratingAverage.toFixed(1)}/5`);
      }
      if (reasons.length === 0) {
        reasons.push(popularity > 0.55 ? "Popular now" : "New in the library");
      }

      return {
        ...candidate,
        score: round2(score),
        reasons: reasons.slice(0, 3),
      };
    });

  scored.sort((left, right) => {
    if (left.score !== right.score) return right.score - left.score;
    if (left.popularity !== right.popularity) return right.popularity - left.popularity;
    const leftRating = left.ratingAverage ?? 0;
    const rightRating = right.ratingAverage ?? 0;
    if (leftRating !== rightRating) return rightRating - leftRating;
    return left.title.localeCompare(right.title);
  });

  return scored.slice(0, limit);
}
