-- 0021_universal_leaderboard.sql: Papan Peringkat Universal FIEZEL Top 100 Harian (SLOT 18)
-- Database tujuan: fiezel-core (CORE_DB)
CREATE TABLE IF NOT EXISTS universal_leaderboard (
  sub TEXT PRIMARY KEY,
  handle TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT 'Pelajar Fiezel',
  avatar_data TEXT NOT NULL DEFAULT '',
  band TEXT NOT NULL DEFAULT 'A1',
  xp_total INTEGER NOT NULL DEFAULT 50,
  daily_xp INTEGER NOT NULL DEFAULT 0,
  daily_day TEXT NOT NULL DEFAULT '',
  streak_days INTEGER NOT NULL DEFAULT 0,
  total_answered INTEGER NOT NULL DEFAULT 0,
  total_correct INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

-- DIPAKAI OLEH: workers/api/route-leaderboard.js buildUniversalLeaderboardResponse()
--   'SELECT sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, updated_at FROM universal_leaderboard ORDER BY xp_total DESC, CASE WHEN daily_day = ?1 THEN daily_xp ELSE 0 END DESC, streak_days DESC, updated_at ASC LIMIT 100'
CREATE INDEX IF NOT EXISTS idx_univ_lb_rank ON universal_leaderboard (xp_total DESC, daily_xp DESC, streak_days DESC, updated_at ASC);
