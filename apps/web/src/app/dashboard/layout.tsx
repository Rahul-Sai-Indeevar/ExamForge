import Link from "next/link";
import { GraduationCap, LogOut } from "lucide-react";
import { DashboardNav } from "@/components/dashboard-nav";
import { signOutAction } from "@/lib/actions/auth";
import { displayNameFor, requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/queries";

const mobileLinks = [
  { label: "Overview", href: "/dashboard" },
  { label: "Tests", href: "/dashboard/tests" },
  { label: "Import", href: "/dashboard/import" },
  { label: "Generate", href: "/dashboard/generate" },
  { label: "Attempts", href: "/dashboard/attempts" },
  { label: "Analytics", href: "/dashboard/analytics" },
  { label: "Discover", href: "/discover" },
  { label: "Leaderboard", href: "/leaderboard" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  const name = profile?.displayName ?? displayNameFor(user);
  const username = profile?.username ?? user.email?.split("@")[0] ?? "student";
  const initial = name.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden border-r border-white/6 bg-black/20 lg:flex lg:flex-col">
        <div className="flex h-16 items-center px-5">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-400/15 ring-1 ring-emerald-400/30">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>
        </div>

        <DashboardNav />

        <div className="border-t border-white/6 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-400/25">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-100">{name}</p>
              <p className="truncate text-xs text-slate-500">@{username}</p>
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
            >
              <LogOut className="size-4" aria-hidden />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="flex h-16 items-center justify-between border-b border-white/6 px-5 lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
            <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            ExamForge
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300"
            >
              Sign out
            </button>
          </form>
        </header>

        <div className="flex gap-1 overflow-x-auto border-b border-white/6 px-3 py-2 lg:hidden">
          {mobileLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:py-10">{children}</main>
      </div>
    </div>
  );
}
