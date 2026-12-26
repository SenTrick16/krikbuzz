import { useState } from 'react';

export function MatchAnalyticsSection({ viewStats, match }) {
  const [view, setView] = useState('chart');
  const oversLimit = match?.oversLimit || 5;
  const { oversData, batters, bowlers } = viewStats;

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
  const width = 520;
  const height = 160;
  const padL = 28;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / slots.length;
  const barW = Math.min(44, slotW * 0.54);

  const rrLine = slots
    .map((s, i) => {
      if (s.runRate == null) return null;
      const x = padL + i * slotW + slotW / 2;
      const y = padT + plotH - Math.min(1, s.runRate / maxRuns) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(' ');

  return (
    <section aria-labelledby="analytics-heading">
      <div className="section-head">
        <h2 id="analytics-heading">
          Innings {match?.innings || 1} Breakdown
        </h2>
        <div className="tabbar" role="tablist" aria-label="Innings view">
          <button
            type="button"
            role="tab"
            className="tab"
            aria-selected={view === 'chart'}
            onClick={() => setView('chart')}
          >
            Over Chart
          </button>
          <button
            type="button"
            role="tab"
            className="tab"
            aria-selected={view === 'scorecard'}
            onClick={() => setView('scorecard')}
          >
            Scorecard
          </button>
        </div>
      </div>

      {view === 'chart' ? (
        <figure style={{ margin: '12px 0 0' }}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Over by over runs scored and run rate trend"
            style={{ width: '100%', height: 'auto', display: 'block' }}
          >
            <title>Over-by-over runs and wickets</title>
            {[0, 0.5, 1].map((ratio) => {
              const y = padT + plotH * (1 - ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke="#262D38"
                    strokeDasharray={ratio === 0 ? undefined : '3 4'}
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#6B7483"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {Math.round(maxRuns * ratio)}
                  </text>
                </g>
              );
            })}

            {slots.map((s, i) => {
              const xCenter = padL + i * slotW + slotW / 2;
              const barH = (s.runs / maxRuns) * plotH;
              const y = padT + plotH - barH;
              const active = s.runRate != null;
              const fill =
                s.runs >= 11 ? '#16A34A' : s.runs >= 6 ? '#D97706' : '#3B82F6';

              return (
                <g key={s.over}>
                  <rect
                    x={xCenter - barW / 2}
                    y={active ? y : padT + plotH - 2}
                    width={barW}
                    height={active ? Math.max(3, barH) : 2}
                    rx="2"
                    fill={active ? fill : '#262D38'}
                  >
                    <title>
                      Over {s.over}: {s.runs} runs, {s.wickets} wicket(s)
                    </title>
                  </rect>
                  {active && (
                    <text
                      x={xCenter}
                      y={Math.max(11, y - 5)}
                      textAnchor="middle"
                      fill="#F3F5F8"
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {s.runs}
                      {s.wickets > 0 ? ` (${s.wickets}W)` : ''}
                    </text>
                  )}
                  <text
                    x={xCenter}
                    y={height - 7}
                    textAnchor="middle"
                    fill="#9CA5B4"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Ov {s.over}
                  </text>
                </g>
              );
            })}

            {rrLine && (
              <polyline
                fill="none"
                stroke="#F3F5F8"
                strokeWidth="1.75"
                strokeDasharray="4 3"
                points={rrLine}
                opacity="0.7"
              />
            )}
          </svg>
          <figcaption
            className="muted"
            style={{
              fontSize: '0.75rem',
              display: 'flex',
              justifyContent: 'space-between',
              marginTop: 4,
            }}
          >
            <span>Bars: runs per over (0–5 blue · 6–10 amber · 11+ green)</span>
            <span>Dashed: run rate</span>
          </figcaption>
        </figure>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 }}>
          <table className="data-table">
            <caption>{match?.battingTeam || 'Batting'}</caption>
            <thead>
              <tr>
                <th scope="col">Batter</th>
                <th scope="col" className="num">R</th>
                <th scope="col" className="num">B</th>
                <th scope="col" className="num">4s</th>
                <th scope="col" className="num">6s</th>
                <th scope="col" className="num">SR</th>
              </tr>
            </thead>
            <tbody>
              {batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">No batting records yet.</td>
                </tr>
              ) : (
                batters.map((bt) => (
                  <tr key={bt.name}>
                    <td>
                      <strong>{bt.name}</strong>
                      {bt.isStriker ? '*' : ''}
                      <div className="dim" style={{ fontSize: '0.74rem' }}>
                        {bt.wicketNote}
                      </div>
                    </td>
                    <td className="num"><strong>{bt.runs}</strong></td>
                    <td className="num">{bt.balls}</td>
                    <td className="num">{bt.fours}</td>
                    <td className="num">{bt.sixes}</td>
                    <td className="num">{bt.sr}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <table className="data-table">
            <caption>{match?.bowlingTeam || 'Bowling'}</caption>
            <thead>
              <tr>
                <th scope="col">Bowler</th>
                <th scope="col" className="num">O</th>
                <th scope="col" className="num">R</th>
                <th scope="col" className="num">W</th>
                <th scope="col" className="num">ECON</th>
              </tr>
            </thead>
            <tbody>
              {bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">No bowling records yet.</td>
                </tr>
              ) : (
                bowlers.map((bw) => (
                  <tr key={bw.name}>
                    <td>
                      <strong>{bw.name}</strong>
                      {bw.isCurrent ? ' (bowling)' : ''}
                    </td>
                    <td className="num">{bw.overs}</td>
                    <td className="num">{bw.runs}</td>
                    <td className="num"><strong>{bw.wickets}</strong></td>
                    <td className="num">{bw.econ}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
