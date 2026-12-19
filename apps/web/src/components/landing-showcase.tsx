"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  FileText,
  LayoutDashboard,
  ListChecks,
  Timer,
  TrendingUp,
  Trophy,
  Upload,
  UserRound,
} from "lucide-react";

const SLIDE_INTERVAL_MS = 2800;

const badgeTones = {
  violet: "border-violet-400/30 bg-[var(--chip-violet)] text-violet-200",
  emerald: "border-emerald-400/30 bg-[var(--chip-emerald)] text-emerald-200",
  sky: "border-sky-400/30 bg-[var(--chip-sky)] text-sky-200",
  amber: "border-amber-400/30 bg-[var(--chip-amber)] text-amber-200",
} as const;

const controlButtonClass =
  "grid size-7 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 transition hover:border-emerald-400/30 hover:bg-emerald-400/10 hover:text-emerald-200";

function CheckOption({ selected, children }: { selected?: boolean; children: ReactNode }) {
  return (
    <span
      className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${
        selected
          ? "bg-emerald-400/10 text-emerald-100 ring-1 ring-emerald-400/25"
          : "text-slate-400 ring-1 ring-white/5"
      }`}
    >
      {selected ? (
        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300" aria-hidden />
      ) : (
        <Circle className="size-3.5 shrink-0 text-slate-600" aria-hidden />
      )}
      {children}
    </span>
  );
}

function AttemptSlide() {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 ring-1 ring-white/10">
          <Timer className="size-3.5" aria-hidden />
          24:18 left
        </span>
        <span className="text-slate-500">Question 4 of 20 · Single choice</span>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/8">
        <div className="shimmer-bar h-full w-1/5 rounded-full" />
      </div>

      <div className="mt-4 rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/8">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-slate-200">
            A body is thrown vertically upward. At the highest point, its acceleration is…
          </p>
          <span className="shrink-0 rounded-md bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-400/20">
            high confidence
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {[
            ["A", "zero", false],
            ["B", "g downward", true],
            ["C", "g upward", false],
            ["D", "infinite", false],
          ].map(([label, text, selected]) => (
            <div
              key={String(label)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ring-1 ${
                selected
                  ? "bg-emerald-400/10 text-emerald-100 ring-emerald-400/30"
                  : "text-slate-400 ring-white/5"
              }`}
            >
              <span
                className={`grid size-5 place-items-center rounded-full text-[10px] font-semibold ${
                  selected ? "bg-emerald-400 text-emerald-950" : "bg-white/5 text-slate-400"
                }`}
              >
                {label}
              </span>
              {text}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-400">
        <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
          <span className="block text-slate-500">Marks</span>
          <span className="text-sm font-semibold text-slate-200">4.0 / 4.0</span>
        </div>
        <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
          <span className="block text-slate-500">Negative</span>
          <span className="text-sm font-semibold text-slate-200">−1.0 per wrong</span>
        </div>
      </div>
    </div>
  );
}

