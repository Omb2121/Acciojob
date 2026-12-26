import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toPng } from 'html-to-image';
import { gsap, useGSAP } from '../lib/gsap';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';

const LazyExplodedTimeline3D = lazy(() => import('../components/three/ExplodedTimeline3D'));
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Dices,
  Download,
  FlaskConical,
  GitBranch,
  Link2,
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
import {
  buildWhatIfShareUrl,
  getWhatIfPngFilename,
  parseWhatIfShareParams,
} from '../lib/whatIfShare';
import { WhatIfShareCard } from '../components/WhatIfShareCard';
import { BranchingTimeline } from '../components/BranchingTimeline';
import { DistributionChart } from '../components/DistributionChart';
import { ProjectionComparisonChart } from '../components/ProjectionComparisonChart';
import { WhatIfHowItWorks } from '../components/WhatIfHowItWorks';
import { ErrorBanner } from '../components/StatusStates';
import type { BallRecord, WhatIfResponse } from '../types';

type ReplacementOutcome = 'dot' | 'single' | 'double' | 'four' | 'six' | 'wicket';

const REPLACEMENT_OUTCOMES: Array<{
  value: ReplacementOutcome;
  label: string;
  short: string;
  hint: string;
  activeCls: string;
  idleCls: string;
}> = [
  {
    value: 'dot',
    label: 'Dot Ball',
    short: '0',
    hint: 'No runs scored',
    activeCls: 'border-slate-300 bg-slate-500/25 text-white ring-2 ring-slate-300/80',
    idleCls: 'border-white/15 bg-stadium-950/70 text-slate-200 hover:border-white/30',
  },
  {
    value: 'single',
    label: 'Single',
    short: '1',
    hint: 'Rotate strike',
    activeCls: 'border-white bg-white/20 text-white ring-2 ring-white/70',
    idleCls: 'border-white/15 bg-stadium-950/70 text-slate-200 hover:border-white/30',
  },
  {
    value: 'double',
    label: 'Double',
    short: '2',
    hint: 'Gap push for two',
    activeCls: 'border-teal-300 bg-teal-500/20 text-teal-100 ring-2 ring-teal-300/80',
    idleCls: 'border-teal-400/25 bg-teal-950/20 text-teal-100 hover:border-teal-400/50',
  },
  {
    value: 'four',
    label: 'Four',
    short: '4',
    hint: 'Racing boundary',
    activeCls: 'border-cyan-300 bg-cyan-500/25 text-cyan-100 ring-2 ring-cyan-400',
    idleCls: 'border-cyan-400/30 bg-cyan-950/25 text-cyan-200 hover:border-cyan-400/60',
  },
  {
    value: 'six',
    label: 'Six',
    short: '6',
    hint: 'Over the rope',
    activeCls: 'border-emerald-300 bg-emerald-500/25 text-emerald-100 ring-2 ring-emerald-400 shadow-glow-sm',
    idleCls: 'border-emerald-400/35 bg-emerald-950/25 text-emerald-200 hover:border-emerald-400/65',
  },
  {
    value: 'wicket',
    label: 'Wicket',
    short: 'W',
    hint: 'Batter dismissed',
    activeCls: 'border-rose-300 bg-rose-500/25 text-rose-100 ring-2 ring-rose-400',
    idleCls: 'border-rose-400/30 bg-rose-950/25 text-rose-200 hover:border-rose-400/60',
  },
];

const SCENARIO_PRESETS = [
  { label: 'All-Out Attack', aggressiveness: 1.45, wicketRisk: 1.25, boundaryBoost: 1.35, extraWickets: 0, runsDelta: 0 },
  { label: 'Collapse Shock (+3 Wkts)', aggressiveness: 0.85, wicketRisk: 1.45, boundaryBoost: 0.8, extraWickets: 3, runsDelta: 0 },
  { label: 'Big Over Boost (+18 Runs)', aggressiveness: 1.2, wicketRisk: 1.0, boundaryBoost: 1.15, extraWickets: 0, runsDelta: 18 },
  { label: 'Rebuild & Anchor', aggressiveness: 0.78, wicketRisk: 0.62, boundaryBoost: 0.85, extraWickets: 0, runsDelta: 0 },
];

