"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@examforge/ui";

export function ShareLinkButton({
  url,
  label = "Copy link",
  className,
}: {
  url: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this test link", url);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      data-testid="copy-test-link"
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5",
        className,
      )}
    >
      {copied ? <Check className="size-4 text-emerald-300" /> : <Copy className="size-4" />}
      {copied ? "Copied" : label}
    </button>
  );
}
