-- Created: 2026-12-03 15:10:59
CREATE TABLE google_auth_flows (
  state TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  owner_id TEXT,
  destination TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE google_account_links (
  google_sub TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE google_sessions (
  token_hash TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
