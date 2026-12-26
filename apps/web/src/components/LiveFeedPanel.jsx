import { Activity, ShieldAlert, Sparkles } from 'lucide-react';
import { getBallBadgeClass, getBallBadgeText } from '../lib/telemetryMath.js';

export function LiveFeedPanel({
  match,
  balls,
  user,
  simulating,
  onSimulateBall,
}) {
  const ordered = [...balls].reverse();
  const summaries = [match?.innings1Summary, match?.innings2Summary].filter(
    Boolean,
  );

  return (
    <section className="panel" aria-labelledby="feed-heading">
      <div className="panel__head">
        <h2 id="feed-heading" className="panel__title">
          <Activity size={17} color="#10B981" aria-hidden="true" />
          Live Ball-by-Ball Feed
        </h2>
        <span className="panel__sub mono">{balls.length} balls in cycle</span>
      </div>

      {user?.role === 'admin' && (
        <div
          className="duel-card"
          style={{ borderColor: 'rgba(245, 158, 11, 0.4)' }}
        >
          <div className="panel__head">
            <span className="panel__sub" style={{ color: '#fbbf24' }}>
              <ShieldAlert
                size={14}
                style={{ verticalAlign: 'middle', marginRight: 6 }}
                aria-hidden="true"
              />
              Admin Manual Simulator
            </span>
            <div className="header-actions">
              <button
                type="button"
                className="btn btn--amber"
                disabled={simulating}
                onClick={() => onSimulateBall({})}
              >
                Bowl Random
              </button>
              <button
                type="button"
                className="btn btn--emerald"
                disabled={simulating}
                onClick={() => onSimulateBall({ runsBatter: 6, extraType: 'none' })}
              >
                +6 Six
              </button>
              <button
                type="button"
                className="btn"
                disabled={simulating}
                onClick={() =>
                  onSimulateBall({
                    runsBatter: 0,
                    extraType: 'none',
                    isWicket: true,
                    wicketType: 'bowled',
                  })
                }
              >
                Wicket
              </button>
            </div>
          </div>
        </div>
      )}

      {summaries.map((sum) => (
        <div key={sum.innings} className="summary-box">
          <h3>
            <Sparkles
              size={14}
              style={{ verticalAlign: 'middle', marginRight: 6 }}
              aria-hidden="true"
            />
            Innings {sum.innings} AI Highlights — {sum.battingTeam} {sum.score} ({sum.overs} ov)
          </h3>
          <ul>
            {sum.highlights?.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        </div>
      ))}

      {ordered.length === 0 ? (
        <p className="muted">Waiting for the simulator to bowl the opening delivery...</p>
      ) : (
        <ol className="feed-list">
          {ordered.map((ball) => (
            <li
              key={ball.seq}
              className={`feed-card ${ball.isWicket ? 'feed-card--wicket' : ''}`}
            >
              <div className="feed-meta">
                <span className={`${getBallBadgeClass(ball)} mono`}>
                  {getBallBadgeText(ball)}
                </span>
                <span className="seq-tag mono">#{ball.seq}</span>
              </div>
              <div>
                <div className="feed-matchup">
                  <span>
                    <strong className="mono">{ball.overs}</strong> • {ball.bowler} to{' '}
                    {ball.batsman}
                  </span>
                  <span className="mono">
                    {ball.battingTeam} {ball.totalRuns}/{ball.totalWickets}
                  </span>
                </div>
                <p className="feed-commentary">{ball.commentary}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
