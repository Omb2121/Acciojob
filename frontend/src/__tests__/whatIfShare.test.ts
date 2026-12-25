import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_SIMULATION_VERSION,
  buildWhatIfShareUrl,
  getWhatIfPngFilename,
  parseWhatIfShareParams,
} from '../lib/whatIfShare';
import type { WhatIfResponse } from '../types';

const sampleResult = {
  matchId: 'demo',
  scenarioLabel: 'Test Fork',
  simulationVersion: SUPPORTED_SIMULATION_VERSION,
  forkedBall: {
    seq: 14,
    innings: 1,
    overDisplay: '2.2',
    batter: 'V. Kohli',
    bowler: 'M. Starc',
    replayedPriorBalls: 13,
    scoreBefore: { runs: 18, wickets: 0, overs: '2.1' },
    actualEventType: 'dot',
    actualTotalRuns: 0,
    actualIsWicket: false,
    actualScoreAfter: { runs: 18, wickets: 0, overs: '2.2' },
    hypotheticalEventType: 'six',
    hypotheticalTotalRuns: 6,
    hypotheticalIsWicket: false,
    hypotheticalScoreAfter: { runs: 24, wickets: 0, overs: '2.2' },
  },
  parameters: { iterations: 1000, targetSeq: 14, replacementEvent: 'six' },
  reproducibility: {
    seed: 778899,
    iterations: 1000,
    simulationVersion: SUPPORTED_SIMULATION_VERSION,
    commonRandomNumbers: true,
  },
} as unknown as WhatIfResponse;

describe('Shareable What-If URL & PNG helpers', () => {
  it('encodes all 6 required parameters into a reproducible share URL', () => {
    const urlStr = buildWhatIfShareUrl(sampleResult, 'https://krikbuzz.live');
    expect(urlStr).toBeTruthy();
    const u = new URL(urlStr!);
    expect(u.pathname).toBe('/what-if');
    expect(u.searchParams.get('matchId')).toBe('demo');
    expect(u.searchParams.get('ballSeq')).toBe('14');
    expect(u.searchParams.get('replacementEvent')).toBe('six');
    expect(u.searchParams.get('seed')).toBe('778899');
    expect(u.searchParams.get('simulations')).toBe('1000');
    expect(u.searchParams.get('simulationVersion')).toBe(SUPPORTED_SIMULATION_VERSION);

    const parsed = parseWhatIfShareParams(u.searchParams);
    expect(parsed).toEqual({
      matchId: 'demo',
      ballSeq: 14,
      replacementEvent: 'six',
      seed: 778899,
      simulations: 1000,
      simulationVersion: SUPPORTED_SIMULATION_VERSION,
    });
  });

  it('rejects malformed or out-of-range share URL parameters', () => {
    expect(parseWhatIfShareParams(new URLSearchParams(''))).toBeNull();
    expect(
      parseWhatIfShareParams(new URLSearchParams('ballSeq=14&replacementEvent=eight&seed=42'))
    ).toBeNull();
    expect(
      parseWhatIfShareParams(new URLSearchParams('ballSeq=-2&replacementEvent=six&seed=42'))
    ).toBeNull();
    expect(
      parseWhatIfShareParams(new URLSearchParams('ballSeq=14&replacementEvent=six&seed=42&simulations=99999'))
    ).toBeNull();
  });

  it('builds a deterministic PNG filename for downloads', () => {
    expect(getWhatIfPngFilename(sampleResult)).toBe('krikbuzz-whatif-demo-seq14-six.png');
  });
});
