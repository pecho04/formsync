CREATE TABLE IF NOT EXISTS phone_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id    INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  called_at  TEXT NOT NULL DEFAULT (datetime('now')),
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE cases ADD COLUMN p7s_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cases ADD COLUMN p7s_verified_at TEXT;
