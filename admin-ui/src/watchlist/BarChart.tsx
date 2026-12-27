export type BarDatum = { key: string; label: string; value: number };

/** Decorative bars (CSS heights proportional to the largest value); the text alternative lives in the parent card. */
export function BarChart({ data, formatNumber }: { data: BarDatum[]; formatNumber: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="overview-bars" aria-hidden="true">
      {data.map((d) => (
        <li key={d.key} className="overview-bars__item" data-bucket={d.key}>
          <span className="overview-bars__value">{formatNumber(d.value)}</span>
          <span className="overview-bars__track">
            <span className="overview-bars__fill" style={{ height: `${(d.value / max) * 100}%` }} />
          </span>
          <span className="overview-bars__label">{d.label}</span>
        </li>
      ))}
    </ul>
  );
}
