-- Deadline auto-fill formula per tax type
-- Supported values: NEXT_MONTH_25 | YEAR_PLUS1_03_31 | YEAR_PLUS1_01_31 | YEAR_PLUS1_06_30
ALTER TABLE tax_types ADD COLUMN deadline_formula TEXT;

UPDATE tax_types SET deadline_formula = 'NEXT_MONTH_25'   WHERE code = 'DPH';
UPDATE tax_types SET deadline_formula = 'YEAR_PLUS1_03_31' WHERE code IN ('DPFO', 'DPPO');
UPDATE tax_types SET deadline_formula = 'YEAR_PLUS1_01_31' WHERE code = 'SILNICNI';

-- App-wide key-value settings
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('advisor_name',  ''),
  ('advisor_email', ''),
  ('firm_name',     '');

-- Log of emails "sent" to clients (no actual sending — UI stamps timestamp + draft)
CREATE TABLE IF NOT EXISTS email_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id    INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  sent_at    TEXT NOT NULL DEFAULT (datetime('now')),
  draft_text TEXT NOT NULL
);

-- .P7S delivery confirmation on cases
ALTER TABLE cases ADD COLUMN delivery_ref  TEXT;
ALTER TABLE cases ADD COLUMN delivery_date TEXT;
ALTER TABLE cases ADD COLUMN delivery_note TEXT;
