import { getDb } from '../db/database';

export type DocStatus = 'missing' | 'partial' | 'received';

export interface MissingDocument {
  label: string;
  required: boolean;
  status: DocStatus;
  partial_note: string | null;
}

export function getMissingDocuments(caseId: number): MissingDocument[] {
  const db = getDb();
  const docs = db
    .prepare(
      `SELECT label, required, status, partial_note
       FROM documents
       WHERE case_id = ? AND status != 'received'`
    )
    .all(caseId) as { label: string; required: number; status: DocStatus; partial_note: string | null }[];

  return docs.map((d) => ({
    label: d.label,
    required: !!d.required,
    status: d.status,
    partial_note: d.partial_note,
  }));
}

export function isCaseComplete(caseId: number): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM documents
       WHERE case_id = ? AND status != 'received' AND required = 1`
    )
    .get(caseId) as { cnt: number };
  return row.cnt === 0;
}

export function seedDocumentsForCase(caseId: number, taxType: string, vatPayer = false) {
  const db = getDb();
  const templates = db
    .prepare(`SELECT label, required, vat_payer_only FROM document_templates WHERE tax_type = ?`)
    .all(taxType) as { label: string; required: number; vat_payer_only: number }[];

  // Skip vat_payer_only templates when the client is not a VAT payer
  const applicable = templates.filter((t) => !t.vat_payer_only || vatPayer);

  const insert = db.prepare(
    `INSERT OR IGNORE INTO documents (case_id, label, required) VALUES (?, ?, ?)`
  );

  db.exec('BEGIN');
  try {
    for (const t of applicable) {
      insert.run(caseId, t.label, t.required);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
