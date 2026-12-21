import { describe, expect, it } from 'vitest';
import { runsToBucket, scorePrediction, isOverLocked } from '../../src/services/predictionService.js';
import { createDemoMatchDoc } from '../../src/services/cricketEngine.js';

describe('predictionService scoring & locking', () => {
  it('maps runs to the exact required buckets', () => {
    expect(runsToBucket(0)).toBe('0-5');
    expect(runsToBucket(5)).toBe('0-5');
    expect(runsToBucket(6)).toBe('6-10');
    expect(runsToBucket(10)).toBe('6-10');
    expect(runsToBucket(11)).toBe('11+');
    expect(runsToBucket(24)).toBe('11+');
  });

  it('awards 10 exact, 3 adjacent, 0 miss', () => {
    expect(scorePrediction('0-5', 4)).toEqual({ actualBucket: '0-5', outcome: 'exact', pointsAwarded: 10 });
    expect(scorePrediction('6-10', 8)).toEqual({ actualBucket: '6-10', outcome: 'exact', pointsAwarded: 10 });
    expect(scorePrediction('11+', 15)).toEqual({ actualBucket: '11+', outcome: 'exact', pointsAwarded: 10 });

    expect(scorePrediction('0-5', 7)).toEqual({ actualBucket: '6-10', outcome: 'adjacent', pointsAwarded: 3 });
    expect(scorePrediction('6-10', 3)).toEqual({ actualBucket: '0-5', outcome: 'adjacent', pointsAwarded: 3 });
    expect(scorePrediction('6-10', 14)).toEqual({ actualBucket: '11+', outcome: 'adjacent', pointsAwarded: 3 });
    expect(scorePrediction('11+', 9)).toEqual({ actualBucket: '6-10', outcome: 'adjacent', pointsAwarded: 3 });

    expect(scorePrediction('0-5', 12)).toEqual({ actualBucket: '11+', outcome: 'miss', pointsAwarded: 0 });
    expect(scorePrediction('11+', 2)).toEqual({ actualBucket: '0-5', outcome: 'miss', pointsAwarded: 0 });
  });

  it('locks predictions once an over has started', () => {
    const match = createDemoMatchDoc({ matchId: 'lock-test' });
    // At 0.0 overs, over 1 is NOT locked yet
    expect(isOverLocked(match, 1, 1)).toBe(false);
    expect(isOverLocked(match, 1, 2)).toBe(false);

    // After 1 legal ball (0.1), over 1 IS locked, over 2 is open
    match.innings[0].legalBalls = 1;
    expect(isOverLocked(match, 1, 1)).toBe(true);
    expect(isOverLocked(match, 1, 2)).toBe(false);

    // After 6 legal balls (1.0), over 1 is locked, over 2 has not started yet so open
    match.innings[0].legalBalls = 6;
    expect(isOverLocked(match, 1, 1)).toBe(true);
    expect(isOverLocked(match, 1, 2)).toBe(false);
  });
});
