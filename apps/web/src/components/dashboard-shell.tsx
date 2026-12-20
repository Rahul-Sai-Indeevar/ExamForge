"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { GraduationCap, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { cn } from "@examforge/ui";
import { DashboardNav } from "@/components/dashboard-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOutAction } from "@/lib/actions/auth";

type SidebarMode = "expanded" | "minimized" | "closed";

const SIDEBAR_STORAGE_KEY = "examforge:dashboard-sidebar";
const SIDEBAR_WIDTH_STORAGE_KEY = "examforge:dashboard-sidebar-width";
const DEFAULT_SIDEBAR_WIDTH = 252;
const MIN_SIDEBAR_WIDTH = 224;
const MAX_SIDEBAR_WIDTH = 420;

function clampSidebarWidth(width: number) {
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, width));
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span
        className={cn(
          "brand-mark shrink-0 transition-transform duration-300 group-hover:scale-105",
          compact ? "size-7" : "size-8",
        )}
      >
        <GraduationCap
          className={cn("text-emerald-300", compact ? "size-4" : "size-4.5")}
          aria-hidden
        />
      </span>
      {compact ? null : <span className="text-[15px]">ExamForge</span>}
    </span>
  );
}

function ProfileCard({
  name,
  username,
  initial,
  collapsed = false,
}: {
  name: string;
  username: string;
  initial: string;
  collapsed?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center rounded-xl border border-white/6 bg-white/[0.025]",
        collapsed ? "justify-center px-1 py-2" : "gap-3 px-2.5 py-2.5",
      )}
      title={collapsed ? `${name} (@${username})` : undefined}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/15 text-sm font-semibold text-emerald-200 shadow-[0_0_24px_-8px_rgba(52,211,153,0.7)]">
        {initial}
      </span>
      {collapsed ? null : (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-100">{name}</p>
          <p className="truncate text-xs text-slate-500">@{username}</p>
        </div>
      )}
    </div>
  );
}

