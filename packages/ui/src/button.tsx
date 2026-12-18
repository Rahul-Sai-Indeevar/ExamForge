import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary:
    "btn-sheen bg-emerald-400 text-emerald-950 shadow-[0_10px_28px_-12px_rgba(52,211,153,0.55)] hover:-translate-y-0.5 hover:bg-emerald-300 hover:shadow-[0_16px_36px_-12px_rgba(52,211,153,0.7)] active:translate-y-0 focus-visible:outline-emerald-300",
  secondary:
    "bg-white/10 text-slate-100 hover:bg-white/15 focus-visible:outline-white/40 ring-1 ring-white/10",
  outline:
    "border border-white/15 bg-transparent text-slate-200 hover:border-white/30 hover:bg-white/5 focus-visible:outline-white/40",
  ghost:
    "bg-transparent text-slate-300 hover:bg-white/5 hover:text-white focus-visible:outline-white/30",
  danger: "bg-red-500 text-white hover:bg-red-400 focus-visible:outline-red-300",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-sm",
};

export function buttonVariants({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-200",
    "focus-visible:outline-2 focus-visible:outline-offset-2",
    "disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return <button className={buttonVariants({ variant, size, className })} {...props} />;
}
