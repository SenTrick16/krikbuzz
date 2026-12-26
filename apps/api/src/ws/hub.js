import { WebSocket, WebSocketServer } from 'ws';
import { env } from '../config/env.js';
import { getBallsSince, getMatchDetail } from '../services/matchService.js';
import {
  adjustLocalViewerCount,
  subscribeMatchEvents,
} from '../services/eventBus.js';

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

/**
 * Attach native WebSocket server at `/ws?matchId=<id>&since=<seq>`.
 * Uses subscribe-before-query + sequence deduplication so reconnecting fans
 * never miss a ball emitted during the database catch-up query.
 */
export function attachWebSocketHub(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 25_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  httpServer.on('upgrade', (request, socket, head) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    } catch {
      socket.destroy();
      return;
    }

    if (parsedUrl.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, parsedUrl);
    });
  });

  wss.on('connection', async (ws, _request, parsedUrl) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    const matchId = parsedUrl.searchParams.get('matchId') || 'demo';
    const sinceParam = parsedUrl.searchParams.get('since');
    const hasSince = sinceParam !== null && sinceParam !== '';
    const parsedSince = hasSince ? Number.parseInt(sinceParam, 10) : null;

    if (hasSince && (!Number.isFinite(parsedSince) || parsedSince < 0)) {
      sendJson(ws, {
        type: 'error',
        message: 'Query parameter "since" must be a non-negative integer',
      });
      ws.close(1008, 'Invalid since parameter');
      return;
    }

    let closed = false;
    let replayFinished = false;
    let lastSentSeq = hasSince ? parsedSince : -1;
    const pendingEvents = [];

    adjustLocalViewerCount(matchId, 1);

    const deliverEvent = (event) => {
      if (closed || ws.readyState !== WebSocket.OPEN) return;
      if (event?.type === 'ball') {
        const seq = Number(event.seq);
        if (lastSentSeq >= 0 && seq <= lastSentSeq) return;
        lastSentSeq = seq;
      }
      sendJson(ws, event);
    };

    // 1. Subscribe BEFORE querying PostgreSQL to avoid missing in-flight balls
    const unsubscribe = subscribeMatchEvents(matchId, (event) => {
      if (!replayFinished) {
        pendingEvents.push(event);
        return;
      }
      deliverEvent(event);
    });

    ws.on('close', () => {
      closed = true;
      unsubscribe();
      adjustLocalViewerCount(matchId, -1);
    });

    ws.on('error', () => {
      closed = true;
      unsubscribe();
    });

    try {
      const detail = await getMatchDetail(matchId);
      if (closed) return;

      let replayBalls = [];
      if (hasSince) {
        replayBalls = await getBallsSince(matchId, parsedSince);
      } else {
        lastSentSeq = detail.match.lastSeq;
      }
      if (closed) return;

      sendJson(ws, {
        type: 'connected',
        matchId,
        instanceId: env.instanceId,
        lastSeq: detail.match.lastSeq,
      });

      for (const ball of replayBalls) {
        if (closed) return;
        if (ball.seq > lastSentSeq) {
          lastSentSeq = ball.seq;
          sendJson(ws, ball);
        }
      }

      // 2. Flush any live events buffered during the DB catch-up query
      while (pendingEvents.length > 0 && !closed) {
        const buffered = pendingEvents.shift();
        deliverEvent(buffered);
      }
      replayFinished = true;
    } catch (err) {
      if (!closed) {
        sendJson(ws, {
          type: 'error',
          message: err.message || 'Unable to attach match stream',
        });
        ws.close(err.status === 404 ? 4404 : 1011, err.message || 'Stream error');
      }
    }
  });

  return wss;
}
