CREATE TABLE IF NOT EXISTS stages (
  code      TEXT    PRIMARY KEY,
  label     TEXT    NOT NULL,
  position  INTEGER NOT NULL DEFAULT 0,
  hidden    INTEGER NOT NULL DEFAULT 0,
  color     TEXT    NOT NULL DEFAULT 'gray',
  is_system INTEGER NOT NULL DEFAULT 1,
  role      TEXT    DEFAULT NULL
);

INSERT OR IGNORE INTO stages (code, label, position, color, is_system, role) VALUES
  ('DOCUMENTS_RECEIVED', 'Doklady přijaty',    0, 'blue',   1, 'start'),
  ('LOGGED',             'Zapsáno',             1, 'gray',   1, NULL),
  ('COMPLETENESS_CHECK', 'Kontrola úplnosti',   2, 'yellow', 1, 'completeness_check'),
  ('AWAITING_CLIENT',    'Čekáme na klienta',   3, 'orange', 1, 'awaiting_client'),
  ('DATA_ENTRY',         'Zadávání do FORM',    4, 'purple', 1, NULL),
  ('TURNOVER_CHECK',     'Kontrola obratů',     5, 'indigo', 1, NULL),
  ('SUBMITTED',          'Odesláno',            6, 'teal',   1, 'submitted'),
  ('DELIVERY_VERIFIED',  'Doručenka ověřena',   7, 'green',  1, 'delivery_verified'),
  ('ARCHIVED',           'Archivováno',         8, 'gray',   1, 'archived');
