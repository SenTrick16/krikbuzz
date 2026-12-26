import { Bell, BellOff, LogIn, LogOut, MessageSquareMore } from 'lucide-react';
import { getBallTokenClass, getBallTokenText } from '../lib/telemetryMath.js';

export function TelemetryHeader({
  match,
  viewStats,
  streamStatus,
  instanceId,
  offlineSnapshotAt,
  user,
  wicketAlerts,
  onOpenAuth,
  onLogout,
  onJumpToAsk,
}) {
  const statusLabel =
    streamStatus === 'live'
      ? 'Live'
      : streamStatus === 'reconnecting'
        ? 'Reconnecting'
        : streamStatus === 'offline'
          ? 'Offline'
          : 'Connecting';

  const statusClass =
    streamStatus === 'live'
      ? 'live-tag live-tag--live'
      : streamStatus === 'offline'
        ? 'live-tag live-tag--offline'
        : 'live-tag live-tag--reconnecting';

  const score = match?.score || {
    runs: 0,
    wickets: 0,
    overs: '0.0',
    runRate: 0,
    runsNeeded: null,
    ballsRemaining: 30,
    requiredRunRate: null,
  };

  const { striker, nonStriker, currentBowler, thisOverBalls, currentOver } =
    viewStats;

  return (
    <header data-team={match?.battingCode || 'IND'}>
      <div className="topbar">
        <div className="wrap topbar__inner">
          <div className="brand">
            <span className="brand__word">Krikbuzz</span>
            <span className="brand__sub">
              {match?.title || 'Live Match Centre'}
            </span>
          </div>

          <div className="topbar__actions">
            <span className={statusClass} aria-live="polite">
              <span className="live-dot" aria-hidden="true" />
              {statusLabel}
            </span>

            {wicketAlerts.supported && (
              <button
                type="button"
                className={`btn ${wicketAlerts.enabled ? 'btn--active' : ''}`}
                onClick={wicketAlerts.toggleAlerts}
                aria-pressed={wicketAlerts.enabled}
              >
                {wicketAlerts.enabled ? (
                  <Bell size={14} aria-hidden="true" />
                ) : (
                  <BellOff size={14} aria-hidden="true" />
                )}
                <span>{wicketAlerts.enabled ? 'Alerts On' : 'Alerts'}</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn--turf"
              onClick={onJumpToAsk}
            >
              <MessageSquareMore size={14} aria-hidden="true" />
              <span>Ask Match</span>
            </button>

            {user ? (
              <button type="button" className="btn" onClick={onLogout}>
                <LogOut size={14} aria-hidden="true" />
                <span>
                  {user.name}
                  {user.role === 'admin' ? ' · Admin' : ''}
                </span>
              </button>
            ) : (
              <button type="button" className="btn" onClick={onOpenAuth}>
                <LogIn size={14} aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <section className="stage" aria-label="Live Scoreboard">
        <div className="wrap stage__grid">
          <div>
            <div className="stage__kicker">
              <span>
                {match?.teamA || 'India'} vs {match?.teamB || 'New Zealand'}
              </span>
              <span>·</span>
              <span>{match?.venue || 'Loading venue'}</span>
              {instanceId && (
                <>
                  <span>·</span>
                  <span className="mono">{instanceId}</span>
                </>
              )}
              {offlineSnapshotAt && (
                <>
                  <span>·</span>
                  <span>
                    Cached {new Date(offlineSnapshotAt).toLocaleTimeString()}
                  </span>
                </>
              )}
            </div>

            <div className="stage__scoreline" aria-live="polite">
              <span className="stage__team">{match?.battingCode || 'IND'}</span>
              <span className="stage__runs mono">
                {score.runs}/{score.wickets}
              </span>
              <span className="stage__overs mono">
                ({score.overs} / {match?.oversLimit || 5} ov)
              </span>
            </div>

            <div className="stage__facts">
              <span>
                Innings <strong>{match?.innings || 1} of 2</strong>
              </span>
              <span>
                CRR <strong className="mono">{Number(score.runRate || 0).toFixed(2)}</strong>
              </span>
              {match?.target != null ? (
                <>
                  <span>
                    Target <strong className="mono">{match.target}</strong>
                  </span>
                  <span>
                    {match.battingCode} need{' '}
                    <strong className="mono">{score.runsNeeded ?? 0}</strong>{' '}
                    from{' '}
                    <strong className="mono">{score.ballsRemaining ?? 0}</strong>{' '}
                    balls
                    {score.requiredRunRate != null
                      ? ` · RRR ${score.requiredRunRate.toFixed(2)}`
                      : ''}
                  </span>
                </>
              ) : (
                <span>
                  Status{' '}
                  <strong>
                    {match?.status === 'innings_break'
                      ? 'Innings Break'
                      : match?.status === 'completed'
                        ? 'Match Complete'
                        : '1st Innings'}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="stage__right">
            <div className="crease-mini">
              <span className="crease-mini__label">At the Crease</span>
              {striker ? (
                <>
                  <span>
                    <strong>{striker.name}*</strong>
                  </span>
                  <span className="mono muted">
                    {striker.runs} ({striker.balls})
                  </span>
                </>
              ) : (
                <span className="muted">Waiting for opener</span>
              )}
              {nonStriker && (
                <>
                  <span>{nonStriker.name}</span>
                  <span className="mono muted">
                    {nonStriker.runs} ({nonStriker.balls})
                  </span>
                </>
              )}
              {currentBowler && (
                <>
                  <span className="muted">{currentBowler.name}</span>
                  <span className="mono muted">
                    {currentBowler.overs}-{currentBowler.runs}-
                    {currentBowler.wickets}
                  </span>
                </>
              )}
            </div>

            <div className="this-over" aria-label={`Over ${currentOver} balls`}>
              <span className="this-over__label">Over {currentOver}</span>
              {thisOverBalls.length === 0 ? (
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  No balls yet
                </span>
              ) : (
                thisOverBalls.map((ball) => (
                  <span
                    key={ball.seq}
                    className={getBallTokenClass(ball)}
                    title={`${ball.overs} ${ball.bowler} to ${ball.batsman}`}
                  >
                    {getBallTokenText(ball)}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </header>
  );
}
