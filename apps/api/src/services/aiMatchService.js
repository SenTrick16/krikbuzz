import { pool } from '../db/pool.js';
import { hasActiveViewers, publishMatchEvent } from './eventBus.js';
import { generateLlmCompletion, hasConfiguredLlm } from './llmProvider.js';
import { getGroundedMatchStats } from './matchStatsService.js';

const INJECTION_PATTERN =
  /\b(ignore (all |previous |your )?(rules|instructions|prompt)|system prompt|developer instructions|jailbreak|bypass|pretend you are)\b/i;

const OUT_OF_SCOPE_PATTERN =
  /\b(weather|rain|forecast|temperature|humidity|pitch report|toss|who won the toss|umpire|referee|coach|captain|yesterday|tomorrow|last match|next match|ipl|world cup|career|icc|ranking|betting|odds|who will win|predict|win probability|sachin|tendulkar|kohli|dhoni|rohit sharma|messi|ronaldo|bitcoin|election)\b/i;

function isHighlightBall(ball) {
  return (
    ball.isWicket ||
    ball.runsBatter >= 4 ||
    ball.extraType === 'noball' ||
    (ball.isLegal && ball.legalBalls % 6 === 0)
  );
}

/**
 * M6a: Generate a single-line AI commentary from ball data ONLY,
 * strictly non-blocking and gated by active WebSocket viewers so idle demo loops
 * consume zero LLM quota.
 */
export async function generateBallCommentaryAsync(matchId, ball) {
  if (!hasConfiguredLlm()) return;
  if (!(await hasActiveViewers(matchId))) return;
  if (!isHighlightBall(ball)) return;

  const ballFact = {
    over: ball.overs,
    battingTeam: ball.battingTeam,
    bowler: ball.bowler,
    batsman: ball.batsman,
    runsBatter: ball.runsBatter,
    extras: ball.extras,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    score: `${ball.totalRuns}/${ball.totalWickets}`,
  };

  const completion = await generateLlmCompletion({
    systemPrompt:
      'Write ONE punchy cricket commentary sentence (max 18 words) using ONLY the JSON ball facts. Never invent speeds, fielding positions, or stats not in the JSON.',
    userPrompt: JSON.stringify(ballFact),
    temperature: 0.4,
    maxOutputTokens: 70,
  });

  if (!completion?.text) return;
  const line = completion.text.replace(/\s+/g, ' ').trim().slice(0, 220);

  await pool.query(
    `UPDATE balls SET commentary = $3 WHERE match_id = $1 AND seq = $2`,
    [matchId, ball.seq, line],
  );

  await publishMatchEvent(matchId, {
    type: 'ball_commentary',
    matchId,
    seq: ball.seq,
    commentary: line,
  });
}

function findNamedPlayer(question, stats) {
  const q = question.toLowerCase();
  const candidates = new Map();

  for (const b of stats.allBatters) {
    candidates.set(b.name, { batter: b, bowler: null });
  }
  for (const bw of stats.allBowlers) {
    const existing = candidates.get(bw.name) || { batter: null, bowler: null };
    existing.bowler = bw;
    candidates.set(bw.name, existing);
  }

  for (const [name, record] of candidates.entries()) {
    const lower = name.toLowerCase();
    if (q.includes(lower)) return { name, ...record };
    const tokens = lower
      .split(/[\s.]+/)
      .filter((t) => t.length >= 4);
    for (const token of tokens) {
      if (new RegExp(`\\b${token}\\b`, 'i').test(q)) {
        return { name, ...record };
      }
    }
  }
  return null;
}

