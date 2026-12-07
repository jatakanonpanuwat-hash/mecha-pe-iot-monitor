# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Monitoring Device (MECHA PE IoT Monitor): an app that records IT/network devices (CCTV, switches, APs, servers, ...), shows them as pins on floor-plan images, and checks them on a timer (ping / TCP / SNMP). It started as an older CCTV app and was rebuilt from it, so names like `.cctv-app` and `cameras` still appear in the code. It follows the Korn Web Stack layout (reference projects: `D:\SCRIPT\WEB\SPC_REALTIME`, `D:\SCRIPT\WEB\MECHA2_QC_GAUGE_SYSTEM`).

**Read `docs/ARCHITECTURE.md` before changing code.** It has the layer rules and step-by-step recipes for common changes (new API, new device field, new setting, new check method, new page). `README.md` has the full API table (method / path / role / route file), the setup order and the Apache config.

## Commands

```
# backend (http://localhost:5000/MECHA-PE-IOT-MONITOR/api). Runs without .env: uses file mode, see below
cd backend && npm install && npm run dev
npm run db:apply                       # create/upgrade tables (DB mode)
npm run db:import-store -- --dry-run   # copy data/store.json into MariaDB (INSERT IGNORE, safe to re-run; no users)
npm run user:add -- <userid> <username> "<name>" ADMIN   # first ADMIN; also user:passwd / user:disable / user:card / user:list
npm run seed               # mock data: 2 maps + 28 devices (backend running + ADMIN_SECRET set)
npm run seed -- --clear    # remove only the mock data
npm run import:xlsx -- --file "<path>.xlsx" --dry-run
npm run import:sheet -- --dry-run

# frontend (CRA, http://localhost:3000/MECHA-PE-IOT-MONITOR/). Calls the backend cross-port via REACT_APP_API_ORIGIN (.env.development)
cd frontend && npm install && npm start
CI=true npm run build      # outputs frontend/build/ (served by Apache); warnings fail the build
CI=true npm test           # only test: src/components/table/dataTable.test.js
CI=true npm test -- dataTable -t "<test name>"   # one file / one test by name
```

The backend has no tests: verify backend changes by running it in file mode against a copy of the store (`STORE_FILE=<copy>.json`) and calling the API.

`run-dev.bat` at the repo root starts backend + frontend in two windows. There is no linter beyond CRA's eslint (run by build).

## Architecture essentials

