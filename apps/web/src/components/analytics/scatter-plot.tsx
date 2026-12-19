export interface ScatterPoint {
  key: string;
  label: string;
  x: number;
  y: number;
  size?: number;
  color?: string;
  detail?: string;
}

interface ScatterPlotProps {
  points: ScatterPoint[];
  ariaLabel: string;
  xLabel?: string;
  yLabel?: string;
  testId?: string;
}

const WIDTH = 560;
const HEIGHT = 250;
const LEFT = 38;
const RIGHT = 24;
const TOP = 24;
const BOTTOM = 34;
const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;
const TICKS = [0, 25, 50, 75, 100];

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function colorForScore(score: number): string {
  if (score >= 70) return "var(--chart-emerald)";
  if (score >= 40) return "var(--chart-amber)";
  return "var(--chart-red)";
}

/**
 * Accuracy-vs-score plot with bubble size showing question volume. It makes
 * "strong but careless" and "slow but accurate" sections easy to spot.
 */
export function ScatterPlot({
  points,
  ariaLabel,
  xLabel = "Accuracy",
  yLabel = "Score",
  testId,
}: ScatterPlotProps) {
  if (points.length === 0) return null;

  const maxSize = Math.max(1, ...points.map((point) => point.size ?? 1));

  return (
    <div data-testid={testId} role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full">
        <text x={LEFT} y={14} fill="var(--chart-label)" fontSize="10">
          {yLabel} up · {xLabel} across · bubble size = questions
        </text>

        {TICKS.map((tick) => {
          const y = TOP + PLOT_HEIGHT - (tick / 100) * PLOT_HEIGHT;
          const x = LEFT + (tick / 100) * PLOT_WIDTH;
          return (
            <g key={tick}>
              <line
                x1={LEFT}
                x2={WIDTH - RIGHT}
                y1={y}
                y2={y}
                stroke="var(--chart-grid)"
                strokeDasharray="3 4"
              />
              <line
                x1={x}
                x2={x}
                y1={TOP}
                y2={TOP + PLOT_HEIGHT}
                stroke="var(--chart-grid)"
                strokeDasharray="3 4"
              />
              <text x={LEFT - 7} y={y + 3} textAnchor="end" fill="var(--chart-label)" fontSize="9">
                {tick}
              </text>
              <text
                x={x}
                y={HEIGHT - 16}
                textAnchor="middle"
                fill="var(--chart-label)"
                fontSize="9"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <line x1={LEFT} x2={LEFT} y1={TOP} y2={TOP + PLOT_HEIGHT} stroke="var(--chart-axis)" />
        <line
          x1={LEFT}
          x2={WIDTH - RIGHT}
          y1={TOP + PLOT_HEIGHT}
          y2={TOP + PLOT_HEIGHT}
          stroke="var(--chart-axis)"
        />

        {points.map((point) => {
          const x = LEFT + (clamp(point.x) / 100) * PLOT_WIDTH;
          const y = TOP + PLOT_HEIGHT - (clamp(point.y) / 100) * PLOT_HEIGHT;
          const radius = 5 + (Math.max(0, point.size ?? 0) / maxSize) * 7;
          const color = point.color ?? colorForScore(point.y);
          const labelOnLeft = x > WIDTH - RIGHT - 90;
          const labelX = labelOnLeft ? x - radius - 4 : x + radius + 4;

          return (
            <g key={point.key}>
              <circle cx={x} cy={y} r={radius} fill={color} fillOpacity={0.2} stroke={color}>
                <title>{`${point.label}: score ${Math.round(point.y * 10) / 10}%, accuracy ${
                  Math.round(point.x * 10) / 10
                }%${point.detail ? ` · ${point.detail}` : ""}`}</title>
              </circle>
              <text
                x={labelX}
                y={y + 3}
                textAnchor={labelOnLeft ? "end" : "start"}
                fill="var(--chart-ink)"
                fontSize="9"
              >
                {point.label}
              </text>
            </g>
          );
        })}

        <text
          x={LEFT + PLOT_WIDTH / 2}
          y={HEIGHT - 2}
          textAnchor="middle"
          fill="var(--chart-label)"
          fontSize="9"
        >
          {xLabel} %
        </text>
      </svg>
    </div>
  );
}
