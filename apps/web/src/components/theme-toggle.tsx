"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@examforge/ui";

const THEME_STORAGE_KEY = "examforge:theme";
type Theme = "dark" | "light";

function applyTheme(theme: Theme, persist: boolean) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  if (!persist) return;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable in private browsing; the toggle still works for this session.
  }
}

export function ThemeToggle({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const readTheme = () =>
      setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    readTheme();

    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = event.newValue === "light" ? "light" : "dark";
      applyTheme(next, false);
      setTheme(next);
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next, true);
    window.dispatchEvent(new CustomEvent("examforge:theme", { detail: next }));
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      data-testid="theme-toggle"
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={theme === "light"}
      title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "theme-toggle group/toggle grid shrink-0 place-items-center rounded-lg text-slate-400 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400/35 hover:bg-emerald-400/10 hover:text-emerald-200",
        compact ? "size-7" : "size-9",
        className,
      )}
    >
      <Sun
        className="theme-icon-sun size-4 transition-transform duration-500 group-hover/toggle:rotate-45"
        aria-hidden
      />
      <Moon
        className="theme-icon-moon size-4 transition-transform duration-500 group-hover/toggle:-rotate-12"
        aria-hidden
      />
    </button>
  );
}
