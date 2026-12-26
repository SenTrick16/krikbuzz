import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, MessageSquare, Trophy } from 'lucide-react';
import {
  api,
  clearStoredAuth,
  getStoredAuth,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
  saveStoredAuth,
} from './lib/api.js';
import { computeCreaseStats } from './lib/telemetryMath.js';
import { useTelemetryStream } from './hooks/useTelemetryStream.js';
import { useWicketAlerts } from './hooks/useWicketAlerts.js';
import { TelemetryHeader } from './components/TelemetryHeader.jsx';
import { OverMomentumSvg } from './components/OverMomentumSvg.jsx';
import { CreaseTelemetryCards } from './components/CreaseTelemetryCards.jsx';
import { LiveFeedPanel } from './components/LiveFeedPanel.jsx';
import { PredictionsPanel } from './components/PredictionsPanel.jsx';
import { DugoutChatPanel } from './components/DugoutChatPanel.jsx';
import { AskDrawerDialog } from './components/AskDrawerDialog.jsx';
import { AuthModal } from './components/AuthModal.jsx';

const MATCH_ID = 'demo';

export function App() {
  const [{ token, user }, setAuth] = useState(() => getStoredAuth());
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [offlineSnapshotAt, setOfflineSnapshotAt] = useState(null);

  const [mobileTab, setMobileTab] = useState('feed');
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [authOpen, setAuthOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const wicketAlerts = useWicketAlerts();

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [detail, lb, chat] = await Promise.all([
        api.getMatchDetail(MATCH_ID),
        api.getLeaderboard(MATCH_ID),
        api.getChat(MATCH_ID),
      ]);
      setMatch(detail.match);
      setBalls(detail.balls);
      setLeaderboard(lb.leaderboard || []);
      setChatMessages(chat.messages || []);
      setLoadError('');
      setOfflineSnapshotAt(null);
      saveOfflineSnapshot(MATCH_ID, {
        match: detail.match,
        balls: detail.balls,
        leaderboard: lb.leaderboard || [],
      });
    } catch (err) {
      const cached = loadOfflineSnapshot(MATCH_ID);
      if (cached?.match) {
        setMatch(cached.match);
        setBalls(cached.balls || []);
        setLeaderboard(cached.leaderboard || []);
        setOfflineSnapshotAt(cached.savedAt);
        setLoadError('Live server unreachable — showing cached offline scorecard.');
      } else {
        setLoadError(err.message || 'Failed to load live match data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (!token) {
      setPredictions([]);
      return;
    }
    api
      .getPredictions(MATCH_ID, token)
      .then((res) => setPredictions(res.predictions || []))
      .catch(() => {});
  }, [token, match?.cycle]);

  const { status: streamStatus, instanceId } = useTelemetryStream({
    matchId: MATCH_ID,
    initialLastSeq: match?.lastSeq || 0,
    enabled: !loading && Boolean(match),
    onBall: (ball) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        const resetForNewCycle =
          prev.length > 0 && Number(ball.cycle) !== Number(prev[0].cycle);
        const next = resetForNewCycle ? [ball] : [...prev, ball];
        return next;
      });
      if (ball.isWicket) {
        wicketAlerts.notifyWicket(ball);
      }
    },
    onBallCommentary: ({ seq, commentary }) => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary } : b)),
      );
    },
    onMatchUpdate: ({ match: updatedMatch, cycleReset }) => {
      setMatch(updatedMatch);
      if (cycleReset && token) {
        api
          .getPredictions(MATCH_ID, token)
          .then((res) => setPredictions(res.predictions || []))
          .catch(() => {});
      }
    },
    onPredictionScored: () => {
      if (token) {
        api
          .getPredictions(MATCH_ID, token)
          .then((res) => setPredictions(res.predictions || []))
          .catch(() => {});
      }
    },
    onLeaderboardUpdate: ({ leaderboard: updated }) => {
      setLeaderboard(updated || []);
    },
    onChatMessage: ({ message }) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev.slice(-49), message];
      });
    },
    onInningsSummary: ({ summary }) => {
      setMatch((prev) => {
        if (!prev) return prev;
        return summary.innings === 1
          ? { ...prev, innings1Summary: summary }
          : { ...prev, innings2Summary: summary };
      });
    },
  });

  useEffect(() => {
    if (match) {
      saveOfflineSnapshot(MATCH_ID, { match, balls, leaderboard });
    }
  }, [match, balls, leaderboard]);

  const creaseStats = useMemo(
    () => computeCreaseStats(balls, match?.innings || 1),
    [balls, match?.innings],
  );

  const handleLogin = async (creds) => {
    const res = await api.login(creds);
    saveStoredAuth(res.token, res.user);
    setAuth({ token: res.token, user: res.user });
  };

  const handleSignup = async (payload) => {
    const res = await api.signup(payload);
    saveStoredAuth(res.token, res.user);
    setAuth({ token: res.token, user: res.user });
  };

  const handleLogout = () => {
    clearStoredAuth();
    setAuth({ token: null, user: null });
    setPredictions([]);
  };

  const handlePlacePrediction = async (payload) => {
    const res = await api.placePrediction(MATCH_ID, payload, token);
    setPredictions((prev) => [...prev, res.prediction]);
  };

  const handleSendChat = async (text) => {
    const res = await api.sendChat(MATCH_ID, text, token);
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === res.message.id)) return prev;
      return [...prev.slice(-49), res.message];
    });
  };

  const handleSimulateBall = async (payload) => {
    setSimulating(true);
    try {
      await api.simulateBall(MATCH_ID, payload, token);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="hud-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to match telemetry
      </a>

      <TelemetryHeader
        match={match}
        streamStatus={streamStatus}
        instanceId={instanceId}
        offlineSnapshotAt={offlineSnapshotAt}
        user={user}
        wicketAlerts={wicketAlerts}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onOpenAsk={() => setAskOpen(true)}
      />

      {loadError && (
        <div className="banner banner--error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn" onClick={refreshData}>
            Retry
          </button>
        </div>
      )}

      <nav className="hud-tabs hud-tabs--mobile-only" aria-label="Telemetry sections">
        <button
          type="button"
          className="hud-tab"
          aria-selected={mobileTab === 'feed'}
          onClick={() => setMobileTab('feed')}
        >
          <Activity size={15} aria-hidden="true" />
          Feed
        </button>
        <button
          type="button"
          className="hud-tab"
          aria-selected={mobileTab === 'predict'}
          onClick={() => setMobileTab('predict')}
        >
          <Trophy size={15} aria-hidden="true" />
          Predict
        </button>
        <button
          type="button"
          className="hud-tab"
          aria-selected={mobileTab === 'chat'}
          onClick={() => setMobileTab('chat')}
        >
          <MessageSquare size={15} aria-hidden="true" />
          Dugout
        </button>
      </nav>

      <main id="main-content" tabIndex={-1} className="hud-main">
        {loading ? (
          <section className="panel" aria-label="Loading match telemetry">
            <div className="skeleton-bar" style={{ width: '60%' }} />
            <div className="skeleton-bar" style={{ width: '90%' }} />
            <div className="skeleton-bar" style={{ width: '75%' }} />
          </section>
        ) : (
          <>
            {(isDesktop || mobileTab === 'feed') && (
              <div className="hud-column">
                <OverMomentumSvg
                  oversData={creaseStats.oversData}
                  oversLimit={match?.oversLimit || 5}
                />
                <CreaseTelemetryCards creaseStats={creaseStats} />
                <LiveFeedPanel
                  match={match}
                  balls={balls}
                  user={user}
                  simulating={simulating}
                  onSimulateBall={handleSimulateBall}
                />
              </div>
            )}

            {(isDesktop || mobileTab !== 'feed') && (
              <aside className="hud-column" aria-label="Predictions and Fan Dugout">
                {(isDesktop || mobileTab === 'predict') && (
                  <PredictionsPanel
                    match={match}
                    balls={balls}
                    user={user}
                    predictions={predictions}
                    leaderboard={leaderboard}
                    onPlacePrediction={handlePlacePrediction}
                    onOpenAuth={() => setAuthOpen(true)}
                  />
                )}

                {(isDesktop || mobileTab === 'chat') && (
                  <DugoutChatPanel
                    user={user}
                    messages={chatMessages}
                    onSendChat={handleSendChat}
                    onOpenAuth={() => setAuthOpen(true)}
                  />
                )}
              </aside>
            )}
          </>
        )}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onLogin={handleLogin}
        onSignup={handleSignup}
      />

      <AskDrawerDialog
        open={askOpen}
        onClose={() => setAskOpen(false)}
        onAsk={(q) => api.askMatch(MATCH_ID, q)}
      />
    </div>
  );
}

export default App;
