import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Compass,
  FileText,
  Search,
  SlidersHorizontal,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import { PublicHeader } from "@/components/public-header";
import { Badge, Select } from "@/components/ui/form";
import { getCurrentUser } from "@/lib/auth";
import { getPublicFilterOptions, searchPublicTests } from "@/lib/discovery/queries";
import {
  DIFFICULTIES,
  DURATION_OPTIONS,
  QUESTION_OPTIONS,
  discoverHref,
  hasDiscoverFilters,
  parseDiscoverFilters,
  type DiscoverSearchParams,
} from "@/lib/discovery/params";
import { formatMinutes } from "@/lib/format";

export const metadata: Metadata = {
  title: "Discover public tests",
  description:
    "Search and filter public mock tests by exam, subject, difficulty, duration, language and tags.",
  alternates: { canonical: "/discover" },
};

export const dynamic = "force-dynamic";

const sortOptions = [
  { value: "relevance", label: "Best match" },
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Most attempted" },
  { value: "title", label: "Title A-Z" },
] as const;

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<DiscoverSearchParams>;
}) {
  const raw = await searchParams;
  const filters = parseDiscoverFilters(raw);
  const [result, options, user] = await Promise.all([
    searchPublicTests(filters),
    getPublicFilterOptions(),
    getCurrentUser(),
  ]);
  const filtered = hasDiscoverFilters(filters);

  return (
    <div className="min-h-screen">
      <PublicHeader signedIn={Boolean(user)} active="discover" />

      <main id="main-content" className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-widest text-emerald-300 uppercase">
              <Compass className="size-4" aria-hidden /> Public library
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
              Find your next <span className="text-gradient">mock test.</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Search by paper title or topic, then narrow by exam, subject, difficulty, duration and
              tags. Every public test has a per-test leaderboard.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm shadow-[0_0_34px_-20px_rgba(52,211,153,0.75)]">
            <span className="status-pulse" aria-hidden />
            <span className="text-slate-400">Public tests</span>
            <span className="font-semibold text-emerald-100">{result.total}</span>
          </div>
        </div>

        <form
          method="get"
          action="/discover"
          className="glow-frame card-surface mt-7 rounded-xl p-4"
          data-testid="discover-filters"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Search public tests</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500"
                aria-hidden
              />
              <input
                name="q"
                defaultValue={filters.q}
                data-testid="discover-search"
                placeholder='Try "class 12 physics" or a topic...'
                className="h-11 w-full rounded-lg border border-white/10 bg-black/30 pr-3 pl-9 text-sm text-slate-100 transition-all outline-none placeholder:text-slate-600 hover:border-white/20 focus:border-emerald-400/50 focus:bg-black/45 focus:shadow-[0_0_0_4px_rgba(52,211,153,0.08)] focus:ring-2 focus:ring-emerald-400/20"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                data-testid="discover-apply"
                className="btn-glow btn-sheen inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                <SlidersHorizontal className="size-4" /> Search
              </button>
              {filtered ? (
                <Link
                  href="/discover"
                  className="inline-flex h-11 items-center rounded-lg border border-white/15 px-3 text-sm text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
                >
                  Reset
                </Link>
              ) : null}
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Filter label="Exam">
              <Select name="exam" defaultValue={filters.examType} aria-label="Filter by exam">
                <option value="">Any exam</option>
                {options.examTypes.map((exam) => (
                  <option key={exam} value={exam}>
                    {exam}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Subject">
              <Select name="subject" defaultValue={filters.subject} aria-label="Filter by subject">
                <option value="">Any subject</option>
                {options.subjects.map((subject) => (
                  <option key={subject} value={subject}>
                    {subject}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Difficulty">
              <Select
                name="difficulty"
                defaultValue={filters.difficulty}
                aria-label="Filter by difficulty"
              >
                <option value="">Any difficulty</option>
                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>
                    {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Duration">
              <Select
                name="duration"
                defaultValue={filters.duration}
                aria-label="Filter by duration"
              >
                <option value="">Any duration</option>
                {DURATION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Questions">
              <Select
                name="questions"
                defaultValue={filters.questions}
                aria-label="Filter by question count"
              >
                <option value="">Any count</option>
                {QUESTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Sort">
              <Select name="sort" defaultValue={filters.sort} aria-label="Sort public tests">
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Language">
              <Select
                name="language"
                defaultValue={filters.language}
                aria-label="Filter by language"
              >
                <option value="">Any language</option>
                {options.languages.map((language) => (
                  <option key={language} value={language}>
                    {language.toUpperCase()}
                  </option>
                ))}
              </Select>
            </Filter>
            <Filter label="Tag" className="sm:col-span-2">
              <Select name="tag" defaultValue={filters.tag} aria-label="Filter by tag">
                <option value="">Any tag</option>
                {options.tags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </Select>
            </Filter>
          </div>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-400">
            {result.total === 0
              ? "No tests match these filters."
              : `${result.total} test${result.total === 1 ? "" : "s"} found`}
          </p>
          {result.pageCount > 1 ? (
            <p className="text-xs text-slate-500">
              Page {result.page} of {result.pageCount}
            </p>
          ) : null}
        </div>

        {result.tests.length === 0 ? (
          <div
            className="card-surface mt-4 rounded-xl px-6 py-14 text-center"
            data-testid="discover-empty"
          >
            <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/8 bg-white/[0.03]">
              <Search className="size-7 text-emerald-300/70" aria-hidden />
            </span>
            <h2 className="mt-3 text-base font-semibold text-slate-100">No public tests found</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
              Try a broader search, another subject, or clear the filters. Public tests must be
              published with a content-rights confirmation.
            </p>
            {filtered ? (
              <Link
                href="/discover"
                className="btn-glow btn-sheen mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        ) : (
          <div
            className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            data-testid="discover-results"
          >
            {result.tests.map((test) => (
              <article
                key={test.id}
                data-testid="public-test-card"
                className="card-surface card-lift spotlight-card group flex flex-col rounded-xl p-4"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {test.aiGenerated ? <AiGeneratedBadge /> : null}
                  {test.examType ? <Badge tone="sky">{test.examType}</Badge> : null}
                  {test.subject ? <Badge>{test.subject}</Badge> : null}
                  <Badge tone="amber">{test.difficulty}</Badge>
                </div>

                <Link
                  href={`/t/${test.slug}`}
                  className="mt-3 line-clamp-2 text-base font-semibold text-slate-100 transition hover:text-white"
                >
                  {test.title}
                </Link>
                {test.description ? (
                  <p className="mt-1.5 line-clamp-2 text-sm text-slate-400">{test.description}</p>
                ) : null}

                <p className="mt-2 text-xs text-slate-500">
                  by {test.ownerName} <span className="text-slate-600">@{test.ownerUsername}</span>
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {test.tags.slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/8 bg-black/20 px-2 py-0.5 text-[10px] text-slate-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-auto grid grid-cols-3 gap-2 pt-4 text-xs">
                  <Stat icon={FileText} label="Questions" value={String(test.questionCount)} />
                  <Stat
                    icon={Clock}
                    label="Duration"
                    value={formatMinutes(test.settings.durationMinutes)}
                  />
                  <Stat icon={Trophy} label="Attempts" value={String(test.attemptCount)} />
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-white/6 pt-3">
                  <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" aria-hidden />
                      {test.participantCount} participant{test.participantCount === 1 ? "" : "s"}
                    </span>
                    {test.ratingAverage !== null ? (
                      <span className="inline-flex items-center gap-1 text-amber-200/80">
                        <Star className="size-3 fill-amber-300 text-amber-300" aria-hidden />
                        {test.ratingAverage.toFixed(1)} ({test.ratingCount})
                      </span>
                    ) : null}
                  </span>
                  <Link
                    href={`/t/${test.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 transition hover:text-emerald-200"
                  >
                    View test{" "}
                    <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        {result.pageCount > 1 ? (
          <nav className="mt-6 flex items-center justify-between gap-3" aria-label="Pagination">
            {result.page > 1 ? (
              <Link
                href={discoverHref(filters, { page: result.page - 1 })}
                className="inline-flex h-10 items-center rounded-lg border border-white/15 px-4 text-sm text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
              >
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-xs text-slate-500">
              Page {result.page} of {result.pageCount}
            </span>
            {result.page < result.pageCount ? (
              <Link
                href={discoverHref(filters, { page: result.page + 1 })}
                className="inline-flex h-10 items-center rounded-lg border border-white/15 px-4 text-sm text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
              >
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </main>
    </div>
  );
}

function Filter({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1 ${className ?? ""}`}>
      <span className="block text-[10px] font-medium tracking-wide text-slate-500 uppercase">
        {label}
      </span>
      {children}
    </label>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/6 bg-black/20 px-2 py-1.5">
      <p className="flex items-center gap-1 text-[9px] tracking-wide text-slate-500 uppercase">
        <Icon className="size-3" aria-hidden /> {label}
      </p>
      <p className="mt-0.5 truncate text-xs font-medium text-slate-200">{value}</p>
    </div>
  );
}
