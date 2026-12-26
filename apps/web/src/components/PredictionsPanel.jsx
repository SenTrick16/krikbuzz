import { useEffect, useState } from 'react';
import { Lock, Trophy } from 'lucide-react';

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
        text: `Locked prediction ${selectedBucket} runs for Inn ${currentInnings}, Over ${selectedOver}.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="predict-heading">
      <div className="panel__head">
        <h2 id="predict-heading" className="panel__title">
          <Trophy size={17} color="#F59E0B" aria-hidden="true" />
          Over Predictions &amp; Leaderboard
        </h2>
        <span className="panel__sub">Exact: 10 pts • Adjacent: 3 pts</span>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {openOvers.length === 0 ? (
          <div className="banner banner--info">
            <span>
              <Lock
                size={14}
                style={{ verticalAlign: 'middle', marginRight: 6 }}
                aria-hidden="true"
              />
              All overs in Innings {currentInnings} have started or finished. Next cycle/innings opens soon.
            </span>
          </div>
        ) : (
          <>
            <div className="field-group">
              <label htmlFor="predict-over-select" className="field-label">
                Upcoming Over (Innings {currentInnings})
              </label>
              <select
                id="predict-over-select"
                className="hud-select mono"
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

            <div className="bucket-row" role="group" aria-label="Runs bucket">
              {BUCKETS.map((bucket) => (
                <button
                  key={bucket}
                  type="button"
                  className={`bucket-btn mono ${
                    selectedBucket === bucket ? 'bucket-btn--selected' : ''
                  }`}
                  aria-pressed={selectedBucket === bucket}
                  onClick={() => setSelectedBucket(bucket)}
                >
                  {bucket} runs
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="btn btn--emerald"
              disabled={submitting}
            >
              {user
                ? submitting
                  ? 'Locking Slip...'
                  : `Predict ${selectedBucket} on Over ${selectedOver}`
                : 'Sign In to Predict'}
            </button>
          </>
        )}

        {feedback.text && (
          <div
            className={`banner ${
              feedback.type === 'error' ? 'banner--error' : 'banner--info'
            }`}
            role="status"
          >
            <span>{feedback.text}</span>
          </div>
        )}
      </form>

      {user && predictions.length > 0 && (
        <div>
          <span className="metric-chip__label">Your Slips (Current Cycle)</span>
          <div className="chip-strip" style={{ marginTop: 6 }}>
            {predictions.map((p) => (
              <span key={p.id} className="ball-chip mono">
                Inn{p.innings} Ov{p.over}: {p.bucket}
                {p.pointsAwarded != null ? ` → +${p.pointsAwarded}p` : ' (pending)'}
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <table className="hud-table">
          <caption>Live Fan Prediction Leaderboard</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Fan</th>
              <th scope="col">Slips</th>
              <th scope="col">Exact</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No scored predictions yet — submit a slip for the next over!
                </td>
              </tr>
            ) : (
              leaderboard.map((row) => (
                <tr key={row.userId}>
                  <td className="mono">{row.rank}</td>
                  <td>{row.name}</td>
                  <td className="mono">{row.predictionsCount}</td>
                  <td className="mono">{row.exactHits}</td>
                  <td className="mono" style={{ color: '#10B981', fontWeight: 700 }}>
                    {row.totalPoints}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
