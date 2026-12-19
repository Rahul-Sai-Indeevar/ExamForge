export interface ScoreTrendPoint {
  id: string;
  label: string;
  value: number;
  detail?: string;
  highlighted?: boolean;
}

interface ScoreTrendChartProps {
  points: ScoreTrendPoint[];
  ariaLabel?: string;
}

const WIDTH = 560;
const HEIGHT = 200;
const LEFT = 38;
const RIGHT = 14;
const TOP = 16;
const BOTTOM = 28;
const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;

/**
 * Lightweight server-rendered line chart. No chart library is needed and the
 * SVG stays crisp on every screen size. Points are expected in chronological
 * order; each point exposes its exact value in a native tooltip.
 */
export function ScoreTrendChart({ points, ariaLabel = "Score trend chart" }: ScoreTrendChartProps) {
  if (points.length === 0) return null;

  const values = points.map((point) => point.value);
  const domainMin = Math.floor(Math.min(0, ...values) / 10) * 10;
  const domainMax = Math.ceil(Math.max(100, ...values) / 10) * 10;
  const span = domainMax - domainMin || 100;

  const xFor = (index: number) =>
    points.length === 1 ? LEFT + PLOT_WIDTH / 2 : LEFT + (index / (points.length - 1)) * PLOT_WIDTH;
  const yFor = (value: number) => TOP + (1 - (value - domainMin) / span) * PLOT_HEIGHT;
  const coordinates = points.map((point, index) => ({
    x: xFor(index),
    y: yFor(point.value),
  }));
  const linePoints = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");
  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];
  const areaPath =
    first && last
      ? `M ${first.x} ${first.y} L ${coordinates
          .map(({ x, y }) => `${x} ${y}`)
          .join(" L ")} L ${last.x} ${TOP + PLOT_HEIGHT} L ${first.x} ${TOP + PLOT_HEIGHT} Z`
      : "";

  const gridValues = Array.from(new Set([domainMin, 0, 50, 100, domainMax]))
    .filter((value) => value >= domainMin && value <= domainMax)
    .sort((a, b) => a - b);
  const labelIndices = new Set<number>();
  if (points.length <= 6) {
    points.forEach((_, index) => labelIndices.add(index));
  } else {
    labelIndices.add(0);
    labelIndices.add(Math.floor((points.length - 1) / 2));
    labelIndices.add(points.length - 1);
  }

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-auto w-full"
      role="img"
      aria-label={ariaLabel}
    >
      <title>{ariaLabel}</title>
      {gridValues.map((value) => {
        const y = yFor(value);
        return (
          <g key={value}>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y}
              y2={y}
              stroke="var(--chart-grid)"
              strokeWidth="1"
              strokeDasharray={value === 0 ? undefined : "3 5"}
            />
            <text x={LEFT - 7} y={y + 3} textAnchor="end" fontSize="10" fill="var(--chart-label)">
              {value}%
            </text>
          </g>
        );
      })}

      {areaPath ? <path d={areaPath} fill="var(--chart-area)" /> : null}
      {points.length > 1 ? (
        <polyline
          points={linePoints}
          fill="none"
          stroke="var(--chart-emerald)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}

      {points.map((point, index) => {
        const coordinate = coordinates[index];
        if (!coordinate) return null;
        const highlighted = Boolean(point.highlighted);
        const edgeAnchor =
          points.length === 1
            ? "middle"
            : index === 0
              ? "start"
              : index === points.length - 1
                ? "end"
                : "middle";
        return (
          <g key={point.id}>
            <circle
              cx={coordinate.x}
              cy={coordinate.y}
              r={highlighted ? 4.5 : 3}
              fill={highlighted ? "var(--chart-amber)" : "var(--chart-emerald)"}
              stroke="var(--chart-surface)"
              strokeWidth="1.5"
            >
              <title>{`${point.detail ?? point.label}: ${point.value}%`}</title>
            </circle>
            {highlighted ? (
              <text
                x={coordinate.x}
                y={Math.max(TOP - 2, coordinate.y - 9)}
                textAnchor={edgeAnchor}
                fontSize="10"
                fontWeight="600"
                fill="var(--chart-amber)"
              >
                {point.value}%
              </text>
            ) : null}
            {labelIndices.has(index) ? (
              <text
                x={coordinate.x}
                y={HEIGHT - 8}
                textAnchor={edgeAnchor}
                fontSize="10"
                fill="var(--chart-label)"
              >
                {point.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
