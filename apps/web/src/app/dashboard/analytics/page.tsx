import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Clock,
  Flame,
  Layers,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { ScoreTrendChart } from "@/components/attempts/score-trend-chart";
import { ANALYTICS_COLORS, performanceColor } from "@/components/analytics/colors";
import { DonutChart } from "@/components/analytics/donut-chart";
import { GroupedBarChart } from "@/components/analytics/grouped-bar-chart";
import { Heatmap } from "@/components/analytics/heatmap";
import { ScatterPlot } from "@/components/analytics/scatter-plot";
import { Badge, Select } from "@/components/ui/form";
import {
  ANALYTICS_RANGE_OPTIONS,
  hasAnalyticsFilters,
  parseAnalyticsFilters,
} from "@/lib/analytics/params";
import { getUserAnalytics, listAnalyticsTestsForUser } from "@/lib/analytics/queries";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatDuration, formatShortDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Analytics",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const PERFORMANCE_SERIES = [
  { key: "score", label: "Score", color: "var(--chart-emerald)" },
  { key: "accuracy", label: "Accuracy", color: "var(--chart-sky)" },
  { key: "time", label: "Time share", color: "var(--chart-amber)" },
];

function share(value: number, total: number): number {
  return total > 0 ? (value / total) * 100 : 0;
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const filters = parseAnalyticsFilters(query);
  const user = await requireUser();
  const [testOptions, analytics] = await Promise.all([
    listAnalyticsTestsForUser(user.id),
    getUserAnalytics(user.id, filters),
  ]);

  const hasFilters = hasAnalyticsFilters(filters);
  const rangeLabel =
    ANALYTICS_RANGE_OPTIONS.find((option) => option.value === filters.range)?.label ?? "All time";
  const filteredTest = filters.testId
    ? testOptions.find((option) => option.id === filters.testId)
    : null;
  const scopeLabel = `${filteredTest?.title ?? "All tests"} · ${rangeLabel}`;

  const sectionTime = analytics.sections.reduce((sum, row) => sum + row.timeSpentSeconds, 0);
  const difficultyTime = analytics.difficulties.reduce((sum, row) => sum + row.timeSpentSeconds, 0);
  const topicTime = analytics.topics.reduce((sum, row) => sum + row.timeSpentSeconds, 0);

  const sectionBars = analytics.sections.map((row) => ({
    key: row.key,
    label: row.label,
    values: [row.percentage, row.accuracy, share(row.timeSpentSeconds, sectionTime)],
    detail: `${row.correct}/${row.questionCount} correct · ${formatDuration(row.timeSpentSeconds)}`,
  }));
  const difficultyBars = analytics.difficulties.map((row) => ({
    key: row.key,
    label: row.label,
    values: [row.percentage, row.accuracy, share(row.timeSpentSeconds, difficultyTime)],
    detail: `${row.correct}/${row.questionCount} correct · ${formatDuration(row.timeSpentSeconds)}`,
  }));
  const topicBars = [...analytics.topics]
    .sort((a, b) => {
      if (a.questionCount !== b.questionCount) return b.questionCount - a.questionCount;
      return b.percentage - a.percentage;
    })
    .slice(0, 8)
    .map((row) => ({
      key: row.key,
      label: row.label,
      values: [row.percentage, row.accuracy, share(row.timeSpentSeconds, topicTime)],
      detail: `${row.questionCount} question(s) · ${formatDuration(row.timeSpentSeconds)}`,
    }));

  const trendPoints = analytics.timeline.slice(-20).map((point, index, points) => ({
    id: point.id,
    label: formatShortDate(point.startedAt),
    value: point.percentage,
    detail: `${point.testTitle} · ${formatDateTime(point.startedAt)} · ${formatDuration(point.durationSeconds)}`,
    highlighted: index === points.length - 1,
  }));

  const activityRows = analytics.activity.days.map((day, index) => ({
    key: String(index),
    label: day,
  }));
  const activityColumns = analytics.activity.blocks.map((block, index) => ({
    key: String(index),
    label: block,
  }));
  const activityCells = analytics.activity.cells.map((cell) => ({
    rowKey: String(cell.dayIndex),
    columnKey: String(cell.blockIndex),
    value: cell.attemptCount,
    detail: `${analytics.activity.days[cell.dayIndex]} ${analytics.activity.blocks[cell.blockIndex]} UTC: ${cell.attemptCount} attempt(s), ${formatDuration(cell.timeSpentSeconds)}`,
  }));

  const topicRows = analytics.topicDifficulty.topics.map((topic, index) => ({
    key: analytics.topicDifficulty.topicKeys[index]!,
    label: topic,
  }));
  const topicColumns = analytics.topicDifficulty.difficulties.map((difficulty) => ({
    key: difficulty,
    label: titleCase(difficulty),
  }));
  const topicCells = analytics.topicDifficulty.cells.map((cell) => ({
    rowKey: cell.topicKey,
    columnKey: cell.difficulty,
    value: cell.questionCount > 0 ? cell.percentage : null,
    detail:
      cell.questionCount > 0
        ? `${cell.topic} · ${titleCase(cell.difficulty)}: ${cell.percentage}% score, ${cell.accuracy}% accuracy, ${cell.questionCount} question(s)`
        : `${cell.topic} · ${titleCase(cell.difficulty)}: no questions yet`,
  }));

  const answeredCount = analytics.totalCorrect + analytics.totalWrong;

  return (
    <div className="space-y-6" data-testid="profile-analytics">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200 shadow-[0_0_30px_-12px_rgba(52,211,153,0.8)]">
            <span className="status-pulse" aria-hidden />
            Phase 5.5 · Advanced analytics
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            Your analytics
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Strong and weak sections, difficulty behaviour, favourite topics, practice heatmaps and
            score trends across your graded attempts.
          </p>
        </div>
        <Link
          href="/dashboard/attempts"
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition hover:text-white"
        >
          Attempt history <ArrowRight className="size-4" aria-hidden />
        </Link>
      </header>

      {testOptions.length > 0 ? (
        <form
          method="get"
          action="/dashboard/analytics"
          className="glow-frame card-surface grid gap-3 rounded-xl p-4 sm:grid-cols-[1.4fr_1fr_auto] sm:items-end"
          data-testid="analytics-filters"
        >
          <label className="block space-y-1.5">
            <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              Test
            </span>
            <Select name="test" defaultValue={filters.testId ?? ""} aria-label="Filter by test">
              <option value="">All tests</option>
              {testOptions.map((test) => (
                <option key={test.id} value={test.id}>
                  {test.title} ({test.attemptCount})
                </option>
              ))}
            </Select>
          </label>
          <label className="block space-y-1.5">
            <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              Time range
            </span>
            <Select name="range" defaultValue={filters.range} aria-label="Filter by time range">
              {ANALYTICS_RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              data-testid="apply-analytics-filters"
              className="btn-glow btn-sheen inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
            >
              <BarChart3 className="size-4" aria-hidden />
              Apply
            </button>
            {hasFilters ? (
              <Link
                href="/dashboard/analytics"
                className="inline-flex h-10 items-center rounded-lg border border-white/10 px-3 text-xs text-slate-400 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:text-white"
              >
                Reset
              </Link>
            ) : null}
          </div>
        </form>
      ) : null}

      {analytics.attemptCount === 0 ? (
        <div
          className="card-surface rounded-xl px-6 py-12 text-center"
          data-testid="analytics-empty"
        >
          <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/8 bg-white/[0.03]">
            <BarChart3 className="size-7 text-emerald-300/70" aria-hidden />
          </span>
          <h2 className="mt-3 text-base font-semibold text-slate-100">
            {hasFilters ? "No attempts match these filters" : "No graded attempts yet"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            {hasFilters
              ? "Try a wider time range or a different test. Analytics only includes completed, graded attempts."
              : "Finish a timed attempt and this page will turn your answers into section, difficulty, topic and activity breakdowns."}
          </p>
          {hasFilters ? (
            <Link
              href="/dashboard/analytics"
              className="btn-glow btn-sheen mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
            >
              Clear filters
            </Link>
          ) : (
            <Link
              href="/dashboard/tests"
              className="btn-glow btn-sheen mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
            >
              Go to my tests <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500" data-testid="analytics-scope">
              Showing <strong className="text-slate-300">{analytics.attemptCount}</strong> graded
              attempt{analytics.attemptCount === 1 ? "" : "s"} across{" "}
              <strong className="text-slate-300">{analytics.testCount}</strong> test
              {analytics.testCount === 1 ? "" : "s"} · {scopeLabel}
            </p>
            <p className="text-[11px] text-slate-600">
              Latest 200 attempts · activity heatmap in UTC
            </p>
          </div>

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Summary">
            <StatCard
              icon={<BarChart3 className="size-4 text-emerald-300" />}
              label="Completed attempts"
              value={String(analytics.attemptCount)}
              hint={`${analytics.testCount} test${analytics.testCount === 1 ? "" : "s"} covered`}
            />
            <StatCard
              icon={<Clock className="size-4 text-sky-300" />}
              label="Study time"
              value={formatDuration(analytics.totalTimeSeconds)}
              hint={`${analytics.totalQuestions} questions across attempts`}
            />
            <StatCard
              icon={<Target className="size-4 text-amber-300" />}
              label="Average score"
              value={`${analytics.averagePercentage}%`}
              hint={`Weighted across marks: ${analytics.weightedPercentage}%`}
            />
            <StatCard
              icon={<TrendingUp className="size-4 text-emerald-300" />}
              label="Accuracy"
              value={`${analytics.averageAccuracy}%`}
              hint={`${analytics.totalCorrect} correct of ${answeredCount} attempted`}
            />
            <StatCard
              icon={<Trophy className="size-4 text-amber-300" />}
              label="Personal best"
              value={`${analytics.bestPercentage}%`}
              hint={`Latest attempt ${analytics.latestPercentage}%`}
            />
            <StatCard
              icon={<Activity className="size-4 text-violet-300" />}
              label="Unanswered"
              value={`${analytics.totalUnanswered}`}
              hint="Across all filtered attempts"
            />
          </section>

          <section
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Habits and focus areas"
          >
            <InsightCard
              icon={<Layers className="size-4 text-emerald-300" />}
              eyebrow="Favourite section"
              title={analytics.favoriteSection?.label ?? "No section data"}
              detail={
                analytics.favoriteSection
                  ? `${analytics.favoriteSection.questionCount} questions · ${formatDuration(analytics.favoriteSection.timeSpentSeconds)}`
                  : "Sections appear when questions are assigned to them."
              }
            />
            <InsightCard
              icon={<Sparkles className="size-4 text-sky-300" />}
              eyebrow="Favourite topic"
              title={analytics.favoriteTopic?.label ?? "No topic data"}
              detail={
                analytics.favoriteTopic
                  ? `${analytics.favoriteTopic.questionCount} questions · ${analytics.favoriteTopic.percentage}% score`
                  : "Add topics to your questions to unlock this."
              }
            />
            <InsightCard
              icon={<TrendingUp className="size-4 text-emerald-300" />}
              eyebrow="Strongest section"
              title={analytics.strongestSection?.label ?? "No section data"}
              detail={
                analytics.strongestSection
                  ? `${analytics.strongestSection.percentage}% score · ${analytics.strongestSection.accuracy}% accuracy`
                  : "Not enough section data yet."
              }
            />
            <InsightCard
              icon={<TrendingDown className="size-4 text-amber-300" />}
              eyebrow="Needs work"
              title={analytics.weakestSection?.label ?? "No section data"}
              detail={
                analytics.weakestSection
                  ? `${analytics.weakestSection.percentage}% score · ${analytics.weakestSection.accuracy}% accuracy`
                  : "Not enough section data yet."
              }
            />
            <InsightCard
              icon={<Trophy className="size-4 text-amber-300" />}
              eyebrow="Most attempted test"
              title={analytics.mostAttemptedTest?.title ?? "No test data"}
              detail={
                analytics.mostAttemptedTest
                  ? `${analytics.mostAttemptedTest.attemptCount} attempt(s) · last ${formatShortDate(analytics.mostAttemptedTest.lastAttemptAt)}`
                  : "Take a graded attempt to see this."
              }
            />
            <InsightCard
              icon={<Flame className="size-4 text-orange-300" />}
              eyebrow="Most active window"
              title={analytics.activity.mostActiveDay ?? "No activity"}
              detail={
                analytics.activity.mostActiveBlock
                  ? `${analytics.activity.mostActiveBlock} UTC is your busiest 4-hour block.`
                  : "Activity appears after your first graded attempt."
              }
            />
          </section>

          <section
            className="card-surface space-y-4 rounded-xl p-4 sm:p-5"
            data-testid="profile-section-performance"
          >
            <SectionHeading
              title="Section performance"
              description="Score, accuracy and share of answer time for every section title."
              icon={<Layers className="size-4 text-emerald-300" />}
              scope={scopeLabel}
            />
            <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <GroupedBarChart
                rows={sectionBars}
                series={PERFORMANCE_SERIES}
                ariaLabel="Section score, accuracy and time share"
                testId="profile-section-bars"
              />
              <DonutChart
                segments={analytics.sections.map((row, index) => ({
                  key: row.key,
                  label: row.label,
                  value: row.timeSpentSeconds,
                  color: ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]!,
                }))}
                centerLabel="answer time"
                ariaLabel="Time spent by section"
                valueFormatter={formatDuration}
                testId="profile-section-time-pie"
              />
            </div>
            {analytics.sections.length > 0 ? (
              <div className="border-t border-white/6 pt-4">
                <ScatterPlot
                  points={analytics.sections.map((row) => ({
                    key: row.key,
                    label: row.label,
                    x: row.accuracy,
                    y: row.percentage,
                    size: row.questionCount,
                    color: performanceColor(row.percentage),
                    detail: `${row.questionCount} question(s), ${formatDuration(row.timeSpentSeconds)}`,
                  }))}
                  ariaLabel="Accuracy versus score by section"
                  testId="profile-section-strength-plot"
                />
              </div>
            ) : null}
          </section>

          <section
            className="card-surface space-y-4 rounded-xl p-4 sm:p-5"
            data-testid="profile-difficulty-performance"
          >
            <SectionHeading
              title="Difficulty performance"
              description="Where easy marks are leaking, and whether hard questions are eating your time."
              icon={<Target className="size-4 text-amber-300" />}
              scope={scopeLabel}
            />
            <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <GroupedBarChart
                rows={difficultyBars}
                series={PERFORMANCE_SERIES}
                ariaLabel="Difficulty score, accuracy and time share"
                testId="profile-difficulty-bars"
              />
              <DonutChart
                segments={analytics.difficulties.map((row, index) => ({
                  key: row.key,
                  label: row.label,
                  value: row.timeSpentSeconds,
                  color: ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]!,
                }))}
                centerLabel="answer time"
                ariaLabel="Time spent by difficulty"
                valueFormatter={formatDuration}
                testId="profile-difficulty-time-pie"
              />
            </div>
          </section>

          <section
            className="card-surface space-y-4 rounded-xl p-4 sm:p-5"
            data-testid="profile-topic-performance"
          >
            <SectionHeading
              title="Topic performance"
              description="Your most-attempted topics first, with the same score, accuracy and time lens."
              icon={<BarChart3 className="size-4 text-sky-300" />}
              scope={scopeLabel}
            />
            <div className="flex flex-wrap gap-2">
              <Badge tone="emerald">
                Strongest topic: {analytics.strongestTopic?.label ?? "no data"}
                {analytics.strongestTopic ? ` · ${analytics.strongestTopic.percentage}%` : ""}
              </Badge>
              <Badge tone="amber">
                Needs work: {analytics.weakestTopic?.label ?? "no data"}
                {analytics.weakestTopic ? ` · ${analytics.weakestTopic.percentage}%` : ""}
              </Badge>
            </div>
            <GroupedBarChart
              rows={topicBars}
              series={PERFORMANCE_SERIES}
              ariaLabel="Topic score, accuracy and time share"
              testId="profile-topic-bars"
            />
          </section>

          <section className="grid gap-3 lg:grid-cols-2">
            <div
              className="card-surface space-y-4 rounded-xl p-4 sm:p-5"
              data-testid="profile-activity-heatmap"
            >
              <SectionHeading
                title="When you practise"
                description="Graded attempts by weekday and four-hour block. Times are UTC."
                icon={<CalendarDays className="size-4 text-violet-300" />}
              />
              <Heatmap
                rows={activityRows}
                columns={activityColumns}
                cells={activityCells}
                kind="count"
                ariaLabel="Practice activity by weekday and time block"
                testId="activity-heatmap-grid"
              />
              <p className="text-[11px] text-slate-500">
                Busiest window:{" "}
                <strong className="text-slate-300">
                  {analytics.activity.mostActiveDay ?? "—"} ·{" "}
                  {analytics.activity.mostActiveBlock ?? "—"} UTC
                </strong>
              </p>
            </div>

            <div
              className="card-surface space-y-4 rounded-xl p-4 sm:p-5"
              data-testid="profile-topic-heatmap"
            >
              <SectionHeading
                title="Topic × difficulty"
                description="Score percentage in each cell. A dash means you have not attempted that combination yet."
                icon={<Target className="size-4 text-emerald-300" />}
              />
              <Heatmap
                rows={topicRows}
                columns={topicColumns}
                cells={topicCells}
                kind="percentage"
                ariaLabel="Topic score percentage by difficulty"
                testId="topic-difficulty-heatmap-grid"
                emptyMessage="Add topics to your questions to unlock this heatmap."
              />
            </div>
          </section>

          {trendPoints.length > 0 ? (
            <section
              className="card-surface rounded-xl p-4 sm:p-5"
              data-testid="profile-score-trend"
            >
              <SectionHeading
                title="Score trend"
                description="Your last 20 graded attempts, oldest to newest. The latest attempt is highlighted."
                icon={<TrendingUp className="size-4 text-emerald-300" />}
                scope={scopeLabel}
              />
              <div className="mt-4">
                <ScoreTrendChart points={trendPoints} ariaLabel="Profile score trend chart" />
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="card-surface rounded-xl px-4 py-4">
      <p className="flex items-center gap-1.5 text-xs tracking-wide text-slate-500 uppercase">
        {icon}
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-semibold text-slate-100">{value}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>
    </div>
  );
}

function InsightCard({
  icon,
  eyebrow,
  title,
  detail,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.02] p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
        {icon}
        {eyebrow}
      </p>
      <p className="mt-1.5 truncate text-sm font-semibold text-slate-100">{title}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </div>
  );
}

function SectionHeading({
  title,
  description,
  icon,
  scope,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  scope?: string;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          {icon}
          {title}
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">{description}</p>
      </div>
      {scope ? <span className="text-[11px] text-slate-600">{scope}</span> : null}
    </div>
  );
}
