import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, GraduationCap, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { getCurrentUser } from "@/lib/auth";

const legalLinks = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/content-policy", label: "Content policy" },
];

export async function LegalShell({
  eyebrow,
  title,
  summary,
  updated = "December 20, 2026",
  children,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  updated?: string;
  children: ReactNode;
}) {
  const user = await getCurrentUser();

  return (
    <div className="relative min-h-screen">
      <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-[360px]" />
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[360px]" />

      <header className="relative z-20 border-b border-white/6 bg-[var(--chrome-bg)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-3 px-5 py-3">
          <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="brand-mark size-8 transition-transform duration-300 group-hover:scale-105">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href={user ? "/dashboard" : "/login"}
              className="inline-flex h-9 items-center rounded-lg border border-white/15 bg-white/5 px-3.5 text-sm font-medium text-slate-200 transition hover:border-white/25 hover:bg-white/10"
            >
              {user ? "Dashboard" : "Log in"}
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="relative z-10 mx-auto max-w-5xl px-5 py-12 sm:py-16">
        <div className="max-w-3xl">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-200"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to home
          </Link>
          <p className="eyebrow-ruled mt-7 text-emerald-300">{eyebrow}</p>
          <h1 className="section-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-400">{summary}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
              <ShieldCheck className="size-3.5 text-emerald-300" aria-hidden />
              Last updated {updated}
            </span>
            <span>Beta notice · not legal advice</span>
          </div>
        </div>

        <article className="mt-10 max-w-3xl space-y-8 rounded-2xl border border-white/8 bg-[var(--card-bg)] p-5 text-sm leading-relaxed text-slate-400 sm:p-8">
          {children}
        </article>
      </main>

      <footer className="relative z-10 border-t border-white/5 py-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>ExamForge · built in public · free beta</p>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-4">
            {legalLinks.map((link) => (
              <Link key={link.href} href={link.href} className="transition hover:text-slate-300">
                {link.label}
              </Link>
            ))}
            <Link href="/discover" className="transition hover:text-slate-300">
              Discover
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight text-slate-100">{title}</h2>
      {children}
    </section>
  );
}

export function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-emerald-300 underline decoration-emerald-400/30 underline-offset-4 transition hover:text-emerald-200"
    >
      {children}
    </a>
  );
}

export const repositoryUrl = "https://github.com/Rahul-Sai-Indeevar/ExamForge";
export const issuesUrl = `${repositoryUrl}/issues`;
