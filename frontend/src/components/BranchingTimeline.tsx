import { motion } from 'framer-motion';
import { GitBranch, Lock } from 'lucide-react';
import type { WhatIfResponse } from '../types';

export function BranchingTimeline({ result }: { result: WhatIfResponse }) {
  const f = result.forkedBall;
  if (!f) return null;

  const delta = result.deltaVsBaseline.medianRuns;
  const deltaStr = `${delta >= 0 ? '+' : ''}${delta} runs`;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Branching counterfactual timeline"
      className="broadcast-panel relative overflow-hidden p-5 sm:p-6 space-y-5"
    >
      {/* Subtle studio top edge */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400/70 via-emerald-400/90 to-amber-400/60" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-white">Branching Match Timeline</h2>
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              {f.replayedPriorBalls} prior stored ball(s) replayed · Independent sandbox
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 stat-mono">
          <Lock className="h-3 w-3 text-emerald-400" />
          Seed #{result.reproducibility?.seed}
        </span>
      </div>

      {/* Horizontal Flow Grid */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
        {/* Node 1: Pre-ball Reconstructed State */}
        <div className="lg:col-span-3 rounded-2xl border border-white/15 bg-stadium-950/85 p-4 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            Fork Point • Ball #{f.seq}
          </span>
          <div className="stat-mono text-2xl font-bold text-white">
            {f.scoreBefore.runs}/{f.scoreBefore.wickets}
          </div>
          <div className="text-[11px] text-slate-300 stat-mono">
            Ov {f.scoreBefore.overs} → {f.overDisplay}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {f.bowler} to {f.batter}
          </div>
        </div>

        {/* SVG Fork Connectors (desktop) */}
        <div className="hidden lg:flex lg:col-span-1 items-center justify-center" aria-hidden="true">
          <svg viewBox="0 0 48 150" className="h-36 w-12 overflow-visible">
            <motion.path
              d="M 0 75 C 22 75, 22 28, 48 28"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45 }}
            />
            <motion.path
              d="M 0 75 C 22 75, 22 122, 48 122"
              fill="none"
              stroke="#34d399"
              strokeWidth="2.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, delay: 0.08 }}
            />
            <circle cx="0" cy="75" r="4" fill="#fbbf24" />
            <circle cx="48" cy="28" r="3.5" fill="#22d3ee" />
            <circle cx="48" cy="122" r="3.5" fill="#34d399" />
          </svg>
        </div>

        {/* Split Dual Branches */}
        <div className="lg:col-span-5 space-y-3">
          {/* Actual Branch */}
          <motion.div
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/40 bg-cyan-950/25 px-4 py-3"
          >
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 block">
                Actual Branch (Real Outcome)
              </span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="stat-mono text-base font-bold text-white">
                  {f.actualEventType.toUpperCase()} (+{f.actualTotalRuns})
                </span>
                <span className="stat-mono text-xs text-slate-300">
                  → {f.actualScoreAfter.runs}/{f.actualScoreAfter.wickets}
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="block text-[10px] text-cyan-300">1,000 Sims Median</span>
              <span className="stat-mono text-xl font-bold text-cyan-200">{result.baselineSummary.median}</span>
            </div>
          </motion.div>

          {/* Hypothetical Branch */}
          <motion.div
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: 0.18 }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-950/30 px-4 py-3 shadow-glow-sm"
          >
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                Alternative Branch (Hypothetical)
              </span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="stat-mono text-base font-bold text-white">
                  {f.hypotheticalEventType.toUpperCase()} (+{f.hypotheticalTotalRuns})
                </span>
                <span className="stat-mono text-xs text-emerald-200">
                  → {f.hypotheticalScoreAfter.runs}/{f.hypotheticalScoreAfter.wickets}
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="block text-[10px] text-emerald-300">1,000 Sims Median</span>
              <span className="stat-mono text-xl font-bold text-emerald-200">{result.hypotheticalSummary.median}</span>
            </div>
          </motion.div>
        </div>

        {/* Impact Summary Node */}
        <div className="lg:col-span-3 rounded-2xl border border-white/15 bg-stadium-950/85 p-4 text-center space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Projected Median Impact
          </span>
          <div
            className={`stat-mono text-3xl font-bold ${
              delta > 0 ? 'text-emerald-300' : delta < 0 ? 'text-rose-300' : 'text-white'
            }`}
          >
            {deltaStr}
          </div>
          <div className="stat-mono text-[10px] text-slate-400">
            P10–P90: {result.hypotheticalSummary.p10}–{result.hypotheticalSummary.p90}
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/90 pt-0.5">
            Hypothetical Only
          </div>
        </div>
      </div>
    </motion.section>
  );
}
