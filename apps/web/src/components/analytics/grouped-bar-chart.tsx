export interface GroupedBarSeries {
  key: string;
  label: string;
  color: string;
}

export interface GroupedBarRow {
  key: string;
  label: string;
  values: number[];
  detail?: string;
}

interface GroupedBarChartProps {
  rows: GroupedBarRow[];
  series: GroupedBarSeries[];
  ariaLabel: string;
  testId?: string;
}

function formatPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded}%`;
}

/**
 * Compact horizontal grouped bars. It is intentionally dependency-free and
 * server-rendered, so charts stay readable without shipping a chart library.
 */
export function GroupedBarChart({ rows, series, ariaLabel, testId }: GroupedBarChartProps) {
  if (rows.length === 0) return null;

  return (
    <div data-testid={testId} role="img" aria-label={ariaLabel}>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {series.map((item) => (
          <span key={item.key} className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: item.color }}
              aria-hidden
            />
            {item.label}
          </span>
        ))}
      </div>

      <div className="mt-4 space-y-3.5">
        {rows.map((row) => (
          <div key={row.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-xs font-medium text-slate-300">
                {row.label}
              </span>
              {row.detail ? (
                <span className="shrink-0 text-[10px] text-slate-500">{row.detail}</span>
              ) : null}
            </div>
            <div className="mt-1.5 space-y-1">
              {series.map((item, index) => {
                const value = row.values[index] ?? 0;
                const width = Math.min(100, Math.max(0, value));
                return (
                  <div key={item.key} className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full transition-[width]"
                        style={{ width: `${width}%`, backgroundColor: item.color }}
                      />
                    </div>
                    <span className="w-12 shrink-0 text-right text-[10px] text-slate-400 tabular-nums">
                      {formatPercent(value)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