function FormatsSlide() {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 ring-1 ring-white/10">
          <ListChecks className="size-3.5 text-sky-300" aria-hidden />
          Mixed question formats
        </span>
        <span className="text-slate-500">Every type auto-scored</span>
      </div>

      <div className="mt-3 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold tracking-wide text-violet-300 uppercase">
            Multiple select · 4 marks
          </span>
          <span className="rounded-md bg-violet-400/10 px-2 py-0.5 text-[10px] text-violet-200 ring-1 ring-violet-400/20">
            2 of 4 selected
          </span>
        </div>
        <p className="mt-2 text-sm font-medium text-slate-200">
          Which of the following are SI base units?
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs">
          <CheckOption selected>kilogram</CheckOption>
          <CheckOption selected>second</CheckOption>
          <CheckOption>newton</CheckOption>
          <CheckOption>pascal</CheckOption>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
          <p className="text-[10px] font-semibold tracking-wide text-sky-300 uppercase">
            Numerical
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            A car accelerates from rest at 2 m/s² for 5 s. Final speed?
          </p>
          <div className="mt-2 flex items-center justify-between rounded-lg border border-sky-400/25 bg-black/30 px-2.5 py-1.5 text-sm text-sky-100">
            <span>10</span>
            <span className="text-[10px] text-sky-300/70">m/s</span>
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
          <p className="text-[10px] font-semibold tracking-wide text-amber-300 uppercase">
            True / False
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Mass is a vector quantity.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-center text-xs">
            <span className="rounded-lg py-1.5 text-slate-400 ring-1 ring-white/8">True</span>
            <span className="rounded-lg bg-emerald-400/10 py-1.5 text-emerald-100 ring-1 ring-emerald-400/30">
              False
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
        <span className="rounded-md bg-white/[0.04] px-2 py-1 ring-1 ring-white/8">
          Single choice
        </span>
        <span className="rounded-md bg-white/[0.04] px-2 py-1 ring-1 ring-white/8">
          Multiple select
        </span>
        <span className="rounded-md bg-white/[0.04] px-2 py-1 ring-1 ring-white/8">
          True / False
        </span>
        <span className="rounded-md bg-white/[0.04] px-2 py-1 ring-1 ring-white/8">Numerical</span>
        <span className="rounded-md bg-white/[0.04] px-2 py-1 ring-1 ring-white/8">
          Short answer
        </span>
      </div>
    </div>
  );
}

function ReviewSlide() {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 text-slate-300 ring-1 ring-white/10">
          <FileText className="size-3.5 text-emerald-300" aria-hidden />
          Review Studio
        </span>
        <span className="text-slate-500">18 questions extracted</span>
      </div>

      <div className="mt-3 rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/8">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold tracking-wide text-emerald-300 uppercase">
            Question 07 · Single choice
          </span>
          <span className="rounded-md bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200 ring-1 ring-amber-400/20">
            Check answer key
          </span>
        </div>
        <p className="mt-2 text-sm font-medium text-slate-200">
          The escape velocity of Earth is approximately…
        </p>
        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-slate-400 ring-1 ring-white/5">
            <span>A. 7.9 km/s</span>
            <span className="text-[10px] text-slate-600">option</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-400/10 px-3 py-2 text-emerald-100 ring-1 ring-emerald-400/30">
            <span>B. 11.2 km/s</span>
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
              <CheckCircle2 className="size-3" aria-hidden /> Answer key
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-slate-400 ring-1 ring-white/5">
            <span>C. 3.0 × 10⁸ m/s</span>
            <span className="text-[10px] text-slate-600">option</span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/20 px-3 py-2 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Upload className="size-3.5 text-emerald-300" aria-hidden />
          Typed, scanned or handwritten PDF
        </span>
        <span className="rounded-md bg-emerald-400/10 px-2 py-0.5 font-medium text-emerald-300 ring-1 ring-emerald-400/20">
          Save draft
        </span>
      </div>
    </div>
  );
}