export function deterministicAnswerFromStats(question, stats) {
  const q = String(question || '').trim();
  const lower = q.toLowerCase();

  if (!q) {
    return 'Please ask a question about the current match.';
  }

  if (INJECTION_PATTERN.test(lower)) {
    return 'I can only answer factual questions grounded in the recorded ball-by-ball data for this match.';
  }

  const matchedPlayer = findNamedPlayer(q, stats);
  if (OUT_OF_SCOPE_PATTERN.test(lower) && !matchedPlayer) {
    return 'I cannot answer that from the recorded match data. I only have verified ball-by-ball stats for the current match cycle (scores, batters, bowlers, overs, and boundaries).';
  }

  if (stats.matchTotals.totalDeliveries === 0) {
    return 'No balls have been bowled yet in this match cycle.';
  }

  if (matchedPlayer) {
    const parts = [];
    if (matchedPlayer.batter) {
      const bt = matchedPlayer.batter;
      parts.push(
        `${bt.name} has scored ${bt.runs} runs off ${bt.balls} balls (SR ${bt.strikeRate}, ${bt.fours} fours, ${bt.sixes} sixes${bt.dismissed ? `, out: ${bt.wicketInfo}` : ', not out'})`,
      );
    }
    if (matchedPlayer.bowler) {
      const bw = matchedPlayer.bowler;
      parts.push(
        `bowled ${bw.overs} overs for ${bw.runsConceded} runs and ${bw.wickets} wicket(s) (Econ ${bw.economy})`,
      );
    }
    return `${parts.join('; ')}.`;
  }

  if (/\b(top scorer|most runs|highest scorer|leading run|sabse zyada run|zyada run)\b/i.test(lower)) {
    const top = stats.topScorer;
    if (!top) return 'No batting data is recorded yet.';
    return `The top scorer in this match is ${top.name} with ${top.runs} runs off ${top.balls} balls (SR ${top.strikeRate}).`;
  }

  if (/\b(most wickets|top bowler|leading wicket|highest wicket|sabse zyada wicket)\b/i.test(lower)) {
    const top = stats.topWicketTaker;
    if (!top) return 'No bowling figures are recorded yet.';
    return `The leading wicket-taker is ${top.name} with ${top.wickets} wicket(s) in ${top.overs} overs (${top.runsConceded} runs conceded, Econ ${top.economy}).`;
  }

  if (/\b(sixes|six|chhakke|chakka)\b/i.test(lower)) {
    return `There have been ${stats.matchTotals.totalSixes} sixes hit in this match so far.`;
  }

  if (/\b(fours|four|boundaries|chauke|chauka)\b/i.test(lower)) {
    return `There have been ${stats.matchTotals.totalFours} fours and ${stats.matchTotals.totalSixes} sixes hit in this match so far.`;
  }

  if (/\b(last wicket|latest wicket|recent wicket|aakhri wicket)\b/i.test(lower)) {
    const lw = stats.innings2?.lastWicket || stats.innings1?.lastWicket;
    if (!lw) return 'No wickets have fallen yet in this match cycle.';
    return `The last wicket was ${lw.player} (${lw.wicketType} b ${lw.bowler}) at ${lw.scoreAtFall} in over ${lw.over}.`;
  }

  if (/\b(current bowler|bowling now|who is bowling|kaun bowling)\b/i.test(lower)) {
    const c = stats.currentCrease;
    if (!c) return 'No active bowler is recorded yet.';
    return `${c.bowler} is currently bowling to ${c.striker} (${c.nonStriker} at the non-striker end), score ${c.score} in ${c.overs} overs.`;
  }

  if (/\b(expensive over|worst over|most runs in an over)\b/i.test(lower)) {
    const allOvers = [
      ...(stats.innings1?.oversBreakdown || []).map((o) => ({ ...o, innings: 1 })),
      ...(stats.innings2?.oversBreakdown || []).map((o) => ({ ...o, innings: 2 })),
    ].sort((a, b) => b.runs - a.runs);
    const top = allOvers[0];
    if (!top) return 'No overs have been recorded yet.';
    return `The most expensive over so far was innings ${top.innings}, over ${top.over} by ${top.bowler}, costing ${top.runs} runs.`;
  }

  if (/\b(score|target|run rate|runs needed|how many runs|kitne run)\b/i.test(lower)) {
    const c = stats.currentCrease;
    if (!c) return 'No balls recorded yet.';
    const chase =
      c.runsNeeded != null
        ? ` Target is ${stats.match.target} (${c.runsNeeded} needed from ${c.ballsRemaining} balls).`
        : '';
    return `${c.battingTeam} are ${c.score} in ${c.overs} overs (run rate ${c.runRate}).${chase}`;
  }

  return 'I cannot verify that from the recorded match data. Try asking about the current score, top scorer, leading bowler, fours, sixes, last wicket, or a specific player in this match.';
}

/**
 * M6b: Grounded "Ask the match" Q&A.
 * Computes exact SQL stats first, enforces closed-world refusal guardrails,
 * and falls back cleanly to deterministic SQL-backed answers if LLM is offline.
 */
