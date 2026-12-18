"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Compass,
  FileText,
  History,
  LayoutDashboard,
  Settings,
  Sparkles,
  Trophy,
  Upload,
} from "lucide-react";
import { cn } from "@examforge/ui";

const items = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "My tests", href: "/dashboard/tests", icon: FileText },
  { label: "Import PDF", href: "/dashboard/import", icon: Upload },
  { label: "Generate with AI", href: "/dashboard/generate", icon: Sparkles },
  { label: "Attempts", href: "/dashboard/attempts", icon: History },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { label: "Discover", href: "/discover", icon: Compass },
  { label: "Leaderboard", href: "/leaderboard", icon: Trophy },
  { label: "Settings", href: "/dashboard/settings", icon: Settings, soon: true },
];

export function DashboardNav() {
  const pathname = usePathname();

  return (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {items.map(({ label, href, icon: Icon, soon }) => {
        if (soon) {
          return (
            <span
              key={label}
              className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-500"
              title="Coming in a later phase"
            >
              <span className="flex items-center gap-2.5">
                <Icon className="size-4" aria-hidden />
                {label}
              </span>
              <span className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] tracking-wide uppercase">
                Soon
              </span>
            </span>
          );
        }

        const active =
          pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));

        return (
          <Link
            key={label}
            href={href}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition",
              active
                ? "bg-white/8 text-white ring-1 ring-white/10"
                : "text-slate-300 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
