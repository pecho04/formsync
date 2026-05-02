import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';

const router = Router();

const TemplateSchema = z.object({
  tax_type: z.string().min(1),
  label: z.string().min(1),
  required: z.boolean().default(true),
  vat_payer_only: z.boolean().default(false),
});

router.get('/', (req, res) => {
  const db = getDb();
  const where = req.query.tax_type ? 'WHERE tax_type = ?' : '';
  const stmt = db.prepare(`SELECT * FROM document_templates ${where} ORDER BY tax_type, id`);
  const rows = req.query.tax_type ? stmt.all(String(req.query.tax_type)) : stmt.all();
  res.json(rows);
});

router.post('/', (req, res) => {
  const parse = TemplateSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const { tax_type, label, required, vat_payer_only } = parse.data;
  const result = db
    .prepare('INSERT INTO document_templates (tax_type, label, required, vat_payer_only) VALUES (?, ?, ?, ?)')
    .run(tax_type, label, required ? 1 : 0, vat_payer_only ? 1 : 0);

  res.status(201).json(db.prepare('SELECT * FROM document_templates WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/:id', (req, res) => {
  const parse = TemplateSchema.partial().safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM document_templates WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Šablona nenalezena' });

  const d = parse.data;
  db.prepare('UPDATE document_templates SET tax_type = ?, label = ?, required = ?, vat_payer_only = ? WHERE id = ?').run(
    d.tax_type ?? existing.tax_type,
    d.label ?? existing.label,
    d.required !== undefined ? (d.required ? 1 : 0) : existing.required,
    d.vat_payer_only !== undefined ? (d.vat_payer_only ? 1 : 0) : existing.vat_payer_only,
    req.params.id,
  );

  res.json(db.prepare('SELECT * FROM document_templates WHERE id = ?').get(req.params.id));
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM document_templates WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Šablona nenalezena' });
  res.status(204).end();
});

export default router;
