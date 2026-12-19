export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  ariaLabel: string;
  centerLabel?: string;
  valueFormatter?: (value: number) => string;
  testId?: string;
}

const SIZE = 180;
const CENTER = SIZE / 2;
const RADIUS = 66;
const STROKE = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Server-rendered donut chart for time distribution. The legend carries the
 * exact values, so the chart remains useful without hover interactions.
 */
export function DonutChart({
  segments,
  ariaLabel,
  centerLabel,
  valueFormatter = (value) => String(Math.round(value)),
  testId,
}: DonutChartProps) {
  const positive = segments.filter((segment) => segment.value > 0);
  const total = positive.reduce((sum, segment) => sum + segment.value, 0);

  if (total <= 0) {
    return (
      <div
        className="flex min-h-44 items-center justify-center rounded-lg border border-dashed border-white/10 px-4 text-center text-xs text-slate-500"
        data-testid={testId}
      >
        No per-question time recorded yet.
      </div>
    );
  }

  let offset = 0;

  return (
    <div
      className="flex flex-col items-center gap-4 sm:flex-row sm:items-center"
      data-testid={testId}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="size-40 shrink-0 sm:size-44"
        role="img"
        aria-label={ariaLabel}
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke="var(--chart-grid)"
          strokeWidth={STROKE}
        />
        <g transform={`rotate(-90 ${CENTER} ${CENTER})`}>
          {positive.map((segment) => {
            const dash = (segment.value / total) * CIRCUMFERENCE;
            const gap = positive.length > 1 ? 2 : 0;
            const dashOffset = -offset;
            offset += dash;

            return (
              <circle
                key={segment.key}
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth={STROKE}
                strokeLinecap="butt"
                strokeDasharray={`${Math.max(0, dash - gap)} ${CIRCUMFERENCE}`}
                strokeDashoffset={dashOffset}
              >
                <title>{`${segment.label}: ${valueFormatter(segment.value)} (${Math.round(
                  (segment.value / total) * 100,
                )}%)`}</title>
              </circle>
            );
          })}
        </g>
        <text
          x={CENTER}
          y={CENTER - 4}
          textAnchor="middle"
          fill="var(--chart-ink)"
          fontSize="16"
          fontWeight="600"
        >
          {valueFormatter(total)}
        </text>
        {centerLabel ? (
          <text
            x={CENTER}
            y={CENTER + 14}
            textAnchor="middle"
            fill="var(--chart-label)"
            fontSize="9"
          >
            {centerLabel}
          </text>
        ) : null}
      </svg>

      <div className="min-w-0 flex-1 space-y-2">
        {positive.map((segment) => (
          <div key={segment.key} className="flex items-center gap-2 text-xs">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: segment.color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-slate-300">{segment.label}</span>
            <span className="shrink-0 text-slate-400 tabular-nums">
              {valueFormatter(segment.value)}
            </span>
            <span className="w-9 shrink-0 text-right text-slate-600 tabular-nums">
              {Math.round((segment.value / total) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
