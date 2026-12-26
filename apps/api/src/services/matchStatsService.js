import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { computeRunRate, formatOvers } from './cricketEngine.js';

function summarizeInningsBalls(balls, inningsNumber) {
  const list = balls.filter((b) => Number(b.innings) === inningsNumber);
  if (list.length === 0) return null;

  const battersMap = new Map();
  const bowlersMap = new Map();
  const oversMap = new Map();

  let fours = 0;
  let sixes = 0;
  let extras = 0;
  let lastWicket = null;

  for (const b of list) {
    const runsBatter = Number(b.runs_batter);
    const ballExtras = Number(b.extras);
    const isLegal = Boolean(b.is_legal);
    const isWide = b.extra_type === 'wide';
    const isByeLike = b.extra_type === 'bye' || b.extra_type === 'legbye';

    if (runsBatter === 4) fours += 1;
    if (runsBatter === 6) sixes += 1;
    extras += ballExtras;

    if (!battersMap.has(b.batsman)) {
      battersMap.set(b.batsman, {
        name: b.batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dismissed: false,
        wicketInfo: null,
      });
    }
    const batter = battersMap.get(b.batsman);
    batter.runs += runsBatter;
    if (!isWide) batter.balls += 1;
    if (runsBatter === 4) batter.fours += 1;
    if (runsBatter === 6) batter.sixes += 1;
    if (b.is_wicket && b.dismissed_player === b.batsman) {
      batter.dismissed = true;
      batter.wicketInfo = `${b.wicket_type || 'out'} b ${b.bowler}`;
      lastWicket = {
        player: b.dismissed_player,
        wicketType: b.wicket_type || 'out',
        bowler: b.bowler,
        over: formatOvers(b.legal_balls),
        scoreAtFall: `${b.total_runs}/${b.total_wickets}`,
      };
    }

    if (!bowlersMap.has(b.bowler)) {
      bowlersMap.set(b.bowler, {
        name: b.bowler,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
      });
    }
    const bowler = bowlersMap.get(b.bowler);
    if (isLegal) bowler.legalBalls += 1;
    if (!isByeLike) bowler.runsConceded += runsBatter + ballExtras;
    if (b.is_wicket && b.wicket_type !== 'run out') bowler.wickets += 1;

    const overNo = Number(b.over_number);
    if (!oversMap.has(overNo)) {
      oversMap.set(overNo, { over: overNo, runs: 0, wickets: 0, bowler: b.bowler });
    }
    const ov = oversMap.get(overNo);
    ov.runs += runsBatter + ballExtras;
    if (b.is_wicket) ov.wickets += 1;
  }

  const latest = list[list.length - 1];
  const batters = [...battersMap.values()]
    .map((bt) => ({
      ...bt,
      strikeRate:
        bt.balls > 0 ? Number(((bt.runs * 100) / bt.balls).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const bowlers = [...bowlersMap.values()]
    .map((bw) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy:
        bw.legalBalls > 0
          ? Number(((bw.runsConceded * 6) / bw.legalBalls).toFixed(2))
          : 0,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);

  const oversBreakdown = [...oversMap.values()].sort((a, b) => a.over - b.over);
  const mostExpensiveOver = [...oversBreakdown].sort((a, b) => b.runs - a.runs)[0] || null;

  return {
    innings: inningsNumber,
    battingTeam: latest.batting_team,
    bowlingTeam: latest.bowling_team,
    runs: Number(latest.total_runs),
    wickets: Number(latest.total_wickets),
    legalBalls: Number(latest.legal_balls),
    overs: formatOvers(latest.legal_balls),
    runRate: computeRunRate(Number(latest.total_runs), Number(latest.legal_balls)),
    fours,
    sixes,
    extras,
    lastWicket,
    mostExpensiveOver,
    oversBreakdown,
    batters,
    bowlers,
  };
}

export function buildMatchStatsFromRows(match, balls) {
  const innings1 = summarizeInningsBalls(balls, 1);
  const innings2 = summarizeInningsBalls(balls, 2);
  const allBatters = [...(innings1?.batters || []), ...(innings2?.batters || [])].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls,
  );
  const allBowlers = [...(innings1?.bowlers || []), ...(innings2?.bowlers || [])].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  );

  const currentBalls = balls.filter(
    (b) => Number(b.innings) === Number(match.innings),
  );
  const latestBall = currentBalls[currentBalls.length - 1] || null;
  const maxBalls = Number(match.overs_limit) * 6;
  const ballsRemaining = latestBall
    ? Math.max(0, maxBalls - Number(latestBall.legal_balls))
    : maxBalls;
  const runsNeeded =
    Number(match.innings) === 2 && match.target != null && latestBall
      ? Math.max(0, Number(match.target) - Number(latestBall.total_runs))
      : null;

  const totalFours = (innings1?.fours || 0) + (innings2?.fours || 0);
  const totalSixes = (innings1?.sixes || 0) + (innings2?.sixes || 0);
  const totalWickets = (innings1?.wickets || 0) + (innings2?.wickets || 0);
  const totalRuns = (innings1?.runs || 0) + (innings2?.runs || 0);

  return {
    match: {
      id: match.id,
      title: match.title,
      venue: match.venue,
      teamA: match.team_a,
      teamB: match.team_b,
      status: match.status,
      innings: Number(match.innings),
      oversLimit: Number(match.overs_limit),
      cycle: Number(match.cycle),
      target: match.target != null ? Number(match.target) : null,
    },
    currentCrease: latestBall
      ? {
          battingTeam: latestBall.batting_team,
          bowlingTeam: latestBall.bowling_team,
          striker: latestBall.batsman,
          nonStriker: latestBall.non_striker,
          bowler: latestBall.bowler,
          score: `${latestBall.total_runs}/${latestBall.total_wickets}`,
          overs: formatOvers(latestBall.legal_balls),
          runRate: computeRunRate(
            Number(latestBall.total_runs),
            Number(latestBall.legal_balls),
          ),
          runsNeeded,
          ballsRemaining,
        }
      : null,
    matchTotals: {
      totalRuns,
      totalWickets,
      totalFours,
      totalSixes,
      totalDeliveries: balls.length,
    },
    topScorer: allBatters[0] || null,
    topWicketTaker: allBowlers[0] || null,
    innings1,
    innings2,
    allBatters,
    allBowlers,
    recentBalls: balls.slice(-8).map((b) => ({
      seq: Number(b.seq),
      innings: Number(b.innings),
      over: formatOvers(b.legal_balls),
      batsman: b.batsman,
      bowler: b.bowler,
      runsBatter: Number(b.runs_batter),
      extras: Number(b.extras),
      extraType: b.extra_type,
      isWicket: Boolean(b.is_wicket),
      score: `${b.total_runs}/${b.total_wickets}`,
    })),
  };
}

export async function getGroundedMatchStats(matchId) {
  const { rows: matchRows } = await pool.query(
    `SELECT * FROM matches WHERE id = $1`,
    [matchId],
  );
  const match = matchRows[0];
  if (!match) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const { rows: balls } = await pool.query(
    `SELECT * FROM balls
     WHERE match_id = $1 AND cycle = $2
     ORDER BY seq ASC`,
    [matchId, match.cycle],
  );

  return buildMatchStatsFromRows(match, balls);
}
