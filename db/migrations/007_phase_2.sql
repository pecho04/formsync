ALTER TABLE clients ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS email_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tax_type TEXT NOT NULL UNIQUE,
  subject TEXT NOT NULL DEFAULT '',
  body_template TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE email_log ADD COLUMN follow_up_due TEXT;
