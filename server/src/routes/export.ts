import express, { Router } from 'express';
import { z } from 'zod';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { exportCasesToCsv } from '../export/formStudio';
import { getDb, closeDb } from '../db/database';

const router = Router();

const DB_PATH = path.resolve(__dirname, '../../../data/formsync.db');

router.get('/backup', (_req, res) => {
  if (!fs.existsSync(DB_PATH)) {
    return res.status(404).json({ error: 'Databáze nenalezena' });
  }
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="formsync-backup-${date}.db"`);
  fs.createReadStream(DB_PATH).pipe(res);
});

router.post('/form-studio', (req, res) => {
  const parse = z.object({ caseIds: z.array(z.number().int().positive()) }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  try {
    const csv = exportCasesToCsv(parse.data.caseIds);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="form-studio-export.csv"');
    res.send('﻿' + csv); // BOM for Excel/Form Studio UTF-8 compatibility
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Export filtered cases to generic CSV
router.post('/cases-csv', (req, res) => {
  const parse = z.object({ caseIds: z.array(z.number().int().positive()) }).safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

  const db = getDb();
  const rows = parse.data.caseIds
    .map((id) =>
      db
        .prepare(
          `SELECT ca.*, cl.name AS client_name, cl.ico
           FROM cases ca JOIN clients cl ON cl.id = ca.client_id
           WHERE ca.id = ?`
        )
        .get(id) as any
    )
    .filter(Boolean);

  const escape = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = 'Klient;IČO;Typ;Období;Stav;Termín;Poznámky;Ref_doručení;Datum_doručení;P7S_ověřeno;P7S_soubor';
  const lines = rows.map((r: any) =>
    [
      r.client_name, r.ico, r.tax_type, r.period, r.stage,
      r.deadline ?? '', r.notes ?? '',
      r.delivery_ref ?? '', r.delivery_date ?? '',
      r.p7s_verified ? 'ANO' : 'NE',
      r.p7s_file_name ?? '',
    ]
      .map(escape)
      .join(';')
  );

  const BOM = '﻿';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cases-export.csv"');
  res.send(BOM + [header, ...lines].join('\r\n'));
});

// Restore database from uploaded file
router.post('/restore', express.raw({ type: '*/*', limit: '100mb' }), (req, res) => {
  const bytes = req.body as Buffer;
  if (!bytes?.length) return res.status(400).json({ error: 'Žádný soubor nebyl nahrán' });

  const tmpPath = path.join(os.tmpdir(), `formsync-restore-${Date.now()}.db`);
  fs.writeFileSync(tmpPath, bytes);

  try {
    const testDb = new DatabaseSync(tmpPath);
    testDb.close();
  } catch {
    fs.unlinkSync(tmpPath);
    return res.status(400).json({ error: 'Soubor není platná SQLite databáze' });
  }

  // Close existing connection (with WAL checkpoint) before touching the file,
  // then purge WAL/SHM so the restored DB opens cleanly.
  closeDb();
  for (const suffix of ['-wal', '-shm']) {
    const p = DB_PATH + suffix;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const bakPath = `${DB_PATH}.bak-${Date.now()}`;
  if (fs.existsSync(DB_PATH)) fs.copyFileSync(DB_PATH, bakPath);
  fs.copyFileSync(tmpPath, DB_PATH);
  fs.unlinkSync(tmpPath);

  // Re-open and run any pending migrations on the restored DB
  getDb();

  res.json({ ok: true, message: 'Databáze obnovena.' });
});

export default router;
