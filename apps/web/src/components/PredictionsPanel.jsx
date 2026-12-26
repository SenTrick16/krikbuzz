import { useEffect, useState } from 'react';

const BUCKETS = ['0-5', '6-10', '11+'];

export function PredictionsPanel({
  match,
  balls,
  user,
  predictions,
  leaderboard,
  onPlacePrediction,
  onOpenAuth,
}) {
  const currentInnings = match?.innings || 1;
  const oversLimit = match?.oversLimit || 5;

  const startedOvers = new Set(
    balls
      .filter((b) => Number(b.innings) === Number(currentInnings))
      .map((b) => Number(b.over)),
  );

  const openOvers = [];
  for (let ov = 1; ov <= oversLimit; ov += 1) {
    if (!startedOvers.has(ov)) openOvers.push(ov);
  }

  const [selectedOver, setSelectedOver] = useState(openOvers[0] || oversLimit);
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (openOvers.length > 0 && !openOvers.includes(selectedOver)) {
      setSelectedOver(openOvers[0]);
    }
  }, [currentInnings, balls.length]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setFeedback({ type: '', text: '' });
    try {
      await onPlacePrediction({
        innings: currentInnings,
        over: selectedOver,
        bucket: selectedBucket,
      });
      setFeedback({
        type: 'info',
        text: `Locked ${selectedBucket} runs for Innings ${currentInnings}, Over ${selectedOver}.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
        Pick runs for an upcoming over before its first ball. Exact bucket = 10 pts, adjacent = 3 pts.
      </p>

      <form
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        {openOvers.length === 0 ? (
          <div className="notice notice--warn" style={{ marginTop: 0 }}>
            <span>
              All overs in Innings {currentInnings} have started or finished.
            </span>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="predict-over-select" className="field-label">
                Upcoming Over (Innings {currentInnings})
              </label>
              <select
                id="predict-over-select"
                className="field mono"
                value={selectedOver}
                onChange={(e) => setSelectedOver(Number(e.target.value))}
              >
                {openOvers.map((ov) => (
                  <option key={ov} value={ov}>
                    Over {ov} (Open)
                  </option>
                ))}
              </select>
            </div>

            <div className="seg-group" role="group" aria-label="Runs bucket">
              {BUCKETS.map((bucket) => (
                <button
                  key={bucket}
                  type="button"
                  className="seg-btn"
                  aria-pressed={selectedBucket === bucket}
                  onClick={() => setSelectedBucket(bucket)}
                >
                  {bucket}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="btn btn--turf"
              disabled={submitting}
            >
              {user
                ? submitting
                  ? 'Saving...'
                  : `Submit ${selectedBucket} for Over ${selectedOver}`
                : 'Sign in to predict'}
            </button>
          </>
        )}

        {feedback.text && (
          <div
            className={`notice ${feedback.type === 'error' ? 'notice--error' : ''}`}
            style={{ marginTop: 0 }}
            role="status"
          >
            <span>{feedback.text}</span>
          </div>
        )}
      </form>

      {user && predictions.length > 0 && (
        <div>
          <span className="field-label">Your Slips (Cycle {match?.cycle || 1})</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {predictions.map((p) => (
              <span key={p.id} className="ball-tok" style={{ width: 'auto', padding: '0 8px' }}>
                Inn{p.innings} Ov{p.over}: {p.bucket}
                {p.pointsAwarded != null ? ` (+${p.pointsAwarded})` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      <table className="data-table">
        <caption>Match Leaderboard</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Fan</th>
            <th scope="col" className="num">Slips</th>
            <th scope="col" className="num">Pts</th>
          </tr>
        </thead>
        <tbody>
          {leaderboard.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                No scored predictions yet.
              </td>
            </tr>
          ) : (
            leaderboard.map((row) => (
              <tr key={row.userId}>
                <td className="mono">{row.rank}</td>
                <td>{row.name}</td>
                <td className="num">{row.predictionsCount}</td>
                <td className="num">
                  <strong>{row.totalPoints}</strong>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
