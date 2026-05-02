-- User-editable registry of case/tax types
CREATE TABLE IF NOT EXISTS tax_types (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  code  TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL
);

INSERT OR IGNORE INTO tax_types (code, label) VALUES
  ('DPH',      'DPH – přiznání k dani z přidané hodnoty'),
  ('DPFO',     'DPFO – přiznání k dani z příjmů fyzických osob'),
  ('DPPO',     'DPPO – přiznání k dani z příjmů právnických osob'),
  ('SILNICNI', 'Silniční daň'),
  ('OTHER',    'Ostatní');

-- Recreate cases without the hardcoded CHECK constraint so new tax types work
CREATE TABLE cases_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  tax_type     TEXT NOT NULL,
  period       TEXT NOT NULL,
  stage        TEXT NOT NULL DEFAULT 'DOCUMENTS_RECEIVED',
  deadline     TEXT,
  notes        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(client_id, tax_type, period)
);

INSERT INTO cases_new SELECT * FROM cases;
DROP TABLE cases;
ALTER TABLE cases_new RENAME TO cases;
