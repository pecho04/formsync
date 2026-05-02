-- Clients: one row per legal entity identified by ICO
CREATE TABLE IF NOT EXISTS clients (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ico         TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  address     TEXT,
  legal_form  TEXT,
  vat_payer   INTEGER NOT NULL DEFAULT 0, -- boolean
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tax cases: one row per client × tax_type × period
-- tax_type: DPH | DPFO | DPPO | SILNICNI | other
-- period: e.g. "2024-03" for monthly VAT, "2024" for annual
CREATE TABLE IF NOT EXISTS cases (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  tax_type     TEXT NOT NULL CHECK(tax_type IN ('DPH','DPFO','DPPO','SILNICNI','OTHER')),
  period       TEXT NOT NULL,
  stage        TEXT NOT NULL DEFAULT 'DOCUMENTS_RECEIVED',
  deadline     TEXT,
  notes        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(client_id, tax_type, period)
);

-- Documents expected / received per case
CREATE TABLE IF NOT EXISTS documents (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id     INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,   -- e.g. "Bankovní výpis", "Vydané faktury"
  required    INTEGER NOT NULL DEFAULT 1, -- boolean
  received    INTEGER NOT NULL DEFAULT 0, -- boolean
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Audit trail: every stage transition
CREATE TABLE IF NOT EXISTS stage_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id     INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  from_stage  TEXT,
  to_stage    TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Required document templates per tax type (seeded)
CREATE TABLE IF NOT EXISTS document_templates (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  tax_type  TEXT NOT NULL,
  label     TEXT NOT NULL,
  required  INTEGER NOT NULL DEFAULT 1
);

-- Seed document templates
INSERT OR IGNORE INTO document_templates (tax_type, label, required) VALUES
  ('DPH',     'Bankovní výpis',           1),
  ('DPH',     'Vydané faktury',            1),
  ('DPH',     'Přijaté faktury',           1),
  ('DPH',     'Pokladní doklady',          0),
  ('DPFO',    'Doklady o příjmech',        1),
  ('DPFO',    'Doklady o výdajích',        1),
  ('DPFO',    'Bankovní výpis',            1),
  ('DPFO',    'Mzdové listy',              0),
  ('DPPO',    'Účetní závěrka',            1),
  ('DPPO',    'Bankovní výpis',            1),
  ('DPPO',    'Vydané faktury',            1),
  ('DPPO',    'Přijaté faktury',           1),
  ('DPPO',    'Inventarizace',             1),
  ('SILNICNI','Kniha jízd',               1),
  ('SILNICNI','Technický průkaz vozidla', 1);
