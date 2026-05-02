import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const taxType = req.query.tax_type as string | undefined;
  const rows = taxType
    ? db.prepare('SELECT * FROM email_templates WHERE tax_type = ?').all(taxType)
    : db.prepare('SELECT * FROM email_templates ORDER BY tax_type').all();
  res.json(rows);
});

router.get('/:taxType', (req, res) => {
  const db = getDb();
  const tmpl = db.prepare('SELECT * FROM email_templates WHERE tax_type = ?').get(req.params.taxType);
  if (!tmpl) return res.status(404).json({ error: 'Šablona nenalezena' });
  res.json(tmpl);
});

router.put('/:taxType', (req, res) => {
  const parse = z.object({
    subject: z.string().optional().default(''),
    body_template: z.string().optional().default(''),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const { subject, body_template } = parse.data;

  db.prepare(`
    INSERT INTO email_templates (tax_type, subject, body_template)
    VALUES (?, ?, ?)
    ON CONFLICT(tax_type) DO UPDATE SET
      subject = excluded.subject,
      body_template = excluded.body_template,
      updated_at = datetime('now')
  `).run(req.params.taxType, subject, body_template);

  res.json(db.prepare('SELECT * FROM email_templates WHERE tax_type = ?').get(req.params.taxType));
});

router.delete('/:taxType', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM email_templates WHERE tax_type = ?').run(req.params.taxType);
  if (result.changes === 0) return res.status(404).json({ error: 'Šablona nenalezena' });
  res.status(204).end();
});

export default router;
