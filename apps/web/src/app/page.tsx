import type { CSSProperties } from "react";
import Link from "next/link";
import { HeroConstellation } from "@/components/hero-constellation";
import { LandingShowcase } from "@/components/landing-showcase";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  FileUp,
  Github,
  GraduationCap,
  ListChecks,
  Medal,
  Search,
  Sparkles,
  Timer,
  Trophy,
  Users,
} from "lucide-react";

const repoUrl = "https://github.com/Rahul-Sai-Indeevar/ExamForge";

const tickerItems = [
  "Phase 9 · Launch hardening live",
  "Typed, scanned & handwritten PDFs",
  "Server-authoritative timed attempts",
  "Section, topic & difficulty analytics",
  "Per-test and global leaderboards",
  "PWA offline attempt backup",
];

const features = [
  {
    icon: FileUp,
    title: "PDF → structured exam",
    body: "Upload a question paper and get questions, options, answer keys and explanations extracted automatically — with a review step you control.",
  },
  {
    icon: Sparkles,
    title: "Topic → test with AI",
    body: "Describe a topic, question count, duration and difficulty. Gemini drafts a labelled practice test for you to review before publishing.",
  },
  {
    icon: Timer,
    title: "Real timed attempts",
    body: "Server-authoritative countdown, autosave and resume. A reload or a dropped connection never costs you your answers.",
  },
  {
    icon: BarChart3,
    title: "Deep analytics",
    body: "See exactly where marks and time went — section and difficulty charts, strong/weak topics, profile heatmaps and score trends.",
  },
  {
    icon: BookOpenCheck,
    title: "Retake & improve",
    body: "Every attempt is stored. Compare against your last and best attempt to see what improved and what regressed.",
  },
  {
    icon: Trophy,
    title: "Public tests & leaderboards",
    body: "Publish a test for anyone to attempt. Per-test top scorers and a global board keep practice competitive.",
  },
  {
    icon: Search,
    title: "Search & recommendations",
    body: "Filter by exam type, subject, difficulty, duration and tags. Get similar tests recommended after every attempt.",
  },
];

const steps = [
  { icon: FileUp, title: "Upload", body: "Upload a PDF or describe a topic to generate." },
  {
    icon: Sparkles,
    title: "Parse",
    body: "Heuristics, Gemini structuring/vision and validated AI generation.",
  },
  {
    icon: ListChecks,
    title: "Review",
    body: "Fix anything in Review Studio before publishing.",
  },
  { icon: Timer, title: "Attempt", body: "Real countdown, autosave, resume, auto-submit." },
  { icon: Medal, title: "Score", body: "Instant marks breakdown and answer review." },
  { icon: Users, title: "Share", body: "Publish, compete, and discover similar tests." },
];

const phases = [
  { n: "0", name: "Foundations", status: "done" },
  { n: "1", name: "Auth & shell", status: "done" },
  { n: "2", name: "Vertical slice", status: "done" },
  { n: "3", name: "Exam engine", status: "done" },
  { n: "4", name: "History", status: "done" },
  { n: "5", name: "Public library", status: "done" },
  { n: "5.5", name: "Advanced analytics", status: "done" },
  { n: "6", name: "Recommendations", status: "done" },
  { n: "7", name: "Robust ingestion", status: "done" },
  { n: "7.5", name: "Ingestion latency", status: "done" },
  { n: "8", name: "AI generation", status: "done" },
  { n: "9", name: "Launch hardening", status: "done" },
];

const featureTones = [
  "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  "bg-violet-400/10 text-violet-300 ring-violet-400/20",
  "bg-sky-400/10 text-sky-300 ring-sky-400/20",
  "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  "bg-sky-400/10 text-sky-300 ring-sky-400/20",
];

function revealDelay(index: number, step = 75): CSSProperties {
  return { "--reveal-delay": `${index * step}ms` } as CSSProperties;
}

