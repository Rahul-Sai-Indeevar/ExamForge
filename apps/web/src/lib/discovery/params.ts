export type DiscoverSort = "relevance" | "newest" | "popular" | "title";
export type DurationBucket = "under-30" | "30-60" | "60-120" | "120-plus";
export type QuestionBucket = "under-20" | "20-50" | "50-plus";

export const DISCOVER_SORTS: DiscoverSort[] = ["relevance", "newest", "popular", "title"];
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;

export const DURATION_OPTIONS: { value: DurationBucket; label: string }[] = [
  { value: "under-30", label: "Under 30 minutes" },
  { value: "30-60", label: "30-60 minutes" },
  { value: "60-120", label: "60-120 minutes" },
  { value: "120-plus", label: "120+ minutes" },
];

export const QUESTION_OPTIONS: { value: QuestionBucket; label: string }[] = [
  { value: "under-20", label: "Under 20 questions" },
  { value: "20-50", label: "20-50 questions" },
  { value: "50-plus", label: "50+ questions" },
];

export interface DiscoverFilters {
  q: string;
  examType: string;
  subject: string;
  difficulty: string;
  language: string;
  tag: string;
  duration: DurationBucket | "";
  questions: QuestionBucket | "";
  sort: DiscoverSort;
  page: number;
}

export type DiscoverSearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function oneOf<T extends string>(value: string, options: readonly T[]): T | null {
  return options.includes(value as T) ? (value as T) : null;
}

function parsePage(raw: string): number {
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? Math.min(Math.max(value, 1), 100) : 1;
}

export function parseDiscoverFilters(params: DiscoverSearchParams): DiscoverFilters {
  const q = single(params.q).slice(0, 120);
  const difficulty = single(params.difficulty).toLowerCase();
  const sort = oneOf(single(params.sort), DISCOVER_SORTS);

  return {
    q,
    examType: single(params.exam).slice(0, 60),
    subject: single(params.subject).slice(0, 60),
    difficulty: oneOf(difficulty, DIFFICULTIES) ?? "",
    language: single(params.language).slice(0, 12),
    tag: single(params.tag).slice(0, 40),
    duration:
      oneOf(
        single(params.duration),
        DURATION_OPTIONS.map((option) => option.value),
      ) ?? "",
    questions:
      oneOf(
        single(params.questions),
        QUESTION_OPTIONS.map((option) => option.value),
      ) ?? "",
    sort: sort ?? (q ? "relevance" : "newest"),
    page: parsePage(single(params.page)),
  };
}

export function hasDiscoverFilters(filters: DiscoverFilters): boolean {
  return Boolean(
    filters.q ||
    filters.examType ||
    filters.subject ||
    filters.difficulty ||
    filters.language ||
    filters.tag ||
    filters.duration ||
    filters.questions ||
    filters.sort !== "newest",
  );
}

export function durationMatchesBucket(minutes: number, bucket: DurationBucket | ""): boolean {
  if (!bucket) return true;
  if (bucket === "under-30") return minutes < 30;
  if (bucket === "30-60") return minutes >= 30 && minutes <= 60;
  if (bucket === "60-120") return minutes > 60 && minutes <= 120;
  return minutes > 120;
}

export function questionCountMatchesBucket(count: number, bucket: QuestionBucket | ""): boolean {
  if (!bucket) return true;
  if (bucket === "under-20") return count < 20;
  if (bucket === "20-50") return count >= 20 && count <= 50;
  return count > 50;
}

export function discoverHref(
  filters: DiscoverFilters,
  overrides: Partial<DiscoverFilters> = {},
): string {
  const next = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.examType) params.set("exam", next.examType);
  if (next.subject) params.set("subject", next.subject);
  if (next.difficulty) params.set("difficulty", next.difficulty);
  if (next.language) params.set("language", next.language);
  if (next.tag) params.set("tag", next.tag);
  if (next.duration) params.set("duration", next.duration);
  if (next.questions) params.set("questions", next.questions);
  if (next.sort && next.sort !== (next.q ? "relevance" : "newest")) {
    params.set("sort", next.sort);
  }
  if (next.page > 1) params.set("page", String(next.page));

  const query = params.toString();
  return query ? `/discover?${query}` : "/discover";
}
