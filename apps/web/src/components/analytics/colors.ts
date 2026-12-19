export const ANALYTICS_COLORS = [
  "var(--chart-emerald)",
  "var(--chart-sky)",
  "var(--chart-amber)",
  "var(--chart-violet)",
  "var(--chart-pink)",
  "var(--chart-rose)",
  "var(--chart-cyan)",
  "var(--chart-lime)",
  "var(--chart-orange)",
  "var(--chart-muted)",
];

export function performanceColor(percentage: number): string {
  if (percentage >= 70) return "var(--chart-emerald)";
  if (percentage >= 40) return "var(--chart-amber)";
  return "var(--chart-red)";
}
