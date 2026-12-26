import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  clearStoredAuth,
  getStoredAuth,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
  saveStoredAuth,
} from './lib/api';
import { useTelemetryStream } from './hooks/useTelemetryStream';
import { useWicketAlerts } from './hooks/useWicketAlerts';
import { AskTab } from './components/AskTab';
import { AuthDialog } from './components/AuthDialog';
import { ChatTab } from './components/ChatTab';
import { LiveFeedTab } from './components/LiveFeedTab';
import { PredictionsTab } from './components/PredictionsTab';
import { ScoreboardHeader } from './components/ScoreboardHeader';

const MOBILE_TABS = [
  { id: 'live', label: 'Commentary' },
  { id: 'predict', label: 'Predict' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask match' },
];

export function App() {
  const matchId = 'demo';
  const [mobileTab, setMobileTab] = useState('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [{ token, user }, setAuth] = useState(() => getStoredAuth());

  const [match, setMatch] = useState(() => loadOfflineSnapshot(matchId)?.match ?? null);
  const [balls, setBalls] = useState(() => loadOfflineSnapshot(matchId)?.balls ?? []);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [askHistory, setAskHistory] = useState([]);
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState('');
  const tabRefs = useRef([]);

  const wicketAlerts = useWicketAlerts();

  const refreshAuthedData = useCallback(
    async (activeToken = token) => {
      if (!activeToken) {
        setMyPredictions([]);
        return;
      }
      try {
        const res = await api.getPredictions(matchId, activeToken);
        setMyPredictions(res.predictions || []);
      } catch {
        // Ignore if token expired
      }
    },
    [matchId, token],
  );

  const refreshLeaderboard = useCallback(async () => {
    try {
      const res = await api.getLeaderboard(matchId);
      setLeaderboard(res.leaderboard || []);
    } catch {
      // Keep last leaderboard
    }
  }, [matchId]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const [detail, lb, chat] = await Promise.all([
          api.getMatchDetail(matchId),
          api.getLeaderboard(matchId),
          api.getChat(matchId),
        ]);
        if (!active) return;
        setMatch(detail.match);
        setBalls(detail.balls || []);
        setLeaderboard(lb.leaderboard || []);
        setChatMessages(chat.messages || []);
        saveOfflineSnapshot(matchId, {
          match: detail.match,
          balls: (detail.balls || []).slice(-30),
        });
        await refreshAuthedData();
      } catch (err) {
        if (!active) return;
        const cached = loadOfflineSnapshot(matchId);
        if (cached?.match) {
          setMatch(cached.match);
          setBalls(cached.balls || []);
          setLoadError('Offline mode: displaying last cached scorecard.');
        } else {
          setLoadError(err.message || 'Failed to load live match.');
        }
      } finally {
        if (active) {
          setLoading(false);
          setInitialLoaded(true);
        }
      }
    };
    void loadInitial();
    return () => {
      active = false;
    };
  }, [matchId, refreshAuthedData]);

  useEffect(() => {
    if (match) {
      saveOfflineSnapshot(matchId, { match, balls: balls.slice(-30) });
    }
  }, [match, balls, matchId]);

  const { status: streamStatus } = useTelemetryStream({
    matchId,
    initialLastSeq:
      balls.length > 0 ? balls[balls.length - 1].seq : (match?.lastSeq ?? 0),
    enabled: initialLoaded,
    onBall: (ball) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        const isNewCycle =
          prev.length > 0 && Number(ball.cycle) !== Number(prev[0].cycle);
        return isNewCycle ? [ball] : [...prev.slice(-119), ball];
      });
      if (ball.isWicket) {
        wicketAlerts.notifyWicket(ball);
      }
      if (ball.isLegal && ball.legalBalls % 6 === 0) {
        void refreshLeaderboard();
        void refreshAuthedData();
      }
    },
    onBallCommentary: ({ seq, commentary }) => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary } : b)),
      );
    },
    onMatchUpdate: ({ match: updatedMatch, cycleReset }) => {
      setMatch(updatedMatch);
      if (cycleReset) {
        void refreshLeaderboard();
        void refreshAuthedData();
      }
    },
    onPredictionScored: () => {
      void refreshLeaderboard();
      void refreshAuthedData();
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

  const handleAuthSuccess = (res) => {
    saveStoredAuth(res.token, res.user);
    setAuth({ token: res.token, user: res.user });
    void refreshAuthedData(res.token);
  };

  const handleLogout = () => {
    clearStoredAuth();
    setAuth({ token: null, user: null });
    setMyPredictions([]);
  };

  const handlePlacePrediction = async (payload) => {
    const res = await api.placePrediction(matchId, payload, token);
    setMyPredictions((prev) => [...prev, res.prediction]);
    void refreshLeaderboard();
  };

  const handleSendChat = async (text) => {
    const res = await api.sendChat(matchId, text, token);
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === res.message.id)) return prev;
      return [...prev.slice(-49), res.message];
    });
  };

  const handleSimulateBall = async () => {
    setSimulating(true);
    try {
      await api.simulateBall(matchId, {}, token);
    } catch (err) {
      setLoadError(err.message || 'Could not bowl the ball.');
    } finally {
      setSimulating(false);
    }
  };

  const handleAskQuestion = async (questionText) => {
    setAskLoading(true);
    setAskError('');
    try {
      const res = await api.askMatch(matchId, questionText);
      setAskHistory((prev) => [{ q: questionText, a: res.answer }, ...prev]);
    } catch (err) {
      setAskError(err.message || 'Could not answer that right now.');
    } finally {
      setAskLoading(false);
    }
  };

  const handleAskFromBar = (questionText) => {
    setMobileTab('ask');
    void handleAskQuestion(questionText);
  };

  const handleTabKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight') {
      const nextIdx = (idx + 1) % MOBILE_TABS.length;
      setMobileTab(MOBILE_TABS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    } else if (e.key === 'ArrowLeft') {
      const prevIdx = (idx - 1 + MOBILE_TABS.length) % MOBILE_TABS.length;
      setMobileTab(MOBILE_TABS[prevIdx].id);
      tabRefs.current[prevIdx]?.focus();
    }
  };

  return (
    <div
      className="min-h-screen pb-20 lg:pb-0"
      data-team={match?.battingTeam || match?.battingCode}
    >
      <ScoreboardHeader
        match={match}
        balls={balls}
        streamStatus={streamStatus}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        wicketAlertsEnabled={wicketAlerts.enabled}
        onToggleWicketAlerts={wicketAlerts.toggleAlerts}
        onSimulateBall={handleSimulateBall}
        simulating={simulating}
        onAskFromBar={handleAskFromBar}
      />

      <nav aria-label="Match centre sections" className="mob-tabs lg:hidden">
        <div role="tablist" className="mob-tabs__in">
          {MOBILE_TABS.map((tab, idx) => {
            const selected = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                onClick={() => setMobileTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`mob-tab ${selected ? 'mob-tab--active' : ''}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="wrap">
        {loadError && (
          <div role="status" className="notice-warn mt-4">
            {loadError}
          </div>
        )}

        <div className="board">
          <div
            id="panel-live"
            className={mobileTab === 'live' ? 'block' : 'hidden lg:block'}
          >
            <LiveFeedTab
              balls={balls}
              match={match}
              loading={loading && balls.length === 0}
            />
          </div>

          <div className="board__rail">
            <div
              id="panel-predict"
              className={mobileTab === 'predict' ? 'block' : 'hidden lg:block'}
            >
              <PredictionsTab
                match={match}
                balls={balls}
                user={user}
                myPredictions={myPredictions}
                leaderboard={leaderboard}
                onPlacePrediction={handlePlacePrediction}
                onOpenAuth={() => setAuthOpen(true)}
              />
            </div>

            <div
              id="panel-chat"
              className={mobileTab === 'chat' ? 'block' : 'hidden lg:block'}
            >
              <ChatTab
                messages={chatMessages}
                user={user}
                onSendChat={handleSendChat}
                onOpenAuth={() => setAuthOpen(true)}
              />
            </div>

            <div
              id="panel-ask"
              className={mobileTab === 'ask' ? 'block' : 'hidden lg:block'}
            >
              <AskTab
                history={askHistory}
                loading={askLoading}
                error={askError}
                onAskQuestion={handleAskQuestion}
              />
            </div>
          </div>
        </div>
      </main>

      <AuthDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}

export default App;
