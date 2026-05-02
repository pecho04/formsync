import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';

const router = Router();

const ALLOWED_KEYS = [
  'advisor_name', 'advisor_email', 'firm_name',
  'auto_recurring', 'stuck_threshold_days',
  'hidden_stages', 'stage_label_overrides',
] as const;

const SETTING_DEFAULTS: Record<string, string> = {
  advisor_name: '',
  advisor_email: '',
  firm_name: '',
  auto_recurring: '0',
  stuck_threshold_days: '7',
  hidden_stages: '',
  stage_label_overrides: '{}',
};

function allSettings(db: ReturnType<typeof getDb>) {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  return { ...SETTING_DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}

router.get('/', (_req, res) => {
  res.json(allSettings(getDb()));
});

router.put('/', (req, res) => {
  const parse = z
    .record(z.enum(ALLOWED_KEYS), z.string())
    .safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  db.exec('BEGIN');
  try {
    for (const [key, value] of Object.entries(parse.data)) {
      stmt.run(key, value);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json(allSettings(db));
});

export function getSetting(key: string): string {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? SETTING_DEFAULTS[key] ?? '';
}

export default router;