function SidebarActions({
  mode,
  onExpand,
  onMinimize,
  onClose,
}: {
  mode: "expanded" | "minimized";
  onExpand: () => void;
  onMinimize: () => void;
  onClose: () => void;
}) {
  const buttonClass =
    "grid size-7 place-items-center rounded-lg text-slate-500 transition hover:bg-white/8 hover:text-slate-100";

  return (
    <div className="flex items-center gap-1">
      {mode === "expanded" ? (
        <button
          type="button"
          onClick={onMinimize}
          aria-label="Minimize sidebar"
          title="Minimize sidebar"
          className={buttonClass}
        >
          <PanelLeftClose className="size-4" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={onExpand}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className={buttonClass}
        >
          <PanelLeftOpen className="size-4" aria-hidden />
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close sidebar"
        title="Close sidebar"
        className={buttonClass}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function DashboardShell({
  name,
  username,
  initial,
  isAdmin = false,
  children,
}: {
  name: string;
  username: string;
  initial: string;
  isAdmin?: boolean;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<SidebarMode>("expanded");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "expanded" || saved === "minimized" || saved === "closed") {
        setMode(saved);
      }

      const savedWidth = window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
      if (savedWidth) {
        const parsedWidth = Number.parseInt(savedWidth, 10);
        if (Number.isFinite(parsedWidth)) {
          setSidebarWidth(clampSidebarWidth(parsedWidth));
        }
      }
    } catch {
      // Storage can be unavailable in private browsing; the defaults stay in place.
    }
  }, []);

  useEffect(() => () => resizeCleanupRef.current?.(), []);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  function updateMode(next: SidebarMode) {
    setMode(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures so the control still works for this session.
    }
  }

  function persistSidebarWidth(width: number) {
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(Math.round(width)));
    } catch {
      // Ignore storage failures so resizing still works for this session.
    }
  }

  function applySidebarWidth(width: number) {
    const clamped = clampSidebarWidth(width);
    setSidebarWidth(clamped);
    persistSidebarWidth(clamped);
  }

  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeCleanupRef.current?.();

    const startX = event.clientX;
    const startWidth = sidebarWidth;
    let latestWidth = startWidth;
    let finished = false;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    function cleanup() {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      if (resizeCleanupRef.current === cleanup) {
        resizeCleanupRef.current = null;
      }
    }

    function onPointerMove(moveEvent: PointerEvent) {
      latestWidth = clampSidebarWidth(startWidth + moveEvent.clientX - startX);
      setSidebarWidth(latestWidth);
    }

    function finish() {
      if (finished) return;
      finished = true;
      persistSidebarWidth(latestWidth);
      cleanup();
    }

    resizeCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function onResizeKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 32 : 12;
    let nextWidth = sidebarWidth;

    if (event.key === "ArrowLeft") nextWidth -= step;
    else if (event.key === "ArrowRight") nextWidth += step;
    else if (event.key === "Home") nextWidth = MIN_SIDEBAR_WIDTH;
    else if (event.key === "End") nextWidth = MAX_SIDEBAR_WIDTH;
    else return;

    event.preventDefault();
    applySidebarWidth(nextWidth);
  }

  const collapsed = mode === "minimized";
  const closed = mode === "closed";

  return (
    <div className="min-h-dvh lg:flex lg:h-dvh lg:overflow-hidden">
      {!closed ? (
        <aside
          aria-label="Dashboard sidebar"
          data-testid="dashboard-sidebar"
          data-state={mode}
          style={collapsed ? undefined : { width: `${sidebarWidth}px` }}
          className={cn(
            "relative hidden shrink-0 overflow-hidden border-r border-white/6 bg-[var(--sidebar-bg)] backdrop-blur-xl lg:flex lg:h-dvh lg:flex-col",
            collapsed ? "w-20" : "",
          )}
        >
          <div
            className={cn(
              "flex h-16 shrink-0 items-center border-b border-white/6",
              collapsed ? "justify-center px-2" : "justify-between gap-2 px-4",
            )}
          >
            {collapsed ? null : (
              <Link href="/" className="group flex items-center">
                <Brand />
              </Link>
            )}
            <SidebarActions
              mode={mode}
              onExpand={() => updateMode("expanded")}
              onMinimize={() => updateMode("minimized")}
              onClose={() => updateMode("closed")}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <DashboardNav collapsed={collapsed} isAdmin={isAdmin} />
          </div>

          <div
            className={cn(
              "shrink-0 border-t border-white/6",
              collapsed ? "flex flex-col items-center gap-2 p-2.5" : "p-3",
            )}
          >
            <ProfileCard name={name} username={username} initial={initial} collapsed={collapsed} />
            <div
              className={cn("flex items-center", collapsed ? "mt-2 flex-col gap-2" : "mt-1 gap-1")}
            >
              <form action={signOutAction} className={collapsed ? "w-full" : "min-w-0 flex-1"}>
                <button
                  type="submit"
                  aria-label="Sign out"
                  title="Sign out"
                  className={cn(
                    "flex items-center rounded-lg text-sm text-slate-400 transition hover:bg-white/5 hover:text-white",
                    collapsed ? "h-9 w-full justify-center" : "w-full gap-2.5 px-3 py-2",
                  )}
                >
                  <LogOut className="size-4 shrink-0" aria-hidden />
                  {collapsed ? null : "Sign out"}
                </button>
              </form>
              <ThemeToggle compact={collapsed} />
            </div>
          </div>

          {collapsed ? null : (
            <div
              role="separator"
              aria-label="Resize sidebar"
              aria-orientation="vertical"
              aria-valuemin={MIN_SIDEBAR_WIDTH}
              aria-valuemax={MAX_SIDEBAR_WIDTH}
              aria-valuenow={Math.round(sidebarWidth)}
              aria-valuetext={`${Math.round(sidebarWidth)} pixels`}
              tabIndex={0}
              title="Drag to resize sidebar. Double-click to reset."
              onPointerDown={startResize}
              onDoubleClick={() => applySidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
              onKeyDown={onResizeKeyDown}
              className="group/resizer absolute inset-y-0 right-0 z-20 w-2 cursor-col-resize touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-400/80"
            >
              <span className="absolute inset-y-0 right-0 w-px bg-white/8 transition-colors group-hover/resizer:bg-emerald-400/70" />
              <span className="absolute top-1/2 right-0 h-10 w-1 -translate-y-1/2 rounded-full bg-emerald-400/0 opacity-0 shadow-[0_0_12px_rgba(52,211,153,0.8)] transition-all duration-200 group-hover/resizer:bg-emerald-400/70 group-hover/resizer:opacity-100 group-focus-visible/resizer:bg-emerald-400 group-focus-visible/resizer:opacity-100" />
            </div>
          )}
        </aside>
      ) : null}

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-[var(--overlay-bg)] backdrop-blur-sm"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard menu"
            className="relative flex h-full w-[272px] max-w-[86vw] flex-col border-r border-white/8 bg-[var(--drawer-bg)] shadow-2xl shadow-[var(--shadow-color)] backdrop-blur-2xl"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/6 px-4">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="group flex items-center"
              >
                <Brand />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-white"
              >
                <X className="size-4.5" aria-hidden />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <DashboardNav onNavigate={() => setMobileOpen(false)} isAdmin={isAdmin} />
            </div>

            <div className="shrink-0 border-t border-white/6 p-3">
              <ProfileCard name={name} username={username} initial={initial} />
              <div className="mt-1 flex items-center gap-1">
                <form action={signOutAction} className="min-w-0 flex-1">
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                  >
                    <LogOut className="size-4" aria-hidden />
                    Sign out
                  </button>
                </form>
                <ThemeToggle />
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col lg:h-dvh lg:min-h-0 lg:overflow-hidden">
        <header
          className={cn(
            "sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/6 bg-[var(--topbar-bg)] px-4 backdrop-blur-xl lg:px-6",
            !closed && "lg:hidden",
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              title="Open menu"
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <Menu className="size-4.5" aria-hidden />
            </button>

            {closed ? (
              <>
                <button
                  type="button"
                  onClick={() => updateMode("expanded")}
                  aria-label="Open sidebar"
                  title="Open sidebar"
                  className="hidden size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-emerald-400/30 hover:bg-emerald-400/10 hover:text-emerald-200 lg:grid"
                >
                  <PanelLeftOpen className="size-4.5" aria-hidden />
                </button>
                <div className="hidden items-center gap-2 lg:flex">
                  <span className="brand-mark size-7">
                    <GraduationCap className="size-4 text-emerald-300" aria-hidden />
                  </span>
                  <span className="text-sm font-semibold tracking-tight">ExamForge</span>
                  <span className="text-slate-600">/</span>
                  <span className="text-sm text-slate-400">Dashboard</span>
                </div>
              </>
            ) : null}

            <Link href="/dashboard" className="group flex items-center lg:hidden">
              <Brand compact />
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            {closed ? (
              <form action={signOutAction} className="hidden lg:block">
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="size-3.5" aria-hidden />
                  Sign out
                </button>
              </form>
            ) : null}
            <form action={signOutAction} className="lg:hidden">
              <button
                type="submit"
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
              >
                Sign out
              </button>
            </form>
          </div>
        </header>

        <main id="main-content" className="min-w-0 flex-1 lg:overflow-y-auto">
          <div className="page-enter mx-auto w-full max-w-5xl px-5 py-8 sm:py-10 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
