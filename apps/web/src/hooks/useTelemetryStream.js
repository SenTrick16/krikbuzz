import { useEffect, useRef, useState } from 'react';

export function useTelemetryStream({
  matchId,
  initialLastSeq,
  enabled,
  onBall,
  onBallCommentary,
  onMatchUpdate,
  onPredictionScored,
  onLeaderboardUpdate,
  onChatMessage,
  onInningsSummary,
}) {
  const [status, setStatus] = useState('connecting');
  const [instanceId, setInstanceId] = useState(null);
  const lastSeqRef = useRef(initialLastSeq || 0);
  const callbacksRef = useRef({
    onBall,
    onBallCommentary,
    onMatchUpdate,
    onPredictionScored,
    onLeaderboardUpdate,
    onChatMessage,
    onInningsSummary,
  });

  useEffect(() => {
    callbacksRef.current = {
      onBall,
      onBallCommentary,
      onMatchUpdate,
      onPredictionScored,
      onLeaderboardUpdate,
      onChatMessage,
      onInningsSummary,
    };
  });

  useEffect(() => {
    if (typeof initialLastSeq === 'number' && initialLastSeq > lastSeqRef.current) {
      lastSeqRef.current = initialLastSeq;
    }
  }, [initialLastSeq]);

  useEffect(() => {
    if (!enabled || !matchId) return undefined;

    let disposed = false;
    let socket = null;
    let retryTimer = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const since = lastSeqRef.current;
      const wsUrl = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        attempt = 0;
        setStatus('live');
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const cb = callbacksRef.current;
          switch (msg.type) {
            case 'connected':
              setInstanceId(msg.instanceId || null);
              if (typeof msg.lastSeq === 'number' && msg.lastSeq > lastSeqRef.current) {
                lastSeqRef.current = msg.lastSeq;
              }
              break;
            case 'ball':
              if (typeof msg.seq === 'number' && msg.seq > lastSeqRef.current) {
                lastSeqRef.current = msg.seq;
              }
              cb.onBall?.(msg);
              break;
            case 'ball_commentary':
              cb.onBallCommentary?.(msg);
              break;
            case 'match_update':
              cb.onMatchUpdate?.(msg);
              break;
            case 'prediction_scored':
              cb.onPredictionScored?.(msg);
              break;
            case 'leaderboard_update':
              cb.onLeaderboardUpdate?.(msg);
              break;
            case 'chat_message':
              cb.onChatMessage?.(msg);
              break;
            case 'innings_summary':
              cb.onInningsSummary?.(msg);
              break;
            default:
              break;
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(1000 * 2 ** attempt, 10_000);
        attempt += 1;
        retryTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    const handleOnline = () => {
      if (!disposed && (!socket || socket.readyState !== WebSocket.OPEN)) {
        clearTimeout(retryTimer);
        attempt = 0;
        connect();
      }
    };

    const handleOffline = () => {
      if (!disposed) setStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket?.close();
    };
  }, [matchId, enabled]);

  return { status, instanceId };
}
