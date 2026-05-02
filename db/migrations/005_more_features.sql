-- Templates can be restricted to VAT-payer clients only
ALTER TABLE document_templates ADD COLUMN vat_payer_only INTEGER NOT NULL DEFAULT 0;

-- Auto-recurring case creation after archival
INSERT OR IGNORE INTO settings (key, value) VALUES ('auto_recurring', '0');

-- Days in a stage before it's considered "stuck" (shown as a warning)
INSERT OR IGNORE INTO settings (key, value) VALUES ('stuck_threshold_days', '7');
