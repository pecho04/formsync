# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

**FormSync** — a web application that automates a Czech tax advisor's workflow, replacing a heavily manual process involving physical binders, Excel tracking sheets, and manual data re-entry into **Form Studio** (Czech tax filing software). The full current workflow is described in `workflow.txt` and visualised in `diagram.png`.

## Commands

```bash
# Run both servers in dev mode (server on :3001, client on :5173)
npm run dev

# Type-check only
cd server && npx tsc --noEmit
cd client && npx tsc --noEmit

# Build for production
npm run build

# Regenerate sample database (after editing scripts/generate-sample.mjs)
node --experimental-sqlite scripts/generate-sample.mjs
```

The server requires Node.js v22+ (uses the built-in `node:sqlite` module). The `NODE_OPTIONS=--experimental-sqlite` flag is set automatically by the dev script.

Database file is created at `data/formsync.db` on first run. Migrations in `db/migrations/` are applied automatically on startup.

## Architecture

```
formsync/
├── client/          # React + Vite + TypeScript + Tailwind CSS (port 5173)
│   └── src/
│       ├── api/index.ts      # All fetch calls to the backend; typed interfaces
│       ├── components/       # Layout, StageBadge, Toast, Search
│       ├── context/          # AppSettingsContext, StagesContext
│       ├── pages/            # Dashboard, Clients, ClientDetail, Cases, CaseDetail,
│       │                     # BulkCreate, Templates, Stats, Settings
│       └── utils/deadline.ts # Deadline formula computation
├── server/          # Express + TypeScript (port 3001)
│   └── src/
│       ├── index.ts          # App entry; P7S file endpoints registered here (before casesRouter)
│       ├── db/database.ts    # Singleton DatabaseSync; auto-runs migrations on init
│       ├── routes/           # ares.ts, clients.ts, cases.ts, stages.ts, export.ts
│       ├── services/         # completeness.ts, emailDraft.ts
│       └── export/formStudio.ts  # CSV generation for Form Studio import
├── db/migrations/   # Plain SQL files, applied in filename order
├── data/            # SQLite DB lives here at runtime (gitignored)
│   ├── formsync.db           # Live database
│   ├── sample-backup.db      # Pre-populated demo database (importable via Settings UI)
│   └── p7s/                  # Uploaded P7S delivery receipt files
└── scripts/
    └── generate-sample.mjs   # Regenerates data/sample-backup.db from scratch
```

The client proxies `/api/*` to `http://localhost:3001` via Vite's `server.proxy`. No CORS issue in dev. In production, serve the client build statically from the Express server and remove the proxy.

## Data Model

**Key constraint**: a client is uniquely identified by their **ICO** (8-digit Czech company registration number). One client can have multiple **cases** (`client × tax_type × period` is unique).

```
clients  →  cases  →  documents      (checklist per case, seeded from document_templates)
                   →  stage_log      (audit trail of every stage transition)
                   →  email_log      (record of emails sent/drafted per case)
                   →  phone_log      (record of phone calls per case)
clients  →  aml_persons              (AML identity verification records per client)
document_templates                   (seed data: required docs per tax_type)
email_templates                      (per tax_type body templates with {{placeholders}})
settings                             (key/value: advisor_name, advisor_email, firm_name, …)
```

### Email template placeholders

Templates stored in `email_templates.body_template` use `{{double_brace}}` syntax:
`{{salutation}}`, `{{client_name}}`, `{{contact_name}}`, `{{tax_type}}`, `{{tax_label}}`, `{{period}}`, `{{missing_docs}}`, `{{advisor_name}}`

Substitution is done server-side in `server/src/services/emailDraft.ts → applyTemplate()`.

## Workflow Stages

Each case moves through these 9 ordered stages (stored in `cases.stage`):

`DOCUMENTS_RECEIVED` → `LOGGED` → `COMPLETENESS_CHECK` → `AWAITING_CLIENT` → `DATA_ENTRY` → `TURNOVER_CHECK` → `SUBMITTED` → `DELIVERY_VERIFIED` → `ARCHIVED`

The UI allows both sequential advancement (one step at a time with a note) and direct jump to any stage by clicking it in the pipeline strip.

## External Integration: ARES API

Czech business registry. `GET https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/{ico}` returns company name, address, legal form, and VAT status. The server proxies this at `/api/ares/:ico` to avoid CORS issues from the browser.

## Key Patterns

- **Validation**: Zod schemas on every POST/PUT/PATCH route. Returns `400` with `error.flatten()` on failure.
- **Document seeding**: when a case is created, `seedDocumentsForCase()` inserts rows from `document_templates` for that `tax_type`. The user then checks them off one by one.
- **Email drafts**: generated server-side as plain Czech text — no email sending, the advisor copies it manually.
- **Form Studio export**: CSV with semicolon delimiter and UTF-8 BOM (required for Czech characters in Excel/Form Studio). Triggered by selecting cases in the Cases list and clicking Export.
- **Cases CSV export**: also semicolon-delimited with BOM; includes delivery fields (`delivery_ref`, `delivery_date`, `p7s_verified`, `p7s_file_name`).
- **node:sqlite**: the built-in Node.js SQLite module (v22+). API is nearly identical to `better-sqlite3` (`prepare`, `run`, `get`, `all`) but transactions use `db.exec('BEGIN')` / `db.exec('COMMIT')` instead of `db.transaction()`.
- **Deadline formula preview**: `client/src/utils/deadline.ts` exports `computeDeadline(formula, period)` and `FORMULA_LABELS`. The Templates page uses these to show an example computed date next to the formula dropdown.

## P7S File Uploads

P7S files (Czech electronic delivery receipts from the data-mailbox system) are stored in `data/p7s/<caseId>-<filename>`. Three endpoints are registered **directly on `app`** in `server/src/index.ts` (before `app.use('/api/cases', casesRouter)`) to avoid conflicts with the `/:id` param route:

- `POST /api/cases/:id/p7s` — upload; sets `p7s_file_name` and `p7s_verified=1` on the case
- `GET  /api/cases/:id/p7s` — download
- `DELETE /api/cases/:id/p7s` — delete file and clear DB columns

File name is passed via the `x-file-name` header (URL-encoded).

## Database Backup / Restore

The restore endpoint (`POST /api/export/restore`) does a safe three-step swap:
1. `closeDb()` — runs `PRAGMA wal_checkpoint(TRUNCATE)` then closes the connection
2. Deletes `-wal` and `-shm` sidecar files
3. Copies the uploaded file over `data/formsync.db`, then calls `getDb()` to reopen

Skipping any step risks WAL-contamination corruption. The migration runner in `database.ts` wraps each migration in try/catch and silently skips idempotency errors (`duplicate column name`, `already exists`) so that restored backups without `_migrations` rows don't crash on startup.

## Sample Database

`data/sample-backup.db` is a pre-populated demo database. Load it via Settings → Záloha a obnovení → Obnovit ze zálohy.

To regenerate (e.g. after schema changes or date updates):
```bash
node --experimental-sqlite scripts/generate-sample.mjs
```

The script creates the DB from scratch, applies all migrations, populates `_migrations`, and inserts 6 clients, ~20 cases across various stages, documents, stage/email/phone logs, AML persons, and email templates.