export default function HomePage() {
  return (
    <div className="relative overflow-x-clip">
      <div className="ticker-bar" aria-label="ExamForge highlights">
        <div className="marquee flex h-8 items-center overflow-hidden">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <div key={copy} className="marquee-group" aria-hidden={copy === 1}>
                {tickerItems.map((item) => (
                  <span
                    key={`${copy}-${item}`}
                    className="inline-flex items-center gap-2.5 px-5 font-mono text-[10px] font-medium tracking-[0.16em] whitespace-nowrap text-slate-400 uppercase"
                  >
                    <span
                      className="size-1 rounded-full bg-emerald-400 shadow-[0_0_8px_var(--constellation-glow)]"
                      aria-hidden
                    />
                    {item}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-[860px]" />
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[860px]" />

      <header className="sticky top-0 z-50 border-b border-white/6 bg-[var(--chrome-bg)] backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="brand-mark size-8 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-6">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>

          <div className="hidden items-center gap-6 text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase md:flex">
            {[
              { href: "/discover", label: "Discover" },
              { href: "/leaderboard", label: "Leaderboard" },
              { href: "#features", label: "Features" },
              { href: "#how-it-works", label: "How it works" },
              { href: "#roadmap", label: "Roadmap" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="relative transition after:absolute after:-bottom-1.5 after:left-0 after:h-px after:w-0 after:bg-gradient-to-r after:from-emerald-300 after:to-sky-400 after:transition-all after:duration-300 hover:text-white hover:after:w-full"
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <a
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-medium text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/10 sm:inline-flex"
            >
              <Github className="size-4" aria-hidden />
              GitHub
            </a>
            <Link
              href="/login"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:text-white sm:inline-flex"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="btn-glow btn-sheen inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3.5 py-2 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
            >
              Get started
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </nav>
      </header>

      <main id="main-content" className="relative z-10">
        <section className="relative mx-auto grid max-w-6xl gap-16 px-5 pt-16 pb-24 lg:grid-cols-[1.04fr_0.96fr] lg:items-center lg:pt-24">
          <div className="relative z-10">
            <div className="reveal-up flex flex-wrap items-center gap-3">
              <span className="eyebrow-ruled text-emerald-300">
                Engineering exam practice / 009
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200 shadow-[0_0_30px_-12px_rgba(52,211,153,0.8)]">
                <span className="status-pulse" aria-hidden />
                <span className="text-sheen">Phase 9 · Launch hardening live</span>
              </span>
            </div>

            <h1 className="reveal-up reveal-delay-1 mt-7 text-[44px] leading-[0.98] font-semibold tracking-[-0.045em] text-balance text-slate-50 sm:text-6xl lg:text-[72px]">
              <span className="block">
                Forge a <span className="text-gradient">timed</span>{" "}
              </span>
              <span className="relative inline-block w-fit">
                <span className="font-editorial text-[1.08em] font-normal text-emerald-300">
                  mock test
                </span>
                <svg
                  className="hero-underline"
                  viewBox="0 0 320 14"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="hero-underline-gradient" x1="0" x2="1">
                      <stop offset="0%" stopColor="var(--chart-emerald)" />
                      <stop offset="55%" stopColor="var(--chart-sky)" />
                      <stop offset="100%" stopColor="var(--chart-violet)" />
                    </linearGradient>
                  </defs>
                  <path pathLength="1" d="M3 9 C 78 2, 176 13, 317 5" />
                </svg>
              </span>{" "}
              <span className="block">out of any paper.</span>
            </h1>

            <p className="reveal-up reveal-delay-2 mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-[17px]">
              Upload a question-paper PDF or describe a topic. ExamForge turns it into a timed,
              auto-scored exam you can attempt anytime — then retake it, track your improvement,
              publish it for others, and climb the leaderboard.
            </p>

            <div className="reveal-up reveal-delay-3 mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/discover"
                className="btn-glow btn-sheen group inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-5 py-3 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                Browse public tests
                <ArrowRight
                  className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden
                />
              </Link>
              <a
                href={`${repoUrl}#readme`}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/10"
              >
                <BookOpen
                  className="size-4 text-sky-300 transition-transform duration-300 group-hover:-rotate-6"
                  aria-hidden
                />
                Read the architecture
              </a>
            </div>

            <dl className="reveal-up reveal-delay-4 mt-12 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ["08 / 09", "Phases shipped"],
                ["$0", "Infra cost"],
                ["~3 wk", "First slice"],
                ["E2E", "Core test suite"],
              ].map(([value, label]) => (
                <div
                  key={label}
                  className="group rounded-xl border border-white/8 bg-white/[0.025] px-3 py-2.5 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-400/25 hover:bg-white/[0.045]"
                >
                  <dt className="font-mono text-[9px] tracking-[0.14em] text-slate-500 uppercase">
                    {label}
                  </dt>
                  <dd className="font-display mt-1 text-lg font-semibold text-slate-100 transition-colors group-hover:text-emerald-200">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative z-10">
            <div
              className="orbit-ring -top-12 -right-10 hidden size-44 opacity-70 sm:block"
              aria-hidden
            />
            <div
              className="orbit-ring -bottom-16 -left-14 hidden size-56 opacity-40 [animation-direction:reverse] lg:block"
              aria-hidden
            />
            <LandingShowcase />
          </div>
        </section>

        <section
          id="signal-map"
          aria-labelledby="signal-map-heading"
          className="relative scroll-mt-20 border-t border-white/5"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 lg:grid-cols-[0.78fr_1.22fr] lg:gap-12 lg:py-24">
            <div data-reveal>
              <p className="eyebrow-ruled text-emerald-300">Signal map</p>
              <h2
                id="signal-map-heading"
                className="section-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl"
              >
                Every paper becomes a{" "}
                <span className="font-editorial text-emerald-300">connected path.</span>
              </h2>
              <p className="mt-4 max-w-md text-slate-400">
                Follow the flow from PDF to parse, review and timed exams. Each node keeps its
                source, edits and results linked — nothing disappears into a black box.
              </p>
              <a
                href="#how-it-works"
                className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold text-emerald-300 transition hover:text-emerald-200"
              >
                See how the pipeline works
                <ArrowRight
                  className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden
                />
              </a>
            </div>

            <div
              className="glow-frame card-surface relative rounded-2xl"
              data-reveal
              style={revealDelay(1, 80)}
              role="img"
              aria-label="Flowing constellation map connecting PDF upload, parsing, review and timed exams, with floating score, timer and confidence chips"
            >
              <div className="relative h-[340px] overflow-hidden rounded-2xl sm:h-[430px] lg:h-[500px]">
                <div className="constellation-backdrop" aria-hidden />
                <HeroConstellation />
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="relative scroll-mt-20 border-t border-white/5 bg-black/20"
        >
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="max-w-2xl" data-reveal>
              <p className="eyebrow-ruled text-emerald-300">Product</p>
              <h2 className="section-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                Everything a paper is{" "}
                <span className="font-editorial text-emerald-300">missing.</span>
              </h2>
              <p className="mt-4 text-slate-400">
                A paper gives you questions. ExamForge adds the timer, the marking scheme, the
                feedback, the history and the community around it.
              </p>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, body }, index) => (
                <article
                  key={title}
                  data-reveal
                  style={revealDelay(index, 65)}
                  className="card-surface card-lift spotlight-card group relative rounded-2xl p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`grid size-10 place-items-center rounded-xl ring-1 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${featureTones[index % featureTones.length]}`}
                    >
                      <Icon className="size-4.5" aria-hidden />
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.16em] text-slate-600 transition-colors group-hover:text-emerald-300/80">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-4 text-[15px] font-semibold text-slate-100 transition-colors group-hover:text-white">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="relative scroll-mt-20 border-t border-white/5">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div
              className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
              data-reveal
            >
              <div className="max-w-xl">
                <p className="eyebrow-ruled text-sky-300">Pipeline</p>
                <h2 className="section-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                  Six steps,{" "}
                  <span className="font-editorial text-sky-300">zero manual marking.</span>
                </h2>
              </div>
              <p className="max-w-sm text-sm text-slate-400">
                Ingestion is the hard part, so it is built as small, inspectable stages with a human
                review step — never one opaque prompt.
              </p>
            </div>

            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {steps.map(({ icon: Icon, title, body }, index) => (
                <li
                  key={title}
                  data-reveal
                  style={revealDelay(index, 65)}
                  className="card-surface card-lift spotlight-card group relative rounded-2xl p-5"
                >
                  <span className="absolute top-5 right-5 font-mono text-[10px] tracking-[0.16em] text-slate-600 transition-colors group-hover:text-emerald-300/80">
                    0{index + 1}
                  </span>
                  <span className="grid size-10 place-items-center rounded-xl bg-sky-400/10 ring-1 ring-sky-400/20 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                    <Icon className="size-5 text-sky-300" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-[15px] font-semibold text-slate-100 transition-colors group-hover:text-white">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-400">{body}</p>
                </li>
              ))}
            </ol>

            <div
              className="glow-frame card-surface mt-8 flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between"
              data-reveal
            >
              <div className="flex items-start gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-400/10 shadow-[0_0_28px_-10px_rgba(167,139,250,0.7)] ring-1 ring-violet-400/20">
                  <Sparkles className="size-5 text-violet-300" aria-hidden />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-100">
                    Handwritten, scanned and AI-generated tests
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm text-slate-400">
                    Phase 7 and 7.5 add OCR, vision transcription, verified structured extraction
                    and a fast path with background queueing; Phase 8 generates review-ready tests
                    from a topic prompt. Phase 9 adds password recovery, legal and content-policy
                    pages, moderation, rate limits, privacy-light telemetry, PWA offline attempt
                    backups and launch runbooks — still on free tiers.
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">
                <span className="status-pulse" aria-hidden /> Live
              </span>
            </div>
          </div>
        </section>

        <section id="roadmap" className="relative scroll-mt-20 border-t border-white/5 bg-black/20">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="max-w-2xl" data-reveal>
              <p className="eyebrow-ruled text-amber-300">Roadmap</p>
              <h2 className="section-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                Built phase by phase,{" "}
                <span className="font-editorial text-amber-300">in public.</span>
              </h2>
              <p className="mt-4 text-slate-400">
                Each phase ends with tests, a commit and a demo note. The first real milestone, a
                full PDF → timed exam → score slice, is live.
              </p>
            </div>

            <div className="mt-10 grid gap-2 sm:grid-cols-2">
              {phases.map((phase, index) => (
                <div
                  key={phase.n}
                  data-reveal
                  style={revealDelay(index, 28)}
                  className={`group flex items-center justify-between rounded-lg border px-4 py-3 text-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-22px_var(--shadow-color)] ${
                    phase.status === "done"
                      ? "border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100"
                      : phase.status === "next"
                        ? "border-sky-400/25 bg-sky-400/[0.06] text-sky-100"
                        : "border-white/8 text-slate-400"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`size-1.5 rounded-full transition-transform duration-300 group-hover:scale-125 ${
                        phase.status === "done"
                          ? "bg-emerald-400 shadow-[0_0_10px_var(--constellation-glow)]"
                          : phase.status === "next"
                            ? "bg-sky-400"
                            : "bg-slate-600"
                      }`}
                      aria-hidden
                    />
                    <span className="font-mono text-xs opacity-60">{phase.n.padStart(2, "0")}</span>
                    {phase.name}
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.12em] uppercase opacity-70">
                    {phase.status === "done" ? "Done" : phase.status === "next" ? "Next" : "Queued"}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-3" data-reveal>
              <Link
                href="/signup"
                className="btn-sheen group inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-950 shadow-[0_12px_30px_-14px_var(--shadow-color)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-200"
              >
                Create a free account
                <ArrowRight
                  className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden
                />
              </Link>
              <a
                href={`${repoUrl}#readme`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/5"
              >
                <Github className="size-4" aria-hidden />
                Follow the build
              </a>
              <span className="text-sm text-slate-500">
                Free-tier infrastructure: Vercel Hobby + Supabase Free + Gemini free tier.
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="size-4 text-slate-400" aria-hidden />
            <span>ExamForge · built in public</span>
            <span className="status-pulse ml-1" aria-hidden />
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/login" className="transition hover:text-slate-300">
              Log in
            </Link>
            <Link href="/privacy" className="transition hover:text-slate-300">
              Privacy
            </Link>
            <Link href="/terms" className="transition hover:text-slate-300">
              Terms
            </Link>
            <Link href="/content-policy" className="transition hover:text-slate-300">
              Content policy
            </Link>
            <a
              href={`${repoUrl}`}
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-slate-300"
            >
              GitHub
            </a>
            <a href="/api/health" className="transition hover:text-slate-300">
              Health
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
