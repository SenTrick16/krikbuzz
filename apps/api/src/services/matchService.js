import { pool, withTransaction } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { getRosterForTeam } from './rosters.js';
import {
  buildFallbackCommentary,
  computeDeliveryPosition,
  computeRunRate,
  formatOvers,
  normalizeBallOutcome,
  pickSimulatedOutcome,
  resolveActorsForDelivery,
} from './cricketEngine.js';

export function getTeamsForInnings(match, innings) {
  if (innings === 1) {
    return {
      battingTeam: match.team_a,
      battingCode: match.team_a_code,
      bowlingTeam: match.team_b,
      bowlingCode: match.team_b_code,
    };
  }
  return {
    battingTeam: match.team_b,
    battingCode: match.team_b_code,
    bowlingTeam: match.team_a,
    bowlingCode: match.team_a_code,
  };
}

export function serializeBall(row) {
  return {
    type: 'ball',
    id: Number(row.id),
    matchId: row.match_id,
    seq: Number(row.seq),
    cycle: Number(row.cycle),
    innings: Number(row.innings),
    over: Number(row.over_number),
    ballInOver: Number(row.ball_in_over),
    overs: formatOvers(row.legal_balls),
    battingTeam: row.batting_team,
    bowlingTeam: row.bowling_team,
    batsman: row.batsman,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    runsBatter: Number(row.runs_batter),
    extras: Number(row.extras),
    extraType: row.extra_type,
    totalBallRuns: Number(row.runs_batter) + Number(row.extras),
    isLegal: Boolean(row.is_legal),
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type || null,
    dismissedPlayer: row.dismissed_player || null,
    totalRuns: Number(row.total_runs),
    totalWickets: Number(row.total_wickets),
    legalBalls: Number(row.legal_balls),
    runRate: computeRunRate(Number(row.total_runs), Number(row.legal_balls)),
    commentary: row.commentary || '',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

export function serializeMatch(match, latestBall = null) {
  const teams = getTeamsForInnings(match, match.innings);
  const totalRuns = latestBall ? Number(latestBall.total_runs) : 0;
  const totalWickets = latestBall ? Number(latestBall.total_wickets) : 0;
  const legalBalls = latestBall ? Number(latestBall.legal_balls) : 0;
  const maxBalls = match.overs_limit * 6;
  const ballsRemaining = Math.max(0, maxBalls - legalBalls);
  const runsNeeded =
    match.innings === 2 && match.target != null
      ? Math.max(0, match.target - totalRuns)
      : null;

  return {
    id: match.id,
    title: match.title,
    venue: match.venue,
    teamA: match.team_a,
    teamB: match.team_b,
    teamACode: match.team_a_code,
    teamBCode: match.team_b_code,
    status: match.status,
    innings: Number(match.innings),
    oversLimit: Number(match.overs_limit),
    cycle: Number(match.cycle),
    target: match.target != null ? Number(match.target) : null,
    lastSeq: Number(match.last_seq),
    battingTeam: teams.battingTeam,
    battingCode: teams.battingCode,
    bowlingTeam: teams.bowlingTeam,
    bowlingCode: teams.bowlingCode,
    score: {
      runs: totalRuns,
      wickets: totalWickets,
      legalBalls,
      overs: formatOvers(legalBalls),
      runRate: computeRunRate(totalRuns, legalBalls),
      ballsRemaining,
      runsNeeded,
      requiredRunRate:
        runsNeeded != null && ballsRemaining > 0
          ? Number(((runsNeeded * 6) / ballsRemaining).toFixed(2))
          : null,
    },
    innings1Summary: match.innings1_summary || null,
    innings2Summary: match.innings2_summary || null,
    updatedAt: match.updated_at instanceof Date ? match.updated_at.toISOString() : match.updated_at,
  };
}

export async function listMatches() {
  const { rows: matches } = await pool.query(
    `SELECT * FROM matches ORDER BY id ASC`,
  );

  const enriched = await Promise.all(
    matches.map(async (match) => {
      const { rows: latestRows } = await pool.query(
        `SELECT * FROM balls
         WHERE match_id = $1 AND cycle = $2 AND innings = $3
         ORDER BY seq DESC
         LIMIT 1`,
        [match.id, match.cycle, match.innings],
      );
      return serializeMatch(match, latestRows[0] || null);
    }),
  );

  return enriched;
}

export async function getMatchDetail(matchId) {
  const { rows: matchRows } = await pool.query(
    `SELECT * FROM matches WHERE id = $1`,
    [matchId],
  );
  const match = matchRows[0];
  if (!match) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const { rows: cycleBalls } = await pool.query(
    `SELECT * FROM balls
     WHERE match_id = $1 AND cycle = $2
     ORDER BY seq ASC`,
    [matchId, match.cycle],
  );

  const currentInningsBalls = cycleBalls.filter(
    (b) => Number(b.innings) === Number(match.innings),
  );
  const latestBall =
    currentInningsBalls[currentInningsBalls.length - 1] || null;

  return {
    match: serializeMatch(match, latestBall),
    balls: cycleBalls.map(serializeBall),
  };
}

export async function getBallsSince(matchId, sinceSeq = 0) {
  const { rows: exists } = await pool.query(
    `SELECT id FROM matches WHERE id = $1`,
    [matchId],
  );
  if (!exists[0]) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const safeSince = Math.max(0, Math.floor(Number(sinceSeq) || 0));
  const { rows } = await pool.query(
    `SELECT * FROM balls
     WHERE match_id = $1 AND seq > $2
     ORDER BY seq ASC`,
    [matchId, safeSince],
  );

  return rows.map(serializeBall);
}

/**
 * Record a single delivery inside a row-locked transaction (`SELECT ... FOR UPDATE`),
 * guaranteeing strictly increasing `seq` per match even under concurrent requests.
 */
export async function recordBall(matchId, overrideInput = {}) {
  return withTransaction(async (client) => {
    const { rows: matchRows } = await client.query(
      `SELECT * FROM matches WHERE id = $1 FOR UPDATE`,
      [matchId],
    );
    const match = matchRows[0];
    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found`);
    }

    let cycle = Number(match.cycle);
    let innings = Number(match.innings);
    let target = match.target != null ? Number(match.target) : null;
    let status = match.status;
    let innings1Summary = match.innings1_summary;
    let innings2Summary = match.innings2_summary;
    let cycleReset = false;

    if (status === 'completed') {
      cycle += 1;
      innings = 1;
      target = null;
      status = 'live';
      innings1Summary = null;
      innings2Summary = null;
      cycleReset = true;
    } else if (status === 'innings_break') {
      innings = 2;
      status = 'live';
    }

    const { rows: prevRows } = await client.query(
      `SELECT * FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3
       ORDER BY seq DESC
       LIMIT 1`,
      [matchId, cycle, innings],
    );
    const prevBall = prevRows[0] || null;

    const hasOverride =
      overrideInput.runsBatter !== undefined ||
      overrideInput.extraType !== undefined ||
      overrideInput.extras !== undefined ||
      overrideInput.isWicket !== undefined;

    const rawOutcome = hasOverride ? overrideInput : pickSimulatedOutcome();
    const outcome = normalizeBallOutcome(rawOutcome);

    const prevLegalBalls = prevBall ? Number(prevBall.legal_balls) : 0;
    const prevTotalRuns = prevBall ? Number(prevBall.total_runs) : 0;
    const prevTotalWickets = prevBall ? Number(prevBall.total_wickets) : 0;

    const position = computeDeliveryPosition(prevLegalBalls, outcome.isLegal);
    const teams = getTeamsForInnings(match, innings);
    const batRoster = getRosterForTeam(teams.battingTeam).batters;
    const bowlRoster = getRosterForTeam(teams.bowlingTeam).bowlers;

    const actors = resolveActorsForDelivery({
      prevBall,
      batRoster,
      bowlRoster,
      overNumber: position.overNumber,
      runsBatter: outcome.runsBatter,
      extras: outcome.extras,
      extraType: outcome.extraType,
      isWicket: outcome.isWicket,
      overCompleted: position.overCompleted,
    });

    const nextSeq = Number(match.last_seq) + 1;
    const nextTotalRuns = prevTotalRuns + outcome.runsBatter + outcome.extras;
    const nextTotalWickets = Math.min(
      10,
      prevTotalWickets + (outcome.isWicket ? 1 : 0),
    );
    const maxLegalBalls = Number(match.overs_limit) * 6;
    const targetChased =
      innings === 2 && target != null && nextTotalRuns >= target;
    const inningsEnded =
      position.nextLegalBalls >= maxLegalBalls ||
      nextTotalWickets >= 10 ||
      targetChased;

    let nextStatus = 'live';
    let matchEnded = false;
    if (inningsEnded && innings === 1) {
      target = nextTotalRuns + 1;
      nextStatus = 'innings_break';
    } else if (inningsEnded && innings === 2) {
      nextStatus = 'completed';
      matchEnded = true;
    }

    const draftBall = {
      seq: nextSeq,
      overs: formatOvers(position.nextLegalBalls),
      battingTeam: teams.battingTeam,
      batsman: actors.striker,
      bowler: actors.bowler,
      runsBatter: outcome.runsBatter,
      extras: outcome.extras,
      extraType: outcome.extraType,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType,
      dismissedPlayer: actors.dismissedPlayer,
      totalRuns: nextTotalRuns,
      totalWickets: nextTotalWickets,
    };

    const commentary =
      typeof overrideInput.commentary === 'string' &&
      overrideInput.commentary.trim()
        ? overrideInput.commentary.trim()
        : buildFallbackCommentary(draftBall);

    const { rows: insertedRows } = await client.query(
      `INSERT INTO balls (
         match_id, seq, cycle, innings, over_number, ball_in_over,
         batting_team, bowling_team, batsman, non_striker, bowler,
         runs_batter, extras, extra_type, is_legal, is_wicket, wicket_type,
         dismissed_player, total_runs, total_wickets, legal_balls, commentary
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16, $17,
         $18, $19, $20, $21, $22
       )
       RETURNING *`,
      [
        matchId,
        nextSeq,
        cycle,
        innings,
        position.overNumber,
        position.ballInOver,
        teams.battingTeam,
        teams.bowlingTeam,
        actors.striker,
        actors.nonStriker,
        actors.bowler,
        outcome.runsBatter,
        outcome.extras,
        outcome.extraType,
        outcome.isLegal,
        outcome.isWicket,
        outcome.wicketType,
        actors.dismissedPlayer,
        nextTotalRuns,
        nextTotalWickets,
        position.nextLegalBalls,
        commentary,
      ],
    );

    const { rows: updatedMatchRows } = await client.query(
      `UPDATE matches
       SET status = $2,
           innings = $3,
           cycle = $4,
           target = $5,
           last_seq = $6,
           innings1_summary = $7,
           innings2_summary = $8,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        matchId,
        nextStatus,
        innings,
        cycle,
        target,
        nextSeq,
        innings1Summary ? JSON.stringify(innings1Summary) : null,
        innings2Summary ? JSON.stringify(innings2Summary) : null,
      ],
    );

    const ballRow = insertedRows[0];
    const updatedMatch = updatedMatchRows[0];

    return {
      ball: serializeBall(ballRow),
      match: serializeMatch(updatedMatch, ballRow),
      overCompleted: position.overCompleted,
      completedOverNumber: position.overCompleted ? position.overNumber : null,
      inningsEnded,
      matchEnded,
      cycleReset,
    };
  });
}
