import type { WhatIfResponse } from '../types';

export const SUPPORTED_SIMULATION_VERSION = 'v2.0.0';

export interface WhatIfShareParams {
  matchId: string;
  ballSeq: number;
  replacementEvent: 'dot' | 'single' | 'double' | 'four' | 'six' | 'wicket';
  seed: number;
  simulations: number;
  simulationVersion: string;
}

const VALID_EVENTS = new Set(['dot', 'single', 'double', 'four', 'six', 'wicket']);

export function buildWhatIfShareUrl(
  result: WhatIfResponse,
  origin?: string
): string | null {
  const ballSeq = result.forkedBall?.seq ?? result.parameters.targetSeq;
  const replacementEvent = result.forkedBall?.hypotheticalEventType ?? result.parameters.replacementEvent;
  const seed = result.reproducibility?.seed;
  if (!ballSeq || !replacementEvent || typeof seed !== 'number') {
    return null;
  }

  const params = new URLSearchParams({
    matchId: result.matchId,
    ballSeq: String(ballSeq),
    replacementEvent: String(replacementEvent),
    seed: String(seed),
    simulations: String(result.parameters.iterations || 1000),
    simulationVersion: result.simulationVersion || result.reproducibility?.simulationVersion || SUPPORTED_SIMULATION_VERSION,
  });

  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${baseOrigin}/what-if?${params.toString()}`;
}

export function parseWhatIfShareParams(searchParams: URLSearchParams): WhatIfShareParams | null {
  const ballSeqRaw = searchParams.get('ballSeq');
  const replacementEvent = searchParams.get('replacementEvent') || '';
  const seedRaw = searchParams.get('seed');
  if (!ballSeqRaw && !replacementEvent && !seedRaw) return null;

  const ballSeq = Number.parseInt(ballSeqRaw || '', 10);
  const seed = Number.parseInt(seedRaw || '', 10);
  const simulations = Number.parseInt(searchParams.get('simulations') || '1000', 10);
  const simulationVersion = (searchParams.get('simulationVersion') || SUPPORTED_SIMULATION_VERSION).trim();
  const matchId = (searchParams.get('matchId') || 'demo').trim();

  if (
    !Number.isInteger(ballSeq) ||
    ballSeq < 1 ||
    !VALID_EVENTS.has(replacementEvent) ||
    !Number.isInteger(seed) ||
    !Number.isInteger(simulations) ||
    simulations < 100 ||
    simulations > 5000 ||
    !matchId
  ) {
    return null;
  }

  return {
    matchId,
    ballSeq,
    replacementEvent: replacementEvent as WhatIfShareParams['replacementEvent'],
    seed,
    simulations,
    simulationVersion,
  };
}

export function getWhatIfPngFilename(result: WhatIfResponse): string {
  const seq = result.forkedBall?.seq ?? result.parameters.targetSeq ?? 'scenario';
  const ev = result.forkedBall?.hypotheticalEventType ?? result.parameters.replacementEvent ?? 'custom';
  return `krikbuzz-whatif-${result.matchId}-seq${seq}-${ev}.png`;
}
