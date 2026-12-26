# Architecture — Krikbuzz Live ("The Ground")

## 1. System Overview

```mermaid
flowchart LR
  Client["React + Three.js + PWA Client"] -->|REST /api/*| Proxy["Nginx / Render Edge"]
  Client <-->|WS /ws?matchId=demo&since=seq| Proxy
  Proxy --> API1["API Node 1 (Express + ws + Simulator)"]
  Proxy --> API2["API Node 2 (Express + ws)"]
  API1 <-->|FOR UPDATE + Stats SQL| PG[("PostgreSQL 16")]
  API2 <-->|Queries + Writes| PG
  API1 <-->|Pub/Sub + Lua Rate Limit| RD[("Redis 7")]
  API2 <-->|Pub/Sub + Lua Rate Limit| RD
  API1 -.->|Async Commentary / G2 Summary| LLM["Gemini / Groq"]
  API1 -->|Grounded Ask & Moderation| LLM
```

## 2. Data Model (PostgreSQL)

- **`users`**: `id` (UUID PK), `email` (UNIQUE), `password_hash` (`bcryptjs`), `name`, `role` (`'fan' | 'admin'`), `created_at`. Public signup always forces `'fan'`.
- **`matches`**: `id` (`'demo'`), `title`, `venue`, `team_a`, `team_b`, `team_a_code`, `team_b_code`, `status` (`'live' | 'innings_break' | 'completed'`), `innings`, `overs_limit`, `cycle`, `target`, `last_seq`, `innings1_summary` (JSONB), `innings2_summary` (JSONB).
- **`balls`**: `id` (BIGSERIAL), `match_id`, `seq` (unique per match, strictly monotonic across cycle loops), `cycle`, `innings`, `over_number`, `ball_in_over`, actors, `runs_batter`, `extras`, `extra_type`, `is_legal`, `is_wicket`, cumulative `total_runs`, `total_wickets`, `legal_balls`, `commentary`. Indexed on `(match_id, seq)` and `(match_id, cycle, seq)`.
- **`predictions`**: `id`, `match_id`, `user_id`, `cycle`, `innings`, `over_number`, `bucket` (`'0-5' | '6-10' | '11+'`), `actual_runs`, `points_awarded`, `scored_at`. Enforces `UNIQUE (match_id, cycle, user_id, innings, over_number)`.
- **`chat_messages`**: `id`, `match_id`, `user_id`, `user_name`, `text`, `created_at`. Indexed on `(match_id, created_at DESC)`.

## 3. Walkthrough Key Answers & Trade-offs

### How a reconnecting fan gets missed balls (Zero Gaps, Zero Duplicates)
1. Client tracks the highest `seq` received and reconnects to `/ws?matchId=demo&since=<lastSeq>` with exponential backoff.
2. On upgrade, `hub.js` **subscribes to the match event stream FIRST** (`subscribeMatchEvents`) and buffers incoming live events while `getBallsSince(matchId, since)` queries PostgreSQL (`WHERE seq > $since ORDER BY seq ASC`).
3. It streams DB catch-up balls, then flushes the pending buffer skipping any `seq <= lastSentSeq`. Because `matches.last_seq` increments atomically inside `SELECT ... FOR UPDATE` and never resets even when the `demo` match loops to a new `cycle`, `seq` ordering stays strictly monotonic.

### How we stop the AI from inventing stats
1. **Closed-world SQL grounding**: `matchStatsService.js` computes every total, strike rate, economy, boundary count, and wicket directly from PostgreSQL rows into a `MATCH_DATA` JSON snapshot.
2. **Pre-LLM Guardrails**: Prompt-injection phrases and out-of-scope topics (weather, toss, career stats, players not in `MATCH_DATA`, win predictions) are refused before calling an LLM.
3. **Zero temperature + deterministic fallback**: The LLM runs at `temperature: 0` instructed to cite only `MATCH_DATA` numbers, and `deterministicAnswerFromStats` handles core cricket queries directly from SQL if the LLM is unavailable or rate-limited.

### What breaks first at 100,000 fans (and how to scale)
1. **Single-node WebSocket file descriptors / event-loop JSON fan-out** and **PostgreSQL connection exhaustion** from 100k simultaneous reconnects (`since=<seq>` storms after a brief network blip).
2. **Mitigations**:
   - Shard WebSocket gateways horizontally behind L4/L7 load balancers using Redis Pub/Sub (or Kafka/NATS).
   - Cache recent `balls` (`seq` slices) in Redis (`ZSET`) and coalesce identical `?since=<seq>` queries so reconnect storms hit Redis instead of PostgreSQL.
   - Add PgBouncer connection pooling and read replicas for `GET /api/matches` and leaderboard queries.
