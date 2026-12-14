import { Activity, Gauge, RotateCcw, TriangleExclamationPoint } from 'lucide-react';
import { useMemo, type CSSProperties } from 'react';
import { METHOD_INFO, METHODS } from '../lib/methods';
import { currentRate, useOrbStore } from '../store/orbStore';

function Sparkline({ values }: { values: readonly number[] }) {
  const width = 240;
  const height = 48;
  const max = Math.max(4, ...values);
  const step = width / Math.max(1, values.length - 1);

  const { line, area } = useMemo(() => {
    const points = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 8)] as const);
    const d = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    return { line: d, area: `${d} L${width},${height} L0,${height} Z` };
  }, [values, max, step]);

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="spark-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0e7490" />
          <stop offset="55%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#a5f3fc" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#spark-fill)" />
      <path d={line} fill="none" stroke="url(#spark-line)" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StatsPanel() {
  const counts = useOrbStore((s) => s.counts);
  const total = useOrbStore((s) => s.total);
  const failures = useOrbStore((s) => s.failures);
  const timeline = useOrbStore((s) => s.timeline);
  const reset = useOrbStore((s) => s.reset);

  const rate = currentRate(timeline);
  const errorRate = total === 0 ? 0 : (failures / total) * 100;
  const maxCount = Math.max(1, ...METHODS.map((m) => counts[m]));

  return (
    <section className="panel stats" aria-label="Traffic statistics">
      <div className="panel__header">
        <h2 className="panel__title">
          <Activity size={15} aria-hidden /> Telemetry
        </h2>
        <button type="button" className="icon-button" onClick={reset} title="Reset counters" aria-label="Reset counters">
          <RotateCcw size={14} />
        </button>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span className="kpi__label">Total calls</span>
          <span className="kpi__value">{total.toLocaleString()}</span>
        </div>
        <div className="kpi">
          <span className="kpi__label">
            <Gauge size={12} aria-hidden /> Calls/s
          </span>
          <span className="kpi__value">{rate.toFixed(1)}</span>
        </div>
        <div className={`kpi${errorRate > 0 ? ' kpi--warn' : ''}`}>
          <span className="kpi__label">
            <TriangleExclamationPoint size={12} aria-hidden /> Errors
          </span>
          <span className="kpi__value">{errorRate.toFixed(0)}%</span>
        </div>
      </div>

      <Sparkline values={timeline} />
      <p className="sparkline__caption">Last 60 seconds</p>

      <ul className="methods">
        {METHODS.map((method) => {
          const info = METHOD_INFO[method];
          return (
            <li key={method} className="method-row" style={{ '--method-color': info.color } as CSSProperties}>
              <span className="method-row__name">
                <span className="dot" aria-hidden />
                {method}
              </span>
              <span className="method-row__effect">{info.effect}</span>
              <span className="method-row__count">{counts[method]}</span>
              <span className="method-row__bar" aria-hidden>
                <span style={{ width: `${(counts[method] / maxCount) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
