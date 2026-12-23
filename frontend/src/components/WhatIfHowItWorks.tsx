import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Cpu, GitFork, HelpCircle, Lock, Sparkles } from 'lucide-react';

export function WhatIfHowItWorks() {
  const [open, setOpen] = useState(false);

  return (
    <div className="broadcast-panel overflow-hidden border border-white/10">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-white/[0.02]"
      >
        <div className="flex items-center gap-2.5">
          <HelpCircle className="h-4 w-4 text-cyan-300 shrink-0" />
          <span className="font-display text-sm font-bold text-white">How does it work?</span>
          <span className="hidden sm:inline text-xs text-slate-400">
            Plain-English guide to paired Monte Carlo cricket simulations
          </span>
        </div>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="how-it-works-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-white/10"
          >
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-cyan-300 font-semibold">
                  <GitFork className="h-3.5 w-3.5" />
                  1. Replay & Fork
                </div>
                <p className="text-slate-300 leading-relaxed">
                  We replay every real MongoDB ball up to the moment before your chosen delivery, creating two separate timelines.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                  <Cpu className="h-3.5 w-3.5" />
                  2. 1,000 × 2 Futures
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Both timelines play out the remaining overs 1,000 times using the <strong>exact same random seed</strong> (Common Random Numbers) so differences come from your change, not luck.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  3. Ranges & Grounded AI
                </div>
                <p className="text-slate-300 leading-relaxed">
                  <strong>Median</strong> is the middle outcome; <strong>P10–P90</strong> covers 80% of futures. Gemini only explains the calculated numbers—it never invents scores.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-teal-300 font-semibold">
                  <Lock className="h-3.5 w-3.5" />
                  4. 100% Immutable
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Experiments run strictly in memory (<code className="text-emerald-300">persisted: false</code>). Live scores, MongoDB balls, and WebSocket feeds are never changed.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