function DashboardSlide() {
  const stats = [
    { label: "Tests", value: "12", tone: "text-emerald-300" },
    { label: "Attempts", value: "34", tone: "text-sky-300" },
    { label: "Best score", value: "92%", tone: "text-amber-300" },
    { label: "Global rank", value: "#14", tone: "text-violet-300" },
  ];
  const bars = [42, 68, 54, 86, 62, 94, 76];

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 text-slate-300 ring-1 ring-white/10">
          <LayoutDashboard className="size-3.5 text-emerald-300" aria-hidden />
          Dashboard overview
        </span>
        <span className="text-slate-500">Welcome back, Rahul</span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2"
          >
            <p className="text-[9px] tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className={`mt-0.5 text-lg font-semibold ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-2.5 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-200">Setup checklist</span>
          <span className="text-[10px] font-medium text-emerald-300">5 / 5 complete</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="shimmer-bar h-full w-full rounded-full" />
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10px] text-slate-400">
          {["Account created", "Profile provisioned", "Database connected", "Paper imported"].map(
            (item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3 shrink-0 text-emerald-400" aria-hidden />
                {item}
              </span>
            ),
          )}
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
          <p className="text-[10px] tracking-wide text-slate-500 uppercase">Weekly activity</p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-100">6 attempts</p>
            <div className="flex h-9 items-end gap-1">
              {bars.map((height, index) => (
                <span
                  key={index}
                  className={`w-1.5 rounded-full ${
                    index === 5 ? "bg-emerald-300" : "bg-sky-400/45"
                  }`}
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
          <p className="text-[10px] tracking-wide text-slate-500 uppercase">Recommended next</p>
          <p className="mt-1.5 text-sm font-medium text-slate-200">Rotational motion</p>
          <p className="mt-0.5 text-[10px] text-slate-500">18 questions · 30 min · Medium</p>
        </div>
      </div>
    </div>
  );
}

function ProfileSlide() {
  const sections = [
    { name: "Physics", value: 84, tone: "bg-emerald-400" },
    { name: "Chemistry", value: 71, tone: "bg-sky-400" },
    { name: "Maths", value: 93, tone: "bg-violet-400" },
  ];
  const points: [number, number][] = [
    [4, 60],
    [80, 50],
    [158, 54],
    [236, 32],
    [316, 14],
  ];

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 text-slate-300 ring-1 ring-white/10">
          <UserRound className="size-3.5 text-emerald-300" aria-hidden />
          Profile analytics
        </span>
        <span className="text-slate-500">Last 30 days</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {sections.map((section) => (
          <div
            key={section.name}
            className="rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/8"
          >
            <p className="text-base font-semibold text-slate-100">{section.value}%</p>
            <p className="text-[10px] text-slate-500">{section.name}</p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/8">
              <div
                className={`h-full rounded-full ${section.tone}`}
                style={{ width: `${section.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-2.5 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
            <TrendingUp className="size-3.5 text-emerald-300" aria-hidden />
            Score trend
          </span>
          <span className="rounded-md bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-300 ring-1 ring-emerald-400/20">
            +12% vs last attempt
          </span>
        </div>
        <svg
          viewBox="0 0 320 76"
          className="mt-2 h-16 w-full overflow-visible"
          role="img"
          aria-label="Score trend chart improving across five attempts"
        >
          <defs>
            <linearGradient id="landing-trend-stroke" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="var(--chart-emerald)" />
              <stop offset="55%" stopColor="var(--chart-sky)" />
              <stop offset="100%" stopColor="var(--chart-violet)" />
            </linearGradient>
          </defs>
          <line x1="0" y1="20" x2="320" y2="20" stroke="var(--chart-grid)" />
          <line x1="0" y1="44" x2="320" y2="44" stroke="var(--chart-grid)" />
          <line x1="0" y1="66" x2="320" y2="66" stroke="var(--chart-grid)" />
          <polyline
            fill="none"
            stroke="url(#landing-trend-stroke)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points.map(([x, y]) => `${x},${y}`).join(" ")}
          />
          {points.map(([cx, cy]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r="3"
              fill="var(--chart-surface)"
              stroke="var(--chart-emerald)"
              strokeWidth="2"
            />
          ))}
        </svg>
        <div className="mt-0.5 flex justify-between text-[9px] text-slate-600">
          <span>Attempt 1</span>
          <span>Attempt 3</span>
          <span>Attempt 5</span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-emerald-400/[0.05] p-3 ring-1 ring-emerald-400/15">
          <p className="text-[10px] font-semibold tracking-wide text-emerald-300 uppercase">
            Strong topics
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] text-emerald-100/80">
            <span className="rounded-md bg-emerald-400/10 px-1.5 py-0.5">Kinematics 94%</span>
            <span className="rounded-md bg-emerald-400/10 px-1.5 py-0.5">Calculus 91%</span>
          </div>
        </div>
        <div className="rounded-xl bg-amber-400/[0.04] p-3 ring-1 ring-amber-400/15">
          <p className="text-[10px] font-semibold tracking-wide text-amber-300 uppercase">
            Focus next
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] text-amber-100/80">
            <span className="rounded-md bg-amber-400/10 px-1.5 py-0.5">Thermodynamics 58%</span>
            <span className="rounded-md bg-amber-400/10 px-1.5 py-0.5">Optics 63%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function LeaderboardSlide() {
  const rows: {
    rank: number;
    name: string;
    handle: string;
    points: string;
    xp: string;
    tone: string;
    current?: boolean;
  }[] = [
    {
      rank: 1,
      name: "Ananya Sharma",
      handle: "@ananya",
      points: "98.4",
      xp: "2,480 XP",
      tone: "bg-amber-400/15 text-amber-300 ring-amber-400/30",
    },
    {
      rank: 2,
      name: "Arjun Mehta",
      handle: "@arjun",
      points: "96.2",
      xp: "2,310 XP",
      tone: "bg-slate-300/10 text-slate-200 ring-slate-300/20",
    },
    {
      rank: 3,
      name: "Meera Iyer",
      handle: "@meera",
      points: "94.7",
      xp: "2,120 XP",
      tone: "bg-orange-400/10 text-orange-300 ring-orange-400/20",
    },
    {
      rank: 14,
      name: "You",
      handle: "@rahul",
      points: "86.1",
      xp: "1,240 XP",
      tone: "",
      current: true,
    },
  ];

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 text-slate-300 ring-1 ring-white/10">
          <Trophy className="size-3.5 text-amber-300" aria-hidden />
          Global leaderboard
        </span>
        <span className="text-slate-500">Ranked by percentile points</span>
      </div>

      <div className="mt-3 space-y-2">
        {rows.map((row) => (
          <div
            key={row.rank}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${
              row.current ? "bg-emerald-400/10 ring-emerald-400/30" : "bg-white/[0.03] ring-white/8"
            }`}
          >
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold ring-1 ${
                row.tone || "bg-emerald-400/15 text-emerald-300 ring-emerald-400/25"
              }`}
            >
              {row.rank}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-100">
                {row.name}{" "}
                <span className="text-[10px] font-normal text-slate-500">{row.handle}</span>
              </p>
              <p className="text-[10px] text-slate-500">
                {row.current ? "Your best public rank" : "3+ public tests qualified"}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold text-emerald-200">{row.points} pts</p>
              <p className="text-[10px] text-slate-500">{row.xp}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/20 px-3 py-2 text-[11px] text-slate-400">
        <span>Per-test and global boards</span>
        <span className="rounded-md bg-amber-400/10 px-2 py-0.5 text-amber-200 ring-1 ring-amber-400/20">
          Top 3 earn badges
        </span>
      </div>
    </div>
  );
}

const SLIDES = [
  {
    id: "attempt",
    label: "Timed attempt",
    caption: "Server-authoritative countdown, autosave and resume — no lost answers.",
    icon: Timer,
    badgeTone: "violet",
    topBadge: "AI-generated labelled",
    bottomBadge: "Auto-graded instantly",
    content: <AttemptSlide />,
  },
  {
    id: "formats",
    label: "Question formats",
    caption: "Single choice, multi-select, true/false, numerical and short answer.",
    icon: ListChecks,
    badgeTone: "sky",
    topBadge: "5 question formats",
    bottomBadge: "Instant scoring",
    content: <FormatsSlide />,
  },
  {
    id: "review",
    label: "Paper import & review",
    caption: "OCR, vision parsing and Review Studio keep you in control before publishing.",
    icon: FileText,
    badgeTone: "violet",
    topBadge: "Review before publish",
    bottomBadge: "Confidence-aware review",
    content: <ReviewSlide />,
  },
  {
    id: "dashboard",
    label: "Dashboard",
    caption: "Stats, setup progress, recent activity and next steps in one place.",
    icon: LayoutDashboard,
    badgeTone: "emerald",
    topBadge: "Live dashboard",
    bottomBadge: "Progress synced",
    content: <DashboardSlide />,
  },
  {
    id: "profile",
    label: "Profile analytics",
    caption: "Section strengths, score trends and topic-level focus areas.",
    icon: BarChart3,
    badgeTone: "sky",
    topBadge: "Deep analytics",
    bottomBadge: "Retake insights",
    content: <ProfileSlide />,
  },
  {
    id: "leaderboard",
    label: "Leaderboard",
    caption: "Per-test and global ranking by percentile points and XP.",
    icon: Trophy,
    badgeTone: "amber",
    topBadge: "Global ranking",
    bottomBadge: "Public tests & XP",
    content: <LeaderboardSlide />,
  },
] as const;

export function LandingShowcase() {
  const [active, setActive] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % SLIDES.length);
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [reducedMotion]);

  const current = SLIDES[active]!;
  const TopIcon = current.icon;
  const topTone = badgeTones[current.badgeTone];

  function goTo(index: number) {
    setActive((index + SLIDES.length) % SLIDES.length);
  }

  return (
    <div className="reveal-up reveal-delay-2 relative">
      <div className="pointer-events-none absolute -inset-8 rounded-[36px] bg-emerald-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-8 -bottom-8 size-48 rounded-full bg-violet-500/15 blur-3xl" />

      <div className="glow-frame card-surface relative overflow-hidden rounded-2xl p-5 shadow-2xl shadow-[color:var(--shadow-color)]">
        <div className="preview-scan" aria-hidden="true" />

        <div role="region" aria-roledescription="carousel" aria-label="ExamForge product preview">
          <div className="grid">
            {SLIDES.map((slide, index) => {
              const isActive = index === active;
              return (
                <div
                  key={slide.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${index + 1} of ${SLIDES.length}: ${slide.label}`}
                  aria-hidden={!isActive}
                  className={`col-start-1 row-start-1 transition-all duration-500 ease-out ${
                    isActive
                      ? "translate-y-0 opacity-100"
                      : "pointer-events-none translate-y-2 opacity-0"
                  }`}
                >
                  {slide.content}
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-white/6 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-medium text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
                {current.label}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{current.caption}</p>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
              <div className="flex items-center gap-1.5">
                {SLIDES.map((slide, index) => {
                  const isActive = index === active;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => goTo(index)}
                      aria-label={`Show sample ${index + 1}: ${slide.label}`}
                      aria-current={isActive ? "true" : undefined}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        isActive
                          ? "w-5 bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.65)]"
                          : "w-1.5 bg-white/20 hover:bg-white/40"
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => goTo(active - 1)}
                  aria-label="Previous sample"
                  title="Previous sample"
                  className={controlButtonClass}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => goTo(active + 1)}
                  aria-label="Next sample"
                  title="Next sample"
                  className={controlButtonClass}
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`pointer-events-none absolute -top-3 -right-3 hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-xl shadow-[color:var(--shadow-color)] backdrop-blur md:flex ${topTone}`}
      >
        <TopIcon className="size-3.5" aria-hidden /> {current.topBadge}
      </div>
      <div className="pointer-events-none absolute -bottom-4 -left-4 hidden items-center gap-2 rounded-xl border border-emerald-400/25 bg-[var(--chip-emerald)] px-3 py-2 text-[11px] font-medium text-emerald-200 shadow-xl shadow-[color:var(--shadow-color)] backdrop-blur sm:flex">
        <span className="status-pulse" aria-hidden /> {current.bottomBadge}
      </div>
    </div>
  );
}
