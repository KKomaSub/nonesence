CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS expiry ON rounds(updated);
CREATE TABLE IF NOT EXISTS best (
  mode TEXT NOT NULL,
  player TEXT NOT NULL,
  nickname TEXT NOT NULL,
  hits INTEGER NOT NULL,
  elapsed INTEGER NOT NULL,
  PRIMARY KEY (mode, player)
);
CREATE INDEX IF NOT EXISTS leaderboard ON best(mode, hits DESC, elapsed, nickname);
