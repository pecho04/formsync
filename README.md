# FormSync

A web application for Czech tax advisors that replaces physical binders, Excel tracking sheets, and manual data re-entry into Form Studio (Czech tax filing software).

## Requirements

- **Node.js v22 or newer** — the app uses the built-in `node:sqlite` module which requires v22+

## Running in development

```bash
# Install dependencies for both client and server
npm install

# Start both servers (server on :3001, client on :5173)
npm run dev
```

Open `http://localhost:5173` in your browser.

The SQLite database is created automatically at `data/formsync.db` on first run. All migrations run on startup.

## Loading the sample dataset

A pre-populated sample database is included for demonstration purposes.

1. Start the application with `npm run dev`
2. Open `http://localhost:5173/settings`
3. Scroll to **Záloha a obnovení** → click **Obnovit ze zálohy**
4. Select the file `data/sample-backup.db` from this repository

The app will restart with 6 sample clients, cases across various processing stages, AML records, and a full audit trail.

To regenerate the sample database from scratch:

```bash
node --experimental-sqlite scripts/generate-sample.mjs
```

## Building for production

```bash
npm run build
```

This compiles the TypeScript server to `server/dist/` and bundles the React client to `client/dist/`. Serve the Express app and point a static file server at `client/dist/` (or configure Express to serve it).

## Project structure

```
formsync/
├── client/          # React + Vite + TypeScript + Tailwind CSS (port 5173)
│   └── src/
│       ├── api/index.ts   # All API calls and TypeScript interfaces
│       ├── components/    # Layout, StageBadge, Toast, Search
│       ├── context/       # AppSettingsContext, StagesContext
│       ├── pages/         # Dashboard, Clients, Cases, CaseDetail, ...
│       └── utils/         # deadline.ts — formula computation
├── server/          # Express + TypeScript (port 3001)
│   └── src/
│       ├── db/database.ts     # Singleton SQLite connection; runs migrations on init
│       ├── routes/            # One file per resource (clients, cases, stages, ...)
│       ├── services/          # completeness.ts, emailDraft.ts
│       └── export/formStudio.ts
├── db/migrations/   # Plain SQL files applied in filename order on startup
├── data/            # SQLite database at runtime (gitignored)
└── scripts/         # generate-sample.mjs
```

## Type checking

```bash
cd server && npx tsc --noEmit
cd client && npx tsc --noEmit
```
