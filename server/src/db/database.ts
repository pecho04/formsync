import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.resolve(__dirname, '../../../data/formsync.db');
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../db/migrations');

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!_db) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    _db = new DatabaseSync(DB_PATH);
    _db.exec('PRAGMA journal_mode = WAL');
    _db.exec('PRAGMA foreign_keys = ON');
    runMigrations(_db);
  }
  return _db;
}

export function closeDb(): void {
  if (_db) {
    try {
      _db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      _db.close();
    } catch { /* ignore */ }
    _db = null;
  }
}

export function reinitDb(): void {
  closeDb();
  getDb();
}

function runMigrations(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  const applied = new Set(
    (db.prepare('SELECT name FROM _migrations').all() as { name: string }[]).map((r) => r.name)
  );

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    try {
      db.exec(sql);
    } catch (err: any) {
      // A restored backup already has the schema applied but no _migrations rows.
      // ALTER TABLE … ADD COLUMN on an existing column is the most common symptom.
      // If it looks like an idempotency conflict, mark the migration applied and move on.
      const msg: string = err?.message ?? '';
      if (
        msg.includes('duplicate column name') ||
        msg.includes('already exists') ||
        msg.includes('table') && msg.includes('already exists')
      ) {
        console.warn(`[db] migration ${file} skipped (schema already present): ${msg}`);
      } else {
        throw err;
      }
    }
    db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run(file);
    console.log(`[db] applied migration: ${file}`);
  }
}
