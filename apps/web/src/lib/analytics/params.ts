export const ANALYTICS_RANGES = ["30", "90", "365", "all"] as const;

export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export const ANALYTICS_RANGE_OPTIONS: { value: AnalyticsRange; label: string }[] = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last 12 months" },
  { value: "all", label: "All time" },
];

export interface AnalyticsFilters {
  testId?: string;
  range: AnalyticsRange;
  days: number | null;
}

export type AnalyticsSearchParams = Record<string, string | string[] | undefined>;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function single(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function parseAnalyticsFilters(params: AnalyticsSearchParams): AnalyticsFilters {
  const rawTest = single(params.test);
  const rawRange = single(params.range);
  const range = ANALYTICS_RANGES.includes(rawRange as AnalyticsRange)
    ? (rawRange as AnalyticsRange)
    : "all";

  return {
    testId: uuidPattern.test(rawTest) ? rawTest : undefined,
    range,
    days: range === "all" ? null : Number.parseInt(range, 10),
  };
}

export function hasAnalyticsFilters(filters: AnalyticsFilters): boolean {
  return Boolean(filters.testId) || filters.range !== "all";
}

export function analyticsHref(
  filters: AnalyticsFilters,
  overrides: Partial<AnalyticsFilters> = {},
): string {
  const next = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (next.testId) params.set("test", next.testId);
  if (next.range !== "all") params.set("range", next.range);

  const query = params.toString();
  return query ? `/dashboard/analytics?${query}` : "/dashboard/analytics";
}
