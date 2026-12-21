import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BarChart3, ClipboardList, Radio, RefreshCw } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { ScoreboardHero } from '../components/ScoreboardHero';
import { BallFeed } from '../components/BallFeed';
import { OverWormChart } from '../components/OverWormChart';
import { CricketField2D } from '../components/CricketField2D';
import { MatchPulsePanel } from '../components/MatchPulsePanel';
import { MomentumBarsChart } from '../components/MomentumBarsChart';
import { ConnectionBadge, ErrorBanner, LoadingState } from '../components/StatusStates';

export function LiveMatchPage() {
  const { match, scorecard, balls, wsStatus, wsMeta, lastSeq, loading, error, refreshMatch, reconnectWs } = useMatch();
  const [tab, setTab] = useState<'commentary' | 'scorecard' | 'worm'>('commentary');

  if (loading && !match) {
    return <LoadingState label="Syncing live scoreboard and ordered ball replay..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Live Match Arena</h1>
          <p className="text-xs text-slate-400">
            Raw WebSocket feed at <code className="text-emerald-300">/ws?matchId=demo&since=0</code>
            {typeof wsMeta.replayed === 'number' && wsMeta.replayed > 0 && (
              <> • Replayed {wsMeta.replayed} persisted balls</>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ConnectionBadge status={wsStatus} lastSeq={lastSeq} onReconnect={reconnectWs} />
          <button type="button" onClick={refreshMatch} className="btn-secondary !py-1.5 !px-3 !text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={refreshMatch} />}
      {match && <ScoreboardHero match={match} balls={balls} />}

      {/* Tab switcher with sliding active pill */}
      <div
        role="tablist"
        aria-label="Match views"
        className="flex w-full sm:w-auto sm:inline-flex overflow-x-auto rounded-xl border border-white/10 bg-stadium-900/75 p-1 gap-1"
      >
        {[
          { id: 'commentary', label: 'Ball-by-Ball', icon: Radio },
          { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
          { id: 'worm', label: 'Over Analytics', icon: BarChart3 },
        ].map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(id as typeof tab)}
              className={`relative inline-flex shrink-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition-colors ${
                active ? 'text-stadium-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="live-arena-active-tab"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-emerald-500 shadow-glow-sm"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === 'commentary' && (
          <motion.div
            key="tab-commentary"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="grid gap-6 lg:grid-cols-12"
          >
            <div className="lg:col-span-5 space-y-5">
              {match && <CricketField2D match={match} balls={balls} />}
              {match && <MatchPulsePanel match={match} balls={balls} />}
            </div>
            <div className="lg:col-span-7 space-y-5">
              <BallFeed balls={balls} maxItems={50} />
            </div>
          </motion.div>
        )}

        {tab === 'scorecard' && (
          <motion.div
            key="tab-scorecard"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
          {scorecard?.innings?.map((inn) => (
            <div key={inn.number} className="glass-panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-stadium-850/70 px-5 py-3.5">
                <h2 className="font-display text-base font-bold text-white">
                  Innings {inn.number}: {inn.battingTeam}
                </h2>
                <span className="stat-mono text-sm font-bold text-emerald-300">
                  {inn.runs}/{inn.wickets} ({inn.overs} ov, CRR {inn.runRate.toFixed(2)})
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-2.5">Batter</th>
                      <th className="px-3 py-2.5 text-right">R</th>
                      <th className="px-3 py-2.5 text-right">B</th>
                      <th className="px-3 py-2.5 text-right">4s</th>
                      <th className="px-3 py-2.5 text-right">6s</th>
                      <th className="px-5 py-2.5 text-right">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {inn.batters.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-4 text-slate-500">
                          Innings has not started yet.
                        </td>
                      </tr>
                    ) : (
                      inn.batters.map((b) => (
                        <tr key={b.name} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-2.5">
                            <span className="font-semibold text-white">{b.name}</span>
                            <span className="ml-2 text-[11px] text-slate-500">
                              {b.isOut ? b.dismissal : 'not out'}
                            </span>
                          </td>
                          <td className="stat-mono px-3 py-2.5 text-right font-bold text-white">{b.runs}</td>
                          <td className="stat-mono px-3 py-2.5 text-right text-slate-300">{b.balls}</td>
                          <td className="stat-mono px-3 py-2.5 text-right text-sky-300">{b.fours}</td>
                          <td className="stat-mono px-3 py-2.5 text-right text-emerald-300">{b.sixes}</td>
                          <td className="stat-mono px-5 py-2.5 text-right text-slate-300">{b.strikeRate.toFixed(1)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-white/10 px-5 py-2.5 text-xs text-slate-400">
                Extras: <strong className="stat-mono text-white">{inn.extras.total}</strong>{' '}
                (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
              </div>

              {inn.bowlers.length > 0 && (
                <div className="overflow-x-auto border-t border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-5 py-2.5">Bowler</th>
                        <th className="px-3 py-2.5 text-right">O</th>
                        <th className="px-3 py-2.5 text-right">R</th>
                        <th className="px-3 py-2.5 text-right">W</th>
                        <th className="px-5 py-2.5 text-right">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {inn.bowlers.map((bw) => (
                        <tr key={bw.name} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-2.5 font-semibold text-white">{bw.name}</td>
                          <td className="stat-mono px-3 py-2.5 text-right text-slate-300">{bw.overs}</td>
                          <td className="stat-mono px-3 py-2.5 text-right text-slate-300">{bw.runsConceded}</td>
                          <td className="stat-mono px-3 py-2.5 text-right font-bold text-rose-300">{bw.wickets}</td>
                          <td className="stat-mono px-5 py-2.5 text-right text-slate-300">{bw.economy.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
          </motion.div>
        )}

        {tab === 'worm' && (
          <motion.div
            key="tab-worm"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="grid gap-6 lg:grid-cols-2">
              {match?.innings?.map((inn) => (
                <MomentumBarsChart
                  key={`mom-${inn.number}`}
                  overRuns={inn.overRuns}
                  title={`Innings ${inn.number} — ${inn.battingTeam} Momentum`}
                />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              {match?.innings?.map((inn) => (
                <OverWormChart
                  key={inn.number}
                  overRuns={inn.overRuns}
                  target={inn.target}
                  title={`Innings ${inn.number} — ${inn.battingTeam} Run Worm`}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
