import { publishMatchEvent } from './eventBus.js';
import { getLeaderboard, scoreCompletedOver } from './predictionService.js';

let afterBallRecordedHook = null;

/**
 * Register an optional non-blocking post-delivery handler (used by Stage 3 AI
 * for async commentary and innings highlights without delaying live ball fan-out).
 */
export function setAfterBallRecordedHook(fn) {
  afterBallRecordedHook = fn;
}

/**
 * Fan out a newly recorded delivery over Redis Pub/Sub / WebSockets,
 * score any completed over predictions, and trigger async post-ball hooks.
 */
export async function handleRecordedBallOutcome(matchId, outcome) {
  await publishMatchEvent(matchId, outcome.ball);
  await publishMatchEvent(matchId, {
    type: 'match_update',
    match: outcome.match,
    cycleReset: outcome.cycleReset,
  });

  if (outcome.overCompleted && outcome.completedOverNumber) {
    const scoring = await scoreCompletedOver({
      matchId,
      cycle: outcome.ball.cycle,
      innings: outcome.ball.innings,
      over: outcome.completedOverNumber,
    });

    if (scoring.scoredCount > 0) {
      const leaderboard = await getLeaderboard(matchId);
      await publishMatchEvent(matchId, {
        type: 'prediction_scored',
        matchId,
        cycle: outcome.ball.cycle,
        innings: outcome.ball.innings,
        over: outcome.completedOverNumber,
        actualRuns: scoring.actualRuns,
        actualBucket: scoring.actualBucket,
        results: scoring.results,
      });
      await publishMatchEvent(matchId, {
        type: 'leaderboard_update',
        matchId,
        leaderboard,
      });
    }
  }

  if (afterBallRecordedHook) {
    Promise.resolve(afterBallRecordedHook(matchId, outcome)).catch((err) => {
      console.warn('[post-ball hook] Non-blocking error:', err.message);
    });
  }
}
