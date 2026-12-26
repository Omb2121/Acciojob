import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';

/**
 * Raw WebSocket hub mounted at /ws?matchId=demo&since=0
 *
 * Implements RACE-SAFE ordered replay:
 *  1. Synchronously register the client in `mode = 'buffering'` before any async DB read.
 *  2. Any live ball/event broadcast during replay is pushed into `client.buffer`.
 *  3. Query MongoDB for all balls with `seq > since`, sorted ascending by `seq`.
 *  4. Send replayed balls in strict ascending order, tracking `lastSentSeq`.
 *  5. Synchronously sort & flush `client.buffer`, deduplicating any `seq <= lastSentSeq`.
 *  6. Emit `{ type: 'sync_complete', matchId, lastSeq, replayedCount, bufferedCount }` and switch to `mode = 'live'`.
 */
export class CricketWsHub {
  constructor() {
    this.wss = null;
    this.rooms = new Map(); // matchId -> Set<clientState>
    this.heartbeatTimer = null;
    this.totalConnections = 0;
    this.replaysServed = 0;
    this.bufferedFramesFlushed = 0;
    this.broadcastsSent = 0;
    this.lastBroadcastAt = null;
  }

  attach(httpServer, { path = '/ws' } = {}) {
    if (this.wss) return this.wss;

    this.wss = new WebSocketServer({
      server: httpServer,
      path,
      maxPayload: 64 * 1024, // protect server from oversized client frames
      perMessageDeflate: false, // eliminate zlib CPU tail spikes during 50-client broadcasts
    });

    this.wss.on('connection', (ws, req) => {
      this._handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const ws of this.wss.clients) {
        if (ws.isAlive === false) {
          ws.terminate();
          continue;
        }
        ws.isAlive = false;
        try {
          ws.ping();
        } catch {
          // ignore
        }
      }
    }, 30_000);

