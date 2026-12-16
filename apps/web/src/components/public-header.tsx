import Link from "next/link";
import { Compass, GraduationCap, LogIn, Trophy } from "lucide-react";
import { cn } from "@examforge/ui";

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
    <header className="border-b border-white/6">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-400/15 ring-1 ring-emerald-400/30">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>

          <nav className="flex items-center gap-1 text-sm">
            {links.map(({ href, label, icon: Icon, key }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition",
                  active === key
                    ? "bg-white/8 text-white"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        </div>

        {signedIn ? (
          <Link href="/dashboard" className="text-sm text-slate-300 transition hover:text-white">
            Dashboard
          </Link>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm text-slate-300 transition hover:text-white"
          >
            <LogIn className="size-4" /> Log in
          </Link>
        )}
      </div>
    </header>
  );
}
