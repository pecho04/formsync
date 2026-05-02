import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';

const router = Router();

router.get('/', (_req, res) => {
  const rows = getDb().prepare('SELECT * FROM stages ORDER BY position ASC').all();
  res.json(rows);
});

router.post('/', (req, res) => {
  const parse = z.object({
    label: z.string().min(1).max(100),
    color: z.string().optional(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const { label, color = 'gray' } = parse.data;

  const baseCode = 'CUSTOM_' + label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30).replace(/_+$/, '');
  let code = baseCode;
  let n = 1;
  while (db.prepare('SELECT code FROM stages WHERE code = ?').get(code)) {
    code = `${baseCode}_${n++}`;
  }

  const maxPos = ((db.prepare('SELECT MAX(position) as m FROM stages').get() as any)?.m ?? -1) as number;
  db.prepare('INSERT INTO stages (code, label, position, color, is_system, role) VALUES (?, ?, ?, ?, 0, NULL)')
    .run(code, label, maxPos + 1, color);

  res.status(201).json(db.prepare('SELECT * FROM stages WHERE code = ?').get(code));
});

router.put('/:code', (req, res) => {
  const parse = z.object({
    label: z.string().min(1).max(100).optional(),
    hidden: z.boolean().optional(),
    color: z.string().optional(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM stages WHERE code = ?').get(req.params.code) as any;
  if (!existing) return res.status(404).json({ error: 'Stav nenalezen' });

  const label = parse.data.label ?? existing.label;
  const hidden = parse.data.hidden !== undefined ? (parse.data.hidden ? 1 : 0) : existing.hidden;
  const color = parse.data.color ?? existing.color;

  db.prepare('UPDATE stages SET label = ?, hidden = ?, color = ? WHERE code = ?')
    .run(label, hidden, color, req.params.code);

  res.json(db.prepare('SELECT * FROM stages WHERE code = ?').get(req.params.code));
});

router.delete('/:code', (req, res) => {
  const db = getDb();
  const stage = db.prepare('SELECT * FROM stages WHERE code = ?').get(req.params.code) as any;
  if (!stage) return res.status(404).json({ error: 'Stav nenalezen' });
  if (stage.is_system) return res.status(400).json({ error: 'Systémové stavy nelze smazat' });

  const inUse = ((db.prepare('SELECT COUNT(*) as n FROM cases WHERE stage = ?').get(req.params.code) as any)?.n ?? 0) as number;
  if (inUse > 0) return res.status(400).json({ error: `Stav se používá v ${inUse} případech – nejdříve přesuňte tyto případy` });

  db.prepare('DELETE FROM stages WHERE code = ?').run(req.params.code);
  res.status(204).end();
});

router.post('/reorder', (req, res) => {
  const parse = z.object({ codes: z.array(z.string()) }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const stmt = db.prepare('UPDATE stages SET position = ? WHERE code = ?');
  db.exec('BEGIN');
  try {
    parse.data.codes.forEach((code, i) => stmt.run(i, code));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  res.json({ ok: true });
});

export default router;
