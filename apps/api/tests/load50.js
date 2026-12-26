import assert from 'node:assert/strict';
import { WebSocket } from 'ws';

const API_URL = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
const WS_URL = API_URL.replace(/^http/, 'ws');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPassword123!';
const CLIENT_COUNT = 50;

async function run() {
  console.log(`[load50] Connecting ${CLIENT_COUNT} WS clients to ${WS_URL}/ws?matchId=demo`);

  const loginRes = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const loginData = await loginRes.json();
  assert.equal(loginRes.status, 200, 'Admin login failed');
  const adminToken = loginData.token;

  const detailRes = await fetch(`${API_URL}/api/matches/demo`);
  const detail = await detailRes.json();
  const baseSeq = detail.match.lastSeq;

  const sockets = [];
  const arrivalTimes = new Map();

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${baseSeq}`);
        sockets.push(ws);
        ws.once('open', resolve);
        ws.once('error', reject);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ball' && msg.seq > baseSeq) {
            if (!arrivalTimes.has(msg.seq)) {
              arrivalTimes.set(msg.seq, []);
            }
            arrivalTimes.get(msg.seq).push({ idx, at: Date.now() });
          }
        });
      }),
    ),
  );

  const sentAt = Date.now();
  const simRes = await fetch(`${API_URL}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ runsBatter: 6, extraType: 'none' }),
  });
  const simData = await simRes.json();
  assert.equal(simRes.status, 201, 'Admin simulate failed');
  const targetSeq = simData.ball.seq;

  await new Promise((resolve, reject) => {
    const deadline = setTimeout(() => {
      const got = arrivalTimes.get(targetSeq)?.length || 0;
      reject(
        new Error(
          `Timed out waiting for 50/50 clients on seq=${targetSeq} (got ${got})`,
        ),
      );
    }, 3000);

    const check = setInterval(() => {
      const list = arrivalTimes.get(targetSeq) || [];
      if (list.length >= CLIENT_COUNT) {
        clearInterval(check);
        clearTimeout(deadline);
        resolve();
      }
    }, 15);
  });

  const times = arrivalTimes.get(targetSeq).map((item) => item.at - sentAt);
  const maxLatencyMs = Math.max(...times);
  console.log(
    `✓ 50/50 clients received seq=${targetSeq} (max fan-out latency: ${maxLatencyMs} ms)`,
  );
  assert.ok(maxLatencyMs < 1000, `Expected <1000ms fan-out, got ${maxLatencyMs}ms`);

  for (const ws of sockets) {
    ws.close();
  }

  // Reconnect replay check
  const replaySince = Math.max(0, targetSeq - 3);
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${replaySince}`);
    const replayed = [];
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('Reconnect replay timed out'));
    }, 5000);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        replayed.push(msg.seq);
        if (msg.seq >= targetSeq) {
          clearTimeout(timer);
          ws.close();
          assert.ok(replayed.includes(targetSeq));
          resolve();
        }
      }
    });
    ws.on('error', reject);
  });

  console.log(`✓ Reconnect replay since=${replaySince} verified`);
}

run().catch((err) => {
  console.error('[load50] FAILED:', err);
  process.exit(1);
});
