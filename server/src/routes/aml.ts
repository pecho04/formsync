import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';

const router = Router();

const amlPersonSchema = z.object({
  name: z.string().min(1),
  role: z.string().default('jednatel'),
  id_type: z.enum(['OP', 'PASS']).default('OP'),
  id_number: z.string().optional(),
  id_expiry: z.string().optional(), // YYYY-MM-DD
  notes: z.string().optional(),
});

// GET /api/aml?client_id=:id
router.get('/', (req, res) => {
  const clientId = Number(req.query.client_id);
  if (!clientId) return res.status(400).json({ error: 'client_id required' });
  const db = getDb();
  const rows = db.prepare('SELECT * FROM aml_persons WHERE client_id = ? ORDER BY name').all(clientId);
  res.json(rows);
});

// POST /api/aml
router.post('/', (req, res) => {
  const parsed = amlPersonSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const clientId = Number(req.body.client_id);
  if (!clientId) return res.status(400).json({ error: 'client_id required' });
  const { name, role, id_type, id_number, id_expiry, notes } = parsed.data;
  const db = getDb();
  const result = db.prepare(`
    INSERT INTO aml_persons (client_id, name, role, id_type, id_number, id_expiry, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(clientId, name, role, id_type, id_number ?? null, id_expiry ?? null, notes ?? null);
  const row = db.prepare('SELECT * FROM aml_persons WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(row);
});

// PUT /api/aml/:id
router.put('/:id', (req, res) => {
  const parsed = amlPersonSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const db = getDb();
  const existing = db.prepare('SELECT * FROM aml_persons WHERE id = ?').get(Number(req.params.id)) as any;
  if (!existing) return res.status(404).json({ error: 'AML person not found' });
  const d = parsed.data;
  db.prepare(`
    UPDATE aml_persons SET
      name = ?, role = ?, id_type = ?, id_number = ?, id_expiry = ?, notes = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    d.name ?? existing.name,
    d.role ?? existing.role,
    d.id_type ?? existing.id_type,
    d.id_number !== undefined ? (d.id_number ?? null) : existing.id_number,
    d.id_expiry !== undefined ? (d.id_expiry ?? null) : existing.id_expiry,
    d.notes !== undefined ? (d.notes ?? null) : existing.notes,
    existing.id,
  );
  const row = db.prepare('SELECT * FROM aml_persons WHERE id = ?').get(existing.id);
  res.json(row);
});

// DELETE /api/aml/:id
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM aml_persons WHERE id = ?').run(Number(req.params.id));
  res.status(204).end();
});

export default router;
