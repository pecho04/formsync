import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';

const router = Router();

const DEADLINE_FORMULAS = [
  'NEXT_MONTH_25',
  'YEAR_PLUS1_01_31',
  'YEAR_PLUS1_03_31',
  'YEAR_PLUS1_06_30',
] as const;

const CodeSchema = z
  .string()
  .min(1)
  .max(30)
  .regex(/^[A-Z0-9_]+$/, 'Kód musí obsahovat jen velká písmena, číslice a podtržítko');

const FormulaSchema = z.enum(DEADLINE_FORMULAS).nullable().optional();

router.get('/', (_req, res) => {
  const db = getDb();
  res.json(db.prepare('SELECT * FROM tax_types ORDER BY id').all());
});

router.post('/', (req, res) => {
  const parse = z.object({
    code: CodeSchema,
    label: z.string().min(1),
    deadline_formula: FormulaSchema,
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  try {
    const result = db
      .prepare('INSERT INTO tax_types (code, label, deadline_formula) VALUES (?, ?, ?)')
      .run(parse.data.code, parse.data.label, parse.data.deadline_formula ?? null);
    res.status(201).json(db.prepare('SELECT * FROM tax_types WHERE id = ?').get(result.lastInsertRowid));
  } catch (err: any) {
    if (err.message?.includes('UNIQUE')) {
      return res.status(409).json({ error: `Kód "${parse.data.code}" již existuje` });
    }
    throw err;
  }
});

router.put('/:id', (req, res) => {
  const parse = z.object({
    label: z.string().min(1).optional(),
    deadline_formula: FormulaSchema,
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM tax_types WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Typ nenalezen' });

  db.prepare('UPDATE tax_types SET label = ?, deadline_formula = ? WHERE id = ?').run(
    parse.data.label ?? existing.label,
    'deadline_formula' in parse.data ? (parse.data.deadline_formula ?? null) : existing.deadline_formula,
    req.params.id,
  );

  res.json(db.prepare('SELECT * FROM tax_types WHERE id = ?').get(req.params.id));
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const type = db.prepare('SELECT * FROM tax_types WHERE id = ?').get(req.params.id) as any;
  if (!type) return res.status(404).json({ error: 'Typ nenalezen' });

  const inUse = db
    .prepare('SELECT COUNT(*) as cnt FROM cases WHERE tax_type = ?')
    .get(type.code) as { cnt: number };
  if (inUse.cnt > 0) {
    return res.status(409).json({
      error: `Typ "${type.code}" se používá v ${inUse.cnt} případech a nelze ho smazat`,
    });
  }

  db.prepare('DELETE FROM tax_types WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

export default router;
