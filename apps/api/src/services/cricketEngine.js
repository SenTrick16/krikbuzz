/**
 * Pure cricket scoring, over calculation, strike rotation, and fallback commentary.
 */

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(Number(legalBalls) || 0));
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function computeRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((totalRuns * 6) / legalBalls).toFixed(2));
}

export function isLegalDelivery(extraType = 'none') {
  return extraType !== 'wide' && extraType !== 'noball';
}

export function computeDeliveryPosition(prevLegalBalls, isLegal) {
  const safePrev = Math.max(0, Math.floor(Number(prevLegalBalls) || 0));
  const overNumber = Math.floor(safePrev / 6) + 1;

  if (isLegal) {
    const nextLegalBalls = safePrev + 1;
    const ballInOver = ((nextLegalBalls - 1) % 6) + 1;
    const overCompleted = nextLegalBalls % 6 === 0;
    return {
      overNumber,
      ballInOver,
      nextLegalBalls,
      overCompleted,
    };
  }

  return {
    overNumber,
    ballInOver: (safePrev % 6) + 1,
    nextLegalBalls: safePrev,
    overCompleted: false,
  };
}

export function normalizeBallOutcome(raw = {}) {
  const extraType = raw.extraType || 'none';
  const legal = isLegalDelivery(extraType);

  let runsBatter = Number.isFinite(raw.runsBatter) ? Math.max(0, Math.min(6, Math.trunc(raw.runsBatter))) : 0;
  let extras = Number.isFinite(raw.extras) ? Math.max(0, Math.min(6, Math.trunc(raw.extras))) : 0;
  let isWicket = Boolean(raw.isWicket);
  let wicketType = isWicket ? raw.wicketType || 'caught' : null;

  if (extraType === 'wide') {
    runsBatter = 0;
    extras = Math.max(1, extras || 1);
  } else if (extraType === 'noball') {
    extras = Math.max(1, extras || 1);
  } else if (extraType === 'bye' || extraType === 'legbye') {
    runsBatter = 0;
    extras = Math.max(1, extras || 1);
  } else {
    extras = 0;
  }

  if (extraType === 'wide' || extraType === 'noball') {
    if (isWicket && !raw.wicketType) {
      wicketType = 'run out';
    }
  }

  return {
    extraType,
    isLegal: legal,
    runsBatter,
    extras,
    isWicket,
    wicketType,
  };
}

/**
 * Determine active striker, non-striker, and bowler before a ball is bowled,
 * and return the next striker/non-striker pair after the ball completes.
 */
export function resolveActorsForDelivery({
  prevBall,
  batRoster,
  bowlRoster,
  overNumber,
  runsBatter,
  extras,
  extraType,
  isWicket,
  overCompleted,
}) {
  const bowler = bowlRoster[(overNumber - 1) % bowlRoster.length];

  let striker;
  let nonStriker;

  if (!prevBall) {
    striker = batRoster[0];
    nonStriker = batRoster[1];
  } else {
    striker = prevBall.batsman;
    nonStriker = prevBall.non_striker;

    // Rotate based on previous ball's completed state if not already rotated on storage:
    // Note: we store post-delivery next striker in `batsman`? No — `balls.batsman` records
    // WHO FACED THAT BALL. So we compute who faces THIS ball from prevBall!
    const prevWasOverEnd = prevBall.is_legal && prevBall.legal_balls % 6 === 0;
    const prevSwapRuns =
      prevBall.extra_type === 'bye' || prevBall.extra_type === 'legbye'
        ? prevBall.extras
        : prevBall.runs_batter;

    if (prevBall.is_wicket) {
      const incomingIdx = Math.min(prevBall.total_wickets + 1, batRoster.length - 1);
      striker = batRoster[incomingIdx];
      nonStriker = prevBall.non_striker;
    } else if (prevSwapRuns % 2 === 1) {
      striker = prevBall.non_striker;
      nonStriker = prevBall.batsman;
    }

    if (prevWasOverEnd) {
      const temp = striker;
      striker = nonStriker;
      nonStriker = temp;
    }
  }

  const dismissedPlayer = isWicket ? striker : null;

  // Compute who would be on strike next (useful for telemetry display)
  let nextStriker = striker;
  let nextNonStriker = nonStriker;
  const swapRuns =
    extraType === 'bye' || extraType === 'legbye' ? extras : runsBatter;

  if (isWicket) {
    nextStriker = striker;
  } else if (swapRuns % 2 === 1) {
    nextStriker = nonStriker;
    nextNonStriker = striker;
  }
  if (overCompleted) {
    const temp = nextStriker;
    nextStriker = nextNonStriker;
    nextNonStriker = temp;
  }

  return {
    striker,
    nonStriker,
    bowler,
    dismissedPlayer,
    nextStriker,
    nextNonStriker,
  };
}

