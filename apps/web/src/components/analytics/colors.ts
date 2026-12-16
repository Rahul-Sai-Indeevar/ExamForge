export const ANALYTICS_COLORS = [
  "#34d399",
  "#38bdf8",
  "#fbbf24",
  "#a78bfa",
  "#f472b6",
  "#fb7185",
  "#22d3ee",
  "#a3e635",
  "#f97316",
  "#94a3b8",
];

export function performanceColor(percentage: number): string {
  if (percentage >= 70) return "#34d399";
  if (percentage >= 40) return "#fbbf24";
  return "#f87171";
}
