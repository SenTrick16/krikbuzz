const TOKEN_KEY = 'hud_token';
const USER_KEY = 'hud_user';
const SNAPSHOT_PREFIX = 'hud_offline_snapshot_';

export function getStoredAuth() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const rawUser = localStorage.getItem(USER_KEY);
    return {
      token: token || null,
      user: rawUser ? JSON.parse(rawUser) : null,
    };
  } catch {
    return { token: null, user: null };
  }
}

export function saveStoredAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function saveOfflineSnapshot(matchId, payload) {
  try {
    localStorage.setItem(
      `${SNAPSHOT_PREFIX}${matchId}`,
      JSON.stringify({ savedAt: Date.now(), ...payload }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineSnapshot(matchId) {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${matchId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function requestJson(url, options = {}) {
  const { token, body, ...rest } = options;
  const headers = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...rest.headers,
  };

  const res = await fetch(url, {
    ...rest,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

export const api = {
  getMatches: () => requestJson('/api/matches'),
  getMatchDetail: (matchId) => requestJson(`/api/matches/${matchId}`),
  getBallsSince: (matchId, since) =>
    requestJson(`/api/matches/${matchId}/balls?since=${since}`),
  signup: (payload) =>
    requestJson('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) =>
    requestJson('/api/auth/login', { method: 'POST', body: payload }),
  getPredictions: (matchId, token) =>
    requestJson(`/api/matches/${matchId}/predictions`, { token }),
  placePrediction: (matchId, payload, token) =>
    requestJson(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      token,
      body: payload,
    }),
  getLeaderboard: (matchId) =>
    requestJson(`/api/matches/${matchId}/leaderboard`),
  getChat: (matchId) => requestJson(`/api/matches/${matchId}/chat`),
  sendChat: (matchId, text, token) =>
    requestJson(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      token,
      body: { text },
    }),
  askMatch: (matchId, question) =>
    requestJson(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: { question },
    }),
  simulateBall: (matchId, payload, token) =>
    requestJson(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      token,
      body: payload,
    }),
};
