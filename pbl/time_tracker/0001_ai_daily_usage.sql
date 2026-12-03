-- Created: 2026-12-03 14:43:58
CREATE TABLE ai_daily_usage (
  use_day TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  requests INTEGER NOT NULL,
  PRIMARY KEY (use_day, owner_id)
);
