import assert from 'node:assert/strict';
import { WebSocket } from 'ws';

const API_URL = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
const WS_URL = API_URL.replace(/^http/, 'ws');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPassword123!';

async function jsonReq(path, options = {}) {
  const { token, body, ...rest } = options;
  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...rest.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log(`[contract] Target: ${API_URL}`);

  // 1. Health
  const health = await jsonReq('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  console.log('✓ GET /api/health');

  // 2. Signup forces role='fan' even if role='admin' is sent
  const fanEmail = `fan_${Date.now()}@test.local`;
  const signup = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: {
      email: fanEmail,
      password: 'Password123!',
      name: 'Contract Fan',
      role: 'admin',
    },
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.data.token);
  assert.equal(signup.data.user.role, 'fan');
  const fanToken = signup.data.token;

  const loginFan = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: fanEmail, password: 'Password123!' },
  });
  assert.equal(loginFan.status, 200);
  assert.ok(loginFan.data.token);

  const loginAdmin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  assert.equal(loginAdmin.status, 200);
  assert.equal(loginAdmin.data.user.role, 'admin');
  const adminToken = loginAdmin.data.token;
  console.log('✓ Auth signup (forced fan) & login (fan + admin)');

  // 3. Simulate RBAC (401, 403, 201)
  const unauthSim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    body: {},
  });
  assert.equal(unauthSim.status, 401);

  const fanSim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    token: fanToken,
    body: {},
  });
  assert.equal(fanSim.status, 403);

  const adminSim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    token: adminToken,
    body: { runsBatter: 4, extraType: 'none' },
  });
  assert.equal(adminSim.status, 201);
  const simSeq = adminSim.data.ball.seq;
  assert.ok(Number.isInteger(simSeq) && simSeq > 0);
  console.log(`✓ Admin-only /simulate (401 / 403 / 201 seq=${simSeq})`);

  // 4. Matches & HTTP since replay
  const matches = await jsonReq('/api/matches');
  assert.equal(matches.status, 200);
  const demo = matches.data.matches.find((m) => m.id === 'demo');
  assert.ok(demo);

  const sinceSeq = Math.max(0, simSeq - 2);
  const replay = await jsonReq(`/api/matches/demo/balls?since=${sinceSeq}`);
  assert.equal(replay.status, 200);
  assert.ok(replay.data.balls.every((b) => b.seq > sinceSeq));
  console.log('✓ GET /api/matches & /balls?since=');

  // 5. WebSocket replay + live ball
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${sinceSeq}`);
    const seenSeqs = [];
    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error('WS replay timed out'));
    }, 8000);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        assert.ok(Number.isInteger(msg.seq) && msg.seq > sinceSeq);
        if (seenSeqs.length > 0) {
          assert.ok(msg.seq > seenSeqs[seenSeqs.length - 1]);
        }
        seenSeqs.push(msg.seq);
        if (msg.seq >= simSeq) {
          clearTimeout(timeout);
          ws.close();
          resolve();
        }
      }
    });
    ws.on('error', reject);
  });
  console.log('✓ WS /ws?matchId=demo&since= ordered replay');

  // 6. Predictions lock, duplicate, and leaderboard privacy
  const currentInnings = demo.innings;
  const startedOver = adminSim.data.ball.over;
  const lockedPred = await jsonReq('/api/matches/demo/predictions', {
    method: 'POST',
    token: fanToken,
    body: { innings: currentInnings, over: startedOver, bucket: '6-10' },
  });
  assert.equal(lockedPred.status, 409);

  if (startedOver < demo.oversLimit) {
    const openOver = demo.oversLimit;
    const okPred = await jsonReq('/api/matches/demo/predictions', {
      method: 'POST',
      token: fanToken,
      body: { innings: currentInnings, over: openOver, bucket: '6-10' },
    });
    assert.equal(okPred.status, 201);

    const dupPred = await jsonReq('/api/matches/demo/predictions', {
      method: 'POST',
      token: fanToken,
      body: { innings: currentInnings, over: openOver, bucket: '11+' },
    });
    assert.equal(dupPred.status, 409);
  }

  const lb = await jsonReq('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  for (const entry of lb.data.leaderboard) {
    assert.equal(entry.email, undefined);
  }
  console.log('✓ Predictions lock/duplicate (409) & email-free leaderboard');

  // 7. Chat moderation (422) & rate limit (5 in 10s -> 429)
  const abuse = await jsonReq('/api/matches/demo/chat', {
    method: 'POST',
    token: fanToken,
    body: { text: 'I will kill the umpire right now' },
  });
  assert.equal(abuse.status, 422);

  for (let i = 1; i <= 5; i += 1) {
    const okChat = await jsonReq('/api/matches/demo/chat', {
      method: 'POST',
      token: fanToken,
      body: { text: `Great shot #${i}!` },
    });
    assert.equal(okChat.status, 201);
  }

  const limitedChat = await jsonReq('/api/matches/demo/chat', {
    method: 'POST',
    token: fanToken,
    body: { text: 'Message 6 in burst' },
  });
  assert.equal(limitedChat.status, 429);
  console.log('✓ Chat moderation (422) & sliding-window rate limit (5/10s -> 429)');

  // 8. Ask the match (grounded + out-of-scope refusal)
  const askTop = await jsonReq('/api/matches/demo/ask', {
    method: 'POST',
    body: { question: 'Who is the top scorer?' },
  });
  assert.equal(askTop.status, 200);
  assert.ok(typeof askTop.data.answer === 'string' && askTop.data.answer.length > 5);

  const askWeather = await jsonReq('/api/matches/demo/ask', {
    method: 'POST',
    body: { question: 'What is the weather forecast today?' },
  });
  assert.equal(askWeather.status, 200);
  assert.match(askWeather.data.answer, /cannot|only|match data/i);
  console.log('✓ Ask the match grounded answer & out-of-scope refusal');

  console.log('\nALL CONTRACT CHECKS PASSED');
}

run().catch((err) => {
  console.error('[contract] FAILED:', err);
  process.exit(1);
});
