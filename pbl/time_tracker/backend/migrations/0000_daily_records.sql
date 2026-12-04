-- Created: 2026-12-02 20:19:19
CREATE TABLE daily_records (
  owner_id TEXT NOT NULL,
  record_key TEXT NOT NULL,
  payload TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, record_key)
);