const SIMULATOR_WEIGHTS = [
  { weight: 28, outcome: { runsBatter: 0, extraType: 'none', isWicket: false } },
  { weight: 30, outcome: { runsBatter: 1, extraType: 'none', isWicket: false } },
  { weight: 12, outcome: { runsBatter: 2, extraType: 'none', isWicket: false } },
  { weight: 2, outcome: { runsBatter: 3, extraType: 'none', isWicket: false } },
  { weight: 12, outcome: { runsBatter: 4, extraType: 'none', isWicket: false } },
  { weight: 6, outcome: { runsBatter: 6, extraType: 'none', isWicket: false } },
  { weight: 4, outcome: { runsBatter: 0, extraType: 'wide', extras: 1, isWicket: false } },
  { weight: 2, outcome: { runsBatter: 1, extraType: 'noball', extras: 1, isWicket: false } },
  { weight: 1, outcome: { runsBatter: 0, extraType: 'legbye', extras: 1, isWicket: false } },
  { weight: 3, outcome: { runsBatter: 0, extraType: 'none', isWicket: true, wicketType: 'caught' } },
];

const WICKET_MODES = ['caught', 'bowled', 'lbw', 'caught behind'];

export function pickSimulatedOutcome() {
  const totalWeight = SIMULATOR_WEIGHTS.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const item of SIMULATOR_WEIGHTS) {
    roll -= item.weight;
    if (roll <= 0) {
      if (item.outcome.isWicket) {
        const wicketType = WICKET_MODES[Math.floor(Math.random() * WICKET_MODES.length)];
        return { ...item.outcome, wicketType };
      }
      return { ...item.outcome };
    }
  }
  return { runsBatter: 1, extraType: 'none', isWicket: false };
}

export function formatBallBadge(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return `${ball.extras}Wd`;
  if (ball.extraType === 'noball') return `${ball.runsBatter + ball.extras}Nb`;
  if (ball.extraType === 'bye') return `${ball.extras}B`;
  if (ball.extraType === 'legbye') return `${ball.extras}Lb`;
  return String(ball.runsBatter);
}

export function buildFallbackCommentary(ball) {
  const prefix = `${ball.overs} ${ball.bowler} to ${ball.batsman}`;
  const idx = Math.abs(Number(ball.seq) || 0);
  if (ball.isWicket) {
    return `${prefix}, OUT (${ball.wicketType || 'caught'})! ${ball.dismissedPlayer || ball.batsman} departs; ${ball.battingTeam} ${ball.totalRuns}/${ball.totalWickets}.`;
  }
  if (ball.extraType === 'wide') {
    return `${prefix}, wide signalled (${ball.extras} extra). Score moves to ${ball.totalRuns}/${ball.totalWickets}.`;
  }
  if (ball.extraType === 'noball') {
    return `${prefix}, NO BALL! Free hit coming up; ${ball.runsBatter + ball.extras} added.`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'legbye') {
    return `${prefix}, ${ball.extras} ${ball.extraType} taken cleanly.`;
  }
  if (ball.runsBatter === 6) {
    const sixLines = [
      'SIX! Launched high over the ropes for maximum.',
      'SIX! Clean strike sailing well into the stands.',
      'SIX! Sends it soaring over the boundary rope.',
    ];
    return `${prefix}, ${sixLines[idx % sixLines.length]}`;
  }
  if (ball.runsBatter === 4) {
    const fourLines = [
      'FOUR! Cracked through the gap to the fence.',
      'FOUR! Timed crisply to the boundary rope.',
      'FOUR! Races across the turf for four.',
    ];
    return `${prefix}, ${fourLines[idx % fourLines.length]}`;
  }
  if (ball.runsBatter === 0) {
    const dotLines = [
      'no run, defended solidly back down the pitch.',
      'dot ball, tight line beats the bat.',
      'no run, straight to the fielder inside the ring.',
      'dot ball, keeps the pressure on with disciplined length.',
    ];
    return `${prefix}, ${dotLines[idx % dotLines.length]}`;
  }
  return `${prefix}, ${ball.runsBatter} run${ball.runsBatter === 1 ? '' : 's'} pushed into the gap.`;
}