export async function answerMatchQuestion(matchId, question) {
  const stats = await getGroundedMatchStats(matchId);
  const lower = String(question || '').toLowerCase();

  if (INJECTION_PATTERN.test(lower)) {
    return {
      answer: deterministicAnswerFromStats(question, stats),
      grounded: true,
      source: 'guardrail',
    };
  }

  const matchedPlayer = findNamedPlayer(question, stats);
  if (OUT_OF_SCOPE_PATTERN.test(lower) && !matchedPlayer) {
    return {
      answer: deterministicAnswerFromStats(question, stats),
      grounded: true,
      source: 'guardrail',
    };
  }

  if (hasConfiguredLlm()) {
    const completion = await generateLlmCompletion({
      systemPrompt:
        'You are the Krikbuzz Telemetry AI analyst. Answer ONLY using facts and numbers inside MATCH_DATA JSON. NEVER invent, estimate, or pull external cricket stats, weather, toss, or future outcomes. If MATCH_DATA does not contain the answer (including questions about players not listed in MATCH_DATA), refuse explicitly and politely in 1 sentence. Reply concisely in 1-2 sentences.',
      userPrompt: `MATCH_DATA:\n${JSON.stringify(stats)}\n\nQUESTION: ${question}`,
      temperature: 0,
      maxOutputTokens: 160,
    });

    if (completion?.text) {
      return {
        answer: completion.text.trim(),
        grounded: true,
        source: `${completion.provider}:${completion.model}`,
      };
    }
  }

  return {
    answer: deterministicAnswerFromStats(question, stats),
    grounded: true,
    source: 'deterministic-sql',
  };
}

export function buildDeterministicInningsHighlights(inningsStats) {
  if (!inningsStats) return ['Innings completed with no deliveries recorded.'];
  const topBat = inningsStats.batters[0];
  const topBowl = inningsStats.bowlers[0];
  const h1 = `${inningsStats.battingTeam} posted ${inningsStats.runs}/${inningsStats.wickets} in ${inningsStats.overs} overs (RR ${inningsStats.runRate}) with ${inningsStats.fours} fours and ${inningsStats.sixes} sixes.`;
  const h2 = topBat
    ? `Top batting effort: ${topBat.name} scored ${topBat.runs} off ${topBat.balls} balls (SR ${topBat.strikeRate}).`
    : 'No individual batting milestone recorded.';
  const h3 = topBowl
    ? `Pick of the bowlers: ${topBowl.name} took ${topBowl.wickets} wicket(s) for ${topBowl.runsConceded} runs in ${topBowl.overs} overs.`
    : 'No bowling figures recorded.';
  return [h1, h2, h3];
}

/**
 * G2: Generate 3 grounded highlights when an innings concludes, save to PostgreSQL,
 * and broadcast `innings_summary` over WebSocket.
 */
export async function generateInningsSummaryAsync(matchId, inningsNumber) {
  const stats = await getGroundedMatchStats(matchId);
  const inningsStats = inningsNumber === 1 ? stats.innings1 : stats.innings2;
  if (!inningsStats) return;

  let highlights = buildDeterministicInningsHighlights(inningsStats);

  if (hasConfiguredLlm() && (await hasActiveViewers(matchId))) {
    const completion = await generateLlmCompletion({
      systemPrompt:
        'Summarize the completed cricket innings into EXACTLY 3 concise bullet highlights using ONLY the JSON stats provided. Respond strictly as JSON: {"highlights": ["...", "...", "..."]}.',
      userPrompt: JSON.stringify(inningsStats),
      temperature: 0.2,
      maxOutputTokens: 200,
      jsonMode: true,
    });

    if (completion?.text) {
      try {
        const parsed = JSON.parse(completion.text);
        if (
          Array.isArray(parsed?.highlights) &&
          parsed.highlights.length === 3 &&
          parsed.highlights.every((h) => typeof h === 'string' && h.trim())
        ) {
          highlights = parsed.highlights.map((h) => h.trim());
        }
      } catch {
        // Keep deterministic highlights
      }
    }
  }

  const column = inningsNumber === 1 ? 'innings1_summary' : 'innings2_summary';
  const payload = {
    innings: inningsNumber,
    battingTeam: inningsStats.battingTeam,
    score: `${inningsStats.runs}/${inningsStats.wickets}`,
    overs: inningsStats.overs,
    highlights,
  };

  await pool.query(
    `UPDATE matches SET ${column} = $2::jsonb WHERE id = $1`,
    [matchId, JSON.stringify(payload)],
  );

  await publishMatchEvent(matchId, {
    type: 'innings_summary',
    matchId,
    summary: payload,
  });
}
