CREATE TABLE IF NOT EXISTS gigs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT,
  url TEXT,
  target_keywords TEXT,
  image_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gig_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gig_id INTEGER NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  tags TEXT,
  pricing_json TEXT,
  pasted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS metric_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gig_id INTEGER NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  impressions INTEGER,
  clicks INTEGER,
  orders INTEGER,
  conversion_rate REAL,
  avg_response_time_mins REAL,
  rating REAL,
  order_completion_rate REAL,
  on_time_delivery_rate REAL,
  cancellations INTEGER,
  keyword_rank_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gig_id INTEGER REFERENCES gigs(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  content_md TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS message_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_message_text TEXT NOT NULL,
  tone TEXT NOT NULL,
  draft_reply TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Single-user app-wide key/value settings (e.g. profile photo path).
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
