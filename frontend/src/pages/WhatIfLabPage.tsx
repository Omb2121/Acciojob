import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP } from '../lib/gsap';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Dices,
  FlaskConical,
  GitBranch,
  Loader2,
  Lock,
  Play,
  Sliders,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { apiRequest } from '../lib/api';
import { BranchingTimeline } from '../components/BranchingTimeline';
import { DistributionChart } from '../components/DistributionChart';
import { ProjectionComparisonChart } from '../components/ProjectionComparisonChart';
import { ErrorBanner } from '../components/StatusStates';
import type { BallRecord, WhatIfResponse } from '../types';

const REPLACEMENT_OUTCOMES: Array<{ value: 'dot' | 'single' | 'double' | 'four' | 'six' | 'wicket'; label: string; short: string; style: string }> = [
  { value: 'dot', label: 'Dot Ball', short: '0', style: 'border-white/15 bg-white/5 text-slate-200' },
  { value: 'single', label: 'Single', short: '1', style: 'border-white/20 bg-white/10 text-white' },
  { value: 'double', label: 'Double', short: '2', style: 'border-white/20 bg-white/10 text-white' },
  { value: 'four', label: 'Four', short: '4', style: 'border-sky-400/50 bg-sky-500/15 text-sky-200' },
  { value: 'six', label: 'Six', short: '6', style: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' },
  { value: 'wicket', label: 'Wicket', short: 'W', style: 'border-rose-400/50 bg-rose-500/15 text-rose-200' },
];

const SCENARIO_PRESETS = [
  { label: 'All-Out Attack', aggressiveness: 1.45, wicketRisk: 1.25, boundaryBoost: 1.35, extraWickets: 0, runsDelta: 0 },
  { label: 'Collapse Shock (+3 Wkts)', aggressiveness: 0.85, wicketRisk: 1.45, boundaryBoost: 0.8, extraWickets: 3, runsDelta: 0 },
  { label: 'Big Over Boost (+18 Runs)', aggressiveness: 1.2, wicketRisk: 1.0, boundaryBoost: 1.15, extraWickets: 0, runsDelta: 18 },
  { label: 'Rebuild & Anchor', aggressiveness: 0.78, wicketRisk: 0.62, boundaryBoost: 0.85, extraWickets: 0, runsDelta: 0 },
];

function ballShort(b: BallRecord) {
  if (b.eventType === 'wicket') return 'W';
  if (b.eventType === 'wide') return 'WD';
  if (b.eventType === 'noball') return 'NB';
  return String(b.totalRuns);
}

export function WhatIfLabPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const resultDeckRef = useRef<HTMLDivElement | null>(null);
  const { matchId, match, balls } = useMatch();
  const [mode, setMode] = useState<'ball-fork' | 'scenario'>('ball-fork');
  useStadiumPageMotion(pageRef, []);

  // Ball-fork controls
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);
  const [replacementEvent, setReplacementEvent] = useState<'dot' | 'single' | 'double' | 'four' | 'six' | 'wicket'>('six');
  const [seedInput, setSeedInput] = useState<string>('');

  // Scenario controls
  const [label, setLabel] = useState('All-Out Attack');
  const [aggressiveness, setAggressiveness] = useState(1.45);
  const [wicketRisk, setWicketRisk] = useState(1.25);
  const [boundaryBoost, setBoundaryBoost] = useState(1.35);
  const [extraWickets, setExtraWickets] = useState(0);
  const [runsDelta, setRunsDelta] = useState(0);
  const [pitchCondition, setPitchCondition] = useState<'balanced' | 'batting' | 'bowling' | 'spin'>('balanced');
  const [bowlingPlan, setBowlingPlan] = useState<'balanced' | 'yorkers' | 'bouncers' | 'spin-choke'>('balanced');
  const [remainingOvers, setRemainingOvers] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WhatIfResponse | null>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [runCounter, setRunCounter] = useState(0);

  // GSAP staggered completion timeline whenever real backend simulation finishes
  useGSAP(
    () => {
      const deck = resultDeckRef.current;
      if (!deck || runCounter === 0) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const cards = deck.querySelectorAll<HTMLElement>('[data-gsap="sim-card"]');
        if (cards.length === 0) return;
        gsap.from(cards, {
          y: 22,
          scale: 0.97,
          opacity: 0,
          duration: 0.55,
          stagger: 0.065,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      });
      return () => mm.revert();
    },
    { scope: resultDeckRef, dependencies: [runCounter] }
  );

  const currentRoundBalls = balls
    .filter((b) => !match || b.seasonRound === match.seasonRound)
    .slice(0, 30);

  useEffect(() => {
    const valid = currentRoundBalls.some((b) => b.seq === selectedSeq);
    if ((!selectedSeq || !valid) && currentRoundBalls.length > 0) {
      setSelectedSeq(currentRoundBalls[0].seq);
    }
  }, [selectedSeq, currentRoundBalls]);

  async function runBallFork(seqOverride?: number, eventOverride?: typeof replacementEvent) {
    const seq = seqOverride ?? selectedSeq;
    const evt = eventOverride ?? replacementEvent;
    if (!seq) {
      setError('Wait for at least one completed delivery before forking a branch.');
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const body: Record<string, unknown> = {
        targetSeq: seq,
        replacementEvent: evt,
        iterations: 1000,
      };
      if (seedInput.trim() && Number.isFinite(Number(seedInput))) {
        body.seed = Number.parseInt(seedInput, 10);
      }
      const data = await apiRequest<WhatIfResponse>(`/api/matches/${matchId}/what-if`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setResult(data);
      setRunCounter((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setRunning(false);
    }
  }

  async function runScenario(override?: Partial<typeof SCENARIO_PRESETS[number]>) {
    setError(null);
    setRunning(true);
    try {
      const data = await apiRequest<WhatIfResponse>(`/api/matches/${matchId}/what-if`, {
        method: 'POST',
        body: JSON.stringify({
          label: override?.label ?? label,
          iterations: 1000,
          aggressiveness: override?.aggressiveness ?? aggressiveness,
          wicketRisk: override?.wicketRisk ?? wicketRisk,
          boundaryBoost: override?.boundaryBoost ?? boundaryBoost,
          extraWickets: override?.extraWickets ?? extraWickets,
          runsDelta: override?.runsDelta ?? runsDelta,
          pitchCondition,
          bowlingPlan,
          ...(remainingOvers.trim() && Number.isFinite(Number(remainingOvers))
            ? { remainingOvers: Number.parseInt(remainingOvers, 10) }
            : {}),
        }),
      });
      setResult(data);
      setRunCounter((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setRunning(false);
    }
  }

  const pickedBall = currentRoundBalls.find((b) => b.seq === selectedSeq) || null;
  const keyWicketOrBoundary = currentRoundBalls.find((b) => b.eventType === 'wicket' || b.eventType === 'six' || b.eventType === 'four');

  return (
    <div ref={pageRef} className="space-y-6">
      {/* Header */}
      <div data-gsap="hero" className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-semibold text-emerald-300">
            <FlaskConical className="h-3.5 w-3.5" />
            Signature Innovation • Paired 1,000 × 2 Monte Carlo Lab
          </div>
          <h1 className="font-display type-page font-bold text-white">Krikbuzz What-If Lab</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Fork any completed ball into an independent branch, simulate 1,000 hypothetical vs 1,000 actual trajectories, and compare outcomes.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-slate-300">
          <Lock className="h-3.5 w-3.5 text-emerald-400" />
          Actual match immutable {match ? `(seq #${match.lastSeq})` : ''}
        </span>
      </div>

      {/* Explicit Hypothetical Disclaimer Banner */}
      <div
        data-gsap="hero"
        role="note"
        className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <span>
          <strong>HYPOTHETICAL PROJECTIONS ONLY — NOT A REAL PREDICTION.</strong> Every chart, percentile, and analyst summary below represents an independent counterfactual simulation branch. Real MongoDB match history, scorecards, and WebSocket feeds are never modified.
        </span>
      </div>

      {/* Mode Switcher */}
      <div role="tablist" aria-label="Simulation mode" className="inline-flex rounded-xl border border-white/10 bg-stadium-900/70 p-1">
        <button
          role="tab"
          type="button"
          aria-selected={mode === 'ball-fork'}
          onClick={() => setMode('ball-fork')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            mode === 'ball-fork' ? 'bg-emerald-500 text-stadium-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" />
          Fork a Completed Ball
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={mode === 'scenario'}
          onClick={() => setMode('scenario')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            mode === 'scenario' ? 'bg-emerald-500 text-stadium-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Scenario Sliders
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div data-gsap="stagger" className="lg:col-span-4 space-y-4">
          {mode === 'ball-fork' ? (
            <div className="glass-panel p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white">1. Select Completed Ball</h2>
                {keyWicketOrBoundary && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSeq(keyWicketOrBoundary.seq);
                      setReplacementEvent(keyWicketOrBoundary.eventType === 'wicket' ? 'four' : 'wicket');
                    }}
                    className="text-[11px] font-semibold text-emerald-400 hover:underline"
                  >
                    Pick key ball →
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1" role="listbox" aria-label="Completed deliveries">
                {currentRoundBalls.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    Waiting for completed deliveries to fork...
                  </p>
                ) : (
                  currentRoundBalls.map((b) => {
                    const active = b.seq === selectedSeq;
                    return (
                      <button
                        key={b.seq}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => setSelectedSeq(b.seq)}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/15 text-white'
                            : 'border-white/10 bg-stadium-950/60 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="stat-mono font-semibold text-[11px]">
                            #{b.seq} · Ov {b.overDisplay} · {b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {b.bowler} → {b.striker}
                          </div>
                        </div>
                        <span
                          className={`stat-mono shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            b.eventType === 'wicket'
                              ? 'bg-rose-500/25 text-rose-300'
                              : b.eventType === 'six'
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : b.eventType === 'four'
                              ? 'bg-sky-500/25 text-sky-300'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {ballShort(b)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="space-y-2 border-t border-white/10 pt-4">
                <h2 className="font-display text-base font-bold text-white">2. Replace Outcome With</h2>
                <div className="grid grid-cols-3 gap-2">
                  {REPLACEMENT_OUTCOMES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={replacementEvent === opt.value}
                      onClick={() => setReplacementEvent(opt.value)}
                      className={`rounded-xl border px-2.5 py-2.5 text-center transition ${opt.style} ${
                        replacementEvent === opt.value ? 'ring-2 ring-emerald-400 scale-[1.02]' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <span className="stat-mono block text-sm font-bold">{opt.short}</span>
                      <span className="block text-[10px]">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="whatif-seed" className="text-[11px] text-slate-300 font-medium">
                    Reproducibility Seed
                  </label>
                  <button
                    type="button"
                    onClick={() => setSeedInput(String(Math.floor(Math.random() * 900000) + 100000))}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-300 hover:underline"
                  >
                    <Dices className="h-3 w-3" />
                    Randomize
                  </button>
                </div>
                <input
                  id="whatif-seed"
                  type="number"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  placeholder="Auto deterministic seed from seq"
                  className="input-field stat-mono !py-2 !text-xs"
                />
              </div>

              <button
                type="button"
                disabled={running || !pickedBall}
                onClick={() => runBallFork()}
                className="btn-primary w-full"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Run 1,000 × 2 Fork Simulations
              </button>
            </div>
          ) : (
            <div className="broadcast-panel p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-white">Scenario Configuration</h2>

              {/* Selectable Scenario Cards */}
              <div className="grid grid-cols-2 gap-2">
                {SCENARIO_PRESETS.map((p) => {
                  const active = label === p.label;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setLabel(p.label);
                        setAggressiveness(p.aggressiveness);
                        setWicketRisk(p.wicketRisk);
                        setBoundaryBoost(p.boundaryBoost);
                        setExtraWickets(p.extraWickets);
                        setRunsDelta(p.runsDelta);
                        runScenario(p);
                      }}
                      className={`rounded-xl border px-3 py-2.5 text-left text-[11px] font-semibold transition min-h-[48px] ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200 shadow-glow-sm'
                          : 'border-white/10 bg-stadium-950/65 text-slate-300 hover:border-emerald-400/40'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <SliderRow label="Batting Aggressiveness" value={aggressiveness} min={0.5} max={1.8} step={0.05} suffix="x" onChange={setAggressiveness} />
              <SliderRow label="Wicket Risk Factor" value={wicketRisk} min={0.5} max={2.0} step={0.05} suffix="x" onChange={setWicketRisk} />

              <div className="space-y-1.5 border-t border-white/10 pt-3">
                <span className="block text-xs font-medium text-slate-300">Pitch Condition</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'batting', label: 'Flat Batting' },
                    { id: 'bowling', label: 'Green Seamer' },
                    { id: 'spin', label: 'Dry Turn' },
                  ] as const).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={pitchCondition === p.id}
                      onClick={() => setPitchCondition(p.id)}
                      className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        pitchCondition === p.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/10 bg-stadium-950/60 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">Bowling Scenario</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'balanced', label: 'Standard' },
                    { id: 'yorkers', label: 'Death Yorkers' },
                    { id: 'bouncers', label: 'Hard Lengths' },
                    { id: 'spin-choke', label: 'Spin Choke' },
                  ] as const).map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      aria-pressed={bowlingPlan === bp.id}
                      onClick={() => setBowlingPlan(bp.id)}
                      className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        bowlingPlan === bp.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-white/10 bg-stadium-950/60 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {bp.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collapsible Advanced Options (clean on mobile) */}
              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-semibold text-slate-300 hover:border-white/20"
              >
                <span>Advanced Controls (Overs, Wickets, Boundary)</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
              </button>

              {showAdvanced && (
                <div className="space-y-3.5 rounded-xl border border-white/10 bg-stadium-950/55 p-3.5">
                  <SliderRow label="Boundary Frequency" value={boundaryBoost} min={0.5} max={2.0} step={0.05} suffix="x" onChange={setBoundaryBoost} />
                  <SliderRow label="Wickets Remaining Shock" value={extraWickets} min={0} max={6} step={1} suffix=" wkts" onChange={setExtraWickets} />
                  <SliderRow label="Hypothetical Runs Delta" value={runsDelta} min={-30} max={50} step={2} suffix=" runs" onChange={setRunsDelta} />
                  <div className="space-y-1">
                    <label htmlFor="whatif-rem-overs" className="block text-xs text-slate-300">
                      Available Overs Horizon (optional)
                    </label>
                    <input
                      id="whatif-rem-overs"
                      type="number"
                      min={1}
                      max={match?.maxOvers || 20}
                      value={remainingOvers}
                      onChange={(e) => setRemainingOvers(e.target.value)}
                      placeholder={`Match default (${match?.activeInnings ? Math.ceil(match.activeInnings.ballsRemaining / 6) : 20} ov left)`}
                      className="input-field stat-mono !py-2 !text-xs"
                    />
                  </div>
                </div>
              )}

              <button type="button" disabled={running} onClick={() => runScenario()} className="btn-primary w-full">
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Run 1,000 Scenario Simulations
              </button>
            </div>
          )}
        </div>

        {/* Right Results */}
        <div data-gsap="stagger" className="lg:col-span-8 space-y-5">
          {error && <ErrorBanner message={error} />}

          {!result && !running && (
            <div className="glass-panel flex flex-col items-center justify-center gap-3 p-14 text-center">
              <GitBranch className="h-10 w-10 text-emerald-400/70" />
              <h3 className="font-display text-lg font-semibold text-white">Fork a Delivery to Rewrite History</h3>
              <p className="max-w-md text-xs text-slate-400">
                Select any stored ball on the left, replace its outcome, and watch 1,000 paired simulations show the hypothetical butterfly effect on the innings total.
              </p>
            </div>
          )}

          {running && (
            <div className="broadcast-panel p-10 space-y-4">
              <div className="flex items-center justify-center gap-3 text-sm font-semibold text-emerald-300">
                <Loader2 className="h-5 w-5 animate-spin" />
                Executing paired Monte Carlo simulations on backend...
              </div>
              <div className="mx-auto max-w-md h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-teal-300 skeleton-shimmer" />
              </div>
              <p className="text-center text-[11px] text-slate-400">
                Awaiting real backend response — 1,000 baseline + 1,000 modified trials (Common Random Numbers; no fake frontend progress).
              </p>
            </div>
          )}

          {result && !running && (
            <div ref={resultDeckRef} className="space-y-5">
              {/* Verified Simulation Completion Banner (reports exact backend trial count) */}
              <div data-gsap="sim-card" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-100">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                  Completed {result.parameters.iterations.toLocaleString()} baseline + {result.parameters.iterations.toLocaleString()} modified = {(result.parameters.iterations * 2).toLocaleString()} Monte Carlo simulations
                </span>
                <span className="stat-mono text-[10px] text-emerald-200">
                  {result.parameters.pitchCondition ? `Pitch: ${result.parameters.pitchCondition} · ` : ''}
                  {result.parameters.bowlingPlan ? `Bowling: ${result.parameters.bowlingPlan} · ` : ''}
                  persisted: false
                </span>
              </div>

              {/* Signature Branching Timeline & Reproducibility Actions */}
              {result.forkedBall && <BranchingTimeline result={result} />}

              {result.reproducibility && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-stadium-950/60 px-4 py-2 text-[11px]">
                  <span className="stat-mono text-slate-300">
                    Reproducible CRN Run · Seed <strong className="text-cyan-300">#{result.reproducibility.seed}</strong> · {result.parameters.iterations}×2 trials · <span className="text-emerald-300">persisted: false</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const spec = JSON.stringify({
                        matchId: result.matchId,
                        targetSeq: result.parameters.targetSeq,
                        replacementEvent: result.parameters.replacementEvent,
                        iterations: result.parameters.iterations,
                        seed: result.reproducibility?.seed,
                      });
                      try {
                        await navigator.clipboard.writeText(spec);
                        setCopiedSeed(true);
                        window.setTimeout(() => setCopiedSeed(false), 2000);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-semibold text-slate-200 transition hover:border-emerald-400/40"
                  >
                    {copiedSeed ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedSeed ? 'Copied Config' : 'Copy Config'}
                  </button>
                </div>
              )}

              {/* KPI Comparison Grid */}
              <div data-gsap="sim-card" className="grid gap-3 sm:grid-cols-4">
                <CompareTile
                  label="Actual Branch Median"
                  value={String(result.baselineSummary.median)}
                  sub={`Lower–Upper: ${result.baselineSummary.p10}–${result.baselineSummary.p90}`}
                  accent="sky"
                />
                <CompareTile
                  label="Hypothetical Median"
                  value={String(result.hypotheticalSummary.median)}
                  sub={`Lower–Upper: ${result.hypotheticalSummary.p10}–${result.hypotheticalSummary.p90}`}
                  accent="emerald"
                />
                <CompareTile
                  label="Median Shift"
                  value={`${result.deltaVsBaseline.medianRuns >= 0 ? '+' : ''}${result.deltaVsBaseline.medianRuns}`}
                  sub={`Mean Δ: ${result.deltaVsBaseline.meanRuns >= 0 ? '+' : ''}${result.deltaVsBaseline.meanRuns}`}
                  accent={result.deltaVsBaseline.medianRuns >= 0 ? 'emerald' : 'rose'}
                  trend={result.deltaVsBaseline.medianRuns >= 0 ? 'up' : 'down'}
                />
                <CompareTile
                  label={result.actualSnapshot.target !== null ? 'Chase Probability' : 'All-Out Probability'}
                  value={
                    result.actualSnapshot.target !== null
                      ? `${result.hypotheticalSummary.targetReachProbability}%`
                      : `${result.hypotheticalSummary.allOutProbability}%`
                  }
                  sub={
                    result.actualSnapshot.target !== null
                      ? `Actual: ${result.baselineSummary.targetReachProbability}%`
                      : `Actual: ${result.baselineSummary.allOutProbability}%`
                  }
                />
              </div>

              {/* Outcome Milestone Probabilities (from real 1,000-trial output) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <CompareTile
                  label="Score 150+ Chance"
                  value={`${result.hypotheticalSummary.score150PlusProbability ?? 0}%`}
                  sub={`Actual: ${result.baselineSummary.score150PlusProbability ?? 0}%`}
                  accent="sky"
                />
                <CompareTile
                  label="Score 180+ Chance"
                  value={`${result.hypotheticalSummary.score180PlusProbability ?? 0}%`}
                  sub={`Actual: ${result.baselineSummary.score180PlusProbability ?? 0}%`}
                  accent="emerald"
                />
                <CompareTile
                  label="Beat Actual Median"
                  value={`${result.hypotheticalSummary.beatBaselineProbability ?? 0}%`}
                  sub={`vs Actual ${result.baselineSummary.median}`}
                />
              </div>

              {/* Animated Dual-series interactive histogram */}
              <DistributionChart
                animKey={runCounter}
                histogram={result.hypotheticalHistogram || result.histogram}
                actualHistogram={result.actualHistogram}
                baselineMedian={result.baselineSummary.median}
                hypotheticalMedian={result.hypotheticalSummary.median}
                target={result.actualSnapshot.target}
              />

              {/* Over-by-over trajectory bands */}
              {result.overByOverComparison && (
                <ProjectionComparisonChart
                  rows={result.overByOverComparison}
                  target={result.actualSnapshot.target}
                />
              )}

              {/* Gemini Analyst Explanation */}
              <div data-gsap="sim-card" className="glass-panel border-emerald-500/25 p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    Hypothetical Analyst Explanation
                  </div>
                  <span className="stat-mono text-[10px] uppercase tracking-wider text-slate-400">
                    {result.explanationSource === 'gemini' ? 'Gemini AI' : 'Grounded Summary'} • seed #{result.reproducibility?.seed} • persisted: false
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-200">{result.aiExplanation}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="stat-mono font-bold text-emerald-300">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-emerald-400 cursor-pointer"
      />
    </div>
  );
}

function CompareTile({
  label,
  value,
  sub,
  accent = 'slate',
  trend,
}: {
  label: string;
  value: string;
  sub: string;
  accent?: 'emerald' | 'sky' | 'rose' | 'slate';
  trend?: 'up' | 'down';
}) {
  const color = {
    emerald: 'text-emerald-300',
    sky: 'text-sky-300',
    rose: 'text-rose-300',
    slate: 'text-white',
  }[accent];

  return (
    <div className="glass-panel p-4">
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <div className={`stat-mono mt-1 flex items-center gap-1.5 text-2xl font-bold ${color}`}>
        {value}
        {trend === 'up' && <TrendingUp className="h-4 w-4" />}
        {trend === 'down' && <TrendingDown className="h-4 w-4" />}
      </div>
      <span className="mt-0.5 block text-[11px] text-slate-400">{sub}</span>
    </div>
  );
}