- **Two storage modes, chosen at startup by `backend/config/env.js`.** If `DB_USER`/`DB_NAME` are set, data goes to MariaDB through `mysql2` (`db/pool.js`); otherwise it lives in memory and is saved to `backend/data/store.json` every 3s (`STORE_FILE=off` turns saving off). **Every `db/<entity>.js` function has two branches: `if (!USE_DB) { ...mem... }` and SQL. Each data change must be written for both.** File mode is the easy one to test. Real SQL was verified against the team MariaDB 10.3.39 (192.168.3.18, DB `mecha_pe_iot_monitor`, set in Korn's `backend/.env`) on 2026-12-04; that DB is live data, so clean up anything a test writes.
- Layer direction: `routes/ → services/ → db/<entity>.js → db/pool.js | db/memory.js`, and routes may also call db modules directly. Only `db/<entity>.js` touches `query()` / `mem`. Routes never write SQL. `config/env.js` is the only file that reads `process.env`. `db/catalog.js` ↔ `db/devices.js` require each other inside functions to avoid a circular require; do the same for any new pair like that.
- Handlers are `wrap(async (req, res) => …)`; user-facing errors are `throw new AppError('Thai message', status)` (message first). Anything else becomes a generic 500. Every error response is `{ error }`, unknown `/api` paths get a JSON 404 (`middleware/errorHandler.js`), or 401 when not logged in because the login gate runs first. The frontend shows `error` as-is.
- `db/schema.js` runs on every start (and via `npm run db:apply`). It creates tables, adds missing columns from `DEVICE_COLUMNS`, runs the one-time migration from the old `cameras` table (flag `MIGRATED_CCTV`), and renames an old-style `users` table (with `password_hash`) to `users_legacy`.
- **Adding a device field touches several files.** It goes in `DEVICE_COLUMNS` (schema.js) and in `DEVICE_FIELDS` (db/devices.js); the API silently drops any field missing from `DEVICE_FIELDS`. Numbers and booleans also need converting in `normalizeDevice()`. Then the frontend forms and `listColumns()` in `DeviceTablePage.js`.
- **Login (standard Korn login, copied from MECHA2):** JWT (`jsonwebtoken`) + `bcryptjs`, username/password, RFID card (`users.rfid`, text, never falls back to userid) and self-register (USER/COMMON only). Roles `ADMIN | USER | COMMON` must match in `services/auth.js`, `db/schema.js` and `frontend/src/utils/auth.js`. **Everything needs login**: the frontend redirects to `/login`, and `requireApiLogin` (mounted after `identify` in `index.js`) returns 401 for every `/api` path except `/auth/*` and `/health` (`PUBLIC_PATHS`); `x-admin-secret` passes; `/api/uploads` is mounted before the gate and stays public. `middleware/auth.js`: `identify` runs on every API request, looks the user up in the store each time (disable/role change is immediate) and stamps `req.body.employee_id/employee_name` for non-GET requests, so routes never take these from the client. Guards: `requireLogin`, `requireEditor` (ADMIN|USER), `requireAdmin`. A header `x-admin-secret` matching `ADMIN_SECRET` always grants ADMIN (seed/import scripts need it). DB mode requires `JWT_SECRET`; file mode generates one and stores it as setting `JWT_SIGN_KEY`. The card number is secret: never in the token, `/auth/me`, logs or Excel; only `GET /users` (ADMIN) returns it.
- Every data change is logged with `addLog({...})`.
- **Monitor menu ("boards": rooms / cabinets / custom categories)** is separate from devices and the ping loop: `routes/monitorBoards.js` (`/api/boards`) → `services/boards.js` (pure clean/validate, default categories) → `db/monitorBoards.js` (tables `monitor_categories` / `monitor_spots` / `monitor_items`; mem keys `boardCategories/boardSpots/boardItems`, store.json keys `board_*`). Category `kind` is `job` (current job + state), `inventory` (child items) or `custom`; each category defines its own `fields` and `states`, and spot `data` only keeps keys the category declares. Frontend (under `frontend/src/components/`): `pages/BoardsPage.js`, `boards/*`, `settings/BoardCategories.js`. IPBASS sync is not built yet (only `source`/`source_ref` placeholders).
- Any host that reaches the system `ping` command must pass `HOST_RE` (`services/checks.js`).
- `services/monitor.js` runs the check loop (default every 60s, 20 devices at a time). It decides online / warning / offline and records `down`/`up` logs. Status changes are batched into one Telegram message. Results are rolled up hourly and kept for 30 days (uptime charts).
- **Excel sync (on by default):** `services/xlsx-sync.js` watches `backend/data/CCTV-MECHA-PART.xlsx` (path set by `XLSX_FILE`). When the file changes (hash compare, also checked at startup), it re-imports and **replaces all `camera`-type devices**, so camera edits made in the web UI are overwritten. `XLSX_WATCH=off` turns sync off. The Excel template columns in `services/xlsx-template.js` must match `toDevice` in `utils/xlsx.js`. The `.xlsx` reader and writer are hand-written, with no npm package.
- The catalog (device types / statuses / zones) is stored as JSON inside the `settings` table (`CATALOG_*`), and so are tutorials (`TUTORIALS`). The core statuses `online offline warning maintenance unknown` cannot be deleted.
- Frontend (CRA, plain `.js`, React 19). Routes in `App.js`: `/login` → `/` (`pages/HomePage.js`, app cards from `src/apps.js`) → `/devices` (`MonitorApp`, which also contains the Monitor rooms/cabinets page; it is deliberately not a separate app) and `/buff-inspection` (`pages/BuffInspectionApp.js`, placeholder pages only). Apps outside `MonitorApp` use `layout/AppLayout.js` (same TopBar + icon rail + BottomBar as Monitoring Device, with auth/confirm providers; rail items are a prop); Home uses `layout/PortalShell.js`. `BottomBar` only renders connection/network itself, and each app passes its own groups as children (`DeviceBarGroups` for MonitorApp). Everything but `/login` is wrapped in `RequireLogin`. A new app = one entry in `apps.js` + one `<Route>`. `components/MonitorApp.js` holds all state and polls the API every 15s (`POLL_MS`). Data flows down as props and changes come back up as callbacks. `useCatalog()` and `useAuth()` are contexts. Every API call goes through `utils/api.js` (attaches the Bearer token; a 401 only clears the session with a reason — `RequireLogin` then redirects to `/login`, which shows it via `getEndReason()`). Inside an app, `requestLogin()` still opens `LoginModal` to switch account (e.g. COMMON → USER). Styling is the custom `styles/monitor.css` scoped under `.cctv-app` (no bootstrap/Tailwind); `styles/preflight.css` is Tailwind's reset copied in and monitor.css depends on it.
- **List tables** (device List view, Logs, Users, Monitor spots, cabinet items) must have all three: `.table-wrap` (frozen header + first column), header filters/sort via `components/table/useDataTable`, and `<ExportButton>` (Excel of the filtered rows, `utils/exportExcel.js`). Never put secrets (rfid, snmp_community, tokens) in Excel columns.
- **APP_BASE `/MECHA-PE-IOT-MONITOR` is set in four places:** `backend/config/env.js`, `frontend/src/utils/config.js`, `homepage` in `frontend/package.json`, and the Apache config (outside the repo). Change all together.
- **Deploy:** Apache serves `frontend/build` and reverse-proxies `/MECHA-PE-IOT-MONITOR/api` to Express. Express must not serve the build or an SPA fallback; it only serves the API and uploaded files at `${APP_BASE}/api/uploads`.
- The backend must run on a machine on the same LAN as the devices, because it pings them directly.

## Conventions

- **No emoji anywhere** (UI, messages, Telegram, Excel template) — Korn's rule. Use `lucide-react` icons; where icons can't render use text tags like `[OFFLINE]`. The `⚠️` marker in code comments is the only exception.
- User-facing changes get an entry under `## [Unreleased]` in `CHANGELOG.md` (written in Thai, grouped Added / Changed / Removed / Security).
- Every file starts with a first-line comment: path + purpose. Code comments are in Thai and explain *why*, not *what*; mark multi-place or must-not-change spots with ⚠️.
- A new API needs a route in the matching `routes/*.js` file (a new group also needs an `app.use` mount in `backend/index.js` before `notFoundApi`), a function in `frontend/src/utils/api.js`, and **a row in the README API table**.
- A setting the web UI can read must be listed in `PUBLIC_SETTINGS` (`routes/settings.js`). Never put secrets there. Defaults go in `SETTING_DEFAULTS` (`db/settings.js`).
- Hiding buttons by role (`canEdit` / `isAdmin` from `useAuth()`) is not enough. The backend always checks permissions again.
- `backend/data/` and `backend/uploads/` are gitignored, but the real map images, `store.json` and the project `.xlsx` were force-added as mock data. Don't delete them or regenerate them by accident; test against a copy via `STORE_FILE`.
