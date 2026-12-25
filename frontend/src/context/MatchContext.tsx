import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { apiRequest } from '../lib/api';
import { CricketWsClient } from '../lib/wsClient';
import type {
  BallRecord,
  ChatMessage,
  LeaderboardEntry,
  MatchIntelligence,
  MatchSummary,
  PollRecord,
  ScorecardData,
  WsStatus,
} from '../types';

export interface WsMeta {
  attempt?: number;
  lastSeq?: number;
  replayed?: number;
  buffered?: number;
  since?: number;
  highWaterMark?: number;
  reconnectCount?: number;
}

interface MatchContextValue {
  matchId: string;
  match: MatchSummary | null;
  scorecard: ScorecardData | null;
  intelligence: MatchIntelligence | null;
  balls: BallRecord[];
  chatMessages: ChatMessage[];
  polls: PollRecord[];
  onlineFans: number;
  leaderboard: LeaderboardEntry[];
  wsStatus: WsStatus;
  wsMeta: WsMeta;
  lastSeq: number;
  loading: boolean;
  error: string | null;
  aiConfigured: boolean;
  dbMode: string;
  isOnline: boolean;
  isCachedOffline: boolean;
  offlineSavedAt: string | null;
  stageDirectorTick: number;
  refreshMatch: () => Promise<void>;
  refreshScorecard: () => Promise<void>;
  refreshIntelligence: () => Promise<void>;
  refreshLeaderboard: () => Promise<void>;
  refreshChat: () => Promise<void>;
  refreshCommunity: () => Promise<void>;
  appendChatMessage: (msg: ChatMessage) => void;
  updateMessageReactions: (messageId: string, reactions: Record<string, number>) => void;
  upsertPoll: (poll: PollRecord) => void;
  reconnectWs: () => void;
}

const MatchContext = createContext<MatchContextValue | undefined>(undefined);

interface OfflineSnapshot {
  savedAt: string;
  match?: MatchSummary | null;
  scorecard?: ScorecardData | null;
}