const STEPS = [
  { num: 1, label: 'Select Moment', shortLabel: 'Moment', targetId: 'whatif-step-1' },
  { num: 2, label: 'Change Outcome', shortLabel: 'Outcome', targetId: 'whatif-step-2' },
  { num: 3, label: 'Simulate 1,000×', shortLabel: 'Simulate', targetId: 'whatif-step-3' },
  { num: 4, label: 'Compare Futures', shortLabel: 'Compare', targetId: 'whatif-step-4' },
  { num: 5, label: 'AI Explanation', shortLabel: 'AI Insight', targetId: 'whatif-step-5' },
];

function ballShort(b: BallRecord) {
  if (b.eventType === 'wicket') return 'W';
  if (b.eventType === 'wide') return 'WD';
  if (b.eventType === 'noball') return 'NB';
  return String(b.totalRuns);
}

function ballBadgeClass(eventType: string) {
  if (eventType === 'wicket') return 'border-rose-400/40 bg-rose-500/20 text-rose-200';
  if (eventType === 'six') return 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200';
  if (eventType === 'four') return 'border-cyan-400/40 bg-cyan-500/20 text-cyan-200';
  if (eventType === 'wide' || eventType === 'noball') return 'border-amber-400/35 bg-amber-500/20 text-amber-200';
  return 'border-white/15 bg-white/10 text-slate-200';
}

