export function getBallTokenClass(ball) {
  if (ball.isWicket) return 'ball-tok ball-tok--wicket';
  if (ball.runsBatter === 6) return 'ball-tok ball-tok--six';
  if (ball.runsBatter === 4) return 'ball-tok ball-tok--four';
  if (ball.extraType && ball.extraType !== 'none') return 'ball-tok ball-tok--extra';
  return 'ball-tok';
}

export function getBallTokenText(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return `${ball.extras}Wd`;
  if (ball.extraType === 'noball') return `${ball.runsBatter + ball.extras}Nb`;
  if (ball.extraType === 'bye') return `${ball.extras}B`;
  if (ball.extraType === 'legbye') return `${ball.extras}Lb`;
  return String(ball.runsBatter);
}

export function computeMatchViewStats(balls, currentInnings) {
  const inningsBalls = balls.filter(
    (b) => Number(b.innings) === Number(currentInnings),
  );
  if (inningsBalls.length === 0) {
    return {
      batters: [],
      bowlers: [],
      oversData: [],
      thisOverBalls: [],
      currentOver: 1,
      striker: null,
      nonStriker: null,
      currentBowler: null,
    };
  }

  const battersMap = new Map();
  const bowlersMap = new Map();
  const oversMap = new Map();

  for (const b of inningsBalls) {
    const isWide = b.extraType === 'wide';
    const isByeLike = b.extraType === 'bye' || b.extraType === 'legbye';

    if (!battersMap.has(b.batsman)) {
      battersMap.set(b.batsman, {
        name: b.batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        wicketNote: 'not out',
      });
    }
    const bt = battersMap.get(b.batsman);
    bt.runs += b.runsBatter;
    if (!isWide) bt.balls += 1;
    if (b.runsBatter === 4) bt.fours += 1;
    if (b.runsBatter === 6) bt.sixes += 1;
    if (b.isWicket && b.dismissedPlayer === b.batsman) {
      bt.out = true;
      bt.wicketNote = `${b.wicketType || 'out'} b ${b.bowler}`;
    }

    if (!battersMap.has(b.nonStriker)) {
      battersMap.set(b.nonStriker, {
        name: b.nonStriker,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        wicketNote: 'not out',
      });
    }

    if (!bowlersMap.has(b.bowler)) {
      bowlersMap.set(b.bowler, {
        name: b.bowler,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
      });
    }
    const bw = bowlersMap.get(b.bowler);
    if (b.isLegal) bw.legalBalls += 1;
    if (!isByeLike) bw.runs += b.runsBatter + b.extras;
    if (b.isWicket && b.wicketType !== 'run out') bw.wickets += 1;

    if (!oversMap.has(b.over)) {
      oversMap.set(b.over, {
        over: b.over,
        runs: 0,
        wickets: 0,
        cumulativeRuns: 0,
        cumulativeLegalBalls: 0,
      });
    }
    const ov = oversMap.get(b.over);
    ov.runs += b.runsBatter + b.extras;
    if (b.isWicket) ov.wickets += 1;
    ov.cumulativeRuns = b.totalRuns;
    ov.cumulativeLegalBalls = Math.max(ov.cumulativeLegalBalls, b.legalBalls);
  }

  const latest = inningsBalls[inningsBalls.length - 1];
  const batters = [...battersMap.values()].map((bt) => ({
    ...bt,
    isStriker: bt.name === latest.batsman,
    isNonStriker: bt.name === latest.nonStriker,
    sr: bt.balls > 0 ? ((bt.runs * 100) / bt.balls).toFixed(1) : '0.0',
  }));

  const bowlers = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    isCurrent: bw.name === latest.bowler,
    overs: `${Math.floor(bw.legalBalls / 6)}.${bw.legalBalls % 6}`,
    econ: bw.legalBalls > 0 ? ((bw.runs * 6) / bw.legalBalls).toFixed(2) : '0.00',
  }));

  const oversData = [...oversMap.values()]
    .sort((a, b) => a.over - b.over)
    .map((ov) => ({
      ...ov,
      runRate:
        ov.cumulativeLegalBalls > 0
          ? Number(((ov.cumulativeRuns * 6) / ov.cumulativeLegalBalls).toFixed(2))
          : 0,
    }));

  const currentOver = latest.over;
  const thisOverBalls = inningsBalls.filter((b) => b.over === currentOver);

  return {
    batters,
    bowlers,
    oversData,
    thisOverBalls,
    currentOver,
    striker: batters.find((b) => b.isStriker) || null,
    nonStriker: batters.find((b) => b.isNonStriker) || null,
    currentBowler: bowlers.find((b) => b.isCurrent) || null,
  };
}
