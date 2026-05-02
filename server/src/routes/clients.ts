import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';
import { lookupIco } from '../services/ares';

const router = Router();

const ClientSchema = z.object({
  ico: z.string().min(1),
  name: z.string().min(1),
  address: z.string().optional(),
  legal_form: z.string().optional(),
  vat_payer: z.boolean().default(false),
  notes: z.string().optional(),
  contact_name: z.string().optional(),
  contact_email: z.string().optional(),
  contact_phone: z.string().optional(),
  contact_salutation: z.string().optional(),
});

router.get('/', (req, res) => {
  const db = getDb();
  const showArchived = req.query.show_archived === '1';
  const clients = db
    .prepare(`SELECT * FROM clients ${showArchived ? '' : 'WHERE archived = 0'} ORDER BY name`)
    .all();
  res.json(clients);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.status(404).json({ error: 'Klient nenalezen' });
  res.json(client);
});

router.post('/', (req, res) => {
  const parse = ClientSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const d = parse.data;

  try {
    const result = db
      .prepare(
        `INSERT INTO clients (ico, name, address, legal_form, vat_payer, notes, contact_name, contact_email, contact_phone, contact_salutation)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(d.ico, d.name, d.address ?? null, d.legal_form ?? null, d.vat_payer ? 1 : 0, d.notes ?? null,
        d.contact_name ?? null, d.contact_email ?? null, d.contact_phone ?? null, d.contact_salutation ?? null);

    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(client);
  } catch (err: any) {
    if (err.message?.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Klient s tímto IČO již existuje' });
    }
    throw err;
  }
});

router.put('/:id', (req, res) => {
  const parse = ClientSchema.partial().safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Klient nenalezen' });

  const d = parse.data;
  db.prepare(
    `UPDATE clients SET
      ico = ?, name = ?, address = ?, legal_form = ?, vat_payer = ?, notes = ?,
      contact_name = ?, contact_email = ?, contact_phone = ?, contact_salutation = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.ico ?? existing.ico,
    d.name ?? existing.name,
    d.address ?? existing.address,
    d.legal_form ?? existing.legal_form,
    d.vat_payer !== undefined ? (d.vat_payer ? 1 : 0) : existing.vat_payer,
    d.notes ?? existing.notes,
    d.contact_name !== undefined ? (d.contact_name || null) : existing.contact_name,
    d.contact_email !== undefined ? (d.contact_email || null) : existing.contact_email,
    d.contact_phone !== undefined ? (d.contact_phone || null) : existing.contact_phone,
    d.contact_salutation !== undefined ? (d.contact_salutation || null) : existing.contact_salutation,
    req.params.id,
  );

  res.json(db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id));
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM clients WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Klient nenalezen' });
  res.status(204).end();
});

// Toggle archive status
router.patch('/:id/archive', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Klient nenalezen' });

  const newVal = existing.archived ? 0 : 1;
  db.prepare(`UPDATE clients SET archived = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(newVal, req.params.id);
  res.json(db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id));
});

// Refresh client data from ARES (updates name, address, legal_form, vat_payer)
router.post('/:id/ares-refresh', async (req, res, next) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Klient nenalezen' });

    const subject = await lookupIco(existing.ico);
    db.prepare(
      `UPDATE clients SET name = ?, address = ?, legal_form = ?, vat_payer = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(subject.name, subject.address, subject.legalForm, subject.vatPayer ? 1 : 0, req.params.id);
    res.json(db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Chyba při komunikaci s ARES';
    if (msg.includes('nenalezeno')) return res.status(404).json({ error: msg });
    next(err);
  }
});

export default router;
