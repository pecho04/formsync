import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';
import { seedDocumentsForCase, getMissingDocuments, isCaseComplete } from '../services/completeness';
import { generateEmailDraft } from '../services/emailDraft';
import { getSetting } from './settings';

function computeNextPeriod(period: string, formula: string | null): string | null {
  if (!formula) return null;
  if (formula === 'NEXT_MONTH_25') {
    const [y, m] = period.split('-').map(Number);
    if (!y || !m) return null;
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  const year = parseInt(period, 10);
  if (isNaN(year)) return null;
  return String(year + 1);
}

function computeDeadlineFromFormula(formula: string | null, period: string): string | null {
  if (!formula || !period) return null;
  if (formula === 'NEXT_MONTH_25') {
    const [y, m] = period.split('-').map(Number);
    if (!y || !m) return null;
    const nm = m === 12 ? 1 : m + 1;
    const ny = m === 12 ? y + 1 : y;
    return `${ny}-${String(nm).padStart(2, '0')}-25`;
  }
  const year = parseInt(period, 10);
  if (isNaN(year)) return null;
  if (formula === 'YEAR_PLUS1_01_31') return `${year + 1}-01-31`;
  if (formula === 'YEAR_PLUS1_03_31') return `${year + 1}-03-31`;
  if (formula === 'YEAR_PLUS1_06_30') return `${year + 1}-06-30`;
  return null;
}

const router = Router();

function getValidStages(): string[] {
  return (getDb().prepare('SELECT code FROM stages').all() as { code: string }[]).map((r) => r.code);
}

const DOC_STATUSES = ['missing', 'partial', 'received'] as const;

function caseSchema() {
  const db = getDb();
  const validCodes = (db.prepare('SELECT code FROM tax_types').all() as { code: string }[]).map((r) => r.code);
  return z.object({
    client_id: z.number().int().positive(),
    tax_type: z.string().refine((v) => validCodes.includes(v), { message: 'Neplatný typ případu' }),
    period: z.string().min(1),
    deadline: z.string().optional(),
    notes: z.string().optional(),
  });
}

router.get('/', (req, res) => {
  const db = getDb();
  const clientId = req.query.client_id ? Number(req.query.client_id) : null;
  const where = clientId ? 'WHERE ca.client_id = ?' : '';

  const stmt = db.prepare(
    `SELECT ca.*, cl.name AS client_name, cl.ico
     FROM cases ca JOIN clients cl ON cl.id = ca.client_id
     ${where}
     ORDER BY ca.updated_at DESC`
  );
  const cases = clientId ? stmt.all(clientId) : stmt.all();
  res.json(cases);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const c = db
    .prepare(
      `SELECT ca.*, cl.name AS client_name, cl.ico
       FROM cases ca JOIN clients cl ON cl.id = ca.client_id
       WHERE ca.id = ?`
    )
    .get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Případ nenalezen' });

  const docs = db
    .prepare('SELECT * FROM documents WHERE case_id = ? ORDER BY is_custom, id')
    .all(req.params.id);
  const log = db
    .prepare('SELECT * FROM stage_log WHERE case_id = ? ORDER BY created_at')
    .all(req.params.id);

  res.json({ ...c as object, documents: docs, stageLog: log });
});

router.post('/', (req, res) => {
  const parse = caseSchema().safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const d = parse.data;

  try {
    const result = db
      .prepare(
        `INSERT INTO cases (client_id, tax_type, period, deadline, notes)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(d.client_id, d.tax_type, d.period, d.deadline ?? null, d.notes ?? null);

    const caseId = result.lastInsertRowid as number;
    const client = db.prepare('SELECT vat_payer FROM clients WHERE id = ?').get(d.client_id) as any;
    seedDocumentsForCase(caseId, d.tax_type, !!client?.vat_payer);

    db.prepare(
      `INSERT INTO stage_log (case_id, from_stage, to_stage, note)
       VALUES (?, NULL, 'DOCUMENTS_RECEIVED', 'Případ vytvořen')`
    ).run(caseId);

    const newCase = db.prepare('SELECT * FROM cases WHERE id = ?').get(caseId);
    res.status(201).json(newCase);
  } catch (err: any) {
    if (err.message?.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Případ pro toto IČO, typ daně a období již existuje' });
    }
    throw err;
  }
});

// Bulk stage transition
router.post('/bulk-stage', (req, res) => {
  const parse = z.object({
    ids: z.array(z.number().int().positive()).min(1),
    stage: z.string().refine((v) => getValidStages().includes(v), { message: 'Neplatný stav' }),
    note: z.string().optional(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const { ids, stage, note } = parse.data;

  let updated = 0;
  db.exec('BEGIN');
  try {
    for (const id of ids) {
      const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as any;
      if (!existing) continue;
      db.prepare(`UPDATE cases SET stage = ?, updated_at = datetime('now') WHERE id = ?`).run(stage, id);
      db.prepare(`INSERT INTO stage_log (case_id, from_stage, to_stage, note) VALUES (?, ?, ?, ?)`).run(
        id, existing.stage, stage, note ?? null
      );
      updated++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ updated });
});

// Update case notes
router.patch('/:id', (req, res) => {
  const parse = z.object({ notes: z.string().optional().nullable() }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Případ nenalezen' });

  db.prepare(`UPDATE cases SET notes = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(parse.data.notes ?? null, req.params.id);

  const c = db.prepare(
    `SELECT ca.*, cl.name AS client_name, cl.ico FROM cases ca JOIN clients cl ON cl.id = ca.client_id WHERE ca.id = ?`
  ).get(req.params.id);
  res.json(c);
});

// Advance or set stage
router.patch('/:id/stage', (req, res) => {
  const parse = z.object({
    stage: z.string().refine((v) => getValidStages().includes(v), { message: 'Neplatný stav' }),
    note: z.string().optional(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Případ nenalezen' });

  const { stage, note } = parse.data;
  db.prepare(`UPDATE cases SET stage = ?, updated_at = datetime('now') WHERE id = ?`).run(stage, req.params.id);
  db.prepare(`INSERT INTO stage_log (case_id, from_stage, to_stage, note) VALUES (?, ?, ?, ?)`).run(
    req.params.id, existing.stage, stage, note ?? null
  );

  // Auto-recurring: when archiving, optionally create next period's case
  if (stage === 'ARCHIVED' && getSetting('auto_recurring') === '1') {
    const tt = db.prepare('SELECT deadline_formula FROM tax_types WHERE code = ?').get(existing.tax_type) as any;
    const nextP = computeNextPeriod(existing.period, tt?.deadline_formula ?? null);
    if (nextP) {
      const nextDeadline = computeDeadlineFromFormula(tt?.deadline_formula ?? null, nextP);
      const clientRow = db.prepare('SELECT vat_payer FROM clients WHERE id = ?').get(existing.client_id) as any;
      const nr = db.prepare(
        `INSERT OR IGNORE INTO cases (client_id, tax_type, period, deadline) VALUES (?, ?, ?, ?)`
      ).run(existing.client_id, existing.tax_type, nextP, nextDeadline ?? null);
      if (nr.changes > 0) {
        const newId = nr.lastInsertRowid as number;
        seedDocumentsForCase(newId, existing.tax_type, !!clientRow?.vat_payer);
        db.prepare(
          `INSERT INTO stage_log (case_id, from_stage, to_stage, note) VALUES (?, NULL, 'DOCUMENTS_RECEIVED', ?)`
        ).run(newId, `Automaticky vytvořeno po archivaci případu za období ${existing.period}`);
      }
    }
  }

  res.json(db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id));
});

// Update document status + partial note
router.patch('/:id/documents/:docId', (req, res) => {
  const parse = z.object({
    status: z.enum(DOC_STATUSES),
    partial_note: z.string().optional().nullable(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const { status, partial_note } = parse.data;

  const note = status === 'partial' ? (partial_note ?? null) : null;
  const received = status === 'received' ? 1 : 0;

  const result = db
    .prepare(
      `UPDATE documents SET status = ?, partial_note = ?, received = ? WHERE id = ? AND case_id = ?`
    )
    .run(status, note, received, req.params.docId, req.params.id);

  if (result.changes === 0) return res.status(404).json({ error: 'Dokument nenalezen' });
  res.json({
    ok: true,
    complete: isCaseComplete(Number(req.params.id)),
  });
});

// Add a custom (ad-hoc) document to a specific case
router.post('/:id/documents', (req, res) => {
  const parse = z.object({
    label: z.string().min(1),
    required: z.boolean().default(true),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const caseExists = db.prepare('SELECT id FROM cases WHERE id = ?').get(req.params.id);
  if (!caseExists) return res.status(404).json({ error: 'Případ nenalezen' });

  const result = db
    .prepare(
      `INSERT INTO documents (case_id, label, required, is_custom) VALUES (?, ?, ?, 1)`
    )
    .run(req.params.id, parse.data.label, parse.data.required ? 1 : 0);

  res.status(201).json(db.prepare('SELECT * FROM documents WHERE id = ?').get(result.lastInsertRowid));
});

// Delete a custom document (only custom docs can be deleted)
router.delete('/:id/documents/:docId', (req, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM documents WHERE id = ? AND case_id = ? AND is_custom = 1')
    .run(req.params.docId, req.params.id);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Vlastní dokument nenalezen (nebo nelze odstranit standardní podklad)' });
  }
  res.status(204).end();
});

// Get missing/partial documents
router.get('/:id/missing', (req, res) => {
  const missing = getMissingDocuments(Number(req.params.id));
  res.json({ missing, complete: missing.filter((m) => m.required).length === 0 });
});

// Generate email draft (uses custom template if configured)
router.get('/:id/email-draft', (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT ca.tax_type, ca.period, cl.name AS client_name, cl.contact_name, cl.contact_salutation
       FROM cases ca JOIN clients cl ON cl.id = ca.client_id
       WHERE ca.id = ?`
    )
    .get(req.params.id) as any;

  if (!row) return res.status(404).json({ error: 'Případ nenalezen' });

  const missing = getMissingDocuments(Number(req.params.id));
  const actionable = missing.filter((m) => m.required || m.status !== 'received');

  if (actionable.length === 0) {
    return res.json({ draft: null, message: 'Všechny podklady jsou kompletní.' });
  }

  const advisorName = (req.query.advisor as string) ||
    (db.prepare("SELECT value FROM settings WHERE key = 'advisor_name'").get() as any)?.value ||
    'daňová poradkyně';

  const customTemplate = db
    .prepare('SELECT body_template FROM email_templates WHERE tax_type = ?')
    .get(row.tax_type) as { body_template: string } | undefined;

  const draft = generateEmailDraft({
    clientName: row.client_name,
    contactName: row.contact_name ?? undefined,
    contactSalutation: row.contact_salutation ?? undefined,
    taxType: row.tax_type,
    period: row.period,
    missing,
    advisorName,
  }, customTemplate?.body_template || undefined);

  res.json({ draft });
});

// Delete a stage log entry
router.delete('/:id/stage-log/:logId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM stage_log WHERE id = ? AND case_id = ?').run(req.params.logId, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Záznam nenalezen' });
  res.status(204).end();
});

// Delete an email log entry
router.delete('/:id/email-log/:logId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM email_log WHERE id = ? AND case_id = ?').run(req.params.logId, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Záznam nenalezen' });
  res.status(204).end();
});

// Delete a phone log entry
router.delete('/:id/phone-log/:logId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM phone_log WHERE id = ? AND case_id = ?').run(req.params.logId, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Záznam nenalezen' });
  res.status(204).end();
});

// Phone log — list
router.get('/:id/phone-log', (req, res) => {
  const db = getDb();
  const log = db.prepare('SELECT * FROM phone_log WHERE case_id = ? ORDER BY called_at DESC').all(req.params.id);
  res.json(log);
});

// Phone log — create entry
router.post('/:id/phone-log', (req, res) => {
  const parse = z.object({
    note: z.string().optional(),
    called_at: z.string().optional(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  if (!db.prepare('SELECT id FROM cases WHERE id = ?').get(req.params.id)) {
    return res.status(404).json({ error: 'Případ nenalezen' });
  }

  const result = db.prepare(
    `INSERT INTO phone_log (case_id, called_at, note) VALUES (?, COALESCE(?, datetime('now')), ?)`
  ).run(req.params.id, parse.data.called_at ?? null, parse.data.note ?? null);
  res.status(201).json(db.prepare('SELECT * FROM phone_log WHERE id = ?').get(result.lastInsertRowid));
});

// Email log — list
router.get('/:id/email-log', (req, res) => {
  const db = getDb();
  const log = db
    .prepare('SELECT * FROM email_log WHERE case_id = ? ORDER BY sent_at DESC')
    .all(req.params.id);
  res.json(log);
});

// Email log — create entry ("mark as sent")
router.post('/:id/email-log', (req, res) => {
  const parse = z.object({
    draft_text: z.string(),
    follow_up_due: z.string().optional().nullable(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  if (!db.prepare('SELECT id FROM cases WHERE id = ?').get(req.params.id)) {
    return res.status(404).json({ error: 'Případ nenalezen' });
  }

  const result = db
    .prepare('INSERT INTO email_log (case_id, draft_text, follow_up_due) VALUES (?, ?, ?)')
    .run(req.params.id, parse.data.draft_text, parse.data.follow_up_due ?? null);
  res.status(201).json(db.prepare('SELECT * FROM email_log WHERE id = ?').get(result.lastInsertRowid));
});

// Bulk create — one case per listed client_id
router.post('/bulk', (req, res) => {
  const parse = z.object({
    tax_type: z.string().min(1),
    period: z.string().min(1),
    deadline: z.string().optional(),
    client_ids: z.array(z.number().int().positive()).min(1),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const { tax_type, period, deadline, client_ids } = parse.data;

  const insertCase = db.prepare(
    `INSERT OR IGNORE INTO cases (client_id, tax_type, period, deadline)
     VALUES (?, ?, ?, ?)`
  );
  const insertLog = db.prepare(
    `INSERT INTO stage_log (case_id, from_stage, to_stage, note) VALUES (?, NULL, 'DOCUMENTS_RECEIVED', 'Hromadné vytvoření')`
  );

  const created: number[] = [];
  const skipped: number[] = [];

  db.exec('BEGIN');
  try {
    for (const clientId of client_ids) {
      const result = insertCase.run(clientId, tax_type, period, deadline ?? null);
      if (result.changes > 0) {
        const caseId = result.lastInsertRowid as number;
        const cl = db.prepare('SELECT vat_payer FROM clients WHERE id = ?').get(clientId) as any;
        seedDocumentsForCase(caseId, tax_type, !!cl?.vat_payer);
        insertLog.run(caseId);
        created.push(caseId);
      } else {
        skipped.push(clientId);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.status(201).json({ created: created.length, skipped: skipped.length, caseIds: created });
});

// Delivery confirmation update
router.patch('/:id/delivery', (req, res) => {
  const parse = z.object({
    delivery_ref:    z.string().optional().nullable(),
    delivery_date:   z.string().optional().nullable(),
    delivery_note:   z.string().optional().nullable(),
    p7s_verified:    z.boolean().optional(),
  }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Případ nenalezen' });

  const d = parse.data;
  const newVerified = d.p7s_verified !== undefined ? (d.p7s_verified ? 1 : 0) : existing.p7s_verified;
  const nowVerifiedAt = d.p7s_verified === true && !existing.p7s_verified
    ? new Date().toISOString()
    : d.p7s_verified === false
    ? null
    : existing.p7s_verified_at;

  db.prepare(
    `UPDATE cases SET delivery_ref = ?, delivery_date = ?, delivery_note = ?,
      p7s_verified = ?, p7s_verified_at = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.delivery_ref !== undefined ? d.delivery_ref : existing.delivery_ref,
    d.delivery_date !== undefined ? d.delivery_date : existing.delivery_date,
    d.delivery_note !== undefined ? d.delivery_note : existing.delivery_note,
    newVerified,
    nowVerifiedAt,
    req.params.id,
  );

  res.json(db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id));
});

export default router;