export function WhatIfLabPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const resultDeckRef = useRef<HTMLDivElement | null>(null);
  const shareCardRef = useRef<HTMLDivElement | null>(null);
  const shareLoadedRef = useRef<string>('');
  const [searchParams] = useSearchParams();
  const { matchId, match, balls } = useMatch();
  const [mode, setMode] = useState<'ball-fork' | 'scenario'>('ball-fork');
  useStadiumPageMotion(pageRef, []);

  // Ball-fork controls
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);
  const [replacementEvent, setReplacementEvent] = useState<ReplacementOutcome>('six');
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

  // Runtime state (honest elapsed timer, never fake completion percentages)
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WhatIfResponse | null>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [shareToast, setShareToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [runCounter, setRunCounter] = useState(0);

  // Auto-reconstruct and recompute shared What-If simulation from URL parameters (public read-only endpoint)
  useEffect(() => {
    const rawKey = searchParams.toString();
    if (!rawKey || shareLoadedRef.current === rawKey) return;

    const hasAnyShareKey =
      searchParams.has('ballSeq') ||
      searchParams.has('replacementEvent') ||
      searchParams.has('seed');
    if (!hasAnyShareKey) return;

    shareLoadedRef.current = rawKey;
    const parsed = parseWhatIfShareParams(searchParams);
    if (!parsed) {
      setError('Invalid share link parameters. Please check ballSeq, replacementEvent, seed, and simulations.');
      return;
    }

    setMode('ball-fork');
    setSelectedSeq(parsed.ballSeq);
    setReplacementEvent(parsed.replacementEvent);
    setSeedInput(String(parsed.seed));
    setError(null);
    setRunning(true);

    const qs = new URLSearchParams({
      ballSeq: String(parsed.ballSeq),
      replacementEvent: parsed.replacementEvent,
      seed: String(parsed.seed),
      simulations: String(parsed.simulations),
      simulationVersion: parsed.simulationVersion,
    });

    apiRequest<WhatIfResponse>(`/api/matches/${encodeURIComponent(parsed.matchId)}/what-if/shared?${qs.toString()}`)
      .then((data) => {
        setResult(data);
        setRunCounter((c) => c + 1);
        setShareToast({
          ok: true,
          text: `Loaded reproducible shared simulation (seq #${parsed.ballSeq}, seed #${parsed.seed}, ${parsed.simulationVersion}).`,
        });
        window.setTimeout(() => {
          document.getElementById('whatif-step-4')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 180);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to reproduce shared simulation link.');
      })
      .finally(() => {
        setRunning(false);
      });
  }, [searchParams]);

  async function handleCopyShareLink() {
    if (!result) return;
    const url = buildWhatIfShareUrl(result);
    if (!url) {
      setShareToast({ ok: false, text: 'Run a Ball-Fork simulation to generate a shareable reproducible link.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      setShareToast({ ok: true, text: 'Shareable What-If link copied! Anyone opening it reproduces the exact result.' });
      window.setTimeout(() => setCopiedShareLink(false), 2200);
    } catch {
      setShareToast({ ok: false, text: 'Clipboard access blocked. Copy the URL directly from your address bar.' });
    }
  }

  async function handleDownloadPng() {
    if (!result || !shareCardRef.current) return;
    setExportingPng(true);
    setShareToast(null);
    try {
      const dataUrl = await toPng(shareCardRef.current, {
        width: 1200,
        height: 630,
        pixelRatio: 2,
        backgroundColor: '#040812',
        cacheBust: true,
        skipAutoScale: true,
        style: {
          opacity: '1',
          transform: 'none',
        },
      });
      const link = document.createElement('a');
      link.download = getWhatIfPngFilename(result);
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setShareToast({ ok: true, text: `Downloaded high-res result card (${link.download}).` });
    } catch (err) {
      console.error('[What-If PNG export failed]', err);
      setShareToast({ ok: false, text: 'Could not export PNG share card in this browser. Please try again.' });
    } finally {
      setExportingPng(false);
    }
  }

  useEffect(() => {
    if (!running) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 80);
    return () => window.clearInterval(id);
  }, [running]);

  useGSAP(
    () => {
      const deck = resultDeckRef.current;
      if (!deck || runCounter === 0) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const cards = deck.querySelectorAll<HTMLElement>('[data-gsap="sim-card"]');
        if (cards.length === 0) return;
        gsap.from(cards, {
          y: 20,
          scale: 0.98,
          opacity: 0,
          duration: 0.5,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      });
      return () => mm.revert();
    },
    { scope: resultDeckRef, dependencies: [runCounter] }
  );

  const currentRoundBalls = useMemo(
    () => balls.filter((b) => !match || b.seasonRound === match.seasonRound).slice(0, 30),
    [balls, match]
  );

  useEffect(() => {
    const valid = currentRoundBalls.some((b) => b.seq === selectedSeq);
    if ((!selectedSeq || !valid) && currentRoundBalls.length > 0) {
      setSelectedSeq(currentRoundBalls[0].seq);
    }
  }, [selectedSeq, currentRoundBalls]);

  const pickedBall = currentRoundBalls.find((b) => b.seq === selectedSeq) || null;
  const keyBall = currentRoundBalls.find(
    (b) => b.eventType === 'wicket' || b.eventType === 'six' || b.eventType === 'four'
  );
  const pickedOutcomeObj = REPLACEMENT_OUTCOMES.find((o) => o.value === replacementEvent) || REPLACEMENT_OUTCOMES[4];

  const activeStep = result ? 5 : running ? 3 : pickedBall ? 2 : 1;

  function scrollToStep(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function runBallFork(seqOverride?: number, eventOverride?: ReplacementOutcome) {
    const seq = seqOverride ?? selectedSeq;
    const evt = eventOverride ?? replacementEvent;
    if (!seq) {
      setError('Wait for at least one completed delivery before simulating.');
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
      window.setTimeout(() => scrollToStep('whatif-step-4'), 120);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setRunning(false);
    }
  }

  async function runScenario(override?: Partial<(typeof SCENARIO_PRESETS)[number]>) {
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
      window.setTimeout(() => scrollToStep('whatif-step-4'), 120);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div ref={pageRef} className="relative space-y-6 pb-8">
      {/* Cinematic Hero Section */}
      <section
        data-gsap="hero"
        className="relative overflow-hidden rounded-3xl border border-teal-400/20 bg-gradient-to-br from-[#061224] via-[#07182c] to-[#052320] p-4 sm:p-8 shadow-2xl"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl hidden sm:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl hidden sm:block"
        />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <FlaskConical className="h-3.5 w-3.5" />
              What-If Lab v2.0 • Paired 1,000 × 2 Monte Carlo Engine
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Change one moment.{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                Explore a thousand possible futures.
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Rewrite any completed delivery from the live match, fork an independent timeline, and let 1,000 paired simulations plus Gemini reveal how the innings might have unfolded.
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-stadium-950/75 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 stat-mono">
              <Lock className="h-3.5 w-3.5 text-emerald-400" />
              Live Match Immutable {match ? `(seq #${match.lastSeq})` : ''}
            </span>
            <div role="tablist" aria-label="Simulation mode" className="inline-flex rounded-xl border border-white/10 bg-stadium-950/80 p-1">
              <button
                role="tab"
                type="button"
                aria-selected={mode === 'ball-fork'}
                onClick={() => setMode('ball-fork')}
                className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                  mode === 'ball-fork' ? 'bg-emerald-500 text-stadium-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                Ball Fork
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={mode === 'scenario'}
                onClick={() => setMode('scenario')}
                className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                  mode === 'scenario' ? 'bg-cyan-400 text-stadium-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                Scenario Sliders
              </button>
            </div>
          </div>
        </div>

        {/* 5-Step Interactive Journey Rail */}
        <nav aria-label="What-If simulation steps" className="relative mt-6 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STEPS.map((s) => {
            const done = (s.num <= 3 && result !== null) || (s.num === 1 && pickedBall !== null) || (s.num === 4 && result !== null) || (s.num === 5 && result !== null);
            const current = activeStep === s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => scrollToStep(s.targetId)}
                className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-[11px] font-semibold transition ${
                  current
                    ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-glow-sm'
                    : done
                    ? 'border-teal-400/35 bg-teal-500/10 text-teal-200 hover:border-teal-300/60'
                    : 'border-white/10 bg-stadium-950/55 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full stat-mono text-[10px] font-bold ${
                    current
                      ? 'bg-emerald-400 text-stadium-950'
                      : done
                      ? 'bg-teal-400/30 text-teal-200'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {done && !current ? <Check className="h-3 w-3" /> : s.num}
                </span>
                <span className="truncate sm:hidden">{s.shortLabel}</span>
                <span className="hidden truncate sm:inline">{s.label}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {/* Hypothetical Disclaimer + Expandable "How does it work?" */}
      <div className="space-y-3">
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            <strong>HYPOTHETICAL RESULTS ONLY — NOT A REAL PREDICTION.</strong> All projections, charts, and AI commentary describe an isolated simulation branch. Actual MongoDB match events, scorecards, and WebSocket streams remain untouched.
          </span>
        </div>
        <WhatIfHowItWorks />
      </div>

      {error && <ErrorBanner message={error} />}

      {/* ======================== BALL FORK MODE (5-STEP JOURNEY) ======================== */}
      {mode === 'ball-fork' ? (
        <div className="space-y-5">
          {/* STEP 1 — SELECT A MOMENT */}
          <section id="whatif-step-1" data-gsap="reveal" className="broadcast-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 stat-mono text-xs font-bold text-emerald-300">
                  1
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-white">Select a Moment</h2>
                  <p className="text-[11px] text-slate-300">
                    Pick any completed delivery from the real persisted match feed.
                  </p>
                </div>
              </div>
              {keyBall && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeq(keyBall.seq);
                    setReplacementEvent(keyBall.eventType === 'wicket' ? 'four' : 'wicket');
                  }}
                  className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                >
                  Pick turning point (Ov {keyBall.overDisplay}) →
                </button>
              )}
            </div>

            {currentRoundBalls.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-stadium-950/60 px-6 py-10 text-center space-y-2">
                <GitBranch className="mx-auto h-8 w-8 text-emerald-400/60" />
                <p className="text-sm font-semibold text-white">No completed deliveries yet</p>
                <p className="mx-auto max-w-md text-xs text-slate-300">
                  Waiting for completed deliveries. Your What-If experiments will appear here once the demo match generates balls.
                </p>
              </div>
            ) : (
              <div
                role="listbox"
                aria-label="Completed deliveries timeline"
                className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 sm:max-h-72 sm:overflow-y-auto sm:pr-1"
              >
                {currentRoundBalls.map((b) => {
                  const active = b.seq === selectedSeq;
                  return (
                    <button
                      key={b.seq}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => setSelectedSeq(b.seq)}
                      className={`snap-start min-w-[185px] sm:min-w-0 flex flex-col justify-between gap-2 rounded-2xl border p-3.5 text-left transition ${
                        active
                          ? 'border-emerald-400 bg-gradient-to-br from-emerald-500/20 to-cyan-500/10 shadow-glow-sm'
                          : 'border-white/10 bg-stadium-950/70 hover:border-teal-400/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="stat-mono text-[11px] font-bold text-white">Ov {b.overDisplay}</span>
                        <span className={`stat-mono rounded-md border px-2 py-0.5 text-[11px] font-bold ${ballBadgeClass(b.eventType)}`}>
                          {ballShort(b)}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <div className="truncate text-[11px] font-semibold text-slate-100">
                          {b.striker}
                        </div>
                        <div className="truncate text-[10px] text-slate-300">
                          b. {b.bowler}
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[10px] stat-mono text-slate-300">
                        <span>
                          {b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}
                        </span>
                        <span className="text-slate-300">#{b.seq}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* STEP 2 — CHANGE THE OUTCOME */}
          <section id="whatif-step-2" data-gsap="reveal" className="broadcast-panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/20 stat-mono text-xs font-bold text-cyan-300">
                2
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-white">Change the Outcome</h2>
                <p className="text-[11px] text-slate-300">
                  Choose a hypothetical replacement outcome for the selected delivery.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {REPLACEMENT_OUTCOMES.map((opt) => {
                const active = replacementEvent === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setReplacementEvent(opt.value)}
                    className={`rounded-2xl border p-3.5 text-center transition min-h-[76px] ${
                      active ? opt.activeCls : opt.idleCls
                    }`}
                  >
                    <span className="stat-mono block text-xl font-extrabold">{opt.short}</span>
                    <span className="block text-xs font-semibold mt-0.5">{opt.label}</span>
                    <span className="block text-[10px] opacity-75">{opt.hint}</span>
                  </button>
                );
              })}
            </div>

            {/* Live Original vs Alternative Preview Strip */}
            {pickedBall && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-stadium-950/75 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">Original</span>
                    <span className={`stat-mono rounded-md border px-2 py-0.5 font-bold ${ballBadgeClass(pickedBall.eventType)}`}>
                      {pickedBall.eventType.toUpperCase()} ({ballShort(pickedBall)})
                    </span>
                    <span className="text-slate-300 stat-mono">Ov {pickedBall.overDisplay}</span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300 shrink-0" />
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">Alternative</span>
                    <span className={`stat-mono rounded-md border px-2 py-0.5 font-bold ${ballBadgeClass(replacementEvent)}`}>
                      {pickedOutcomeObj.label.toUpperCase()} ({pickedOutcomeObj.short})
                    </span>
                  </div>
                </div>
                <span className="text-[10px] text-slate-300 truncate">
                  {pickedBall.bowler} → {pickedBall.striker}
                </span>
              </div>
            )}
          </section>

          {/* STEP 3 — SIMULATE */}
          <section id="whatif-step-3" data-gsap="reveal" className="broadcast-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 stat-mono text-xs font-bold text-emerald-300">
                  3
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-white">Simulate 1,000 Possible Futures</h2>
                  <p className="text-[11px] text-slate-300">
                    The engine plays out the rest of the innings <strong>1,000 times for Actual</strong> and <strong>1,000 times for Alternative</strong> using phase-aware cricket probabilities and an identical seed.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-stadium-950/75 px-3 py-1.5">
                  <label htmlFor="whatif-seed" className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider">
                    Seed
                  </label>
                  <input
                    id="whatif-seed"
                    type="number"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    placeholder="Auto"
                    className="w-24 bg-transparent stat-mono text-xs text-cyan-200 placeholder:text-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Randomize reproducibility seed"
                    onClick={() => setSeedInput(String(Math.floor(Math.random() * 900000) + 100000))}
                    className="text-cyan-300 hover:text-cyan-200"
                  >
                    <Dices className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={running || !pickedBall}
                  onClick={() => runBallFork()}
                  className="btn-primary flex-1 sm:flex-initial !px-6"
                >
                  {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {running ? 'Simulating 2,000 innings…' : 'Simulate 1,000 Futures'}
                </button>
              </div>
            </div>

            {running && (
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/20 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-emerald-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running paired Monte Carlo trials & Gemini analysis on backend…
                  </span>
                  <span className="stat-mono text-emerald-300">{(elapsedMs / 1000).toFixed(1)}s</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-teal-300 skeleton-shimmer" />
                </div>
                <p className="text-[11px] text-slate-300">
                  Awaiting verified backend computation (no fake percentage bar).
                </p>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* ======================== SCENARIO SLIDERS MODE ======================== */
        <section className="broadcast-panel p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-white">Scenario Sliders & Match Conditions</h2>
              <p className="text-[11px] text-slate-300">
                Simulate 1,000 alternative innings futures with adjusted aggression, pitch conditions, and bowling plans.
              </p>
            </div>
            <button type="button" disabled={running} onClick={() => runScenario()} className="btn-primary">
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Run 1,000 Scenario Sims
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {SCENARIO_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={label === p.label}
                onClick={() => {
                  setLabel(p.label);
                  setAggressiveness(p.aggressiveness);
                  setWicketRisk(p.wicketRisk);
                  setBoundaryBoost(p.boundaryBoost);
                  setExtraWickets(p.extraWickets);
                  setRunsDelta(p.runsDelta);
                  runScenario(p);
                }}
                className={`min-h-[48px] rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                  label === p.label
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-stadium-950/65 text-slate-300 hover:border-emerald-400/40'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-4">
              <SliderRow label="Batting Aggressiveness" value={aggressiveness} min={0.5} max={1.8} step={0.05} suffix="x" onChange={setAggressiveness} />
              <SliderRow label="Wicket Risk Factor" value={wicketRisk} min={0.5} max={2.0} step={0.05} suffix="x" onChange={setWicketRisk} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">Pitch Condition</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'batting', label: 'Flat Deck' },
                    { id: 'bowling', label: 'Green Seam' },
                    { id: 'spin', label: 'Dry Turn' },
                  ] as const).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={pitchCondition === p.id}
                      onClick={() => setPitchCondition(p.id)}
                      className={`min-h-[38px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        pitchCondition === p.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/10 bg-stadium-950/60 text-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">Bowling Plan</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'balanced', label: 'Standard' },
                    { id: 'yorkers', label: 'Yorkers' },
                    { id: 'bouncers', label: 'Bouncers' },
                    { id: 'spin-choke', label: 'Spin Choke' },
                  ] as const).map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      aria-pressed={bowlingPlan === bp.id}
                      onClick={() => setBowlingPlan(bp.id)}
                      className={`min-h-[38px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        bowlingPlan === bp.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-white/10 bg-stadium-950/60 text-slate-300'
                      }`}
                    >
                      {bp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:border-white/20"
          >
            <span>Advanced Controls (Boundary Boost, Wickets Shock, Runs Delta, Overs)</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
          </button>

          {showAdvanced && (
            <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-white/10 bg-stadium-950/55 p-4">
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
        </section>
      )}

      {/* ======================== STEP 4 & 5: RESULTS ======================== */}
      {!result && !running && (
        <div
          id="whatif-step-4"
          className="glass-panel flex flex-col items-center justify-center gap-3 p-12 text-center border border-dashed border-white/15"
        >
          <BarChart3 className="h-9 w-9 text-cyan-400/70" />
          <h3 className="font-display text-lg font-semibold text-white">Your Alternate Futures Will Appear Here</h3>
          <p className="max-w-md text-xs text-slate-400">
            Select a completed delivery in Step 1, choose an alternative outcome in Step 2, and click{' '}
            <strong className="text-emerald-300">Simulate 1,000 Futures</strong> to generate verified comparison charts and a Gemini analyst explanation.
          </p>
        </div>
      )}

      {result && !running && (
        <div ref={resultDeckRef} className="space-y-5">
          {/* STEP 4 — COMPARE */}
          <section id="whatif-step-4" className="space-y-5">
            <div data-gsap="sim-card" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                Step 4 — Actual vs Alternative ({result.parameters.iterations.toLocaleString()} × 2 verified Monte Carlo trials)
              </div>
              {result.reproducibility && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="stat-mono text-[11px] text-slate-200">
                    Seed <strong className="text-cyan-300">#{result.reproducibility.seed}</strong>
                    {result.simulationVersion ? <> · <strong className="text-emerald-300">{result.simulationVersion}</strong></> : null}
                    {' '}· persisted: false
                  </span>
                  {result.shared && (
                    <span className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                      Shared View
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={exportingPng}
                    onClick={handleDownloadPng}
                    className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-2 rounded-xl border border-emerald-300/70 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-stadium-950 shadow-glow-sm transition hover:brightness-110 disabled:opacity-50"
                  >
                    {exportingPng ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {exportingPng ? 'Generating Card...' : 'Download Result Card (PNG)'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-1.5 text-[11px] font-bold text-emerald-100 transition hover:bg-emerald-500/30"
                  >
                    {copiedShareLink ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Link2 className="h-3.5 w-3.5" />}
                    {copiedShareLink ? 'Link Copied!' : 'Copy Share Link'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const spec = JSON.stringify({
                        matchId: result.matchId,
                        targetSeq: result.parameters.targetSeq,
                        replacementEvent: result.parameters.replacementEvent,
                        iterations: result.parameters.iterations,
                        seed: result.reproducibility?.seed,
                        simulationVersion: result.simulationVersion,
                      });
                      try {
                        await navigator.clipboard.writeText(spec);
                        setCopiedSeed(true);
                        window.setTimeout(() => setCopiedSeed(false), 1800);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    className="inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-stadium-950/70 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:border-emerald-400/40"
                  >
                    {copiedSeed ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedSeed ? 'Copied' : 'Copy Seed'}
                  </button>
                </div>
              )}
            </div>

            {shareToast && (
              <div
                role="status"
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                  shareToast.ok
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-100'
                }`}
              >
                <span>{shareToast.text}</span>
                <button
                  type="button"
                  onClick={() => setShareToast(null)}
                  className="text-[11px] font-semibold underline opacity-80 hover:opacity-100"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Split-Screen Actual vs Hypothetical Comparison */}
            <div data-gsap="sim-card" className="grid gap-4 md:grid-cols-2">
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35 }}
                className="broadcast-panel border border-cyan-400/35 bg-cyan-950/15 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                    Actual Branch
                  </span>
                  <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                    Real Match Outcome
                  </span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="stat-mono text-4xl font-extrabold text-white">
                    {result.baselineSummary.median}
                  </span>
                  <span className="text-xs text-slate-300">median final total</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-xs">
                  <div>
                    <span className="block text-[10px] text-slate-300">P10–P90 Range</span>
                    <span className="stat-mono font-semibold text-cyan-200">
                      {result.baselineSummary.p10}–{result.baselineSummary.p90}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-300">Proj. Wickets</span>
                    <span className="stat-mono font-semibold text-white">
                      {result.baselineSummary.meanWickets !== null && result.baselineSummary.meanWickets !== undefined
                        ? result.baselineSummary.meanWickets
                        : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-300">
                      {result.actualSnapshot.target !== null ? 'Chase %' : 'All-Out %'}
                    </span>
                    <span className="stat-mono font-semibold text-white">
                      {result.actualSnapshot.target !== null
                        ? `${result.baselineSummary.targetReachProbability}%`
                        : `${result.baselineSummary.allOutProbability}%`}
                    </span>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35 }}
                className="broadcast-panel border border-emerald-400/45 bg-emerald-950/20 p-5 space-y-3 shadow-glow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    Alternative Branch
                  </span>
                  <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    Hypothetical Only
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="stat-mono text-4xl font-extrabold text-emerald-300">
                    {result.hypotheticalSummary.median}
                  </span>
                  <span
                    className={`stat-mono inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      result.deltaVsBaseline.medianRuns >= 0
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-rose-500/20 text-rose-200'
                    }`}
                  >
                    {result.deltaVsBaseline.medianRuns >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                    {result.deltaVsBaseline.medianRuns >= 0 ? '+' : ''}
                    {result.deltaVsBaseline.medianRuns} runs
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-xs">
                  <div>
                    <span className="block text-[10px] text-slate-300">P10–P90 Range</span>
                    <span className="stat-mono font-semibold text-emerald-200">
                      {result.hypotheticalSummary.p10}–{result.hypotheticalSummary.p90}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-300">Proj. Wickets</span>
                    <span className="stat-mono font-semibold text-white">
                      {result.hypotheticalSummary.meanWickets !== null && result.hypotheticalSummary.meanWickets !== undefined
                        ? result.hypotheticalSummary.meanWickets
                        : '—'}
                      {typeof result.deltaVsBaseline.meanWickets === 'number' && result.deltaVsBaseline.meanWickets !== 0 && (
                        <span className={`ml-1 text-[10px] ${result.deltaVsBaseline.meanWickets > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                          ({result.deltaVsBaseline.meanWickets > 0 ? '+' : ''}{result.deltaVsBaseline.meanWickets})
                        </span>
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-300">
                      {result.actualSnapshot.target !== null ? 'Chase %' : 'All-Out %'}
                    </span>
                    <span className="stat-mono font-semibold text-white">
                      {result.actualSnapshot.target !== null
                        ? `${result.hypotheticalSummary.targetReachProbability}%`
                        : `${result.hypotheticalSummary.allOutProbability}%`}
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Milestone Probabilities */}
            <div data-gsap="sim-card" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <CompareTile
                label="Mean Shift"
                value={`${result.deltaVsBaseline.meanRuns >= 0 ? '+' : ''}${result.deltaVsBaseline.meanRuns}`}
                sub={`Avg: ${result.hypotheticalSummary.mean} vs ${result.baselineSummary.mean}`}
                accent={result.deltaVsBaseline.meanRuns >= 0 ? 'emerald' : 'rose'}
              />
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

            {/* Animated Branching Timeline */}
            {result.forkedBall && <BranchingTimeline result={result} />}

            {/* 3D Exploded Branching Timeline (lazy-loaded) */}
            <Suspense fallback={null}>
              <LazyExplodedTimeline3D result={result} />
            </Suspense>

            {/* Distribution Chart with P10/P90 & Median Markers */}
            <DistributionChart
              animKey={runCounter}
              histogram={result.hypotheticalHistogram || result.histogram}
              actualHistogram={result.actualHistogram}
              baselineMedian={result.baselineSummary.median}
              hypotheticalMedian={result.hypotheticalSummary.median}
              hypotheticalP10={result.hypotheticalSummary.p10}
              hypotheticalP90={result.hypotheticalSummary.p90}
              target={result.actualSnapshot.target}
            />

            {/* Over-by-Over Trajectory Band */}
            {result.overByOverComparison && (
              <ProjectionComparisonChart
                rows={result.overByOverComparison}
                target={result.actualSnapshot.target}
              />
            )}
          </section>

          {/* STEP 5 — AI EXPLANATION */}
          <section
            id="whatif-step-5"
            data-gsap="sim-card"
            className="broadcast-panel border border-emerald-400/35 bg-gradient-to-br from-stadium-950/90 via-stadium-900/90 to-emerald-950/25 p-5 sm:p-6 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 stat-mono text-xs font-bold text-emerald-300">
                  5
                </span>
                <div>
                  <h2 className="flex items-center gap-1.5 font-display text-base font-bold text-white">
                    <Sparkles className="h-4 w-4 text-emerald-300" />
                    AI Explanation
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Grounded strictly in calculated simulation statistics above — zero invented scores or probabilities.
                  </p>
                </div>
              </div>
              <span className="stat-mono rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                {result.explanationSource === 'gemini' ? 'Gemini AI' : 'Grounded Summary'} • Seed #{result.reproducibility?.seed} • persisted: false
              </span>
            </div>

            <p className="text-sm leading-relaxed text-slate-100">{result.aiExplanation}</p>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-300 stat-mono">
              <span>Δ Median: <strong className="text-emerald-300">{result.deltaVsBaseline.medianRuns >= 0 ? '+' : ''}{result.deltaVsBaseline.medianRuns}</strong></span>
              <span>•</span>
              <span>P10–P90: <strong className="text-white">{result.hypotheticalSummary.p10}–{result.hypotheticalSummary.p90}</strong></span>
              <span>•</span>
              <span>Source seq: <strong className="text-cyan-300">#{result.actualSnapshot.sourceMatchSeq}</strong></span>
            </div>
          </section>

          {/* Off-screen 1200x630 share card captured cleanly by html-to-image (opacity flipped to 1 during capture) */}
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: 0,
              top: 0,
              width: '1200px',
              height: '630px',
              opacity: 0,
              pointerEvents: 'none',
              zIndex: -50,
            }}
          >
            <WhatIfShareCard ref={shareCardRef} result={result} />
          </div>
        </div>
      )}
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
}: {
  label: string;
  value: string;
  sub: string;
  accent?: 'emerald' | 'sky' | 'rose' | 'slate';
}) {
  const color = {
    emerald: 'text-emerald-300',
    sky: 'text-cyan-300',
    rose: 'text-rose-300',
    slate: 'text-white',
  }[accent];

  return (
    <div className="glass-panel p-4">
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">{label}</span>
      <div className={`stat-mono mt-1 text-2xl font-bold ${color}`}>{value}</div>
      <span className="mt-0.5 block text-[11px] text-slate-300">{sub}</span>
    </div>
  );
}