    return this.wss;
  }

  _getRoom(matchId) {
    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    return this.rooms.get(matchId);
  }

  _safeSend(ws, payload, preSerialized = null) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(preSerialized !== null ? preSerialized : JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  async _handleConnection(ws, req) {
    let rawMatchId = 'demo';
    let rawSince = '0';
    try {
      const url = new URL(req.url || '/ws', 'http://localhost');
      rawMatchId = (url.searchParams.get('matchId') || 'demo').trim();
      rawSince = url.searchParams.get('since') ?? '0';
    } catch {
      rawMatchId = 'demo';
      rawSince = '0';
    }
    // Sanitize room identifier to prevent unbounded room-key abuse
    const matchId = /^[a-zA-Z0-9_-]{1,64}$/.test(rawMatchId) ? rawMatchId : 'demo';
    const parsedSince = Number.parseInt(rawSince, 10);
    const since = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    ws.isAlive = true;
    // Disable Nagle coalescing so ball frames leave the kernel immediately (<10ms local, low tail over TLS)
    ws._socket?.setNoDelay?.(true);
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    // STEP 1: Synchronously register in buffering mode BEFORE any await!
    const clientState = {
      ws,
      matchId,
      mode: 'buffering',
      buffer: [],
      lastSentSeq: since,
      connectedAt: Date.now(),
    };

    const room = this._getRoom(matchId);
    room.add(clientState);
    this.totalConnections += 1;

    ws.on('close', (code) => {
      room.delete(clientState);
      if (room.size === 0) this.rooms.delete(matchId);
      if (process.env.NODE_ENV !== 'test') {
        console.log(`[WS] Client disconnected matchId=${matchId} code=${code} remaining=${room.size}`);
      }
    });

    ws.on('error', (err) => {
      room.delete(clientState);
      if (room.size === 0) this.rooms.delete(matchId);
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[WS] Client error matchId=${matchId}: ${err.message}`);
      }
    });

    if (process.env.NODE_ENV !== 'test') {
      console.log(`[WS] Client connected matchId=${matchId} since=${since} roomSize=${room.size}`);
    }

    ws.on('message', (raw) => {
      ws.isAlive = true;
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'ping') {
          this._safeSend(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    // STEP 2 & 3: Replay persisted balls strictly > since in ascending seq order (bounded window).
    // On initial join (since === 0), take the LATEST 1,000 balls and reverse to ascending so there is
    // never a gap between the replay high-water mark and the live edge on long-running matches.
    try {
      let missedBalls;
      if (since === 0) {
        const latestQuery = Ball.find({ matchId }).sort({ seq: -1 });
        const hasLimit = typeof latestQuery.limit === 'function';
        const rows = hasLimit ? await latestQuery.limit(1000).lean() : await latestQuery.lean();
        missedBalls = rows.slice().sort((a, b) => a.seq - b.seq);
      } else {
        const catchupQuery = Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 });
        missedBalls = typeof catchupQuery.limit === 'function'
          ? await catchupQuery.limit(1000).lean()
          : await catchupQuery.lean();
      }

      if (ws.readyState !== WebSocket.OPEN) return;

      // STEP 3: Replay persisted balls strictly > since in ascending seq order,
      // tracking an explicit replay high-water mark before draining the live buffer.
      let replayedCount = 0;
      const highWaterMark = missedBalls.length
        ? missedBalls[missedBalls.length - 1].seq
        : since;

      for (const ball of missedBalls) {
        const payload = {
          type: 'ball',
          seq: ball.seq,
          matchId: ball.matchId,
          replayed: true,
          ball,
          score: ball.scoreSnapshot,
        };
        if (this._safeSend(ws, payload)) {
          if (ball.seq > clientState.lastSentSeq) {
            clientState.lastSentSeq = ball.seq;
          }
          replayedCount += 1;
        }
      }

      // STEP 4: Synchronously flush buffered live events, deduplicating by seq
      let bufferedCount = 0;
      const buffered = clientState.buffer;
      clientState.buffer = [];

      // Ball events sorted ascending by seq; non-ball events preserved in arrival order after
      const ballFrames = buffered
        .filter((f) => f.type === 'ball')
        .sort((a, b) => a.seq - b.seq);
      const otherFrames = buffered.filter((f) => f.type !== 'ball');

      for (const frame of ballFrames) {
        if (frame.seq <= clientState.lastSentSeq) continue; // dedupe overlap
        if (this._safeSend(ws, frame)) {
          clientState.lastSentSeq = frame.seq;
          bufferedCount += 1;
        }
      }

      for (const frame of otherFrames) {
        this._safeSend(ws, frame);
        bufferedCount += 1;
      }

      // STEP 5: Notify client & switch atomically to live mode
      this.replaysServed += replayedCount;
      this.bufferedFramesFlushed += bufferedCount;
      clientState.mode = 'live';
      this._safeSend(ws, {
        type: 'sync_complete',
        matchId,
        since,
        highWaterMark,
        lastSeq: clientState.lastSentSeq,
        replayedCount,
        bufferedCount,
      });
    } catch (err) {
      clientState.mode = 'live';
      this._safeSend(ws, {
        type: 'error',
        message: 'Failed to replay match history',
        detail: err.message,
      });
    }
  }

  /**
   * Broadcasts a persisted ball event.
   * Every ball message ALWAYS carries top-level `type: "ball"` and integer `seq`.
   */
  broadcastBall(matchId, ballDoc, matchSummary = null) {
    const intSeq = Number(ballDoc?.seq);
    if (!Number.isInteger(intSeq) || intSeq < 1) {
      throw new Error(`Invalid ball seq for WebSocket broadcast: ${ballDoc?.seq}`);
    }

    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return 0;

    const frame = {
      type: 'ball',
      seq: intSeq,
      matchId,
      replayed: false,
      broadcastAt: Date.now(),
      ball: ballDoc,
      score: ballDoc.scoreSnapshot,
      summary: matchSummary,
    };

    // Pre-serialize once per broadcast instead of once per connected client
    const serialized = JSON.stringify(frame);

    let delivered = 0;
    for (const client of room) {
      if (client.mode === 'buffering') {
        client.buffer.push(frame);
        continue;
      }
      if (intSeq <= client.lastSentSeq) continue;
      if (this._safeSend(client.ws, frame, serialized)) {
        client.lastSentSeq = intSeq;
        delivered += 1;
      }
    }
    if (delivered > 0) {
      this.broadcastsSent += delivered;
      this.lastBroadcastAt = new Date().toISOString();
    }
    return delivered;
  }

  /**
   * Broadcasts non-ball realtime events (commentary_update, chat, match_reset, leaderboard_update).
   */
  broadcastEvent(matchId, frame) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return 0;

    const serialized = JSON.stringify(frame);
    let delivered = 0;
    for (const client of room) {
      if (client.mode === 'buffering') {
        client.buffer.push(frame);
        continue;
      }
      if (this._safeSend(client.ws, frame, serialized)) {
        delivered += 1;
      }
    }
    return delivered;
  }

  getStats() {
    const roomSizes = {};
    let activeClients = 0;
    for (const [matchId, set] of this.rooms.entries()) {
      roomSizes[matchId] = set.size;
      activeClients += set.size;
    }
    return {
      activeClients,
      totalConnections: this.totalConnections,
      replaysServed: this.replaysServed,
      bufferedFramesFlushed: this.bufferedFramesFlushed,
      broadcastsSent: this.broadcastsSent,
      lastBroadcastAt: this.lastBroadcastAt,
      rooms: roomSizes,
    };
  }

  async close() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      for (const ws of this.wss.clients) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      await new Promise((resolve) => this.wss.close(() => resolve()));
      this.wss = null;
    }
    this.rooms.clear();
  }
}

export const wsHub = new CricketWsHub();
