import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

vi.mock('../../src/services/matchService.js', () => ({
  getMatchDetail: vi.fn(async (matchId) => ({
    match: { id: matchId, lastSeq: 4 },
    balls: [],
  })),
  getBallsSince: vi.fn(async (matchId, since) => {
    const all = [
      { type: 'ball', matchId, seq: 1 },
      { type: 'ball', matchId, seq: 2 },
      { type: 'ball', matchId, seq: 3 },
      { type: 'ball', matchId, seq: 4 },
    ];
    return all.filter((b) => b.seq > since);
  }),
}));

import { attachWebSocketHub } from '../../src/ws/hub.js';
import { publishMatchEvent } from '../../src/services/eventBus.js';

describe('WebSocket hub & lossless replay', () => {
  let server;
  let wss;

  afterEach(async () => {
    if (wss) wss.close();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('replays missed balls since=<seq> in order and streams subsequent live balls without duplicates', async () => {
    server = http.createServer();
    wss = attachWebSocketHub(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const received = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=2`);

    await new Promise((resolve, reject) => {
      ws.on('error', reject);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        received.push(msg);
        if (msg.type === 'ball' && msg.seq === 4) {
          // Simulate a duplicate seq=4 plus a fresh seq=5 arriving live
          publishMatchEvent('demo', { type: 'ball', matchId: 'demo', seq: 4 });
          publishMatchEvent('demo', { type: 'ball', matchId: 'demo', seq: 5 });
        }
        if (msg.type === 'ball' && msg.seq === 5) {
          resolve();
        }
      });
    });

    ws.close();

    const ballSeqs = received
      .filter((m) => m.type === 'ball')
      .map((m) => m.seq);
    expect(ballSeqs).toEqual([3, 4, 5]);
  });
});
