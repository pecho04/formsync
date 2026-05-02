/**
 * Generates a sample backup database at data/sample-backup.db
 * Run from the repo root: node --experimental-sqlite scripts/generate-sample.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

mkdirSync('./data', { recursive: true });
const OUT = './data/sample-backup.db';
if (existsSync(OUT)) rmSync(OUT);
const db = new DatabaseSync(OUT);

// Apply all migrations in order and record them in _migrations
db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
const migrationsDir = resolve('./db/migrations');
const files = readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
for (const file of files) {
  const sql = readFileSync(join(migrationsDir, file), 'utf8');
  db.exec(sql);
  db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run(file);
  console.log(`✓ ${file}`);
}

// ---- Settings ----
db.exec(`
  INSERT OR REPLACE INTO settings (key, value) VALUES
    ('advisor_name',        'Mgr. Petra Nováková'),
    ('advisor_email',       'novakova@dankancelar.cz'),
    ('firm_name',           'Daňová kancelář Nováková'),
    ('auto_recurring',      '0'),
    ('stuck_threshold_days','7');
`);

// ---- Email templates ----
db.exec(`
  INSERT OR REPLACE INTO email_templates (tax_type, subject, body_template, updated_at) VALUES
  ('DPH', 'Výzva k doložení podkladů – DPH {{period}}',
   '{{salutation}}' || char(10) || char(10) || 'zasíláme Vám výzvu k doložení podkladů pro zpracování přiznání k DPH za období {{period}}.' || char(10) || char(10) || '{{missing_docs}}' || char(10) || char(10) || 'Prosíme o jejich zaslání co nejdříve, aby bylo možné dodržet zákonný termín podání.' || char(10) || char(10) || 'S pozdravem,' || char(10) || '{{advisor_name}}',
   datetime('now')),
  ('DPPO', 'Výzva k doložení podkladů – DPPO {{period}}',
   '{{salutation}}' || char(10) || char(10) || 'zasíláme Vám výzvu k doložení podkladů pro zpracování přiznání k dani z příjmů právnických osob za rok {{period}}.' || char(10) || char(10) || '{{missing_docs}}' || char(10) || char(10) || 'Prosíme o jejich zaslání nejpozději do zákonného termínu podání.' || char(10) || char(10) || 'S pozdravem,' || char(10) || '{{advisor_name}}',
   datetime('now')),
  ('DPFO', 'Výzva k doložení podkladů – DPFO {{period}}',
   '{{salutation}}' || char(10) || char(10) || 'zasíláme Vám výzvu k doložení podkladů pro zpracování Vašeho daňového přiznání za rok {{period}}.' || char(10) || char(10) || '{{missing_docs}}' || char(10) || char(10) || 'Prosíme o jejich zaslání nejpozději do zákonného termínu podání.' || char(10) || char(10) || 'S pozdravem,' || char(10) || '{{advisor_name}}',
   datetime('now'));
`);

// ---- Document templates (custom additions) ----
db.exec(`
  INSERT OR IGNORE INTO document_templates (tax_type, label, required, vat_payer_only) VALUES
    ('DPH', 'Souhrnné hlášení',          1, 0),
    ('DPPO','Výkaz zisku a ztráty',       1, 0),
    ('DPPO','Příloha k účetní závěrce',   1, 0),
    ('DPFO','Výpis z živnostenského rejstříku', 0, 0);
`);

// ---- Clients ----
const insertClient = db.prepare(`
  INSERT INTO clients (ico, name, address, legal_form, vat_payer, notes, contact_name, contact_email, contact_phone, contact_salutation, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const clients = [
  { ico: '12345678', name: 'Novák a syn s.r.o.', address: 'Václavské náměstí 12, 110 00 Praha 1', legal_form: 'Společnost s ručením omezeným', vat: 1, notes: 'Přednostní klient. Vždy kontrolovat obrat před odesláním.', contact: 'Ing. Tomáš Novák', email: 'novak@novakasyn.cz', phone: '+420 602 111 222', salutation: 'pane Nováku', created: '2025-01-10 09:00:00' },
  { ico: '23456789', name: 'Svoboda & Procházka v.o.s.', address: 'Náměstí Míru 5, 120 00 Praha 2', legal_form: 'Veřejná obchodní společnost', vat: 0, notes: null, contact: 'Mgr. Karel Svoboda', email: 'svoboda@sp-audit.cz', phone: '+420 603 222 333', salutation: 'pane Svobodo', created: '2025-02-15 10:30:00' },
  { ico: '34567890', name: 'Kratochvíl Design s.r.o.', address: 'Korunní 47, 130 00 Praha 3', legal_form: 'Společnost s ručením omezeným', vat: 1, notes: 'Klient podniká v oblasti grafického designu a reklamy.', contact: 'Lucie Kratochvílová', email: 'lucie@kratochvil-design.cz', phone: '+420 777 345 678', salutation: 'paní Kratochvílová', created: '2025-03-01 08:15:00' },
  { ico: '45678901', name: 'Jana Horáčková', address: 'Lipová alej 22, 602 00 Brno', legal_form: 'Fyzická osoba – OSVČ', vat: 0, notes: 'Účetnictví vedeno daňovou evidencí.', contact: 'Jana Horáčková', email: 'horáčková@gmail.com', phone: '+420 608 456 789', salutation: 'paní Horáčková', created: '2025-04-20 14:00:00' },
  { ico: '56789012', name: 'TechCraft Praha a.s.', address: 'Budějovická 1518/13, 140 00 Praha 4', legal_form: 'Akciová společnost', vat: 1, notes: 'Velký klient – roční obrat přes 50 mil. Kč. Termíny striktně dodržovat.', contact: 'Ing. Martin Dvořák', email: 'dvorak@techcraft.cz', phone: '+420 724 567 890', salutation: 'pane Dvořáku', created: '2025-01-05 07:45:00' },
  { ico: '67890123', name: 'Malá stavební s.r.o.', address: 'Průmyslová 8, 301 00 Plzeň', legal_form: 'Společnost s ručením omezeným', vat: 0, notes: null, contact: 'Pavel Malý', email: 'maly@mala-stavebni.cz', phone: '+420 736 678 901', salutation: 'pane Malý', created: '2025-06-01 11:00:00' },
];

const clientIds = {};
for (const c of clients) {
  const r = insertClient.run(c.ico, c.name, c.address, c.legal_form, c.vat, c.notes, c.contact, c.email, c.phone, c.salutation, c.created, c.created);
  clientIds[c.ico] = Number(r.lastInsertRowid);
}
console.log('✓ clients');

// ---- Cases ----
const insertCase = db.prepare(`
  INSERT INTO cases (client_id, tax_type, period, stage, deadline, notes, delivery_ref, delivery_date, p7s_verified, p7s_verified_at, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const caseData = [
  // Novák a syn
  { ico: '12345678', type: 'DPH',     period: '2026-01', stage: 'ARCHIVED',           deadline: '2026-02-25', notes: null,           ref: 'DS-2026-011', ddate: '2026-02-23', p7s: 1, p7sat: '2026-02-23 14:22:00', created: '2026-01-08 09:00:00', updated: '2026-02-23 14:22:00' },
  { ico: '12345678', type: 'DPH',     period: '2026-02', stage: 'ARCHIVED',           deadline: '2026-03-25', notes: null,           ref: 'DS-2026-022', ddate: '2026-03-22', p7s: 1, p7sat: '2026-03-22 10:15:00', created: '2026-02-05 09:00:00', updated: '2026-03-22 10:15:00' },
  { ico: '12345678', type: 'DPH',     period: '2026-03', stage: 'SUBMITTED',          deadline: '2026-04-25', notes: null,           ref: 'DS-2026-031', ddate: '2026-04-20', p7s: 0, p7sat: null,                  created: '2026-03-04 09:00:00', updated: '2026-04-20 11:00:00' },
  { ico: '12345678', type: 'DPH',     period: '2026-04', stage: 'AWAITING_CLIENT',    deadline: '2026-05-25', notes: 'Klient odjel na dovolenou, vrátí se 10. 5.', ref: null, ddate: null, p7s: 0, p7sat: null,      created: '2026-04-03 08:30:00', updated: '2026-04-18 15:00:00' },
  { ico: '12345678', type: 'DPPO',    period: '2025',    stage: 'ARCHIVED',           deadline: '2026-03-31', notes: null,           ref: 'DS-2026-009', ddate: '2026-03-28', p7s: 1, p7sat: '2026-03-28 09:00:00', created: '2026-01-15 10:00:00', updated: '2026-03-28 09:00:00' },

  // Svoboda & Procházka
  { ico: '23456789', type: 'DPFO',    period: '2025',    stage: 'DATA_ENTRY',         deadline: '2026-03-31', notes: null,           ref: null, ddate: null, p7s: 0, p7sat: null,                  created: '2026-01-20 10:00:00', updated: '2026-03-10 14:00:00' },
  { ico: '23456789', type: 'DPH',     period: '2026-01', stage: 'ARCHIVED',           deadline: '2026-02-25', notes: null,           ref: 'DS-2026-012', ddate: '2026-02-24', p7s: 1, p7sat: '2026-02-24 16:00:00', created: '2026-01-09 11:00:00', updated: '2026-02-24 16:00:00' },
  { ico: '23456789', type: 'DPH',     period: '2026-02', stage: 'ARCHIVED',           deadline: '2026-03-25', notes: null,           ref: 'DS-2026-023', ddate: '2026-03-21', p7s: 1, p7sat: '2026-03-21 11:30:00', created: '2026-02-06 09:30:00', updated: '2026-03-21 11:30:00' },
  { ico: '23456789', type: 'DPH',     period: '2026-03', stage: 'COMPLETENESS_CHECK', deadline: '2026-04-25', notes: null,           ref: null, ddate: null, p7s: 0, p7sat: null,                  created: '2026-03-05 09:30:00', updated: '2026-04-02 10:00:00' },

  // Kratochvíl Design
  { ico: '34567890', type: 'DPH',     period: '2026-01', stage: 'ARCHIVED',           deadline: '2026-02-25', notes: null,           ref: 'DS-2026-013', ddate: '2026-02-22', p7s: 1, p7sat: '2026-02-22 13:00:00', created: '2026-01-11 08:00:00', updated: '2026-02-22 13:00:00' },
  { ico: '34567890', type: 'DPH',     period: '2026-02', stage: 'ARCHIVED',           deadline: '2026-03-25', notes: null,           ref: 'DS-2026-024', ddate: '2026-03-20', p7s: 1, p7sat: '2026-03-20 09:45:00', created: '2026-02-07 10:00:00', updated: '2026-03-20 09:45:00' },
  { ico: '34567890', type: 'DPH',     period: '2026-03', stage: 'DELIVERY_VERIFIED',  deadline: '2026-04-25', notes: null,           ref: 'DS-2026-033', ddate: '2026-04-19', p7s: 1, p7sat: '2026-04-19 15:30:00', created: '2026-03-06 08:00:00', updated: '2026-04-19 15:30:00' },
  { ico: '34567890', type: 'DPPO',    period: '2025',    stage: 'ARCHIVED',           deadline: '2026-03-31', notes: 'Klient žádal o prodloužení lhůty – zamítnuto.', ref: 'DS-2026-008', ddate: '2026-03-29', p7s: 1, p7sat: '2026-03-29 10:00:00', created: '2026-01-18 09:00:00', updated: '2026-03-29 10:00:00' },

  // Jana Horáčková
  { ico: '45678901', type: 'DPFO',    period: '2025',    stage: 'LOGGED',             deadline: '2026-03-31', notes: 'Klientka podniká jako lektorka jazyků.',  ref: null, ddate: null, p7s: 0, p7sat: null, created: '2026-01-25 14:00:00', updated: '2026-02-15 09:00:00' },
  { ico: '45678901', type: 'SILNICNI',period: '2025',    stage: 'DOCUMENTS_RECEIVED', deadline: '2026-01-31', notes: null,           ref: null, ddate: null, p7s: 0, p7sat: null,                  created: '2026-01-02 15:00:00', updated: '2026-01-02 15:00:00' },

  // TechCraft Praha
  { ico: '56789012', type: 'DPH',     period: '2026-01', stage: 'ARCHIVED',           deadline: '2026-02-25', notes: null,           ref: 'DS-2026-014', ddate: '2026-02-21', p7s: 1, p7sat: '2026-02-21 10:00:00', created: '2026-01-08 07:45:00', updated: '2026-02-21 10:00:00' },
  { ico: '56789012', type: 'DPH',     period: '2026-02', stage: 'ARCHIVED',           deadline: '2026-03-25', notes: null,           ref: 'DS-2026-025', ddate: '2026-03-19', p7s: 1, p7sat: '2026-03-19 11:00:00', created: '2026-02-06 07:45:00', updated: '2026-03-19 11:00:00' },
  { ico: '56789012', type: 'DPH',     period: '2026-03', stage: 'TURNOVER_CHECK',     deadline: '2026-04-25', notes: null,           ref: null, ddate: null, p7s: 0, p7sat: null,                  created: '2026-03-05 07:45:00', updated: '2026-04-10 09:00:00' },
  { ico: '56789012', type: 'DPPO',    period: '2025',    stage: 'COMPLETENESS_CHECK', deadline: '2026-03-31', notes: 'Rozsáhlá účetní závěrka – nutná dvojí kontrola.',  ref: null, ddate: null, p7s: 0, p7sat: null, created: '2026-01-10 08:00:00', updated: '2026-03-05 14:00:00' },

  // Malá stavební
  { ico: '67890123', type: 'DPPO',    period: '2025',    stage: 'DOCUMENTS_RECEIVED', deadline: '2026-03-31', notes: null,           ref: null, ddate: null, p7s: 0, p7sat: null,                  created: '2026-01-30 11:00:00', updated: '2026-01-30 11:00:00' },
];

const caseIds = {};
for (const c of caseData) {
  const clientId = clientIds[c.ico];
  const r = insertCase.run(clientId, c.type, c.period, c.stage, c.deadline, c.notes, c.ref, c.ddate, c.p7s, c.p7sat, c.created, c.updated);
  const caseId = Number(r.lastInsertRowid);
  if (!caseIds[c.ico]) caseIds[c.ico] = {};
  caseIds[c.ico][`${c.type}_${c.period}`] = caseId;
}
console.log('✓ cases');

// ---- Documents (seeded from templates) ----
const insertDoc = db.prepare(`
  INSERT INTO documents (case_id, label, required, status, partial_note, is_custom, created_at)
  VALUES (?, ?, ?, ?, ?, 0, ?)
`);

function seedDocs(caseId, taxType, statuses, createdAt) {
  const tmpl = db.prepare('SELECT * FROM document_templates WHERE tax_type = ?').all(taxType);
  tmpl.forEach((t, i) => {
    const s = statuses[i] ?? 'received';
    const partial = s === 'partial' ? 'Neúplné — chybí podpis' : null;
    insertDoc.run(caseId, t.label, t.required, s, partial, createdAt);
  });
}

// DPH 2026-03 Novák (SUBMITTED) — all received
const c1 = caseIds['12345678']['DPH_2026-03'];
seedDocs(c1, 'DPH', ['received','received','received','received','received'], '2026-03-08 10:00:00');

// DPH 2026-04 Novák (AWAITING_CLIENT) — missing some
const c2 = caseIds['12345678']['DPH_2026-04'];
seedDocs(c2, 'DPH', ['received','partial','missing','missing'], '2026-04-04 09:00:00');

// DPPO 2025 Novák (ARCHIVED) — all received
const c3 = caseIds['12345678']['DPPO_2025'];
seedDocs(c3, 'DPPO', ['received','received','received','received','received','received','received'], '2026-01-20 11:00:00');

// DPFO 2025 Svoboda (DATA_ENTRY) — all received
const c4 = caseIds['23456789']['DPFO_2025'];
seedDocs(c4, 'DPFO', ['received','received','received','received'], '2026-01-25 10:30:00');

// DPH 2026-03 Svoboda (COMPLETENESS_CHECK) — partial
const c5 = caseIds['23456789']['DPH_2026-03'];
seedDocs(c5, 'DPH', ['received','received','partial','missing'], '2026-03-07 09:30:00');

// DPH 2026-03 Kratochvíl (DELIVERY_VERIFIED) — all received
const c6 = caseIds['34567890']['DPH_2026-03'];
seedDocs(c6, 'DPH', ['received','received','received','received','received'], '2026-03-08 08:00:00');

// DPPO 2025 Kratochvíl (ARCHIVED) — all received
const c7 = caseIds['34567890']['DPPO_2025'];
seedDocs(c7, 'DPPO', ['received','received','received','received','received','received','received'], '2026-01-22 10:00:00');

// DPFO 2025 Horáčková (LOGGED) — partial
const c8 = caseIds['45678901']['DPFO_2025'];
seedDocs(c8, 'DPFO', ['received','missing','missing','missing'], '2026-01-26 14:00:00');

// SILNICNI 2025 Horáčková (DOCUMENTS_RECEIVED)
const c9 = caseIds['45678901']['SILNICNI_2025'];
seedDocs(c9, 'SILNICNI', ['missing','missing'], '2026-01-02 15:00:00');

// DPH 2026-03 TechCraft (TURNOVER_CHECK) — all received
const c10 = caseIds['56789012']['DPH_2026-03'];
seedDocs(c10, 'DPH', ['received','received','received','received','received'], '2026-03-07 07:45:00');

// DPPO 2025 TechCraft (COMPLETENESS_CHECK) — some missing
const c11 = caseIds['56789012']['DPPO_2025'];
seedDocs(c11, 'DPPO', ['received','received','partial','received','missing','received','received'], '2026-01-15 08:00:00');

// DPPO 2025 Malá stavební (DOCUMENTS_RECEIVED)
const c12 = caseIds['67890123']['DPPO_2025'];
seedDocs(c12, 'DPPO', ['missing','missing','missing','missing','missing','missing','missing'], '2026-01-30 11:00:00');

console.log('✓ documents');

// ---- Stage log ----
const insertStageLog = db.prepare(`
  INSERT INTO stage_log (case_id, from_stage, to_stage, note, created_at)
  VALUES (?, ?, ?, ?, ?)
`);

function stageHistory(caseId, entries) {
  for (const e of entries) {
    insertStageLog.run(caseId, e.from, e.to, e.note ?? null, e.at);
  }
}

stageHistory(c1, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-03-04 09:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-03-08 10:00:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-03-12 09:30:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'DATA_ENTRY',         at: '2026-03-15 14:00:00', note: 'Vše kompletní' },
  { from: 'DATA_ENTRY',         to: 'TURNOVER_CHECK',     at: '2026-04-10 11:00:00', note: null },
  { from: 'TURNOVER_CHECK',     to: 'SUBMITTED',          at: '2026-04-18 16:00:00', note: 'Odesláno přes datovou schránku' },
]);

stageHistory(c2, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-04-03 08:30:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-04-04 09:00:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-04-08 10:00:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'AWAITING_CLIENT',    at: '2026-04-18 15:00:00', note: 'Chybí přijaté faktury za 3/2026 a pokladní doklady' },
]);

stageHistory(c3, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-01-15 10:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-01-20 11:00:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-01-25 09:00:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'DATA_ENTRY',         at: '2026-02-01 14:00:00', note: 'Kompletní' },
  { from: 'DATA_ENTRY',         to: 'TURNOVER_CHECK',     at: '2026-03-05 11:00:00', note: null },
  { from: 'TURNOVER_CHECK',     to: 'SUBMITTED',          at: '2026-03-20 16:00:00', note: null },
  { from: 'SUBMITTED',          to: 'DELIVERY_VERIFIED',  at: '2026-03-28 09:00:00', note: 'P7S doručenka v pořádku' },
  { from: 'DELIVERY_VERIFIED',  to: 'ARCHIVED',           at: '2026-03-28 09:05:00', note: null },
]);

stageHistory(c4, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-01-20 10:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-01-25 10:30:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-02-01 09:00:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'DATA_ENTRY',         at: '2026-03-10 14:00:00', note: 'Podklady kompletní, přechod na zadávání' },
]);

stageHistory(c5, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-03-05 09:30:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-03-07 09:30:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-04-02 10:00:00', note: null },
]);

stageHistory(c6, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-03-06 08:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-03-08 08:00:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-03-11 09:00:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'DATA_ENTRY',         at: '2026-03-14 14:00:00', note: 'Vše v pořádku' },
  { from: 'DATA_ENTRY',         to: 'TURNOVER_CHECK',     at: '2026-04-05 11:00:00', note: null },
  { from: 'TURNOVER_CHECK',     to: 'SUBMITTED',          at: '2026-04-12 16:00:00', note: null },
  { from: 'SUBMITTED',          to: 'DELIVERY_VERIFIED',  at: '2026-04-19 15:30:00', note: 'Doručenka ověřena' },
]);

stageHistory(c7, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-01-18 09:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-01-22 10:00:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-01-26 09:00:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'DATA_ENTRY',         at: '2026-02-05 14:00:00', note: null },
  { from: 'DATA_ENTRY',         to: 'TURNOVER_CHECK',     at: '2026-03-10 11:00:00', note: null },
  { from: 'TURNOVER_CHECK',     to: 'SUBMITTED',          at: '2026-03-22 16:00:00', note: null },
  { from: 'SUBMITTED',          to: 'DELIVERY_VERIFIED',  at: '2026-03-29 10:00:00', note: null },
  { from: 'DELIVERY_VERIFIED',  to: 'ARCHIVED',           at: '2026-03-29 10:10:00', note: null },
]);

stageHistory(c8, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-01-25 14:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-02-15 09:00:00', note: null },
]);

stageHistory(c9, [
  { from: null, to: 'DOCUMENTS_RECEIVED', at: '2026-01-02 15:00:00', note: null },
]);

stageHistory(c10, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-03-05 07:45:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-03-07 07:45:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-03-11 08:00:00', note: null },
  { from: 'COMPLETENESS_CHECK', to: 'DATA_ENTRY',         at: '2026-03-20 14:00:00', note: 'Kompletní' },
  { from: 'DATA_ENTRY',         to: 'TURNOVER_CHECK',     at: '2026-04-10 09:00:00', note: 'Obrat nutno porovnat s předchozím kvartálem' },
]);

stageHistory(c11, [
  { from: null,                 to: 'DOCUMENTS_RECEIVED', at: '2026-01-10 08:00:00', note: null },
  { from: 'DOCUMENTS_RECEIVED', to: 'LOGGED',             at: '2026-01-15 08:00:00', note: null },
  { from: 'LOGGED',             to: 'COMPLETENESS_CHECK', at: '2026-03-05 14:00:00', note: null },
]);

stageHistory(c12, [
  { from: null, to: 'DOCUMENTS_RECEIVED', at: '2026-01-30 11:00:00', note: null },
]);

console.log('✓ stage_log');

// ---- Email log ----
const insertEmail = db.prepare(`
  INSERT INTO email_log (case_id, sent_at, draft_text, follow_up_due)
  VALUES (?, ?, ?, ?)
`);

insertEmail.run(c2, '2026-04-19 10:00:00', 'Vážený pane Nováku,\n\nzasíláme Vám výzvu k doložení chybějících podkladů pro DPH za 4/2026.\n\nChybí:\n- Přijaté faktury\n- Pokladní doklady\n\nProsíme o zaslání do 10. 5. 2026.\n\nS pozdravem\nMgr. Petra Nováková', '2026-05-10');
insertEmail.run(c5, '2026-04-03 09:00:00', 'Vážený pane Svobodo,\n\nzasíláme Vám výzvu k doložení podkladů pro DPH za 3/2026.\n\nChybí:\n- Přijaté faktury (neúplné)\n- Pokladní doklady\n\nProsíme o doplnění.\n\nS pozdravem\nMgr. Petra Nováková', '2026-05-15');
insertEmail.run(c8, '2026-02-20 11:00:00', 'Vážená paní Horáčková,\n\nzasíláme Vám výzvu k doložení podkladů pro DPFO za rok 2025.\n\nChybí:\n- Doklady o výdajích\n- Bankovní výpis\n- Mzdové listy\n\nProsíme o zaslání do 15. 3. 2026.\n\nS pozdravem\nMgr. Petra Nováková', '2026-03-15');
insertEmail.run(c11, '2026-03-08 09:00:00', 'Vážený pane Dvořáku,\n\nzasíláme Vám výzvu k doložení chybějících podkladů pro DPPO za rok 2025.\n\nChybí:\n- Inventarizace (neúplná)\n- Příloha k účetní závěrce\n\nProsíme o zaslání v nejbližším termínu.\n\nS pozdravem\nMgr. Petra Nováková', '2026-03-22');

console.log('✓ email_log');

// ---- Phone log ----
const insertPhone = db.prepare(`
  INSERT INTO phone_log (case_id, called_at, note, created_at)
  VALUES (?, ?, ?, ?)
`);

insertPhone.run(c2, '2026-04-25 14:30:00', 'Klient potvrdil zaslání dokladů do konce týdne.', '2026-04-25 14:30:00');
insertPhone.run(c2, '2026-05-02 10:00:00', 'Doklady stále nepřišly, klient říká do 5. 5.', '2026-05-02 10:00:00');
insertPhone.run(c8, '2026-03-01 11:00:00', 'Klientka dotazovala se na postup zpracování.', '2026-03-01 11:00:00');
insertPhone.run(c11, '2026-03-15 09:30:00', 'Účetní TechCraft přislíbila inventarizaci do 20. 3.', '2026-03-15 09:30:00');

console.log('✓ phone_log');

// ---- AML persons ----
const insertAml = db.prepare(`
  INSERT INTO aml_persons (client_id, name, role, id_type, id_number, id_expiry, notes, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const now = '2026-04-26 09:00:00';
insertAml.run(clientIds['12345678'], 'Tomáš Novák',          'jednatel',            'OP',   '123456789', '2028-08-15', null,                          now, now);
insertAml.run(clientIds['12345678'], 'Eva Nováková',          'společník',           'OP',   '987654321', '2026-06-30', 'OP brzy vyprší – upozornit klienta', now, now);
insertAml.run(clientIds['34567890'], 'Lucie Kratochvílová',   'jednatel',            'OP',   '456789123', '2029-03-20', null,                          now, now);
insertAml.run(clientIds['56789012'], 'Martin Dvořák',         'člen představenstva', 'PASS', 'P1234567',  '2027-02-28', 'Pas – cestovní doklad',        now, now);
insertAml.run(clientIds['56789012'], 'Ing. Radek Kříž',       'člen dozorčí rady',   'OP',   '321654987', '2026-07-10', null,                          now, now);
insertAml.run(clientIds['23456789'], 'Karel Svoboda',         'společník',           'OP',   '654321987', '2031-11-05', null,                          now, now);

console.log('✓ aml_persons');

db.close();
console.log('\n✅ Sample database written to data/sample-backup.db');
