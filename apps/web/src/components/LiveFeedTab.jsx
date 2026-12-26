import { Suspense, lazy } from 'react';
import { ballToken, computeCreaseTables } from './ScoreboardHeader';

const InningsWheel = lazy(() => import('./InningsWheel'));
const skylineHold = <div className="skyline skyline--idle" aria-hidden="true" />;

export function LiveFeedTab({ balls, match, loading }) {
  const crease = computeCreaseTables(balls, match);

  if (loading) {
    return (
      <div className="section-rule" aria-busy="true">
        <h2 className="h-sec">Ball-by-ball commentary</h2>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="hair-b py-3 text-sm muted">
            Loading delivery feed…
          </div>
        ))}
      </div>
    );
  }

  const summaries = [
    match?.innings1Summary
      ? {
          innings: 1,
          items:
            match.innings1Summary.highlights ??
            (Array.isArray(match.innings1Summary)
              ? match.innings1Summary
              : []),
        }
      : null,
    match?.innings2Summary
      ? {
          innings: 2,
          items:
            match.innings2Summary.highlights ??
            (Array.isArray(match.innings2Summary)
              ? match.innings2Summary
              : []),
        }
      : null,
  ].filter((s) => s && s.items.length > 0);

  return (
    <div className="ground">
      <div className="ground__sky">
        {match && (
          <Suspense fallback={skylineHold}>
            <InningsWheel balls={balls} match={match} />
          </Suspense>
        )}
      </div>

      <div className="ground__side">
        {crease && match && (
          <section aria-label="Live scorecard" className="section-rule">
            <div className="section-head">
              <h2>At the crease</h2>
              <span>
                {match.battingTeam} innings {match.innings}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="splits-table">
                <caption className="sr-only">Current batters</caption>
                <thead>
                  <tr>
                    <th scope="col">Batter</th>
                    <th scope="col" data-number="">
                      R
                    </th>
                    <th scope="col" data-number="">
                      B
                    </th>
                    <th scope="col" data-number="">
                      4s
                    </th>
                    <th scope="col" data-number="">
                      6s
                    </th>
                    <th scope="col" data-number="">
                      SR
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {crease.batters.map((bat) => {
                    const sr =
                      bat.balls > 0
                        ? ((bat.runs * 100) / bat.balls).toFixed(1)
                        : '0.0';
                    const isStriker =
                      bat.name === crease.strikerName && !bat.out;
                    return (
                      <tr
                        key={bat.name}
                        className={
                          isStriker ? 'is-latest' : bat.out ? 'is-out' : ''
                        }
                      >
                        <th scope="row">
                          {bat.name}
                          {isStriker ? '*' : ''}
                          {bat.out ? ' (out)' : ''}
                        </th>
                        <td className="fig" data-number="">
                          {bat.runs}
                        </td>
                        <td className="fig muted" data-number="">
                          {bat.balls}
                        </td>
                        <td className="fig muted" data-number="">
                          {bat.fours}
                        </td>
                        <td className="fig muted" data-number="">
                          {bat.sixes}
                        </td>
                        <td className="fig muted" data-number="">
                          {sr}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <table className="splits-table">
                <caption className="sr-only">Current bowlers</caption>
                <thead>
                  <tr>
                    <th scope="col">Bowler</th>
                    <th scope="col" data-number="">
                      O
                    </th>
                    <th scope="col" data-number="">
                      R
                    </th>
                    <th scope="col" data-number="">
                      W
                    </th>
                    <th scope="col" data-number="">
                      Econ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {crease.bowlers.map((bowl) => {
                    const overs = `${Math.floor(bowl.legalBalls / 6)}.${bowl.legalBalls % 6}`;
                    const econ =
                      bowl.legalBalls > 0
                        ? ((bowl.runs * 6) / bowl.legalBalls).toFixed(2)
                        : '0.00';
                    const isCurrent = bowl.name === crease.currentBowlerName;
                    return (
                      <tr
                        key={bowl.name}
                        className={isCurrent ? 'is-latest' : ''}
                      >
                        <th scope="row">
                          {bowl.name}
                          {isCurrent ? '*' : ''}
                        </th>
                        <td className="fig" data-number="">
                          {overs}
                        </td>
                        <td className="fig" data-number="">
                          {bowl.runs}
                        </td>
                        <td className="fig" data-number="">
                          {bowl.wickets}
                        </td>
                        <td className="fig muted" data-number="">
                          {econ}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {summaries.map((s) => (
          <section
            key={s.innings}
            aria-label={`Innings ${s.innings} summary`}
            className="section-rule"
          >
            <h2 className="h-sec">Innings {s.innings} highlights</h2>
            <ul className="notes">
              {s.items.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section aria-label="Ball-by-ball commentary" className="pitch">
        <div className="section-head">
          <h2>Ball-by-ball commentary</h2>
          <span>{balls.length} balls</span>
        </div>
        <div className="pitch__crease" aria-hidden="true" />

        {balls.length === 0 ? (
          <p className="py-8 text-sm muted">
            Waiting for the next delivery. Demo match bowls every 2.5 seconds.
          </p>
        ) : (
          <ol className="feed" aria-live="polite">
            {[...balls].reverse().map((ball) => {
              const token = ballToken(ball);
              const isEndOfOver = ball.isLegal && ball.legalBalls % 6 === 0;
              return (
                <li key={ball.seq} data-team={ball.battingTeam}>
                  {isEndOfOver && (
                    <div className="feed__over">
                      <span>End of over {ball.over}</span>
                      <span>
                        {ball.battingTeam} {ball.totalRuns}/{ball.totalWickets},
                        run rate {ball.runRate.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div
                    className={`feed__item ${ball.isWicket ? 'feed__item--wicket' : ''}`}
                  >
                    <span className="feed__no">
                      {ball.over - 1}.{ball.ballInOver}
                    </span>
                    <span className={token.className}>{token.label}</span>
                    <div className="min-w-0">
                      <p className="feed__text">
                        {ball.commentary || (
                          <span className="muted">Writing commentary…</span>
                        )}
                      </p>
                      <p className="feed__who">
                        {ball.bowler} to {ball.batsman}, {ball.battingTeam}{' '}
                        {ball.totalRuns}/{ball.totalWickets}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
