import { getBallTokenClass, getBallTokenText } from '../lib/telemetryMath.js';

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
    <section aria-labelledby="feed-heading">
      <div className="section-head">
        <h2 id="feed-heading">Ball-by-Ball Commentary</h2>
        <span className="mono">{balls.length} deliveries</span>
      </div>

      {user?.role === 'admin' && (
        <div className="admin-strip" style={{ marginTop: 10 }}>
          <span className="muted" style={{ fontSize: '0.82rem' }}>
            Admin Simulator Controls
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              disabled={simulating}
              onClick={() => onSimulateBall({})}
            >
              Bowl Random
            </button>
            <button
              type="button"
              className="btn btn--turf"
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
      )}

      {summaries.map((sum) => (
        <div key={sum.innings} className="innings-note" style={{ marginTop: 12 }}>
          <h3>
            Innings {sum.innings} Summary — {sum.battingTeam} {sum.score} ({sum.overs} ov)
          </h3>
          <ul>
            {sum.highlights?.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        </div>
      ))}

      {ordered.length === 0 ? (
        <p className="muted" style={{ marginTop: 12 }}>
          Waiting for the opening delivery from the simulator...
        </p>
      ) : (
        <ol className="comm-list">
          {ordered.map((ball) => (
            <li
              key={ball.seq}
              className={`comm-row ${ball.isWicket ? 'comm-row--wicket' : ''}`}
            >
              <span className="comm-over">{ball.overs}</span>
              <span className={getBallTokenClass(ball)}>
                {getBallTokenText(ball)}
              </span>
              <div>
                <div className="comm-head">
                  <strong>
                    {ball.bowler} to {ball.batsman}
                  </strong>
                  <span className="mono">
                    {ball.battingTeam} {ball.totalRuns}/{ball.totalWickets} · #
                    {ball.seq}
                  </span>
                </div>
                <p className="comm-text">{ball.commentary}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
