import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

/**
 * Krikbuzz Live — 50-Client WebSocket Load Test (k6)
 *
 * Usage:
 *   k6 run load-test/ws-50-clients.js
 *   k6 run -e WS_URL=wss://your-render-backend.onrender.com/ws load-test/ws-50-clients.js
 */
export const options = {
  vus: 50,
  duration: '30s',
  thresholds: {
    ws_connecting: ['p(95)<1500'],
    krikbuzz_delivery_latency_ms: ['p(95)<1000'],
    krikbuzz_order_errors: ['count==0'],
    checks: ['rate>0.99'],
  },
};

const ballEventsReceived = new Counter('krikbuzz_ball_events');
const syncLatency = new Trend('krikbuzz_sync_ms');
const deliveryLatency = new Trend('krikbuzz_delivery_latency_ms');
const orderErrors = new Counter('krikbuzz_order_errors');

const WS_URL = __ENV.WS_URL || 'ws://127.0.0.1:4000/ws';
const MATCH_ID = __ENV.MATCH_ID || 'demo';

export default function () {
  const startedAt = Date.now();
  let lastSeq = 0;
  let synced = false;

  const url = `${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=0`;
  const res = ws.connect(url, {}, function (socket) {
    socket.on('open', function () {
      // keep connection open to observe ordered replay + live broadcasts
    });

    socket.on('message', function (raw) {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      if (msg.type === 'ball') {
        ballEventsReceived.add(1);
        if (msg.replayed === false && typeof msg.broadcastAt === 'number') {
          deliveryLatency.add(Math.max(0, Date.now() - msg.broadcastAt));
        }
        const validContract = Number.isInteger(msg.seq) && msg.seq > lastSeq;
        if (!validContract) {
          orderErrors.add(1);
        }
        check(msg, {
          'ball has top-level type:"ball"': (m) => m.type === 'ball',
          'ball has integer seq': (m) => Number.isInteger(m.seq),
          'seq strictly increasing': (m) => m.seq > lastSeq,
        });
        if (Number.isInteger(msg.seq) && msg.seq > lastSeq) {
          lastSeq = msg.seq;
        }
      } else if (msg.type === 'sync_complete' && !synced) {
        synced = true;
        syncLatency.add(Date.now() - startedAt);
        check(msg, {
          'sync_complete received': (m) => m.type === 'sync_complete',
        });
      }
    });

    socket.on('error', function (e) {
      console.error('WS error:', e.error());
    });

    // Hold open for 20s to collect live balls after replay
    socket.setTimeout(function () {
      socket.close();
    }, 20000);
  });

  check(res, {
    'WS upgrade status 101': (r) => r && r.status === 101,
  });

  sleep(1);
}
