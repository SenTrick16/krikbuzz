import { describe, expect, it } from 'vitest';
import {
  buildFallbackCommentary,
  computeDeliveryPosition,
  computeRunRate,
  formatBallBadge,
  formatOvers,
  normalizeBallOutcome,
  resolveActorsForDelivery,
} from '../../src/services/cricketEngine.js';
import { getRosterForTeam } from '../../src/services/rosters.js';

describe('cricketEngine', () => {
  it('formats overs accurately from legal ball counts', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
  });

  it('advances legal_balls on legal deliveries and holds steady on wides/noballs', () => {
    const ball1 = computeDeliveryPosition(0, true);
    expect(ball1).toEqual({
      overNumber: 1,
      ballInOver: 1,
      nextLegalBalls: 1,
      overCompleted: false,
    });

    const wide = computeDeliveryPosition(5, false);
    expect(wide).toEqual({
      overNumber: 1,
      ballInOver: 6,
      nextLegalBalls: 5,
      overCompleted: false,
    });

    const overEnd = computeDeliveryPosition(5, true);
    expect(overEnd).toEqual({
      overNumber: 1,
      ballInOver: 6,
      nextLegalBalls: 6,
      overCompleted: true,
    });
  });

  it('normalizes extras correctly for wides, noballs, and byes', () => {
    expect(normalizeBallOutcome({ runsBatter: 4, extraType: 'wide' })).toEqual({
      extraType: 'wide',
      isLegal: false,
      runsBatter: 0,
      extras: 1,
      isWicket: false,
      wicketType: null,
    });

    expect(
      normalizeBallOutcome({ runsBatter: 4, extraType: 'noball', extras: 1 }),
    ).toEqual({
      extraType: 'noball',
      isLegal: false,
      runsBatter: 4,
      extras: 1,
      isWicket: false,
      wicketType: null,
    });

    expect(
      normalizeBallOutcome({ runsBatter: 2, extraType: 'legbye', extras: 2 }),
    ).toEqual({
      extraType: 'legbye',
      isLegal: true,
      runsBatter: 0,
      extras: 2,
      isWicket: false,
      wicketType: null,
    });
  });

  it('rotates strike on odd runs, end of over, and incoming batters after wickets', () => {
    const ind = getRosterForTeam('India').batters;
    const nz = getRosterForTeam('New Zealand').bowlers;

    const first = resolveActorsForDelivery({
      prevBall: null,
      batRoster: ind,
      bowlRoster: nz,
      overNumber: 1,
      runsBatter: 1,
      extras: 0,
      extraType: 'none',
      isWicket: false,
      overCompleted: false,
    });
    expect(first.striker).toBe(ind[0]);
    expect(first.nonStriker).toBe(ind[1]);
    expect(first.bowler).toBe(nz[0]);

    const second = resolveActorsForDelivery({
      prevBall: {
        batsman: ind[0],
        non_striker: ind[1],
        runs_batter: 1,
        extras: 0,
        extra_type: 'none',
        is_legal: true,
        legal_balls: 1,
        is_wicket: false,
        total_wickets: 0,
      },
      batRoster: ind,
      bowlRoster: nz,
      overNumber: 1,
      runsBatter: 0,
      extras: 0,
      extraType: 'none',
      isWicket: true,
      overCompleted: false,
    });
    expect(second.striker).toBe(ind[1]);
    expect(second.nonStriker).toBe(ind[0]);
    expect(second.dismissedPlayer).toBe(ind[1]);

    const third = resolveActorsForDelivery({
      prevBall: {
        batsman: ind[1],
        non_striker: ind[0],
        runs_batter: 0,
        extras: 0,
        extra_type: 'none',
        is_legal: true,
        legal_balls: 6,
        is_wicket: true,
        total_wickets: 1,
      },
      batRoster: ind,
      bowlRoster: nz,
      overNumber: 2,
      runsBatter: 0,
      extras: 0,
      extraType: 'none',
      isWicket: false,
      overCompleted: false,
    });
    // Incoming batter ind[2] swapped to non-striker at end of over 1
    expect(third.striker).toBe(ind[0]);
    expect(third.nonStriker).toBe(ind[2]);
    expect(third.bowler).toBe(nz[1]);
  });

  it('computes run rate, badges, and fallback commentary', () => {
    expect(computeRunRate(45, 30)).toBe(9);
    expect(
      formatBallBadge({ isWicket: false, extraType: 'wide', extras: 1, runsBatter: 0 }),
    ).toBe('1Wd');
    expect(
      buildFallbackCommentary({
        overs: '1.2',
        bowler: 'T. Boult',
        batsman: 'S. Yadav',
        battingTeam: 'India',
        runsBatter: 6,
        extras: 0,
        extraType: 'none',
        isWicket: false,
        totalRuns: 24,
        totalWickets: 1,
      }),
    ).toContain('SIX');
  });
});
