import { getWsBase } from './api';
import type { BallRecord, ChatMessage, LeaderboardEntry, MatchSummary, PollRecord, WsStatus } from '../types';

export interface WsCallbacks {
  onStatus: (
    status: WsStatus,
    meta?: {
      attempt?: number;
      lastSeq?: number;
      replayed?: number;
      buffered?: number;
      since?: number;
      highWaterMark?: number;
      reconnectCount?: number;
    }
  ) => void;
  onBall: (frame: { type: 'ball'; seq: number; replayed?: boolean; ball: BallRecord; summary?: MatchSummary | null }) => void;
  onCommentaryUpdate: (frame: { seq: number; commentary: string; commentarySource: 'gemini' | 'fallback'; aiStatus: 'completed' | 'failed' }) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onChatReaction?: (frame: { messageId: string; reactions: Record<string, number> }) => void;
  onPollUpdate?: (frame: { poll: PollRecord }) => void;
  onPredictionsSettled: (frame: { innings: number; overNumber: number; actualRuns: number; settledCount: number; leaderboard: LeaderboardEntry[] }) => void;
  onMatchReset: (frame: { seasonRound: number; lastSeq: number; summary: MatchSummary }) => void;
  onStageDirectorUpdate?: (frame: { matchId: string; active: unknown; history: unknown[] }) => void;
}

/**
 * Reconnect-safe WebSocket client with monotonic `since` cursor,
 * deduplication by seq, and exponential backoff recovery.
 */
export class CricketWsClient {
  private matchId: string;
  private callbacks: WsCallbacks;
  private ws: WebSocket | null = null;
  private lastSeq = 0;
  private attempt = 0;
  private reconnectCount = 0;
  private closedManually = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastActivityAt = 0;

  constructor(matchId: string, callbacks: WsCallbacks, initialSince = 0) {
    this.matchId = matchId;
    this.callbacks = callbacks;
    this.lastSeq = initialSince;
  }

  connect() {
    this.closedManually = false;
    this._openSocket();
  }

  private _openSocket() {
    if (this.closedManually) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const url = `${getWsBase()}?matchId=${encodeURIComponent(this.matchId)}&since=${this.lastSeq}`;
    this.callbacks.onStatus(this.attempt > 0 ? 'reconnecting' : 'connecting', {
      attempt: this.attempt,
      lastSeq: this.lastSeq,
    });

    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.attempt = 0;
      this.lastActivityAt = Date.now();
      this.callbacks.onStatus('replaying', { lastSeq: this.lastSeq });
      this._startPing();
    };

    socket.onmessage = (event) => {
      this.lastActivityAt = Date.now();
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'ball' && Number.isInteger(msg.seq)) {
          if (msg.seq <= this.lastSeq) return; // client-side dedupe safety net
          this.lastSeq = msg.seq;
          this.callbacks.onBall(msg);
        } else if (msg.type === 'sync_complete') {
          if (Number.isInteger(msg.lastSeq) && msg.lastSeq > this.lastSeq) {
            this.lastSeq = msg.lastSeq;
          }
          this.callbacks.onStatus('live', {
            lastSeq: this.lastSeq,
            replayed: msg.replayedCount || 0,
            buffered: msg.bufferedCount || 0,
            since: msg.since ?? 0,
            highWaterMark: msg.highWaterMark ?? this.lastSeq,
            reconnectCount: this.reconnectCount,
          });
        } else if (msg.type === 'commentary_update') {
          this.callbacks.onCommentaryUpdate(msg);
        } else if (msg.type === 'chat' && msg.message) {
          this.callbacks.onChatMessage(msg.message);
        } else if (msg.type === 'chat_reaction' && msg.messageId) {
          this.callbacks.onChatReaction?.(msg);
        } else if (msg.type === 'poll_update' && msg.poll) {
          this.callbacks.onPollUpdate?.(msg);
        } else if (msg.type === 'predictions_settled') {
          this.callbacks.onPredictionsSettled(msg);
        } else if (msg.type === 'match_round_reset') {
          this.callbacks.onMatchReset(msg);
        } else if (msg.type === 'stage_director_update') {
          this.callbacks.onStageDirectorUpdate?.(msg);
        }
      } catch {
        // Ignore malformed frames
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect scheduling
    };

    socket.onclose = () => {
      if (this.ws !== socket) return; // ignore stale socket closed during manual reconnect
      this._stopPing();
      if (this.closedManually) {
        this.callbacks.onStatus('offline', { lastSeq: this.lastSeq });
        return;
      }
      this.attempt += 1;
      this.reconnectCount += 1;
      const delay = Math.min(10_000, 600 * Math.pow(1.6, this.attempt - 1));
      this.callbacks.onStatus('reconnecting', {
        attempt: this.attempt,
        lastSeq: this.lastSeq,
        reconnectCount: this.reconnectCount,
      });
      this.reconnectTimer = window.setTimeout(() => this._openSocket(), delay);
    };
  }

  private _startPing() {
    this._stopPing();
    this.pingTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      // Detect half-open silent network drops (no pong/frame for > 45s) and force reconnect
      if (this.lastActivityAt > 0 && Date.now() - this.lastActivityAt > 45_000) {
        this.ws.close();
        return;
      }
      this.ws.send(JSON.stringify({ type: 'ping' }));
    }, 20_000);
  }

  private _stopPing() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  getLastSeq() {
    return this.lastSeq;
  }

  disconnect() {
    this.closedManually = true;
    this._stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      if (socket.readyState === WebSocket.CONNECTING) {
        // Avoid browser console error during React StrictMode double-mount cleanup
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.onopen = () => socket.close();
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    }
  }
}
