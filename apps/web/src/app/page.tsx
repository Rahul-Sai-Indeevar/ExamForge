import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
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
  { n: "9", name: "Launch", status: "next" },
];

export default function HomePage() {
  return (
    <div className="relative overflow-hidden">
      <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-[720px]" />
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[720px]" />

      <header className="relative z-10 border-b border-white/5">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-400/15 ring-1 ring-emerald-400/30">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>

          <div className="hidden items-center gap-6 text-sm text-slate-400 md:flex">
            <Link href="/discover" className="transition hover:text-white">
              Discover
            </Link>
            <Link href="/leaderboard" className="transition hover:text-white">
              Leaderboard
            </Link>
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#how-it-works" className="transition hover:text-white">
              How it works
            </a>
            <a href="#roadmap" className="transition hover:text-white">
              Roadmap
            </a>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/10 sm:inline-flex"
            >
              <Github className="size-4" aria-hidden />
              GitHub
            </a>
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:text-white"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3.5 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
            >
              Get started
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </nav>
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid max-w-6xl gap-14 px-5 pt-20 pb-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pt-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="size-3.5" aria-hidden />
              Phase 8 complete · AI test generation live
            </span>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-[56px] lg:leading-[1.05]">
              <span className="text-gradient">Forge a timed mock test</span>
              <br />
              out of any question paper.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Upload a PDF of questions and answers. ExamForge turns it into a timed, auto-scored
              exam you can attempt anytime — then retake it, track your improvement, publish it for
              others, and climb the leaderboard.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/discover"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-5 py-3 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                Browse public tests
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a
                href={`${repoUrl}#readme`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-white/20 hover:bg-white/10"
              >
                Read the architecture
              </a>
            </div>

            <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
              {[
                ["Phase", "8 / 9"],
                ["Infra cost", "$0"],
                ["First slice", "~3 wk"],
                ["Core tests", "unit + e2e"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs tracking-wide text-slate-500 uppercase">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold text-slate-100">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div className="absolute -inset-6 rounded-[28px] bg-emerald-400/5 blur-2xl" />
            <div className="card-surface relative rounded-2xl p-5 shadow-2xl shadow-black/50">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 ring-1 ring-white/10">
                  <Timer className="size-3.5" aria-hidden />
                  24:18 left
                </span>
                <span className="text-slate-500">Question 4 of 20</span>
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/8">
                <div className="h-full w-1/5 rounded-full bg-emerald-400" />
              </div>

              <div className="mt-5 rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/8">
                <div className="flex items-center justify-between gap-3">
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

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-400">
                <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
                  <span className="block text-slate-500">Marks</span>
                  <span className="text-sm font-semibold text-slate-200">4.0 / 4.0</span>
                </div>
                <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
                  <span className="block text-slate-500">Negative</span>
                  <span className="text-sm font-semibold text-slate-200">−1.0 per wrong</span>
                </div>
              </div>

              <p className="mt-4 text-center text-[11px] text-slate-500">
                Preview of the live attempt screen
              </p>
            </div>
          </div>
        </section>

        <section id="features" className="border-t border-white/5 bg-black/20">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-widest text-emerald-300 uppercase">
                Product
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                Everything a question paper is missing.
              </h2>
              <p className="mt-4 text-slate-400">
                A paper gives you questions. ExamForge adds the timer, the marking scheme, the
                feedback, the history and the community around it.
              </p>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, body }) => (
                <div
                  key={title}
                  className="card-surface group rounded-xl p-5 transition hover:border-emerald-400/25 hover:bg-white/[0.05]"
                >
                  <span className="grid size-9 place-items-center rounded-lg bg-emerald-400/10 ring-1 ring-emerald-400/20">
                    <Icon className="size-4.5 text-emerald-300" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-[15px] font-semibold text-slate-100">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-white/5">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <p className="text-xs font-semibold tracking-widest text-sky-300 uppercase">
                  Pipeline
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                  Six steps, zero manual marking.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-slate-400">
                Ingestion is the hard part, so it is built as small, inspectable stages with a human
                review step — never one opaque prompt.
              </p>
            </div>

            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {steps.map(({ icon: Icon, title, body }, index) => (
                <li key={title} className="relative rounded-xl border border-white/8 p-5">
                  <span className="absolute top-5 right-5 font-mono text-xs text-slate-600">
                    0{index + 1}
                  </span>
                  <Icon className="size-5 text-sky-300" aria-hidden />
                  <h3 className="mt-4 text-[15px] font-semibold text-slate-100">{title}</h3>
                  <p className="mt-2 text-sm text-slate-400">{body}</p>
                </li>
              ))}
            </ol>

            <div className="card-surface mt-8 flex flex-col gap-4 rounded-xl p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-violet-400/10 ring-1 ring-violet-400/20">
                  <Sparkles className="size-5 text-violet-300" aria-hidden />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-100">
                    Handwritten papers & AI generation
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm text-slate-400">
                    Phase 7 adds OCR, vision transcription, and a separate image/table extraction
                    workstream with a second-model verification pass; Phase 8 generates tests from a
                    topic list. Both stay on free AI tiers.
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">
                Planned
              </span>
            </div>
          </div>
        </section>

        <section id="roadmap" className="border-t border-white/5 bg-black/20">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-widest text-amber-300 uppercase">
                Roadmap
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                Built phase by phase, in public.
              </h2>
              <p className="mt-4 text-slate-400">
                Each phase ends with tests, a commit and a demo note. The first real milestone, a
                full PDF → timed exam → score slice, is live.
              </p>
            </div>

            <div className="mt-10 grid gap-2 sm:grid-cols-2">
              {phases.map((phase) => (
                <div
                  key={phase.n}
                  className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
                    phase.status === "done"
                      ? "border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100"
                      : phase.status === "next"
                        ? "border-sky-400/25 bg-sky-400/[0.06] text-sky-100"
                        : "border-white/8 text-slate-400"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-xs opacity-60">{phase.n.padStart(2, "0")}</span>
                    {phase.name}
                  </span>
                  <span className="text-[11px] tracking-wide uppercase opacity-70">
                    {phase.status === "done" ? "Done" : phase.status === "next" ? "Next" : "Queued"}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
              >
                Create a free account
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a
                href={`${repoUrl}#readme`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-white/25 hover:bg-white/5"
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
          </div>
          <div className="flex items-center gap-6">
            <Link href="/login" className="hover:text-slate-300">
              Log in
            </Link>
            <a
              href={`${repoUrl}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-300"
            >
              GitHub
            </a>
            <a href="/api/health" className="hover:text-slate-300">
              Health
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
