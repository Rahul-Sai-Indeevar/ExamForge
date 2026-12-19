import { Fragment } from "react";

export interface HeatmapRow {
  key: string;
  label: string;
}

export interface HeatmapColumn {
  key: string;
  label: string;
}

export interface HeatmapCell {
  rowKey: string;
  columnKey: string;
  value: number | null;
  detail?: string;
}

interface HeatmapProps {
  rows: HeatmapRow[];
  columns: HeatmapColumn[];
  cells: HeatmapCell[];
  kind: "count" | "percentage";
  ariaLabel: string;
  testId?: string;
  emptyMessage?: string;
}

function countColor(value: number, max: number): string {
  if (value <= 0 || max <= 0) return "var(--heatmap-empty)";
  const alpha = 0.12 + (value / max) * 0.7;
  return `rgba(52, 211, 153, ${alpha})`;
}

function percentageColor(value: number | null): string {
  if (value === null) return "var(--heatmap-empty)";
  const clamped = Math.min(100, Math.max(0, value));
  return `hsl(${Math.round((clamped / 100) * 120)} 62% var(--heatmap-lightness))`;
}

/**
 * Generic grid heatmap used for both practice activity and topic-by-difficulty
 * performance. Values remain visible in each cell, so color is an extra cue
 * rather than the only way to read the data.
 */
export function Heatmap({
  rows,
  columns,
  cells,
  kind,
  ariaLabel,
  testId,
  emptyMessage = "Not enough data for this heatmap yet.",
}: HeatmapProps) {
  if (rows.length === 0 || columns.length === 0) {
    return (
      <div
        className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-xs text-slate-500"
        data-testid={testId}
      >
        {emptyMessage}
      </div>
    );
  }

  const cellByKey = new Map(cells.map((cell) => [`${cell.rowKey}:${cell.columnKey}`, cell]));
  const maxValue = Math.max(
    0,
    ...cells
      .map((cell) => cell.value)
      .filter((value): value is number => value !== null && Number.isFinite(value)),
  );

  return (
    <div data-testid={testId} role="img" aria-label={ariaLabel}>
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `minmax(5.5rem,auto) repeat(${columns.length}, minmax(2.4rem,1fr))`,
        }}
      >
        <span aria-hidden />
        {columns.map((column) => (
          <span
            key={column.key}
            className="pb-1 text-center text-[10px] font-medium tracking-wide text-slate-500 uppercase"
          >
            {column.label}
          </span>
        ))}

        {rows.map((row) => (
          <Fragment key={row.key}>
            <span className="flex items-center pr-2 text-[11px] text-slate-400">
              <span className="truncate">{row.label}</span>
            </span>
            {columns.map((column) => {
              const cell = cellByKey.get(`${row.key}:${column.key}`);
              const value = cell?.value ?? null;
              const background =
                kind === "count" ? countColor(value ?? 0, maxValue) : percentageColor(value);
              const title =
                cell?.detail ??
                `${row.label} · ${column.label}: ${value === null ? "no data" : value}`;

              return (
                <span
                  key={column.key}
                  title={title}
                  className="grid h-8 place-items-center rounded text-[10px] font-medium text-slate-100 tabular-nums ring-1 ring-white/5 ring-inset"
                  style={{ backgroundColor: background }}
                >
                  {value === null ? "—" : Math.round(value * 10) / 10}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-end gap-2 text-[10px] text-slate-500">
        <span>{kind === "count" ? "Less" : "0%"}</span>
        {[0.15, 0.4, 0.65, 0.9].map((intensity) => (
          <span
            key={intensity}
            className="size-2.5 rounded-sm"
            style={{
              backgroundColor:
                kind === "count"
                  ? `rgba(52, 211, 153, ${intensity})`
                  : `hsl(${Math.round(intensity * 120)} 62% var(--heatmap-lightness))`,
            }}
            aria-hidden
          />
        ))}
        <span>{kind === "count" ? "More" : "100%"}</span>
      </div>
    </div>
  );
}
