import Link from "next/link";
import { Compass, GraduationCap, LogIn, Trophy } from "lucide-react";
import { cn } from "@examforge/ui";
import { ThemeToggle } from "@/components/theme-toggle";

export function PublicHeader({
  signedIn,
  active,
}: {
  signedIn: boolean;
  active?: "discover" | "leaderboard";
}) {
  const links = [
    { href: "/discover", label: "Discover", icon: Compass, key: "discover" as const },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy, key: "leaderboard" as const },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/6 bg-[var(--chrome-bg)] backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="flex items-center gap-5">
          <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="brand-mark size-8 transition-transform duration-300 group-hover:scale-105">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>

          <nav className="flex items-center gap-1 rounded-xl border border-white/6 bg-white/[0.025] p-1 text-sm">
            {links.map(({ href, label, icon: Icon, key }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-all duration-200",
                  active === key
                    ? "bg-emerald-400/10 text-emerald-100 shadow-[0_0_24px_-12px_rgba(52,211,153,0.8)] ring-1 ring-emerald-400/20"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon
                  className={cn("size-3.5", active === key ? "text-emerald-300" : undefined)}
                  aria-hidden
                />
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {signedIn ? (
            <Link
              href="/dashboard"
              className="btn-sheen inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-3.5 text-sm font-medium text-emerald-200 transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-400/15"
            >
              Dashboard
            </Link>
          ) : (
            <Link
              href="/login"
              className="btn-sheen inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 text-sm font-medium text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/10"
            >
              <LogIn className="size-4" /> Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
