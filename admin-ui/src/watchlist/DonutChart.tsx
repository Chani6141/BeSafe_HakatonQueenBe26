export type DonutSegment = { key: string; value: number; color: string };

const RADIUS = 15.9155; // circumference = 100, so dash lengths are percentages
const GAP = 0.8;

/** Decorative SVG donut: the text alternative and the legend live in the parent card. */
export function DonutChart({ segments, total, centerLabel, formatNumber }: {
  segments: DonutSegment[];
  total: number;
  centerLabel: string;
  formatNumber: (n: number) => string;
}) {
  let offset = 0;
  const arcs = segments.map((segment) => {
    const length = total > 0 ? (segment.value / total) * 100 : 0;
    const arc = { ...segment, length, offset };
    offset += length;
    return arc;
  });
  const visible = arcs.filter((arc) => arc.length > 0);
  return (
    <div className="overview-donut" aria-hidden="true">
      <svg viewBox="0 0 42 42" className="overview-donut__svg" focusable="false">
        <circle cx="21" cy="21" r={RADIUS} className="overview-donut__track" />
        {visible.map((arc) => {
          const gap = visible.length > 1 ? GAP : 0;
          return (
            <circle
              key={arc.key}
              data-segment={arc.key}
              cx="21"
              cy="21"
              r={RADIUS}
              fill="none"
              stroke={arc.color}
              strokeWidth="5"
              strokeDasharray={`${Math.max(arc.length - gap, 0.01)} ${100 - Math.max(arc.length - gap, 0.01)}`}
              strokeDashoffset={25 - arc.offset}
            />
          );
        })}
      </svg>
      <div className="overview-donut__center">
        <strong>{formatNumber(total)}</strong>
        <span>{centerLabel}</span>
      </div>
    </div>
  );
}
