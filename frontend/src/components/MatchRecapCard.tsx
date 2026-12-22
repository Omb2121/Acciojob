import { useMemo, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import type { MatchSummary, ScorecardData } from '../types';

/**
 * Grounded Match Recap & Shareable Summary Card built exclusively from
 * real MongoDB MatchSummary + ScorecardData (never fabricated stats).
 */
export function MatchRecapCard({
  match,
  scorecard,
  isReplay = false,
}: {
  match: MatchSummary;
  scorecard: ScorecardData | null;
  isReplay?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const summary = useMemo(() => {
    const inn = match.activeInnings;
    if (!inn) return null;

    const scInn = scorecard?.innings?.find((i) => i.number === inn.number);
    const topBatter = scInn?.batters?.slice().sort((a, b) => b.runs - a.runs)[0] || null;
    const topBowler =
      scInn?.bowlers
        ?.slice()
        .sort((a, b) => (b.wickets !== a.wickets ? b.wickets - a.wickets : a.runsConceded - b.runsConceded))[0] ||
      null;

    const textLines = [
      `KRIKBUZZ LIVE ${isReplay ? '(Historical Snapshot)' : '(Live Match)'} — ${match.title}`,
      `${inn.battingTeam}: ${inn.runs}/${inn.wickets} (${inn.overs} ov, CRR ${inn.runRate.toFixed(2)})`,
      inn.target ? `Target: ${inn.target} · Projected: ${inn.projectedScore}` : `Projected Score: ${inn.projectedScore}`,
      `Boundaries: ${inn.fours}×4, ${inn.sixes}×6 · Extras: ${inn.extras.total}`,
    ];
    if (topBatter) {
      textLines.push(`Top Batter: ${topBatter.name} ${topBatter.runs} (${topBatter.balls}) SR ${topBatter.strikeRate.toFixed(1)}`);
    }
    if (topBowler) {
      textLines.push(`Top Bowler: ${topBowler.name} ${topBowler.wickets}/${topBowler.runsConceded} (${topBowler.overs} ov)`);
    }
    textLines.push(`Verified seq #${match.lastSeq} · Every Ball Persisted.`);

    return { inn, topBatter, topBowler, text: textLines.join('\n') };
  }, [match, scorecard, isReplay]);

  if (!summary) return null;

  async function handleCopy() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard denied — leave button unchanged
    }
  }

  return (
    <div className="broadcast-panel p-5 border border-teal-400/20 bg-gradient-to-br from-stadium-900/95 via-stadium-900/80 to-emerald-950/35">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-teal-300" />
          <h3 className="font-display text-sm font-bold text-white">Shareable Match Recap</h3>
          <span className="rounded bg-white/10 px-1.5 py-0.5 stat-mono text-[10px] text-slate-300">
            seq #{match.lastSeq}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied!' : 'Copy Recap'}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Score Snapshot</div>
          <div className="mt-1 stat-mono text-lg font-bold text-white">
            {summary.inn.battingTeam} {summary.inn.runs}/{summary.inn.wickets}
          </div>
          <div className="text-[11px] text-slate-300">
            {summary.inn.overs} ov · CRR {summary.inn.runRate.toFixed(2)} · Proj {summary.inn.projectedScore}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Top Batter</div>
          {summary.topBatter ? (
            <>
              <div className="mt-1 font-display text-sm font-bold text-emerald-300">{summary.topBatter.name}</div>
              <div className="stat-mono text-[11px] text-slate-300">
                {summary.topBatter.runs} ({summary.topBatter.balls}) · {summary.topBatter.fours}×4 {summary.topBatter.sixes}×6
              </div>
            </>
          ) : (
            <div className="mt-1 text-slate-400">Innings starting…</div>
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Top Bowler</div>
          {summary.topBowler ? (
            <>
              <div className="mt-1 font-display text-sm font-bold text-cyan-300">{summary.topBowler.name}</div>
              <div className="stat-mono text-[11px] text-slate-300">
                {summary.topBowler.wickets}/{summary.topBowler.runsConceded} ({summary.topBowler.overs} ov) · Econ {summary.topBowler.economy.toFixed(2)}
              </div>
            </>
          ) : (
            <div className="mt-1 text-slate-400">Awaiting wickets/overs…</div>
          )}
        </div>
      </div>
    </div>
  );
}
