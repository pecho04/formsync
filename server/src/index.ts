import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db/database';
import aresRouter from './routes/ares';
import clientsRouter from './routes/clients';
import casesRouter from './routes/cases';
import exportRouter from './routes/export';
import templatesRouter from './routes/templates';
import taxTypesRouter from './routes/taxTypes';
import settingsRouter from './routes/settings';
import searchRouter from './routes/search';
import emailTemplatesRouter from './routes/email-templates';
import stagesRouter from './routes/stages';
import amlRouter from './routes/aml';
import statsRouter from './routes/stats';

const app = express();
const PORT = process.env.PORT ?? 3001;

const P7S_DIR = path.resolve(__dirname, '../../data/p7s');
fs.mkdirSync(P7S_DIR, { recursive: true });

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

// Warm up DB / run migrations on startup
getDb();

app.use('/api/ares', aresRouter);
app.use('/api/clients', clientsRouter);

// Must be registered before routers that use /:id to avoid param shadowing
app.get('/api/aml/expiring', (_req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT p.id, p.client_id, p.name, p.role, p.id_type, p.id_number, p.id_expiry, p.notes,
           cl.name AS client_name, cl.ico
    FROM aml_persons p
    JOIN clients cl ON cl.id = p.client_id
    WHERE p.id_expiry IS NOT NULL
    ORDER BY p.id_expiry
  `).all();
  res.json(rows);
});

app.get('/api/email-reminders', (_req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT el.id, el.case_id, el.sent_at, el.follow_up_due,
           cl.name AS client_name, cl.ico, c.tax_type, c.period
    FROM email_log el
    JOIN cases c ON c.id = el.case_id
    JOIN clients cl ON cl.id = c.client_id
    WHERE el.follow_up_due IS NOT NULL
    ORDER BY el.follow_up_due
  `).all();
  res.json(rows);
});

// Log entry deletions registered at app level to guarantee route resolution
app.delete('/api/cases/:caseId/stage-log/:logId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM stage_log WHERE id = ? AND case_id = ?')
    .run(req.params.logId, req.params.caseId);
  if (result.changes === 0) return res.status(404).json({ error: 'Záznam nenalezen' });
  res.status(204).end();
});

app.delete('/api/cases/:caseId/email-log/:logId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM email_log WHERE id = ? AND case_id = ?')
    .run(req.params.logId, req.params.caseId);
  if (result.changes === 0) return res.status(404).json({ error: 'Záznam nenalezen' });
  res.status(204).end();
});

app.delete('/api/cases/:caseId/phone-log/:logId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM phone_log WHERE id = ? AND case_id = ?')
    .run(req.params.logId, req.params.caseId);
  if (result.changes === 0) return res.status(404).json({ error: 'Záznam nenalezen' });
  res.status(204).end();
});

// P7S file upload / download / delete
app.post('/api/cases/:id/p7s', express.raw({ type: '*/*', limit: '20mb' }), (req, res) => {
  const db = getDb();
  const caseId = req.params.id;
  const existing = db.prepare('SELECT id FROM cases WHERE id = ?').get(caseId) as { id: number } | undefined;
  if (!existing) return res.status(404).json({ error: 'Případ nenalezen' });
  const fileName = decodeURIComponent((req.headers['x-file-name'] as string) || 'dorucenka.p7s');
  const filePath = path.join(P7S_DIR, `${caseId}.p7s`);
  fs.writeFileSync(filePath, req.body as Buffer);
  db.prepare(`
    UPDATE cases SET p7s_file_name = ?, p7s_verified = 1,
      p7s_verified_at = COALESCE(p7s_verified_at, datetime('now')),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(fileName, caseId);
  const c = db.prepare(`
    SELECT ca.*, cl.name AS client_name, cl.ico
    FROM cases ca JOIN clients cl ON cl.id = ca.client_id
    WHERE ca.id = ?
  `).get(caseId);
  res.json(c);
});

app.get('/api/cases/:id/p7s', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT p7s_file_name FROM cases WHERE id = ?').get(req.params.id) as { p7s_file_name: string | null } | undefined;
  if (!row || !row.p7s_file_name) return res.status(404).json({ error: 'Soubor nenalezen' });
  const filePath = path.join(P7S_DIR, `${req.params.id}.p7s`);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Soubor nenalezen' });
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(row.p7s_file_name)}"`);
  res.setHeader('Content-Type', 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
});

app.delete('/api/cases/:id/p7s', (req, res) => {
  const db = getDb();
  const caseId = req.params.id;
  const filePath = path.join(P7S_DIR, `${caseId}.p7s`);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  db.prepare(`
    UPDATE cases SET p7s_file_name = NULL, p7s_verified = 0, p7s_verified_at = NULL,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(caseId);
  const c = db.prepare(`
    SELECT ca.*, cl.name AS client_name, cl.ico
    FROM cases ca JOIN clients cl ON cl.id = ca.client_id
    WHERE ca.id = ?
  `).get(caseId);
  res.json(c);
});

app.use('/api/cases', casesRouter);
app.use('/api/export', exportRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/tax-types', taxTypesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/search', searchRouter);
app.use('/api/email-templates', emailTemplatesRouter);
app.use('/api/stages', stagesRouter);
app.use('/api/aml', amlRouter);
app.use('/api/stats', statsRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Interní chyba serveru' });
});

app.listen(PORT, () => {
  console.log(`[server] running on http://localhost:${PORT}`);
});
