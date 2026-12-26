CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  venue TEXT NOT NULL,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  team_a_code TEXT NOT NULL,
  team_b_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'innings_break', 'completed')),
  innings SMALLINT NOT NULL DEFAULT 1 CHECK (innings IN (1, 2)),
  overs_limit SMALLINT NOT NULL DEFAULT 5 CHECK (overs_limit > 0),
  cycle INTEGER NOT NULL DEFAULT 1 CHECK (cycle > 0),
  target INTEGER,
  last_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  innings1_summary JSONB,
  innings2_summary JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS balls (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL CHECK (seq > 0),
  cycle INTEGER NOT NULL CHECK (cycle > 0),
  innings SMALLINT NOT NULL CHECK (innings IN (1, 2)),
  over_number SMALLINT NOT NULL CHECK (over_number > 0),
  ball_in_over SMALLINT NOT NULL CHECK (ball_in_over BETWEEN 1 AND 6),
  batting_team TEXT NOT NULL,
  bowling_team TEXT NOT NULL,
  batsman TEXT NOT NULL,
  non_striker TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs_batter SMALLINT NOT NULL DEFAULT 0 CHECK (runs_batter >= 0),
  extras SMALLINT NOT NULL DEFAULT 0 CHECK (extras >= 0),
  extra_type TEXT NOT NULL DEFAULT 'none' CHECK (extra_type IN ('none', 'wide', 'noball', 'bye', 'legbye')),
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT,
  dismissed_player TEXT,
  total_runs INTEGER NOT NULL DEFAULT 0 CHECK (total_runs >= 0),
  total_wickets SMALLINT NOT NULL DEFAULT 0 CHECK (total_wickets BETWEEN 0 AND 10),
  legal_balls INTEGER NOT NULL DEFAULT 0 CHECK (legal_balls >= 0),
  commentary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq
  ON balls (match_id, seq);

CREATE INDEX IF NOT EXISTS idx_balls_match_cycle_seq
  ON balls (match_id, cycle, seq);

CREATE TABLE IF NOT EXISTS predictions (
  id UUID PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL CHECK (cycle > 0),
  innings SMALLINT NOT NULL CHECK (innings IN (1, 2)),
  over_number SMALLINT NOT NULL CHECK (over_number > 0),
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  actual_runs INTEGER,
  points_awarded SMALLINT,
  scored_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, cycle, user_id, innings, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_leaderboard
  ON predictions (match_id, user_id, points_awarded);

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_match_created
  ON chat_messages (match_id, created_at DESC);
