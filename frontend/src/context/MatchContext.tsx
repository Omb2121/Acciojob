import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { apiRequest } from '../lib/api';
import { CricketWsClient } from '../lib/wsClient';
import type { BallRecord, ChatMessage, LeaderboardEntry, MatchSummary, ScorecardData, WsStatus } from '../types';

interface MatchContextValue {
  matchId: string;
  match: MatchSummary | null;
  scorecard: ScorecardData | null;
  balls: BallRecord[];
  chatMessages: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  wsStatus: WsStatus;
  wsMeta: { attempt?: number; lastSeq?: number; replayed?: number };
  lastSeq: number;
  loading: boolean;
  error: string | null;
  aiConfigured: boolean;
  dbMode: string;
  refreshMatch: () => Promise<void>;
  refreshScorecard: () => Promise<void>;
  refreshLeaderboard: () => Promise<void>;
  refreshChat: () => Promise<void>;
  appendChatMessage: (msg: ChatMessage) => void;
  reconnectWs: () => void;
}

const MatchContext = createContext<MatchContextValue | undefined>(undefined);

export function MatchProvider({ children, matchId = 'demo' }: { children: React.ReactNode; matchId?: string }) {
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [wsStatus, setWsStatus] = useState<WsStatus>('connecting');
  const [wsMeta, setWsMeta] = useState<{ attempt?: number; lastSeq?: number; replayed?: number }>({});
  const [lastSeq, setLastSeq] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [dbMode, setDbMode] = useState('checking');

  const clientRef = useRef<CricketWsClient | null>(null);
  const seenSeqRef = useRef<Set<number>>(new Set());

  const refreshMatch = useCallback(async () => {
    try {
      const data = await apiRequest<{ match: MatchSummary }>(`/api/matches/${matchId}`);
      setMatch(data.match);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach match API');
    }
  }, [matchId]);

  const refreshScorecard = useCallback(async () => {
    try {
      const data = await apiRequest<ScorecardData>(`/api/matches/${matchId}/scorecard`);
      setScorecard(data);
    } catch {
      // keep existing scorecard on transient error
    }
  }, [matchId]);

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
        } else {
          setError('Backend API (localhost:4000) is unreachable — MongoDB not connected. Configure backend/.env with MONGODB_URI and start npm run dev:backend.');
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

    const wsClient = new CricketWsClient(
      matchId,
      {
        onStatus: (status, meta) => {
          if (!active) return;
          setWsStatus(status);
          if (meta) {
            setWsMeta(meta);
            if (typeof meta.lastSeq === 'number') {
              setLastSeq((prev) => Math.max(prev, meta.lastSeq!));
            }
          }
        },
        onBall: (frame) => {
          if (!active) return;
          if (seenSeqRef.current.has(frame.seq)) return;
          seenSeqRef.current.add(frame.seq);
          setLastSeq((prev) => Math.max(prev, frame.seq));
          setBalls((prev) => {
            const next = [frame.ball, ...prev].sort((a, b) => b.seq - a.seq);
            return next.slice(0, 120);
          });
          if (frame.summary) {
            setMatch(frame.summary);
          } else if (!frame.replayed) {
            refreshMatch();
          }
          if (!frame.replayed) {
            refreshScorecard();
          }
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
        },
      },
      0
    );

    clientRef.current = wsClient;
    wsClient.connect();

    return () => {
      active = false;
      wsClient.disconnect();
      clientRef.current = null;
    };
  }, [matchId, appendChatMessage, refreshMatch, refreshScorecard]);

  // Periodically refresh match summary/scorecard after initial replay settles
  useEffect(() => {
    if (wsStatus === 'live') {
      refreshMatch();
      refreshScorecard();
    }
  }, [wsStatus, refreshMatch, refreshScorecard]);

  const reconnectWs = useCallback(() => {
    if (clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current.connect();
    }
  }, []);

  return (
    <MatchContext.Provider
      value={{
        matchId,
        match,
        scorecard,
        balls,
        chatMessages,
        leaderboard,
        wsStatus,
        wsMeta,
        lastSeq,
        loading,
        error,
        aiConfigured,
        dbMode,
        refreshMatch,
        refreshScorecard,
        refreshLeaderboard,
        refreshChat,
        appendChatMessage,
        reconnectWs,
      }}
    >
      {children}
    </MatchContext.Provider>
  );
}

export function useMatch() {
  const ctx = useContext(MatchContext);
  if (!ctx) throw new Error('useMatch must be used inside MatchProvider');
  return ctx;
}
