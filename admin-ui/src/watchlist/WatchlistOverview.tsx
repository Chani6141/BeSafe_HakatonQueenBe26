import { useLanguage } from "../i18n/LanguageProvider";
import { BarChart } from "./BarChart";
import { DonutChart } from "./DonutChart";
import { incidentBuckets, kpisOf, percentOf, riskCounts, RISK_LEVELS } from "./overviewMetrics";
import type { OverviewProps } from "./types";
import "./WatchlistOverview.css";

const RISK_COLORS = { suspected: "#3e1158", high_risk: "#9b5bc4", critical: "#ff3d7f" } as const;

export function WatchlistOverview({ entries, complete }: OverviewProps) {
  const { t, language } = useLanguage();
  const v = t.watchlist.overviewView;
  const nf = new Intl.NumberFormat(language === "he" ? "he-IL" : "en-US");
  const fmt = (n: number) => nf.format(n);
  // A partial dataset only gives lower bounds, so every figure is prefixed with "≥" (the page shows the note).
  const num = (n: number) => (complete ? fmt(n) : `≥${fmt(n)}`);

  const kpis = kpisOf(entries);
  const risks = riskCounts(entries);
  const buckets = incidentBuckets(entries);
  const total = entries.length;

  const cards = [
    { id: "flagged", label: v.kpiFlagged, hint: null, value: kpis.flagged },
    { id: "incidents", label: v.kpiIncidents, hint: null, value: kpis.incidents },
    { id: "repeat", label: v.kpiRepeat, hint: v.kpiRepeatHint, value: kpis.repeat },
    { id: "critical", label: v.kpiCritical, hint: v.kpiCriticalHint, value: kpis.critical },
  ];
  const riskParts = RISK_LEVELS.map((r) => `${t.watchlist.risk[r]} ${fmt(risks[r])} (${percentOf(risks[r], total)}%)`).join(", ");
  const bucketData = (["one", "few", "many"] as const).map((key) => ({ key, label: v.buckets[key], value: buckets[key] }));
  const bucketParts = bucketData.map((b) => `${b.label} ${fmt(b.value)}`).join(", ");

  return (
    <div className="overview" data-partial={complete ? undefined : "true"}>
      <div className="overview-kpis">
        {cards.map((card) => (
          <section key={card.id} className="overview-card overview-kpi" data-kpi={card.id} aria-labelledby={`overview-kpi-${card.id}`}>
            <h2 id={`overview-kpi-${card.id}`} className="overview-kpi__label">{card.label}</h2>
            <p className="overview-kpi__value"><bdi dir="ltr">{num(card.value)}</bdi></p>
            {card.hint && <p className="overview-kpi__hint">{card.hint}</p>}
          </section>
        ))}
      </div>

      <div className="overview-charts">
        <section className="overview-card" aria-labelledby="overview-risk-title">
          <h2 id="overview-risk-title" className="overview-card__title">{v.riskChartTitle}</h2>
          <p className="overview-card__hint">{v.riskChartHint}</p>
          <div className="overview-risk" role="img" aria-label={v.chartSummary(v.riskChartTitle, riskParts)}>
            <DonutChart
              total={total}
              centerLabel={v.donutCenter}
              formatNumber={num}
              segments={RISK_LEVELS.map((r) => ({ key: r, value: risks[r], color: RISK_COLORS[r] }))}
            />
            <ul className="overview-legend">
              {RISK_LEVELS.map((r) => (
                <li key={r} data-risk={r}>
                  <span className="overview-legend__swatch" style={{ background: RISK_COLORS[r] }} aria-hidden="true" />
                  <span className="overview-legend__name">{t.watchlist.risk[r]}</span>
                  <span className="overview-legend__count">{fmt(risks[r])}</span>
                  <span className="overview-legend__pct" dir="ltr">{percentOf(risks[r], total)}%</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="overview-card" aria-labelledby="overview-incidents-title">
          <h2 id="overview-incidents-title" className="overview-card__title">{v.incidentsChartTitle}</h2>
          <p className="overview-card__hint">{v.incidentsChartHint}</p>
          <div role="img" aria-label={v.chartSummary(v.incidentsChartTitle, bucketParts)}>
            <BarChart data={bucketData} formatNumber={fmt} />
          </div>
        </section>
      </div>
    </div>
  );
}
