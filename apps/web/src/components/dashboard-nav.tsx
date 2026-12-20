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
  ShieldAlert,
  Sparkles,
  Trophy,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@examforge/ui";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  soon?: boolean;
}

const items: NavItem[] = [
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

const adminItem: NavItem = {
  label: "Admin & reports",
  href: "/dashboard/admin",
  icon: ShieldAlert,
};

export function DashboardNav({
  collapsed = false,
  onNavigate,
  isAdmin = false,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const visibleItems = isAdmin
    ? [...items.slice(0, -1), adminItem, items[items.length - 1]!]
    : items;

  return (
    <nav aria-label="Dashboard" className={cn("space-y-1 py-4", collapsed ? "px-2.5" : "px-3")}>
      {visibleItems.map(({ label, href, icon: Icon, soon }) => {
        if (soon) {
          return (
            <span
              key={label}
              aria-disabled="true"
              title="Coming in a later phase"
              className={cn(
                "flex cursor-not-allowed items-center rounded-lg py-2 text-sm text-slate-500",
                collapsed ? "justify-center px-0" : "justify-between px-3",
              )}
            >
              <span className={cn("flex items-center", collapsed ? "justify-center" : "gap-2.5")}>
                <Icon className="size-4" aria-hidden />
                {collapsed ? <span className="sr-only">{label} — coming soon</span> : label}
              </span>
              {collapsed ? null : (
                <span className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] tracking-wide uppercase">
                  Soon
                </span>
              )}
            </span>
          );
        }

        const active =
          pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));

        return (
          <Link
            key={label}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? label : undefined}
            title={collapsed ? label : undefined}
            className={cn(
              "group relative flex items-center rounded-lg py-2 text-sm transition-all duration-200",
              collapsed ? "justify-center px-0" : "gap-2.5 px-3",
              active
                ? "bg-emerald-400/10 text-emerald-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_26px_-14px_rgba(52,211,153,0.9)] ring-1 ring-emerald-400/20"
                : "text-slate-300 hover:bg-white/[0.04] hover:text-white",
              !collapsed && !active && "hover:translate-x-0.5",
            )}
          >
            {active ? (
              <span
                className="absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.9)]"
                aria-hidden
              />
            ) : null}
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                active ? "text-emerald-300" : "text-slate-500 group-hover:text-slate-300",
              )}
              aria-hidden
            />
            {collapsed ? null : label}
          </Link>
        );
      })}
    </nav>
  );
}
