import { describe, expect, it } from 'vitest';
import {
  calculatePredictionPoints,
  getBucketForRuns,
} from '../../src/services/predictionService.js';

describe('prediction scoring & bucket boundaries', () => {
  it('maps over run totals to the exact 0-5, 6-10, 11+ buckets', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
    expect(getBucketForRuns(26)).toBe('11+');
  });

  it('awards 10 for exact bucket, 3 for adjacent bucket, and 0 otherwise', () => {
    expect(calculatePredictionPoints('0-5', 4)).toBe(10);
    expect(calculatePredictionPoints('0-5', 7)).toBe(3);
    expect(calculatePredictionPoints('0-5', 14)).toBe(0);

    expect(calculatePredictionPoints('6-10', 8)).toBe(10);
    expect(calculatePredictionPoints('6-10', 2)).toBe(3);
    expect(calculatePredictionPoints('6-10', 18)).toBe(3);

    expect(calculatePredictionPoints('11+', 15)).toBe(10);
    expect(calculatePredictionPoints('11+', 9)).toBe(3);
    expect(calculatePredictionPoints('11+', 3)).toBe(0);
  });
});
