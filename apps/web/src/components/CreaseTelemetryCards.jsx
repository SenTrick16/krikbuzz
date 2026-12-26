import { Crosshair } from 'lucide-react';
import { getBallBadgeClass, getBallBadgeText } from '../lib/telemetryMath.js';

export function CreaseTelemetryCards({ creaseStats }) {
  const { batters, bowlers, recentBalls } = creaseStats;

  return (
    <section className="panel" aria-labelledby="crease-heading">
      <div className="panel__head">
        <h2 id="crease-heading" className="panel__title">
          <Crosshair size={17} color="#38BDF8" aria-hidden="true" />
          Crease &amp; Timeline
        </h2>
        <span className="panel__sub">Live batter vs bowler telemetry</span>
      </div>

      <div className="chip-strip" aria-label="Recent deliveries">
        {recentBalls.length === 0 ? (
          <span className="muted">Waiting for first delivery...</span>
        ) : (
          recentBalls.map((ball) => (
            <span
              key={ball.seq}
              className={`${getBallBadgeClass(ball)} mono`}
              title={`${ball.overs} ${ball.bowler} to ${ball.batsman}`}
            >
              {getBallBadgeText(ball)}
            </span>
          ))
        )}
      </div>

      <div className="crease-grid">
        <div className="duel-card">
          <span className="metric-chip__label">Batters</span>
          {batters.length === 0 ? (
            <span className="muted">No batting stats yet</span>
          ) : (
            batters.map((bt) => (
              <div key={bt.name} className="duel-row">
                <span className="duel-name">
                  {bt.name}
                  {bt.isStriker ? ' *' : bt.out ? ' (out)' : ''}
                </span>
                <span className="duel-stat mono">
                  {bt.runs} ({bt.balls}) • SR {bt.sr}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="duel-card">
          <span className="metric-chip__label">Bowlers</span>
          {bowlers.length === 0 ? (
            <span className="muted">No bowling stats yet</span>
          ) : (
            bowlers.map((bw) => (
              <div key={bw.name} className="duel-row">
                <span className="duel-name">
                  {bw.name}
                  {bw.isCurrent ? ' •' : ''}
                </span>
                <span className="duel-stat mono">
                  {bw.overs}-{bw.runs}-{bw.wickets} ({bw.econ})
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
