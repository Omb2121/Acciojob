import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';
import { useJellyScroll } from '../hooks/useJellyScroll';
import {
  BarChart3,
  Bell,
  BellOff,
  Box,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  History,
  Radio,
  RefreshCw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { playBroadcastEventCue } from '../lib/stadiumAudio';
import {
  getWicketAlertsPref,
  isNotificationsSupported,
  requestWicketAlertPermission,
  setWicketAlertsPref,
  showWicketNotification,
  syncWicketPushSubscription,
} from '../lib/wicketAlerts';
import { StadiumLoading } from '../components/Stadium3D/StadiumLoading';

const LazyStadiumScene = lazy(() => import('../components/Stadium3D/StadiumScene'));
const LazyBlueprintPitch = lazy(() => import('../components/three/BlueprintPitchScene'));
const LazySpiralHighlights = lazy(() => import('../components/three/SpiralHighlights3D'));
import { useMatch } from '../context/MatchContext';
import { ScoreboardHero } from '../components/ScoreboardHero';
import { BallFeed } from '../components/BallFeed';
import { OverWormChart } from '../components/OverWormChart';
import { CricketField2D } from '../components/CricketField2D';
import { MatchPulsePanel } from '../components/MatchPulsePanel';
import { MatchRecapCard } from '../components/MatchRecapCard';
import {
  RechartsMomentumChart,
  RechartsPlayerImpactChart,
  RechartsProgressionChart,
} from '../components/RechartsAnalytics';
import { ConnectionBadge, ErrorBanner, LoadingState } from '../components/StatusStates';

import type { BallRecord, MatchSummary } from '../types';

/**
 * Reconstructs a synchronized historical MatchSummary snapshot up to `replayBall`
 * so ScoreboardHero, BallFeed, and CricketField2D all show the EXACT same selected ball state.
 */
function buildReplayMatchSnapshot(liveMatch: MatchSummary, replayBall: BallRecord, ballsUpToReplay: BallRecord[]): MatchSummary {
  const innBalls = ballsUpToReplay.filter(
    (b) => b.innings === replayBall.innings && (b.seasonRound ?? liveMatch.seasonRound) === (replayBall.seasonRound ?? liveMatch.seasonRound)
  );

  let fours = 0;
  let sixes = 0;
  let wides = 0;
  let noBalls = 0;
  let byes = 0;
  let legByes = 0;
  const overRuns: number[] = [];

  for (const b of innBalls) {
    if (b.eventType === 'four') fours += 1;
    if (b.eventType === 'six') sixes += 1;
    if (b.extraType === 'wide') wides += b.extraRuns;
    if (b.extraType === 'noball') noBalls += b.extraRuns;
    if (b.extraType === 'bye') byes += b.extraRuns;
    if (b.extraType === 'legbye') legByes += b.extraRuns;
    const ovIdx = Math.max(0, (b.overNumber || 1) - 1);
    while (overRuns.length <= ovIdx) overRuns.push(0);
    overRuns[ovIdx] += b.totalRuns;
  }

  const legalBalls = replayBall.scoreSnapshot.legalBalls;
  const maxLegalBalls = liveMatch.maxOvers * 6;
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  const projectedScore = legalBalls > 0 ? Math.round((replayBall.scoreSnapshot.runs / legalBalls) * maxLegalBalls) : 0;

  return {
    ...liveMatch,
    lastSeq: replayBall.seq,
    currentInnings: replayBall.innings,
    activeInnings: liveMatch.activeInnings
      ? {
          ...liveMatch.activeInnings,
          number: replayBall.innings,
          battingTeam: replayBall.battingTeam,
          bowlingTeam: replayBall.bowlingTeam,
          runs: replayBall.scoreSnapshot.runs,
          wickets: replayBall.scoreSnapshot.wickets,
          legalBalls,
          overs: replayBall.scoreSnapshot.overs,
          runRate: replayBall.scoreSnapshot.runRate,
          target: replayBall.scoreSnapshot.target,
          fours,
          sixes,
          extras: {
            total: wides + noBalls + byes + legByes,
            wides,
            noBalls,
            byes,
            legByes,
          },
          striker: replayBall.striker,
          nonStriker: replayBall.nonStriker,
          currentBowler: replayBall.bowler,
          overRuns,
          completedOvers,
          ballsInCurrentOver,
          currentOverNumber: completedOvers + 1,
          ballsRemaining: Math.max(0, maxLegalBalls - legalBalls),
          projectedScore,
        }
      : null,
  };
}

export function LiveMatchPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const {
    match,
    scorecard,
    intelligence,
    balls,
    wsStatus,
    wsMeta,
    lastSeq,
    loading,
    error,
    isOnline,
    isCachedOffline,
    offlineSavedAt,
    refreshMatch,
    reconnectWs,
  } = useMatch();
  const [tab, setTab] = useState<'commentary' | 'stadium3d' | 'blueprint' | 'highlights' | 'scorecard' | 'worm'>('commentary');
  const [feedMode, setFeedMode] = useState<'live' | 'replay'>('live');
  const [replaySeq, setReplaySeq] = useState<number | null>(null);
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState<boolean>(() => getWicketAlertsPref());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('krikbuzz_sound_fx') === 'true';
    } catch {
      return false;
    }
  });
  const [alertStatusMsg, setAlertStatusMsg] = useState<string | null>(null);
  const alertsMountedRef = useRef(false);
  const lastWicketAlertSeqRef = useRef<number>(0);

  // Trigger real browser/SW push notifications & opt-in audio FX strictly for NEW live deliveries (never mount/replay)
  useEffect(() => {
    const latest = balls[0];
    if (!latest) return;
    if (!alertsMountedRef.current) {
      alertsMountedRef.current = true;
      lastWicketAlertSeqRef.current = latest.seq;
      return;
    }
    if (latest.seq <= lastWicketAlertSeqRef.current) return;
    lastWicketAlertSeqRef.current = latest.seq;
    if (feedMode !== 'live') return;

    if (latest.eventType === 'four' || latest.eventType === 'six' || latest.eventType === 'wicket') {
      if (soundEnabled) {
        playBroadcastEventCue(latest.eventType, true);
      }
      if (wicketAlertsEnabled && latest.eventType === 'wicket') {
        void showWicketNotification(latest);
      }
    }
  }, [balls, wicketAlertsEnabled, soundEnabled, feedMode]);

  const toggleSoundFx = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('krikbuzz_sound_fx', next ? 'true' : 'false');
      } catch {
        // ignore storage restrictions
      }
      if (next) playBroadcastEventCue('four', true);
      return next;
    });
  };

  const toggleWicketAlerts = async () => {
    setAlertStatusMsg(null);
    if (!isNotificationsSupported()) {
      setAlertStatusMsg('Notifications are not supported in this browser.');
      return;
    }
    if (wicketAlertsEnabled) {
      setWicketAlertsPref(false);
      setWicketAlertsEnabled(false);
      void syncWicketPushSubscription(false, match?.matchId || 'demo');
      setAlertStatusMsg('Wicket alerts paused.');
      return;
    }
    const perm = await requestWicketAlertPermission();
    if (perm === 'granted') {
      setWicketAlertsPref(true);
      setWicketAlertsEnabled(true);
      const pushed = await syncWicketPushSubscription(true, match?.matchId || 'demo');
      setAlertStatusMsg(
        pushed
          ? 'Wicket Web Push alerts enabled (works even when this tab is closed!).'
          : 'Wicket push alerts enabled for live deliveries.'
      );
    } else if (perm === 'denied') {
      setWicketAlertsPref(false);
      setWicketAlertsEnabled(false);
      setAlertStatusMsg('Notification permission denied in browser settings.');
    } else {
      setAlertStatusMsg('Notifications are not supported in this browser.');
    }
  };

  useStadiumPageMotion(pageRef, [Boolean(match)]);
  useJellyScroll(pageRef, [tab, Boolean(match)]);

  // Deduplicated ordered ascending list of stored deliveries for synchronized historical scrubbing
  const orderedBallsAsc = useMemo(() => {
    const map = new Map<number, BallRecord>();
    for (const b of balls) map.set(b.seq, b);
    return Array.from(map.values()).sort((a, b) => a.seq - b.seq);
  }, [balls]);
  const replayIndex = useMemo(() => {
    if (feedMode !== 'replay' || orderedBallsAsc.length === 0) return -1;
    if (replaySeq === null) return orderedBallsAsc.length - 1;
    const found = orderedBallsAsc.findIndex((b) => b.seq === replaySeq);
    return found >= 0 ? found : orderedBallsAsc.length - 1;
  }, [feedMode, orderedBallsAsc, replaySeq]);

  const replayBall = feedMode === 'replay' && replayIndex >= 0 ? orderedBallsAsc[replayIndex] : null;
  const replayBallsAsc = useMemo(
    () => (feedMode === 'replay' && replayIndex >= 0 ? orderedBallsAsc.slice(0, replayIndex + 1) : orderedBallsAsc),
    [feedMode, replayIndex, orderedBallsAsc]
  );
  const displayBallsDesc = useMemo(() => replayBallsAsc.slice().reverse(), [replayBallsAsc]);

  const effectiveMatch = useMemo(() => {
    if (feedMode === 'replay' && match && replayBall) {
      return buildReplayMatchSnapshot(match, replayBall, replayBallsAsc);
    }
    return match;
  }, [feedMode, match, replayBall, replayBallsAsc]);

  const jumpToReplay = () => {
    if (orderedBallsAsc.length === 0) return;
    setFeedMode('replay');
    setReplaySeq(orderedBallsAsc[orderedBallsAsc.length - 1].seq);
  };

  const jumpToLive = () => {
    setFeedMode('live');
    setReplaySeq(null);
  };

  const stepReplay = (delta: number) => {
    if (orderedBallsAsc.length === 0) return;
    const nextIdx = Math.max(0, Math.min(orderedBallsAsc.length - 1, (replayIndex < 0 ? orderedBallsAsc.length - 1 : replayIndex) + delta));
    setFeedMode('replay');
    setReplaySeq(orderedBallsAsc[nextIdx].seq);
  };

  if (loading && !match) {
    return <LoadingState label="Syncing live scoreboard and ordered ball replay..." />;
  }

  return (
    <div ref={pageRef} className="relative space-y-6">
      {/* Whisper-subtle CSS stadium floodlight atmosphere (opacity-only GPU animation) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 hidden sm:block stadium-atmosphere"
      />
      <div data-gsap="hero" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display type-page font-bold text-white">Live Match Arena</h1>
          <p className="text-xs text-slate-400">
            Raw WebSocket feed at <code className="text-emerald-300">/ws?matchId=demo&since=0</code>
            {typeof wsMeta.replayed === 'number' && wsMeta.replayed > 0 && (
              <> • Replayed {wsMeta.replayed} persisted balls</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* LIVE / REPLAY mode switcher */}
          <div role="group" aria-label="Arena playback mode" className="inline-flex rounded-xl border border-white/10 bg-stadium-900/80 p-0.5">
            <button
              type="button"
              onClick={jumpToLive}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                feedMode === 'live' ? 'bg-emerald-500 text-stadium-950 shadow-glow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Radio className="h-3 w-3" />
              LIVE
            </button>
            <button
              type="button"
              disabled={orderedBallsAsc.length === 0}
              onClick={jumpToReplay}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-40 ${
                feedMode === 'replay' ? 'bg-amber-400 text-stadium-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <History className="h-3 w-3" />
              REPLAY
            </button>
          </div>
          <ConnectionBadge status={wsStatus} lastSeq={lastSeq} onReconnect={reconnectWs} />
          <button
            type="button"
            onClick={toggleSoundFx}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Mute live boundary/wicket sound cues' : 'Enable live boundary/wicket sound cues (opt-in)'}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              soundEnabled
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                : 'border-white/10 bg-stadium-900/80 text-slate-300 hover:border-cyan-400/40 hover:text-white'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{soundEnabled ? 'SFX ON' : 'SFX'}</span>
          </button>
          <button
            type="button"
            onClick={toggleWicketAlerts}
            aria-pressed={wicketAlertsEnabled}
            title={wicketAlertsEnabled ? 'Disable live wicket push notifications' : 'Enable live wicket push notifications'}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              wicketAlertsEnabled
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 shadow-glow-sm'
                : 'border-white/10 bg-stadium-900/80 text-slate-300 hover:border-emerald-400/40 hover:text-white'
            }`}
          >
            {wicketAlertsEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{wicketAlertsEnabled ? 'Wicket Alerts ON' : 'Wicket Alerts'}</span>
          </button>
          <button type="button" onClick={refreshMatch} className="btn-secondary !py-1.5 !px-3 !text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {(!isOnline || isCachedOffline) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-100"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Offline mode — showing cached PWA scorecard
              {offlineSavedAt ? ` (saved ${new Date(offlineSavedAt).toLocaleTimeString()})` : ''}.
            </span>
          </span>
          <button
            type="button"
            onClick={refreshMatch}
            className="rounded-lg border border-amber-300/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/25"
          >
            Retry live sync
          </button>
        </div>
      )}

      {alertStatusMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-100"
        >
          <span>{alertStatusMsg}</span>
          <button
            type="button"
            onClick={() => setAlertStatusMsg(null)}
            className="text-[11px] font-semibold text-emerald-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={refreshMatch} />}

      {/* Synchronized Replay Scrubber Bar (only visible in REPLAY mode) */}
      <AnimatePresence initial={false}>
        {feedMode === 'replay' && replayBall && (
          <motion.div
            key="replay-scrubber"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="broadcast-panel border border-amber-400/40 bg-amber-950/20 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-bold uppercase tracking-wider text-amber-300 text-[10px]">
                  Historical Replay Mode
                </span>
                <span className="stat-mono font-bold text-white">
                  Ball #{replayBall.seq} · Ov {replayBall.overDisplay} · {replayBall.scoreSnapshot.runs}/{replayBall.scoreSnapshot.wickets}
                </span>
                <span className="text-slate-300 hidden sm:inline">
                  ({replayBall.bowler} → {replayBall.striker})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepReplay(-1)}
                  disabled={replayIndex <= 0}
                  aria-label="Previous delivery"
                  className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:border-amber-400/50 disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepReplay(1)}
                  disabled={replayIndex >= orderedBallsAsc.length - 1}
                  aria-label="Next delivery"
                  className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:border-amber-400/50 disabled:opacity-35"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={jumpToLive}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-stadium-950 hover:brightness-110"
                >
                  <SkipForward className="h-3 w-3" />
                  Back to LIVE
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="stat-mono text-[10px] text-slate-400">#{orderedBallsAsc[0]?.seq}</span>
              <input
                type="range"
                aria-label="Select historical delivery sequence"
                min={0}
                max={Math.max(0, orderedBallsAsc.length - 1)}
                value={Math.max(0, replayIndex)}
                onChange={(e) => setReplaySeq(orderedBallsAsc[Number(e.target.value)].seq)}
                className="flex-1 accent-amber-400 cursor-pointer"
              />
              <span className="stat-mono text-[10px] text-slate-400">#{orderedBallsAsc[orderedBallsAsc.length - 1]?.seq}</span>
            </div>

            <p className="text-xs text-slate-200">
              <strong className="text-amber-300">Event:</strong> {replayBall.summaryText}
              {replayBall.commentary ? <span className="text-slate-300"> — {replayBall.commentary}</span> : null}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {effectiveMatch && (
        <ScoreboardHero
          match={effectiveMatch}
          balls={displayBallsDesc}
          suppressCelebrations={feedMode === 'replay'}
          isReplay={feedMode === 'replay'}
        />
      )}

      {/* Tab switcher with sliding active pill */}
      <div
        data-gsap="hero"
        role="tablist"
        aria-label="Match views"
        className="flex w-full sm:w-auto sm:inline-flex overflow-x-auto rounded-xl border border-white/10 bg-stadium-900/75 p-1 gap-1"
      >
        {[
          { id: 'commentary', label: 'Ball-by-Ball (2D)', icon: Radio },
          { id: 'stadium3d', label: 'Stadium 3D', icon: Box },
          { id: 'blueprint', label: 'Blueprint', icon: Compass },
          { id: 'highlights', label: 'Highlights 3D', icon: Sparkles },
          { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
          { id: 'worm', label: 'Match Analytics', icon: BarChart3 },
        ].map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(id as typeof tab)}
              className={`relative inline-flex min-h-[44px] shrink-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition-colors ${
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
              {effectiveMatch && (
                <CricketField2D
                  match={effectiveMatch}
                  balls={displayBallsDesc}
                  scorecard={scorecard}
                  selectedBallOverride={replayBall}
                />
              )}
              {effectiveMatch && (
                <div data-jelly>
                  <MatchPulsePanel match={effectiveMatch} balls={displayBallsDesc} />
                </div>
              )}
            </div>
            <div className="lg:col-span-7 space-y-5">
              <BallFeed balls={displayBallsDesc} maxItems={50} highlightSeq={replayBall?.seq ?? null} />
            </div>
          </motion.div>
        )}

        {tab === 'stadium3d' && (
          <motion.div
            key="tab-stadium3d"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {effectiveMatch && (
              <Suspense fallback={<StadiumLoading />}>
                <LazyStadiumScene
                  match={effectiveMatch}
                  balls={displayBallsDesc}
                  scorecard={scorecard}
                  selectedBallOverride={replayBall}
                  isReplay={feedMode === 'replay'}
                  onSwitch2D={() => setTab('commentary')}
                />
              </Suspense>
            )}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                {effectiveMatch && (
                <div data-jelly>
                  <MatchPulsePanel match={effectiveMatch} balls={displayBallsDesc} />
                </div>
              )}
              </div>
              <div className="lg:col-span-7">
                <BallFeed balls={displayBallsDesc} maxItems={12} highlightSeq={replayBall?.seq ?? null} />
              </div>
            </div>
          </motion.div>
        )}

        {tab === 'blueprint' && (
          <motion.div
            key="tab-blueprint"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {effectiveMatch && (
              <Suspense fallback={<StadiumLoading />}>
                <LazyBlueprintPitch
                  match={effectiveMatch}
                  balls={displayBallsDesc}
                  scorecard={scorecard}
                  selectedBallOverride={replayBall}
                  isReplay={feedMode === 'replay'}
                />
              </Suspense>
            )}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                {effectiveMatch && (
                <div data-jelly>
                  <MatchPulsePanel match={effectiveMatch} balls={displayBallsDesc} />
                </div>
              )}
              </div>
              <div className="lg:col-span-7">
                <BallFeed balls={displayBallsDesc} maxItems={12} highlightSeq={replayBall?.seq ?? null} />
              </div>
            </div>
          </motion.div>
        )}

        {tab === 'highlights' && (
          <motion.div
            key="tab-highlights"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <Suspense fallback={<StadiumLoading />}>
              <LazySpiralHighlights balls={displayBallsDesc} />
            </Suspense>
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
                          <td colSpan={6} className="px-5 py-4 text-slate-400">
                            Innings has not started yet.
                          </td>
                        </tr>
                      ) : (
                        inn.batters.map((b) => (
                          <tr key={b.name} className="hover:bg-white/[0.02]">
                            <td className="px-5 py-2.5">
                              <span className="font-semibold text-white">{b.name}</span>
                              <span className="ml-2 text-[11px] text-slate-400">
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
              <div data-jelly>
                <RechartsMomentumChart data={intelligence?.momentum || []} />
              </div>
              <div data-jelly>
                <RechartsProgressionChart
                  data={intelligence?.momentum || []}
                  target={match?.activeInnings?.target}
                />
              </div>
            </div>

            <div data-jelly>
              <RechartsPlayerImpactChart
                batters={intelligence?.playerImpact?.batters || []}
                bowlers={intelligence?.playerImpact?.bowlers || []}
              />
            </div>

            {effectiveMatch && (
              <div data-jelly>
                <MatchRecapCard
                  match={effectiveMatch}
                  scorecard={scorecard}
                  isReplay={feedMode === 'replay'}
                />
              </div>
            )}

            {/* Show compact prior-innings comparison worm only once both innings have recorded overs */}
            {match?.innings && match.innings.filter((i) => i.overRuns.length > 0).length > 1 && (
              <div className="grid gap-6 lg:grid-cols-2">
                {match.innings
                  .filter((i) => i.overRuns.length > 0)
                  .map((inn) => (
                    <OverWormChart
                      key={inn.number}
                      overRuns={inn.overRuns}
                      target={inn.target}
                      title={`Innings ${inn.number} — ${inn.battingTeam} Comparison Worm`}
                    />
                  ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