function readOfflineSnapshot(matchId: string): OfflineSnapshot | null {
  try {
    const raw = localStorage.getItem(`krikbuzz_offline_cache_${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshot;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeOfflineSnapshot(matchId: string, patch: { match?: MatchSummary | null; scorecard?: ScorecardData | null }): string {
  const savedAt = new Date().toISOString();
  try {
    const prev = readOfflineSnapshot(matchId) || { savedAt };
    const next: OfflineSnapshot = {
      savedAt,
      match: patch.match !== undefined ? patch.match : prev.match,
      scorecard: patch.scorecard !== undefined ? patch.scorecard : prev.scorecard,
    };
    localStorage.setItem(`krikbuzz_offline_cache_${matchId}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return savedAt;
}

export function MatchProvider({ children, matchId = 'demo' }: { children: React.ReactNode; matchId?: string }) {
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [intelligence, setIntelligence] = useState<MatchIntelligence | null>(null);
  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [polls, setPolls] = useState<PollRecord[]>([]);
  const [onlineFans, setOnlineFans] = useState<number>(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [wsStatus, setWsStatus] = useState<WsStatus>('connecting');
  const [wsMeta, setWsMeta] = useState<WsMeta>({});
  const [lastSeq, setLastSeq] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [dbMode, setDbMode] = useState('checking');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [isCachedOffline, setIsCachedOffline] = useState(false);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(() => readOfflineSnapshot(matchId)?.savedAt ?? null);
  const [stageDirectorTick, setStageDirectorTick] = useState(0);

  const clientRef = useRef<CricketWsClient | null>(null);
  const seenSeqRef = useRef<Set<number>>(new Set());
  const replayBatchRef = useRef<BallRecord[]>([]);
  const replayFlushTimerRef = useRef<number | null>(null);
  const replayMaxSeqRef = useRef<number>(0);

  const flushReplayBatch = useCallback(() => {
    if (replayFlushTimerRef.current !== null) {
      window.clearTimeout(replayFlushTimerRef.current);
      replayFlushTimerRef.current = null;
    }
    const batch = replayBatchRef.current;
    if (batch.length === 0) return;
    replayBatchRef.current = [];
    const maxSeq = replayMaxSeqRef.current;

    if (maxSeq > 0) {
      setLastSeq((prev) => Math.max(prev, maxSeq));
    }
    setBalls((prev) => {
      const bySeq = new Map<number, BallRecord>();
      for (const b of prev) bySeq.set(b.seq, b);
      for (const b of batch) bySeq.set(b.seq, b);
      return Array.from(bySeq.values()).sort((a, b) => b.seq - a.seq).slice(0, 200);
    });
  }, []);

  const refreshMatch = useCallback(async () => {
    try {
      const data = await apiRequest<{ match: MatchSummary }>(`/api/matches/${matchId}`);
      setMatch(data.match);
      setError(null);
      setIsCachedOffline(false);
      setOfflineSavedAt(writeOfflineSnapshot(matchId, { match: data.match }));
    } catch (err) {
      const cached = readOfflineSnapshot(matchId);
      if (cached?.match) {
        setMatch((prev) => prev ?? cached.match ?? null);
        setIsCachedOffline(true);
        setOfflineSavedAt(cached.savedAt);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach match API');
      }
    }
  }, [matchId]);

  const refreshScorecard = useCallback(async () => {
    try {
      const data = await apiRequest<ScorecardData>(`/api/matches/${matchId}/scorecard`);
      setScorecard(data);
      setIsCachedOffline(false);
      setOfflineSavedAt(writeOfflineSnapshot(matchId, { scorecard: data }));
    } catch {
      const cached = readOfflineSnapshot(matchId);
      if (cached?.scorecard) {
        setScorecard((prev) => prev ?? cached.scorecard ?? null);
        setIsCachedOffline(true);
        setOfflineSavedAt(cached.savedAt);
      }
    }
  }, [matchId]);

  const refreshIntelligence = useCallback(async () => {
    try {
      const data = await apiRequest<MatchIntelligence>(`/api/matches/${matchId}/intelligence`);
      setIntelligence(data);
    } catch {
      // keep existing intelligence snapshot
    }
  }, [matchId]);

  const refreshCommunity = useCallback(async () => {
    try {
      const data = await apiRequest<{ onlineFans: number; polls: PollRecord[] }>(`/api/matches/${matchId}/community`);
      setOnlineFans(data.onlineFans ?? 0);
      setPolls(Array.isArray(data.polls) ? data.polls : []);
    } catch {
      // ignore
    }
  }, [matchId]);

  const updateMessageReactions = useCallback((messageId: string, reactions: Record<string, number>) => {
    setChatMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
  }, []);

  const upsertPoll = useCallback((poll: PollRecord) => {
    setPolls((prev) => {
      const exists = prev.some((p) => p.id === poll.id);
      if (exists) return prev.map((p) => (p.id === poll.id ? { ...poll, hasVoted: p.hasVoted || poll.hasVoted } : p));
      return [poll, ...prev].slice(0, 10);
    });
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const data = await apiRequest<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard?limit=25');
      setLeaderboard(data.leaderboard);
    } catch {
      // ignore
    }
  }, []);

  const refreshChat = useCallback(async () => {
    try {
      const data = await apiRequest<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat?limit=60`);
      setChatMessages(data.messages);
    } catch {
      // ignore
    }
  }, [matchId]);

  const appendChatMessage = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev.slice(-99), msg];
    });
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      setLoading(true);
      try {
        const [health, matchRes, ballsRes, lbRes, chatRes] = await Promise.allSettled([
          apiRequest<{ aiConfigured: boolean; dbMode: string }>('/api/health'),
          apiRequest<{ match: MatchSummary }>(`/api/matches/${matchId}`),
          apiRequest<{ balls: BallRecord[]; lastSeq: number }>(`/api/matches/${matchId}/balls?since=0&limit=120`),
          apiRequest<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard?limit=25'),
          apiRequest<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat?limit=60`),
        ]);

        if (!active) return;

        if (health.status === 'fulfilled') {
          const h = health.value as { aiConfigured: boolean; dbMode: string; dbConnected?: boolean };
          setAiConfigured(Boolean(h.aiConfigured));
          setDbMode(h.dbConnected === false ? 'disconnected' : (h.dbMode || 'mongodb'));
        } else {
          setDbMode('backend-offline');
        }
        if (matchRes.status === 'fulfilled') {
          setMatch(matchRes.value.match);
          setError(null);
          setIsCachedOffline(false);
          setOfflineSavedAt(writeOfflineSnapshot(matchId, { match: matchRes.value.match }));
        } else {
          const cached = readOfflineSnapshot(matchId);
          if (cached?.match) {
            setMatch(cached.match);
            if (cached.scorecard) setScorecard(cached.scorecard);
            setIsCachedOffline(true);
            setOfflineSavedAt(cached.savedAt);
            setError(null);
          } else {
            setError('Backend API (localhost:4000) is unreachable — MongoDB not connected. Configure backend/.env with MONGODB_URI and start npm run dev:backend.');
          }
        }
        if (ballsRes.status === 'fulfilled' && Array.isArray(ballsRes.value.balls)) {
          const initialBalls = ballsRes.value.balls.slice().sort((a, b) => b.seq - a.seq);
          for (const b of initialBalls) {
            seenSeqRef.current.add(b.seq);
          }
          setBalls((prev) => {
            const bySeq = new Map<number, BallRecord>();
            for (const b of [...initialBalls, ...prev]) bySeq.set(b.seq, b);
            return Array.from(bySeq.values()).sort((a, b) => b.seq - a.seq).slice(0, 120);
          });
          if (ballsRes.value.lastSeq > 0) {
            setLastSeq((prev) => Math.max(prev, ballsRes.value.lastSeq));
          }
        }
        if (lbRes.status === 'fulfilled') setLeaderboard(lbRes.value.leaderboard);
        if (chatRes.status === 'fulfilled') setChatMessages(chatRes.value.messages);
      } finally {
        if (active) setLoading(false);
      }
    }

    init();
    refreshScorecard();
    refreshIntelligence();
    refreshCommunity();

    const wsClient = new CricketWsClient(
      matchId,
      {
        onStatus: (status, meta) => {
          if (!active) return;
          setWsStatus(status);
          if (meta) {
            setWsMeta((prev) => ({ ...prev, ...meta }));
            if (typeof meta.lastSeq === 'number') {
              setLastSeq((prev) => Math.max(prev, meta.lastSeq!));
            }
          }
        },
        onBall: (frame) => {
          if (!active) return;
          if (seenSeqRef.current.has(frame.seq)) return;
          seenSeqRef.current.add(frame.seq);

          // Batch replayed WS bursts into ONE state update instead of 1,000 full-app re-renders!
          if (frame.replayed) {
            replayBatchRef.current.push(frame.ball);
            if (frame.seq > replayMaxSeqRef.current) replayMaxSeqRef.current = frame.seq;
            if (replayFlushTimerRef.current === null) {
              replayFlushTimerRef.current = window.setTimeout(flushReplayBatch, 120);
            }
            return;
          }

          setLastSeq((prev) => Math.max(prev, frame.seq));
          setBalls((prev) => {
            if (prev.length > 0 && frame.ball.seq > prev[0].seq) {
              return prev.length >= 200 ? [frame.ball, ...prev.slice(0, 199)] : [frame.ball, ...prev];
            }
            return [frame.ball, ...prev].sort((a, b) => b.seq - a.seq).slice(0, 200);
          });
          if (frame.summary) {
            setMatch(frame.summary);
          } else {
            refreshMatch();
          }
          refreshScorecard();
          refreshIntelligence();
        },
        onCommentaryUpdate: (frame) => {
          if (!active) return;
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === frame.seq
                ? {
                    ...b,
                    commentary: frame.commentary,
                    commentarySource: frame.commentarySource,
                    aiStatus: frame.aiStatus,
                  }
                : b
            )
          );
        },
        onChatMessage: (msg) => {
          if (!active) return;
          appendChatMessage(msg);
        },
        onChatReaction: (frame) => {
          if (!active) return;
          updateMessageReactions(frame.messageId, frame.reactions);
        },
        onPollUpdate: (frame) => {
          if (!active) return;
          upsertPoll(frame.poll);
        },
        onPredictionsSettled: (frame) => {
          if (!active) return;
          if (frame.leaderboard) {
            setLeaderboard(frame.leaderboard);
          }
        },
        onMatchReset: (frame) => {
          if (!active) return;
          if (frame.summary) setMatch(frame.summary);
          refreshScorecard();
          refreshIntelligence();
        },
        onStageDirectorUpdate: () => {
          if (!active) return;
          setStageDirectorTick((t) => t + 1);
        },
      },
      0
    );

    clientRef.current = wsClient;
    wsClient.connect();

    return () => {
      active = false;
      if (replayFlushTimerRef.current !== null) {
        window.clearTimeout(replayFlushTimerRef.current);
        replayFlushTimerRef.current = null;
      }
      wsClient.disconnect();
      clientRef.current = null;
    };
  }, [matchId, appendChatMessage, updateMessageReactions, upsertPoll, refreshMatch, refreshScorecard, refreshIntelligence, refreshCommunity]);

  // Track browser online/offline state for PWA offline scorecard banner
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOnline(true);
      refreshMatch();
      refreshScorecard();
    };
    const handleOffline = () => {
      setIsOnline(false);
      const cached = readOfflineSnapshot(matchId);
      if (cached?.scorecard) {
        setScorecard((prev) => prev ?? cached.scorecard ?? null);
        setIsCachedOffline(true);
        setOfflineSavedAt(cached.savedAt);
      }
      if (cached?.match) {
        setMatch((prev) => prev ?? cached.match ?? null);
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [matchId, refreshMatch, refreshScorecard]);

  // Refresh derived views after initial replay settles
  useEffect(() => {
    if (wsStatus === 'live') {
      flushReplayBatch();
      refreshMatch();
      refreshScorecard();
      refreshIntelligence();
      refreshCommunity();
    }
  }, [wsStatus, flushReplayBatch, refreshMatch, refreshScorecard, refreshIntelligence, refreshCommunity]);

  const reconnectWs = useCallback(() => {
    if (clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current.connect();
    }
  }, []);

  const contextValue = useMemo<MatchContextValue>(
    () => ({
      matchId,
      match,
      scorecard,
      intelligence,
      balls,
      chatMessages,
      polls,
      onlineFans,
      leaderboard,
      wsStatus,
      wsMeta,
      lastSeq,
      loading,
      error,
      aiConfigured,
      dbMode,
      isOnline,
      isCachedOffline,
      offlineSavedAt,
      stageDirectorTick,
      refreshMatch,
      refreshScorecard,
      refreshIntelligence,
      refreshLeaderboard,
      refreshChat,
      refreshCommunity,
      appendChatMessage,
      updateMessageReactions,
      upsertPoll,
      reconnectWs,
    }),
    [
      matchId,
      match,
      scorecard,
      intelligence,
      balls,
      chatMessages,
      polls,
      onlineFans,
      leaderboard,
      wsStatus,
      wsMeta,
      lastSeq,
      loading,
      error,
      aiConfigured,
      dbMode,
      isOnline,
      isCachedOffline,
      offlineSavedAt,
      stageDirectorTick,
      refreshMatch,
      refreshScorecard,
      refreshIntelligence,
      refreshLeaderboard,
      refreshChat,
      refreshCommunity,
      appendChatMessage,
      updateMessageReactions,
      upsertPoll,
      reconnectWs,
    ]
  );

  return (
    <MatchContext.Provider value={contextValue}>
      {children}
    </MatchContext.Provider>
  );
}

export function useMatch() {
  const ctx = useContext(MatchContext);
  if (!ctx) throw new Error('useMatch must be used inside MatchProvider');
  return ctx;
}
