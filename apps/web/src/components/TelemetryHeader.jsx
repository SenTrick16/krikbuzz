import { Bell, BellOff, BotMessageSquare, LogIn, LogOut, Radio } from 'lucide-react';

export function TelemetryHeader({
  match,
  streamStatus,
  instanceId,
  offlineSnapshotAt,
  user,
  wicketAlerts,
  onOpenAuth,
  onLogout,
  onOpenAsk,
}) {
  const statusLabel =
    streamStatus === 'live'
      ? 'WS LIVE'
      : streamStatus === 'reconnecting'
        ? 'RECONNECTING'
        : streamStatus === 'offline'
          ? 'OFFLINE CACHE'
          : 'CONNECTING';

  const statusClass =
    streamStatus === 'live'
      ? 'status-pill status-pill--live'
      : streamStatus === 'offline'
        ? 'status-pill status-pill--offline'
        : 'status-pill status-pill--reconnecting';

  const score = match?.score || {
    runs: 0,
    wickets: 0,
    overs: '0.0',
    runRate: 0,
    runsNeeded: null,
    ballsRemaining: 30,
    requiredRunRate: null,
  };

  return (
    <header className="hud-header">
      <div className="hud-header__top">
        <div className="brand-cluster">
          <span className="brand-badge">
            <Radio size={14} aria-hidden="true" />
            Krikbuzz Telemetry HUD
          </span>
          <div>
            <h1 className="hud-title">{match?.title || 'Loading live match...'}</h1>
            <p className="hud-venue">
              {match?.venue || 'Connecting to match centre'}
              {instanceId ? ` • Node ${instanceId}` : ''}
              {offlineSnapshotAt
                ? ` • Cached ${new Date(offlineSnapshotAt).toLocaleTimeString()}`
                : ''}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <span className={statusClass} aria-live="polite">
            <span className="pulse-dot" aria-hidden="true" />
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
                <Bell size={15} aria-hidden="true" />
              ) : (
                <BellOff size={15} aria-hidden="true" />
              )}
              <span>{wicketAlerts.enabled ? 'Wicket Alerts On' : 'Wicket Alerts'}</span>
            </button>
          )}

          <button type="button" className="btn btn--emerald" onClick={onOpenAsk}>
            <BotMessageSquare size={16} aria-hidden="true" />
            <span>Ask the Match</span>
          </button>

          {user ? (
            <button type="button" className="btn" onClick={onLogout}>
              <LogOut size={15} aria-hidden="true" />
              <span>
                {user.name} ({user.role})
              </span>
            </button>
          ) : (
            <button type="button" className="btn" onClick={onOpenAuth}>
              <LogIn size={15} aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      <div className="score-band" aria-live="polite">
        <div className="score-main">
          <span className="team-tag">
            {match?.battingCode || 'BAT'} • INN {match?.innings || 1}
          </span>
          <span className="score-big mono">
            {score.runs}/{score.wickets}
          </span>
          <span className="overs-big mono">
            ({score.overs} / {match?.oversLimit || 5} ov)
          </span>
          <span className="panel__sub">
            {match?.status === 'innings_break'
              ? 'Innings Break'
              : match?.status === 'completed'
                ? 'Cycle Completed — Resetting'
                : `vs ${match?.bowlingTeam || 'Bowling'}`}
          </span>
        </div>

        <div className="telemetry-metrics">
          <div className="metric-chip">
            <span className="metric-chip__label">CRR</span>
            <span className="metric-chip__value mono">{Number(score.runRate || 0).toFixed(2)}</span>
          </div>
          {match?.target != null && (
            <>
              <div className="metric-chip">
                <span className="metric-chip__label">Target</span>
                <span className="metric-chip__value mono">{match.target}</span>
              </div>
              <div className="metric-chip">
                <span className="metric-chip__label">Need</span>
                <span className="metric-chip__value mono">
                  {score.runsNeeded ?? 0} in {score.ballsRemaining ?? 0}b
                </span>
              </div>
            </>
          )}
          <div className="metric-chip">
            <span className="metric-chip__label">Seq</span>
            <span className="metric-chip__value mono">#{match?.lastSeq || 0}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
