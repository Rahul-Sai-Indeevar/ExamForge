"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname();

  useEffect(() => {
    void fetch("/api/telemetry/error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: error.message.slice(0, 500),
        digest: error.digest,
        path: pathname,
      }),
      keepalive: true,
    }).catch(() => undefined);
  }, [error, pathname]);

  return (
    <main id="main-content" className="grid min-h-[70vh] place-items-center px-5 py-16">
      <div className="card-surface glow-frame w-full max-w-md rounded-2xl p-6 text-center">
        <span className="mx-auto grid size-11 place-items-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-200">
          <AlertTriangle className="size-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-50">
          Something went wrong on this page
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          The error was logged so we can investigate. Your saved tests and graded attempts are not
          changed. Try the action again, or return to your dashboard.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-[11px] text-slate-500">Reference: {error.digest}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
          >
            <RotateCcw className="size-4" aria-hidden />
            Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-lg border border-white/15 px-4 text-sm font-medium text-slate-200 transition hover:bg-white/5"
          >
            Go to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
