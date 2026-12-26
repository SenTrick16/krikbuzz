import { BarChart3 } from 'lucide-react';

export function OverMomentumSvg({ oversData, oversLimit = 5 }) {
  const slots = Array.from({ length: Math.max(oversLimit, oversData.length) }, (_, idx) => {
    const overNo = idx + 1;
    return (
      oversData.find((o) => o.over === overNo) || {
        over: overNo,
        runs: 0,
        wickets: 0,
        runRate: null,
      }
    );
  });

  const maxRuns = Math.max(15, ...slots.map((s) => s.runs));
  const width = 460;
  const height = 172;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const barSlotW = plotW / slots.length;
  const barW = Math.min(42, barSlotW * 0.56);

  const rrPoints = slots
    .map((s, i) => {
      if (s.runRate == null) return null;
      const x = padL + i * barSlotW + barSlotW / 2;
      const y = padT + plotH - Math.min(1, s.runRate / maxRuns) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(' ');

  return (
    <section className="panel" aria-labelledby="momentum-heading">
      <div className="panel__head">
        <h2 id="momentum-heading" className="panel__title">
          <BarChart3 size={17} color="#10B981" aria-hidden="true" />
          Over Momentum Manhattan
        </h2>
        <span className="panel__sub">Runs/over • Wickets • CRR trend</span>
      </div>

      <figure className="chart-figure">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Bar chart of runs scored per over with wicket markers and cumulative run rate line"
          style={{ width: '100%', height: 'auto', display: 'block' }}
        >
          <title>Over-by-over runs, wickets, and run rate telemetry</title>
          {[0, 0.5, 1].map((ratio) => {
            const y = padT + plotH * (1 - ratio);
            const val = Math.round(maxRuns * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="rgba(148,163,184,0.16)"
                  strokeDasharray="3 4"
                />
                <text
                  x={padL - 6}
                  y={y + 4}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {slots.map((s, i) => {
            const xCenter = padL + i * barSlotW + barSlotW / 2;
            const barH = (s.runs / maxRuns) * plotH;
            const y = padT + plotH - barH;
            const hasActivity = s.runRate != null;
            const fill =
              s.runs >= 11 ? '#10B981' : s.runs >= 6 ? '#F59E0B' : '#38BDF8';

            return (
              <g key={s.over}>
                <rect
                  x={xCenter - barW / 2}
                  y={hasActivity ? y : padT + plotH - 2}
                  width={barW}
                  height={hasActivity ? Math.max(4, barH) : 2}
                  rx="5"
                  fill={hasActivity ? fill : 'rgba(148,163,184,0.2)'}
                  opacity={hasActivity ? 0.9 : 0.45}
                >
                  <title>
                    Over {s.over}: {s.runs} runs, {s.wickets} wicket(s)
                  </title>
                </rect>

                {hasActivity && (
                  <text
                    x={xCenter}
                    y={Math.max(12, y - 5)}
                    textAnchor="middle"
                    fill="#f1f5f9"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {s.runs}
                  </text>
                )}

                {s.wickets > 0 && (
                  <circle
                    cx={xCenter}
                    cy={Math.max(10, y - 16)}
                    r="5"
                    fill="#F43F5E"
                    stroke="#070B12"
                    strokeWidth="1.5"
                  >
                    <title>{s.wickets} wicket(s) in over {s.over}</title>
                  </circle>
                )}

                <text
                  x={xCenter}
                  y={height - 8}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  Ov {s.over}
                </text>
              </g>
            );
          })}

          {rrPoints && (
            <polyline
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="2"
              strokeDasharray="5 3"
              points={rrPoints}
              opacity="0.75"
            />
          )}
        </svg>

        <figcaption className="chart-caption">
          <span>Green: 11+ • Amber: 6–10 • Cyan: 0–5</span>
          <span>Red dot: Wicket • Dashed line: CRR</span>
        </figcaption>
      </figure>
    </section>
  );
}
