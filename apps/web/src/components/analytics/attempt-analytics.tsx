import { BarChart3, Clock, Target, TrendingDown, TrendingUp } from "lucide-react";
import {
  buildPerformanceRows,
  pickStrongestPerformance,
  pickWeakestPerformance,
  type GradingResult,
  type PerformanceRow,
  type Question,
  type Section,
} from "@examforge/core";
import { formatDuration } from "@/lib/format";
import { ANALYTICS_COLORS, performanceColor } from "./colors";
import { DonutChart } from "./donut-chart";
import { GroupedBarChart } from "./grouped-bar-chart";
import { ScatterPlot } from "./scatter-plot";

interface AttemptAnalyticsProps {
  graded: GradingResult;
  questions: Question[];
  sections: Section[];
  durationSeconds: number | null;
  testTitle: string;
}

const PERFORMANCE_SERIES = [
  { key: "score", label: "Score", color: "var(--chart-emerald)" },
  { key: "accuracy", label: "Accuracy", color: "var(--chart-sky)" },
  { key: "time", label: "Time share", color: "var(--chart-amber)" },
];

function timeTotal(rows: PerformanceRow[]): number {
  return rows.reduce((sum, row) => sum + row.timeSpentSeconds, 0);
}

function barRows(rows: PerformanceRow[], totalTime: number) {
  return rows.map((row) => ({
    key: row.key,
    label: row.label,
    values: [
      row.percentage,
      row.accuracy,
      totalTime > 0 ? (row.timeSpentSeconds / totalTime) * 100 : 0,
    ],
    detail: `${row.correct}/${row.questionCount} correct · ${formatDuration(row.timeSpentSeconds)}`,
  }));
}

function timeSegments(rows: PerformanceRow[]) {
  return rows.map((row, index) => ({
    key: row.key,
    label: row.label,
    value: row.timeSpentSeconds,
    color: ANALYTICS_COLORS[index % ANALYTICS_COLORS.length]!,
  }));
}

function pickRows(rows: PerformanceRow[]): PerformanceRow[] {
  const named = rows.filter((row) => row.key !== "unassigned");
  return named.length > 0 ? named : rows;
}

/**
 * Results-page advanced breakdown: grouped score/accuracy/time bars, two time
 * donuts and an accuracy-vs-score plot. Everything is derived from the same
 * immutable snapshot as the score.
 */
export function AttemptAnalytics({
  graded,
  questions,
  sections,
  durationSeconds,
  testTitle,
}: AttemptAnalyticsProps) {
  const sectionRows = buildPerformanceRows([{ graded, questions, sections }], "section");
  const difficultyRows = buildPerformanceRows([{ graded, questions, sections }], "difficulty");
  const sectionChoices = pickRows(sectionRows);
  const strongestSection =
    pickStrongestPerformance(sectionChoices, 2) ?? pickStrongestPerformance(sectionChoices);
  const weakestSection =
    pickWeakestPerformance(sectionChoices, 2) ?? pickWeakestPerformance(sectionChoices);
  const sectionTime = timeTotal(sectionRows);
  const difficultyTime = timeTotal(difficultyRows);

  if (sectionRows.length === 0 && difficultyRows.length === 0) return null;

  return (
    <section
      className="card-surface space-y-5 rounded-xl p-4 sm:p-5"
      data-testid="attempt-advanced-analytics"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <BarChart3 className="size-4 text-emerald-300" aria-hidden />
            Advanced breakdown
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
            Score, accuracy and answer time by section and difficulty. Time share uses the
            per-question time recorded while answering, not wall-clock test duration.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/20 px-2 py-1 text-[11px] text-slate-400">
          <Clock className="size-3.5 text-sky-300" aria-hidden />
          {formatDuration(durationSeconds)}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-white/8 p-3.5">
          <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
            Section performance
          </h3>
          <div className="mt-3">
            <GroupedBarChart
              rows={barRows(sectionRows, sectionTime)}
              series={PERFORMANCE_SERIES}
              ariaLabel={`Section score, accuracy and time share for ${testTitle}`}
              testId="section-performance"
            />
          </div>
        </div>

        <div className="rounded-xl border border-white/8 p-3.5">
          <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
            Time spent by section
          </h3>
          <div className="mt-3">
            <DonutChart
              segments={timeSegments(sectionRows)}
              centerLabel="answer time"
              ariaLabel="Time spent by section"
              valueFormatter={formatDuration}
              testId="section-time-pie"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-emerald-300 uppercase">
            <TrendingUp className="size-3.5" aria-hidden />
            Strongest section
          </p>
          <p className="mt-1.5 text-sm font-semibold text-slate-100">
            {strongestSection?.label ?? "Not enough section data"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {strongestSection
              ? `${strongestSection.percentage}% score · ${strongestSection.accuracy}% accuracy · ${strongestSection.questionCount} question(s)`
              : "Add sections to your questions to unlock this signal."}
          </p>
        </div>
        <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-amber-300 uppercase">
            <TrendingDown className="size-3.5" aria-hidden />
            Weakest section
          </p>
          <p className="mt-1.5 text-sm font-semibold text-slate-100">
            {weakestSection?.label ?? "Not enough section data"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {weakestSection
              ? `${weakestSection.percentage}% score · ${weakestSection.accuracy}% accuracy · ${weakestSection.questionCount} question(s)`
              : "Add sections to your questions to unlock this signal."}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-white/8 p-3.5">
        <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
          Section strength map
        </h3>
        <p className="mt-1 text-[11px] text-slate-500">
          Top-right is strong and accurate. A wide gap between score and accuracy points to negative
          marking or skipped questions.
        </p>
        <div className="mt-2">
          <ScatterPlot
            points={sectionRows.map((row) => ({
              key: row.key,
              label: row.label,
              x: row.accuracy,
              y: row.percentage,
              size: row.questionCount,
              color: performanceColor(row.percentage),
              detail: `${row.questionCount} question(s), ${formatDuration(row.timeSpentSeconds)}`,
            }))}
            ariaLabel={`Accuracy versus score by section for ${testTitle}`}
            testId="section-strength-plot"
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-white/8 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-300 uppercase">
            <Target className="size-3.5 text-emerald-300" aria-hidden />
            Easy / medium / hard
          </h3>
          <div className="mt-3">
            <GroupedBarChart
              rows={barRows(difficultyRows, difficultyTime)}
              series={PERFORMANCE_SERIES}
              ariaLabel={`Difficulty score, accuracy and time share for ${testTitle}`}
              testId="difficulty-performance"
            />
          </div>
        </div>

        <div className="rounded-xl border border-white/8 p-3.5">
          <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
            Time spent by difficulty
          </h3>
          <div className="mt-3">
            <DonutChart
              segments={timeSegments(difficultyRows)}
              centerLabel="answer time"
              ariaLabel="Time spent by difficulty"
              valueFormatter={formatDuration}
              testId="difficulty-time-pie"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
