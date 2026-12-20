import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-[480px]" />
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[480px]" />

      <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
        <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="brand-mark size-8 transition-transform duration-300 group-hover:scale-105">
            <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
          </span>
          <span className="text-[15px]">ExamForge</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/"
            className="rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:text-white"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        className="relative z-10 flex flex-1 items-center justify-center px-5 py-12"
      >
        <div className="flex w-full justify-center">{children}</div>
      </main>

      <footer className="relative z-10 border-t border-white/5 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 sm:flex-row">
          <p>ExamForge · turn question papers into timed mock tests</p>
          <nav aria-label="Legal" className="flex items-center gap-4">
            <Link href="/privacy" className="transition hover:text-slate-300">
              Privacy
            </Link>
            <Link href="/terms" className="transition hover:text-slate-300">
              Terms
            </Link>
            <Link href="/content-policy" className="transition hover:text-slate-300">
              Content policy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
