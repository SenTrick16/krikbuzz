# Krikbuzz Live

Real-time cricket match centre built with React, Tailwind CSS, Three.js (`@react-three/fiber`), Express, native WebSockets (`ws`), PostgreSQL, Redis Pub/Sub, and grounded Gemini/Groq AI.

- **Live Deployment:** https://krikbuzz-hud.onrender.com
- **Architecture & Trade-offs:** See [ARCHITECTURE.md](./ARCHITECTURE.md)

## Features & Requirement Status

| Requirement | Status | Implementation |
| --- | --- | --- |
| **M1 Auth & Roles** | Done | `bcryptjs`, `7d` JWT bearer auth, server-enforced `fan` role on signup, `requireRole('admin')` (`403`) on `/simulate` |
| **M2 Live Feed & Scorecard** | Done | Transactional `seq` (`SELECT ... FOR UPDATE`), legal-ball overs, wides/noballs/byes/legbyes, infinite `demo` simulator (`<= 2.5s`) |
| **M3 Realtime & Replay** | Done | Native `ws` `/ws?matchId=demo&since=<seq>`, `<1s` fan-out, subscribe-before-query lossless replay + deduplication |
| **M4 Predictions & Leaderboard** | Done | `0-5`, `6-10`, `11+` over slips, start-of-over `409` lock, `UNIQUE` duplicate guard, `10/3/0` scoring, email-free leaderboard |
| **M5 Fan Chat** | Done | Real-time chat broadcast, atomic Redis Lua sliding window (`5` msgs / `10s` -> `429`), 2-layer regex + LLM moderation (`422`) |
| **M6 AI Commentary & Q&A** | Done | Non-blocking active-viewer commentary (paced below free-tier RPM limits with varied ball-data fallbacks); SQL-grounded `"Ask the match"` with out-of-scope & injection refusals |
| **M7 Product Quality** | Done | "The Ground" broadcast UI: manual flip-plate scoreboard, mown outfield, straw pitch commentary, 3D Innings Wheel, native `<dialog>`, keyboard tabs |
| **G1 2-Instance WS Scaling** | Done | `api-1` + `api-2` behind `nginx` synchronized via Redis Pub/Sub (`docker compose --profile scale up --build`) |
| **G2 AI Innings Summary** | Done | 3 grounded highlights generated and broadcast when an innings concludes |
| **Bonus: PWA Offline Scorecard** | Done | Service Worker (`sw.js`) + `manifest.webmanifest` + `localStorage` scorecard snapshot fallback |
| **Bonus: Wicket Alerts & Voice Ask** | Done | Browser `Notification` alerts on live wickets and `en-IN` Web Speech API voice input in `"Ask the Match"` |

## Local Setup

1. Copy `.env.example` to `.env` and set your Gemini or Groq API key:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Start PostgreSQL and Redis:
   ```powershell
   docker compose up -d postgres redis
   ```
3. Install dependencies and start API + Web dev servers:
   ```powershell
   npm install
   npm run dev:api
   npm run dev:web
   ```
- Web client: `http://localhost:5173`
- API & WebSocket: `http://localhost:4000`

## Test Logins

- **Admin (seeded automatically on boot from `.env`):**
  - Email: `admin@krikbuzz.live`
  - Password: `AdminPassword123!`
- **Fan account:** Register via the **Sign In → Sign Up (Fan)** modal or `POST /api/auth/signup` (server always assigns `role: "fan"`).

## Running Tests

```powershell
# Unit tests (no live DB required)
npm run test:unit

# Contract & 50-client WebSocket load tests (against running API or deployed URL)
npm run test:contract
npm run test:load
```

## 2-Instance Horizontal Scaling (G1)

```powershell
docker compose --profile scale up --build
```
Nginx listens on `http://localhost:8080`, load-balancing HTTP and `/ws` across `api-1` (`ENABLE_SIMULATOR=true`) and `api-2` (`ENABLE_SIMULATOR=false`) synchronized over Redis Pub/Sub.

## AI Usage Log

- **Development assistance:** AI coding assistance was used to scaffold the monorepo, PostgreSQL schema, Express/WebSocket hub, "The Ground" React + Three.js UI components, Docker/Render configuration, and test suites. All modules and tests were reviewed and verified directly.
- **Runtime AI inside the application (`apps/api/src/services/`):**
  - Supports **Gemini** (`gemini-flash-lite-latest` primary) and **Groq** (`openai/gpt-oss-20b` failover) via `llmProvider.js` with bounded timeouts and cooldowns.
  - Used for non-blocking paced ball commentary (`M6a`), grounded `"Ask the match"` Q&A (`M6b`), 2-layer chat moderation (`M5`), and 3-bullet innings highlights (`G2`), backed by deterministic SQL/rule fallbacks.
