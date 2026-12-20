> Old progress log, moved here from `CURRENT.md` on 2026-12-20. Entries are kept as written: early ones describe MySQL, deleted files or an earlier design. For the current state read [`CURRENT.md`](../CURRENT.md).

# CURRENT — Project Progress Context

## Project Snapshot

**BK-88 Stadium** — Football Field Booking and Management System (Database Lab final project).
Stack (locked in `PLAN.md`, not open for re-litigation): **React 19 + TS + Tailwind frontend** (exists in `frontend/`), **Python 3.12 + FastAPI backend** (`backend/` — not yet implemented), **MySQL 8.0+ (InnoDB)** database, **Clerk + Google OAuth** auth. DB design is the task addressed in this entry.

Key reference docs:
- `PLAN.md` — scope + 12 action items; DB work = "Write MySQL 8.0+ DDL schema and overlap triggers" (`backend/sql/01_schema.sql`) and a separate seed item (`02_seed.sql`).
- `project_specification.md` — full ERD in §4 (mermaid), integrity requirements (overlap triggers via `SIGNAL SQLSTATE '45000'`, CHECKs, ACID transactions), roles `CUSTOMER/STAFF/ADMIN`, 8 fixed tables.
- `skills/` — DB-design skill bundle; read `SKILL.md`, `schema-design.md`, `indexing.md` (others — database-selection, orm-selection, migrations, optimization — not needed since stack is fixed).

What the frontend already forces on the DB (read from `frontend/src/lib/types.ts`, `data.ts`, `booking.ts`, `auth.ts`):
- 8 mock pitches (`Pitch` model: `id, name, address, district, type ('5-a-side'|'7-a-side'|'11-a-side'), surface, pricePerHour, rating, reviews, amenities[], openAt, closeAt`).
- 30-minute slot grid; durations 0.5–3h; prime time starts 17:00 (+15% surcharge); booking window = next 14 days; app TZ `Asia/Ho_Chi_Minh`.
- Booking totals derived from per-hour pricing split into standard/prime hours; mock auth stub only (no Clerk yet).

## What Was Done (Database Design) ✅

Delivered the database design — schema, constraints, triggers, indexes, views, plus a rationale document:

1. **`backend/sql/01_schema.sql`** (NEW) — full MySQL 8.0+ DDL, `bk88_stadium` schema, utf8mb4:
   - **8 tables** (exactly as fixed by PLAN/spec): `USERS` (Clerk-synced, unique `clerk_user_id`/`email`/nullable-unique `phone`, role enum incl. `STAFF`, `team_name`), `FIELDS` (extended to mirror frontend `Pitch`: address/district/rating/review_count/open-close window; `amenities` as a MySQL `SET` — display-only fixed domain), `PRICING_RULES` (per field × `day_of_week` 0–6 + time window + label enum), `BOOKINGS` (`total_amount` = **STORED generated column** `pitch_amount + service_amount`, so derived totals cannot desync; status enum `PENDING/CONFIRMED/COMPLETED/CANCELLED/NO_SHOW`), `SERVICES` (catalogue + `stock_quantity >= 0`), `BOOKING_SERVICES` (junction, `UNIQUE(booking_id, service_id)`, `unit_price_snapshot` for historical pricing, generated `subtotal`), `PAYMENTS` (`DEPOSIT/FULL/REMAINDER/REFUND` × `CASH/BANK_TRANSFER/E_WALLET/CARD`, `payment_status`, nullable `recorded_by`→USERS), `MAINTENANCE_LOGS` (datetime windows, can cross midnight).
   - **Overlap prevention triggers**: `trg_bookings_no_overlap_ins` / `trg_bookings_no_overlap_upd` — `SIGNAL SQLSTATE '45000'` on interval overlap (`NEW.start_time < end_time AND NEW.end_time > start_time`) among `PENDING`/`CONFIRMED` bookings on same `(field_id, booking_date)`; UPDATE variant excludes own `booking_id` and only fires when slot columns changed. Cancelled bookings free their slots.
   - **Invoice sync triggers**: `trg_bsvc_recalc_ins/upd/del` recompute `BOOKINGS.service_amount = SUM(subtotal)` on every line-item change (spec §3.2-D "automatic invoice recalculation").
   - **CHECKs** everywhere required by spec (`end_time > start_time`, `quantity > 0`, non-negative money/stock/cost, dow range), cascade policy: booking artifacts CASCADE with booking; FIELDS/SERVICES RESTRICT (financial history); `PRICING_RULES`/`MAINTENANCE_LOGS` cascade with field.
   - **Indexes** per `skills/indexing.md` (equality-then-range): `BOOKINGS(field_id, booking_date, start_time, end_time)` serves availability + trigger probes + `FOR UPDATE` locks; `(user_id, booking_date)`; `(status)`; `FIELDS(field_type, status)`; `PAYMENTS(created_at)` for revenue GROUP BY; `MAINTENANCE_LOGS(field_id, start_datetime, end_datetime)`.
   - **3 analytical views** for spec §3.2-F: `vw_revenue_daily`, `vw_field_utilization` (booked ÷ opening hours %), `vw_customer_stats` (LTV, cancellations, no-shows).
   - Recurring (weekly) bookings: expanded app-side into individual rows in one transaction — deliberately no recurrence table (out of the fixed 8-table scope).
2. **`backend/sql/DESIGN.md`** (NEW) — design rationale: 3NF/BCNF argument, per-table decisions, integrity "defense in depth" story (app `SELECT ... FOR UPDATE` → triggers → CHECKs → generated columns), index strategy table, currency (`DECIMAL(12,2)` VND) & charset (`utf8mb4`) notes, deliberate non-choices (no JSON columns, no soft deletes, no denormalized counters).

## Verification

- `skills/scripts/schema_validator.py` does **not** support raw MySQL DDL (Prisma/Drizzle heuristic only — it reports "No schema files found"; documented SKILL.md limitation).
- Wrote a one-off static lint (since discarded; scratch) validating: 8 tables + 5 triggers + 3 views uniquely named, every FK targets an existing table/PK, valid `ON DELETE` policies, balanced `DELIMITER`/`BEGIN…END$$` blocks, all tables `ENGINE=InnoDB` → **all checks passed**.
- **NOT yet verified**: actual execution against a live MySQL server. MySQL 26.7 is installed on this machine (bin at `C:\Program Files\MySQL\MySQL Server 26.7\bin`) but `root` requires a password we don't have. First task needing DB access should ask the user for MySQL credentials/connection info, then run `01_schema.sql` end-to-end + an overlap-trigger negative test.

## Open Items / Next Steps (DB-adjacent)

1. **Seed data** — `backend/sql/02_seed.sql` + `init_db.py`: 8 pitches from `frontend/src/lib/data.ts` (translate '5-a-side'→`5v5` etc., 'Floodlights'→`FLOODLIGHTS`), prime/standard `PRICING_RULES` (prime = start ≥ 17:00, ~+15% per `booking.ts`), matchday `SERVICES` (Water, Ball Rental, Bibs, Referee), sample users/bookings/payments.
2. **Live-DB validation** of triggers (overlap rejection + recalc) once credentials are provided.
3. Then the FastAPI backend items in PLAN.md (Clerk JWT sync, booking transactions with `FOR UPDATE` + stock deduction, reports router over the three views).
4. Frontend stays untouched by this task; `data.ts` remains the mock source until `api.ts` lands.

## Conventions Agreed

- Money: `DECIMAL(12,2)` VND, whole-VND app-side, rounded to 1000 (frontend does `Math.round(x/1000)*1000`).
- All operational tables carry `created_at`/`updated_at` (`ON UPDATE CURRENT_TIMESTAMP`).
- Errors crafted so later steps stay consistent with files that already exist (do not renumber/replace 01_schema.sql; extend it or add `03_*.sql` migrations).

---

# Task 2: Sign in / Sign up with the Database ✅ (2026-11-09)

Implemented the full authentication flow against MySQL, per the finalized PLAN.md stack (Clerk + Google OAuth in production, dev fallback without a Clerk account).

## Delivered

**Backend (new, `backend/`):**
- `requirements.txt`, `.env.example`, `.env` (local, gitignored — MySQL root password obtained from user), `pytest.ini`.
- `app/core/config.py` — pydantic-settings; `clerk_enabled` switches auth mode.
- `app/core/security.py` — token verification + RBAC: Clerk RS256 via `PyJWKClient` (JWKS caching) when `CLERK_JWKS_URL` is set; local HS256 dev tokens otherwise. `derive_provider()` maps Clerk `id.oauth_google*` claims → `GOOGLE`. Dependencies: `get_current_claims`, `get_current_user` (DB lookup via `clerk_user_id`), `require_role('STAFF', 'ADMIN')`-style RBAC factory.
- `app/db/session.py` — SQLAlchemy 2.0 engine (explicit parameterized SQL per PLAN.md, no ORM) + user fetch helpers.
- `app/routers/auth.py`:
  - `POST /api/auth/sync` — upserts the Clerk/Google identity into `USERS` (first sign-in = implicit sign-up with `CUSTOMER` role; later sign-ins refresh profile fields). Idempotent by `clerk_user_id`.
  - `GET /api/auth/me` — DB profile + role for the Bearer token.
  - Dev-only routers (mounted only while `CLERK_JWKS_URL` empty): `POST /api/auth/dev/register` (409 duplicate email, implicit 422 validation) and `POST /api/auth/dev/login` (404 unknown email) — real DB-backed sign-up/sign-in without Clerk; passwords are NOT checked locally (Clerk's job in production; dev tokens carry the same claim contract: `sub`/`email`/`name`).
- `app/main.py` — FastAPI app, CORS for Vite origins, conditional dev-router mount, `GET /api/health` reporting auth mode.
- `tests/` — `test_security.py` (8 unit tests: token roundtrip, expired/garbage/wrong-secret/missing-sub rejection, provider derivation), `test_auth_api.py` (11 DB-backed tests: register persists to USERS, duplicate 409, login→profile+token→/me works, sync creates/refreshes without duplicating, sync without email claim 400, /me guards 401), `conftest.py` (auto-creates `bk88_stadium_test`, re-applies `01_schema.sql` per session with proper DELIMITER handling, cleans USERS per test, skips cleanly if MySQL unreachable).

**Frontend:**
- `src/lib/api.ts` (new) — typed API client (fetch wrapper with `ApiError`/`ApiUnavailableError`), `authApi.devLogin/devRegister/health`, sessionStorage session helpers.
- `src/pages/Login.tsx` — Sign in / Sign up tabs; calls the backend dev endpoints; friendly errors (404 → suggests Sign up; 409 duplicate); offline fallback to the old demo credentials when the API is unreachable.
- `src/App.tsx` — session state (lazy restore from sessionStorage), logout clears it.
- `src/lib/auth.ts` — `Errors` type extended with `name`; demo-credential comments updated (offline-only).
- `.env.example` with `VITE_API_URL`.

## Live verification (local MySQL 26.7, service MySQL267, root password from user)

- `01_schema.sql` **deployed to `bk88_stadium`** (all 8 tables + 3 views — first live DDL validation).
- pytest: **19 passed** (8 unit + 11 DB-backed via `BK88_TEST_DATABASE_URL=...bk88_stadium_test`; the test DB is recreated from the schema each session).
- Frontend: **46 vitest passed**, `tsc -b` + `vite build` clean, eslint clean (fixed one `set-state-in-effect` by using lazy `useState` init).
- uvicorn smoke test against the real DB: /health → dev-fallback; register → row id 1 in USERS; login → token → /me → profile; unknown email → 404; missing token → 401. Smoke user deleted afterwards; uvicorn stopped.
- **Bonus — closed previous open item: live trigger verification** (rolled-back transaction, real DB untouched): overlapping INSERT blocked (ER_SIGNAL_EXCEPTION 1644 with 'Slot conflict…'), adjacent half-open slot accepted, overlapping UPDATE blocked, CANCELLED frees the slot for rebooking, and `trg_bsvc_recalc_ins/upd/del` maintain `service_amount`/`total_amount` exactly (20k→30k→0 with correct totals).
- Found + documented MySQL 1442 limitation: `BOOKING_SERVICES` recalc triggers UPDATE `BOOKINGS`, so `INSERT … SELECT … FROM BOOKINGS` into `BOOKING_SERVICES` fails; app must insert line items with plain VALUES (noted in `backend/sql/DESIGN.md` §Invoice sync triggers).

## Bugs found & fixed during verification

- `get_current_user` initially used `next(get_connection())` — the unreferenced generator is GC'd immediately, closing the connection mid-request (ResourceClosedError). Replaced with direct `engine.connect()`; removed the unused `get_connection` helper.
- conftest schema applier initially split statements on `;` and a `--` comment line contained a semicolon, fragmenting the BOOKINGS DDL; now strips full-line comments first. Also made schema apply idempotent (DROP/CREATE test DB per session).
- `URL.set(database=None)` doesn't remove the database name (None = unchanged) — building the server URL with `URL.create` instead.

## Conventions / notes for next steps

- Run backend: `cd backend && python -m uvicorn app.main:app --reload`. Run tests: `BK88_TEST_DATABASE_URL=... python -m pytest` (auto-skips without MySQL).
- `.env` contains the real DB password — **gitignored**, never commit it. Test credentials: DB `bk88_stadium_test` (schema re-applied by conftest; disposable).
- When Clerk is adopted: set `CLERK_JWKS_URL` + `CLERK_ISSUER`, frontend switches to `@clerk/clerk-react` per PLAN.md; `POST /api/auth/sync` then upserts Google OAuth users (`derive_provider` already handles it). Plan items marked remaining: seed data (`02_seed.sql`), bookings/fields/payments/reports routers, frontend live-data wiring.

---

# Task 4: Requirement change — database switched MySQL → SQL Server ✅ (2026-11-09)

**BREAKING CHANGE.** The whole stack now runs on **Microsoft SQL Server 2025 Express** (local instance `localhost\SQLEXPRESS`, Windows Authentication, ODBC Driver 18). The MySQL artifacts (server MySQL267, `bk88_stadium` + `bk88_stadium_test` on `localhost:3306`) are no longer used by this project — they can be dropped by the user at will (left untouched intentionally).

## Schema (`backend/sql/01_schema.sql`, fully rewritten in T-SQL)

- `ENUM` → `NVARCHAR` + `CHECK (col IN (...))` domains (roles, statuses, providers, payment types, field types).
- `AUTO_INCREMENT` → `IDENTITY(1,1)`; `SET amenities` → comma-token `NVARCHAR(200)` with character-class CHECK; utf8mb4 → `NVARCHAR`.
- Generated columns → `total_amount` / `subtotal` computed `PERSISTED` columns (same anti-drift invariant).
- Overlap triggers: MySQL `BEFORE INSERT/UPDATE` + `SIGNAL SQLSTATE '45000'` → **`AFTER` triggers with `ROLLBACK TRANSACTION; THROW 50001`** (same "Slot conflict…" error text; different semantics — whole transaction rolls back, documented in DESIGN.md §3). UPDATE variant joins `inserted`/`deleted` and only fires when a slot-defining column changed.
- Invoice-recalc triggers rework with `inserted`/`deleted` pseudo-tables — **the MySQL 1442 limitation is gone** (`INSERT INTO BOOKING_SERVICES … SELECT … FROM BOOKINGS` now recalculates correctly — verified live).
- `updated_at` columns **dropped** (no `ON UPDATE CURRENT_TIMESTAMP` in SQL Server; `created_at` + status history retained — documented).
- Views translated (`CAST(... AS DATE)`, `DATEDIFF(MINUTE,...)/60.0`, `CASE WHEN` counts); FK cascade policy preserved (`NO ACTION` ≈ RESTRICT).
- Script is fully idempotent: `IF OBJECT_ID` table guards, sys.indexes-guarded `CREATE INDEX` (7 wrapped by script + 1 manual — one spans two lines), `CREATE OR ALTER` triggers/views. Added `SET QUOTED_IDENTIFIER ON; ...` batch at top — **required**: sqlcmd sessions open with QUOTED_IDENTIFIER OFF, which fails CREATE TABLE on PERSISTED computed columns (Msg 1934).

## Backend

- Driver: `pymysql` → **`pyodbc`** (requirements, config default, .env/.env.example). Windows auth → no passwords in the repo; `TrustServerCertificate=yes` for the Express self-signed cert.
- Connection form: `mssql+pyodbc:///?odbc_connect=<URL-encoded ODBC string>` because the instance name (`localhost\SQLEXPRESS`) breaks SQLAlchemy host-based URLs (backslash never decodes) and the instance has **no TCP listener** (Named Pipes/Shared Memory only — did NOT touch the user's server config; no TCP/SQL Browser reconfiguration).
- App SQL was already ANSI-portable (`:named` params, plain INSERT/SELECT) — no query changes needed; only docstrings and error paths.
- Tests: conftest rewritten — GO-batch schema applier (skips the CREATE DATABASE/USE deployment batches, strips per-batch comment lines before anchoring regexes), test DB `BK88_STADIUM_TEST` auto-created and fully rebuilt per session (with `ALTER DATABASE ... SET SINGLE_USER WITH ROLLBACK IMMEDIATE` before DROP to evict pooled connections), per-test cleanup via `DELETE` + `DBCC CHECKIDENT` reseed. Tests now run **without env vars** (defaults in conftest target the local instance).

## Live verification (SQL Server 2025 Express)

- Schema deployed via `sqlcmd -S localhost\SQLEXPRESS -E -C -i backend/sql/01_schema.sql` → 8 tables, 5 triggers, 3 views; **0 errors on three consecutive re-runs** (idempotency verified).
- pytest: **19 passed** (8 unit + 11 DB-backed against `BK88_STADIUM_TEST`).
- Trigger suite (throwaway script, real DB, per-phase fresh transactions because trigger ROLLBACK voids the whole txn): overlap INSERT blocked (50001 custom message), adjacent half-open slot accepted, overlap UPDATE blocked, CANCELLED frees slot, recalc after INSERT...SELECT / UPDATE / DELETE → 20000/30000/0 with correct computed totals. DB left empty.
- uvicorn smoke test: health (dev-fallback), register → `USERS` row, duplicate email 409 (**case-insensitive** via CI collation — even `SMOKE@` hits it), login → token → `/me` 200, unknown email 404. Smoke user removed.
- Frontend: **untouched logic** (only `MySQL`→`SQL Server` copy in Login.tsx help text + auth.ts comment); 46 vitest passed, `tsc -b`+build clean, eslint clean.

## Docs updated for SQL Server

- `README.md` — prerequisites (SQL Server + ODBC Driver 18), deploy/verify via sqlcmd, odbc_connect DATABASE_URL explanation, troubleshooting table (driver/cert/login/cors), test commands simplified.
- `PLAN.md` — change record note; all stack mentions (T-SQL, THROW/ROLLBACK, UPDLOCK/HOLDLOCK, pyodbc); completed items checked (scaffold, schema+triggers, auth sync, docs).
- `project_specification.md` — integrity notes (§4 IMPORTANT block), architecture RDBMS node, API table, stack §6.2, NFR §7: all MySQL/InnoDB/PyMySQL/FOR UPDATE/SIGNAL references replaced.
- `backend/sql/DESIGN.md` — rewritten for T-SQL: change record, updated_at removal rationale, UPDLOCK/HOLDLOCK locking, trigger rollback semantics, 1442-limitation removal, NVARCHAR/collation notes.
- Historical MySQL notes **intentionally kept** only as change-record context (schema header, DESIGN change record, PLAN note).

## Conventions update (supersedes Task 1/2 notes)

- Run backend: `cd backend && python -m uvicorn app.main:app --reload`. Tests: `python -m pytest` (no env needed; defaults target `localhost\SQLEXPRESS`).
- DB conventions: `NVARCHAR` strings, `IDENTITY` PKs, `DECIMAL(12,2)` VND, `created_at` only (no updated_at), CI-collation string matching (emails), trigger errors = transaction aborts (backend must treat `THROW 50001` as retry-able transaction failure).
- Override test target via `BK88_TEST_DATABASE_URL` if the instance differs (parseable `odbc_connect` URLs only).
- ~~Still pending~~ **Resolved by Task 7 (2026-11-09):** seed data `02_seed.sql`, bookings/fields/payments/reports routers, Clerk frontend integration, and live-data wiring are all done; bookings locking uses `WITH (UPDLOCK, HOLDLOCK)` as noted.

---

# Task 8: Court addresses on Google Maps ✅ (2026-11-09)

User requirement: every court's data must include its Google Maps location so users can find it — starting as a plain link, but designed to survive future map upgrades (embeds, other providers).

## Design decision (the "adapt to upgrades" requirement)

- **Data stays provider-agnostic**: `FIELDS` stores WGS-84 `latitude`/`longitude` (nullable `DECIMAL(9,6)`), which any future provider (Google Maps embed, static tiles, Mapbox, OSM, native navigation) can consume. No Google-specific data (URLs, place IDs) is persisted.
- **URL construction lives in exactly one module**: `frontend/src/lib/maps.ts` (`buildMapsUrl()`) + the dumb `MapLink` component. Upgrading the map integration later = editing that one file (or component); no data migration, no API change. Uses the keyless Google Maps "Search API" universal URL (`/maps/search/?api=1&query=`), which Google keeps stable across Maps UI updates.
- Coordinates preferred in the query (exact pin); **address-text fallback** when unknown — so old rows / test data never break the link.

## Deliverables

1. **DB** — `01_schema.sql`: `latitude`/`longitude` columns in `CREATE TABLE FIELDS` **and** guarded `IF COL_LENGTH(...) IS NULL ALTER TABLE` migration for existing databases; `02_seed.sql`: idempotent coordinate backfill block (UPDATE ... WHERE name = ... AND latitude IS NULL) for the 8 HCMC courts. Applied live via `python -m app.db.init_db` — all 8 rows confirmed populated.
2. **Backend** — `app/routers/fields.py`: SELECT + payload now include nullable `latitude`/`longitude` (floats). `tests/test_booking_api.py`: Test Pitch seeded with coords + assertions (present values + NULL-tolerant second field).
3. **Frontend** — NEW `lib/maps.ts` (MapsLocation type + `buildMapsUrl`) and `components/MapLink.tsx` (anchor, new tab, `rel="noopener noreferrer"`, aria-label, hover affordance); `PitchCard` address and `MyBookings` booking address are now Google Maps links; `types.ts` `Pitch.lat/lng?` optional; `data.ts` 8 mock pitches got the same coordinates as the DB (mock fallback behaves identically); `api.ts` maps `latitude/longitude` → `lat/lng`. NEW `lib/maps.test.ts` (3 tests: coords URL, name+address VN-encoding fallback, address-only).

## Verification

- Backend `python -m pytest` → **36/36** (incl. new lat/lng assertions).
- Frontend `npm run test` → **49/49** (46 + 3 new), `npm run lint` → clean, `npm run build` → clean.
- Live API check: `GET /api/fields` returns `latitude: 10.8033, longitude: 106.687` for Court 1 — user's running uvicorn picked changes up via `--reload`.
- Extending later: swap `buildMapsUrl` internals (e.g. embed iframe or new provider) — components/tests keep calling the same function; DB data unchanged.

---

# Task 7: Complete all remaining PLAN.md items ✅ (2026-11-09)

User requested "done all the thing left" — the 8 previously-open action items were all implemented and verified. **PLAN.md is now 100% ticked.**

## Deliverables

1. **Seed data** — `backend/sql/02_seed.sql` (T-SQL, idempotent via `IF NOT EXISTS`; all DECLAREs in one GO batch) + `backend/app/db/init_db.py` (runs 01+02 via GO-splitter, skips CREATE DATABASE/USE batches; `python -m app.db.init_db [--seed-only]`). Seeds the 8 pitches from frontend `data.ts`, 112 PRICING_RULES (off-peak 06–17 base, peak ≥17:00 ×1.15 weekday / ×1.10 +1.25 weekend), 4 SERVICES, 4 sample users (`admin@bk88.vn` ADMIN, `staff@bk88.vn` STAFF, `ron@bk88.vn`+`charles@bk88.vn` CUSTOMERs), 2 sample bookings (DATEADD day+2/+3), 1 deposit. Verified live: 8 fields / 112 rules / 4 services / 6 users / 2 bookings / 1 payment.
2. **Fields/availability routers** — `app/routers/fields.py`: GET `/api/fields`, `/api/fields/availability?date=`, `/api/fields/{id}/availability?date=`, plus `GET /api/services` (services_router). `app/db/scheduling.py` builds the 30-min slot grid, prices each half from PRICING_RULES (Python `(weekday+1)%7` ISO→T-SQL dow), falls back to base price, and marks maintenance-window slots taken.
3. **Bookings/payments routers** — `app/routers/bookings.py`: POST create uses `UPDLOCK, HOLDLOCK` slot locks; overlap or maintenance → 409, invalid grid/closing → 422; GET `?scope=mine|all` with RBAC; PATCH status (owner may only → CANCELLED; staff/admin all); POST services (stock UPDLOCK, insufficient stock → 409, duplicate UQ → 409). `app/routers/payments.py`: POST `/api/payments` (over-balance → 422, not-owner → 403), GET `/api/bookings/{id}/payments`. Note: no OUTPUT-with-triggers on SQL Server — post-INSERT row fetch via `SELECT TOP 1 ... ORDER BY booking_id DESC`.
4. **Reports router** — `app/routers/reports.py`: GET `/api/reports/revenue?days=` (ADMIN only) over the 3 analytical views + status counts + top customers.
5. **Clerk frontend integration** — `@clerk/clerk-react` installed; `main.tsx` conditionally wraps `<ClerkProvider>` when `VITE_CLERK_PUBLISHABLE_KEY` is set; new `ClerkAuth.tsx` (SignIn → `getToken()` → POST `/api/auth/sync` → onLogin); `Login.tsx` dispatches ClerkAuth vs DevLogin. Backend already supports Clerk RS256 — set `CLERK_JWKS_URL`/`CLERK_ISSUER` in `backend/.env` when adopting Clerk (dev-mode stays the default until then).
6. **Frontend wired to live API** — `api.ts` extended (ApiField/ApiSlot/ApiBooking types, `apiFieldToPitch`/`apiBookingToBooking` mappers, fieldsApi/servicesApi/bookingsApi/paymentsApi/reportsApi); `Dashboard.tsx` live-fetches pitches/services/availability/my-bookings when a session token exists, `confirmBooking` = create → addService → 30% deposit → refresh, `cancelBooking` = PATCH; `BookingDialog.tsx` rewritten (dual-mode slotsOverride live vs mock, extras quantity steppers, deposit checkbox + method select); `types.ts` Booking gets optional `dbId`/`status`. **Full offline mock fallback preserved** — existing components/tests untouched.
7. **Admin UI** — new `components/AdminDashboard.tsx`: bookings table with status dropdown (STAFF/ADMIN), revenue cards + top pitches + top customers (ADMIN), wired into Dashboard as an admin tab.

## Verification (all green)

- Backend: `python -m pytest` → **36/36** (16 new tests in `tests/test_booking_api.py` against auto-created `BK88_STADIUM_TEST`; no env vars needed).
- Frontend: `npm run test` → **46/46**, `npm run lint` → 0 errors/0 warnings, `npm run build` → success.
- **Live E2E smoke test** (against running uvicorn on :8000, live `bk88_stadium` DB): dev login ron@bk88.vn → booking create 2026-11-12 17:00+120min on BK-88 Arena – Court 1 (201, ₫644,000) → overlap rejected 409 → Ball Rental ×2 added (total ₫744,000) → 30% E_WALLET deposit ₫193,200 PAID → admin revenue report 200 (₫338,100 across both courts) → customer report access 403 → cleanup CANCELLED 200.

## Notes / conventions

- Activate Clerk later: set `VITE_CLERK_PUBLISHABLE_KEY` (frontend) + `CLERK_JWKS_URL`/`CLERK_ISSUER` (backend `.env`); dev endpoints remain otherwise.
- Seed/resync DB anytime: `cd backend && python -m app.db.init_db` (add `--seed-only` to skip schema).
- Seeded login accounts: `admin@bk88.vn` / `staff@bk88.vn` / `ron@bk88.vn` / `charles@bk88.vn` (dev login or register your own).
- Task 6's filtered unique index (`UQ_USERS_phone ... WHERE phone IS NOT NULL`) already covers new sign-ups; `init_db.py` redeploys it idempotently.

---

# Task 6: Bug fix — second sign-up failed with UQ_USERS_phone violation ✅

**Symptom (found by the user live):** `dev/register` returned `IntegrityError: Violation of UNIQUE KEY constraint 'UQ_USERS_phone'` with duplicate key value `(NULL)`.

**Root cause:** a MySQL→SQL Server translation gap. MySQL UNIQUE allows unlimited NULLs; **SQL Server UNIQUE constraints allow only one NULL**. Any second sign-up without a phone number (the common case — phone is optional in the register payload) crashed. The Task 4 port kept `UNIQUE (phone)` as a constraint with a wrong "same as MySQL" comment; the test suite never caught it because each test registers at most one phone-less user against a clean table.

**Fix:** `USERS.phone` uniqueness is now a **filtered unique index** — `CREATE UNIQUE INDEX UQ_USERS_phone ON dbo.USERS (phone) WHERE phone IS NOT NULL` (unique for real numbers, unlimited NULLs, matching the original MySQL semantics). Applied to the live DB (dropped the constraint + re-ran the idempotent schema; the running dev server needed no restart), regression test added (`test_dev_register_allows_multiple_users_without_phone`), **20/20 tests pass**. Live re-check: `abc@gmail.com` registered successfully and both phone-less accounts ('charles', 'abc') coexist in `BK88_STADIUM.USERS`.

---

# Task 5: .gitignore hygiene ✅

Verified via `git check-ignore` that the real secrets/artifacts were already covered: `backend/.env` (root `.env` pattern), `__pycache__/`, `.pytest_cache/`, `frontend/dist/`, `frontend/node_modules/`, vitest/vite logs. Added an **Editors/IDE** section (`.vscode/`, `.idea/`) and an **OS artifacts** section (`Thumbs.db`, `Desktop.ini`, `.DS_Store`). Deleted an accidental empty `backend/package-lock.json` (Node artifact in a Python-only dir; no package.json ever existed). `git status` now shows only tracked-file modifications — zero untracked noise.

---

# Task 3: README "How to run this project" ✅

Rewrote `README.md` (was only a title) with clone-to-running instructions in order: prerequisites → clone → schema deploy (`mysql < backend/sql/01_schema.sql`, Workbench alternative) → backend venv/deps/`.env`/uvicorn (+ auth-mode note) → frontend `npm install`/`.env`/`npm run dev` → sign-up/sign-in walkthrough with DB verification query → test commands (backend `BK88_TEST_DATABASE_URL` pytest, frontend vitest/build/lint) → troubleshooting table → project structure. Uses `YOUR_MYSQL_PASSWORD` placeholders — the real password stays only in the gitignored `backend/.env`.

---

# Task 9: Frontend critique fixes (P0 + P1) ✅ (2026-12-19)

An Impeccable critique and audit of the frontend scored 22/40 (UX) and 13/20 (technical). Reports: `.impeccable/critique/` and `.impeccable/audit/` (local, gitignored). This pass fixed the P0 and the four P1 groups.

## Done
- **P0 price bug:** the offline confirm path saved twice the quoted price. New `priceWindow()` in `lib/booking.ts` prices a window from the slot grid; the dialog quote and the offline save both use it. Tests in `booking.test.ts`.
- **Focus and contrast:** one `:focus-visible` outline (2px `brand-strong`) in `index.css` replaces the per-element `ring-*` classes (all were under 3:1). `danger` is now `#b91c1c` (AA for 12px text), plus `danger-strong`, `danger-soft`, `brand-deep` (hover darkens). Placeholders at `ink-muted/90`. `Modal` reads `onClose` through a ref, so parent re-renders no longer steal focus.
- **Live/offline certainty:** live mode never shows mock slots: the dialog has loading and error + "Try again" states, and pitch cards show "Checking…" until server counts arrive. Offline shows an "Offline demo · sample data" badge. The admin tab works offline on sample data (`lib/sampleAdmin.ts`, tested) instead of a dead end.
- **Booking dialog:** highlights the whole selected range, disables starts that cannot fit the duration, hides past slots, splits standard vs prime-time pricing, and shows the reason instead of a total for invalid selections. Deposit is only mentioned in live mode.
- **Navigation and roles:** one tab list feeds desktop and mobile nav (mobile now includes Staff, with `aria-current`). Stat tiles only on Find a pitch, 2 columns on phones. The admin table is scoped to the selected day ("Today / All dates"), uses token badges, readable status names, payment notes, and a named status select. My bookings date chip fixed.
- **Ratings removed** (sample data, per PRODUCT.md): no stars, review counts or "Top rated" sort. Data fields stay in the types.
- `frontend/DESIGN.md` and `.impeccable/design.json` updated to the new tokens and slot-grid states.

## Follow-up: P2 fixes (same PR)
- `components/ui/button.ts`: `buttonClass(variant, size)` replaces the copied button class strings; small buttons are 44px tall below `sm`.
- Toasts announce through one always-mounted live region; `dismissToast` is stable, so timers no longer reset.
- Field errors/hints get id `<input id>-message`, linked with `aria-describedby` on Login.
- Cancel flow keeps focus: Confirm cancel gets focus, Keep returns it, and after cancelling it moves to search (or "Browse pitches" when the list empties).
- MapLink: the accessible name starts with the visible address, plus "(opens Google Maps in a new tab)".
- Clerk is lazy-loaded only when a publishable key is set (main bundle 380 kB → 295 kB).
- `motion-reduce:` on the pitch-card lift and the availability bar; quantity steppers announce their value.
- Title and hero label say "BK-88 Stadium"; Login eyebrow removed, dev copy reworded, demo box no longer a nested card; `bg-white` → `bg-surface`.

## Follow-up: visual polish (same PR)
- `components/ui/StatStrip.tsx`: one flat card of figures split by 1px lines replaces the separate stat tiles on Find a pitch, My bookings and Staff & revenue. The "My bookings" tile on Find a pitch is gone (the nav already shows the count).
- Pitch card: no gradient header strip; the pitch type joins the hours/surface meta line. No hover lift (only the Book button is clickable).
- Login hero: the pitch markings sit on the panel edge (the halfway line), desktop only, and no longer cross the headline.
- Header shows the signed-in name and role instead of a decorative avatar.
- My bookings date chip is neutral, not green (Green Means Go). Slot cells and duration toggles lost their shadows. Mobile filters pair type and price on one row.
- `StarIcon` removed (unused). `frontend/DESIGN.md` and `design.json` updated (stat strip, no lift, `pitch-bg` only on login).

## Notes
- Verified offline only (no SQL Server on this machine): lint, 59 tests, build, and a browser pass at 1280×800 and 390×844. Live mode paths were checked by reading the code, not run.

## 2026-12-19 · New design language: matchday tickets (branch `feat/ticket-design-language`)

Requested by the user ("design lại ngôn ngữ thiết kế của app, tự làm đi"), built unattended through the Impeccable redesign flow. Branched from `fix/frontend-critique-p0-p1` (PR #4, not merged yet), so merge PR #4 first.

- **World:** a booking is an admission ticket. Ink-navy header band with a perforated bottom edge; pale periwinkle ground; white ticket-stock cards; ultramarine for actions, selection and free slots; salmon guilloche stubs; marigold tick for prime time; crimson only for errors and cancelling.
- **Type:** Archivo variable (self-hosted in `src/assets/fonts`, Vietnamese subset included). `font-display` = condensed 72% heavy for titles, figures and stub dates; `field-label` = small uppercase label above a value.
- **New primitives:** `ui/Ticket.tsx` (`Ticket`, `TicketField`), `ui/StatusMark.tsx` (filled = holds, hollow = pending, struck = off). `ChartIcon`/`InfoIcon` replace the old sparkle icon.
- **Where the ticket shows:** My bookings rows (serial = `booking.id`, `BK-<booking_id>` in live mode), the booking dialog's live price summary, and a labelled sample ticket on login.
- **Removed:** the stat strip on Find a pitch, the availability meter on pitch cards (the pill says "N of N free"), the `pitch-bg` gradient.
- The offline admin report now counts only today's rows, so every "(today)" figure is today-only.
- `frontend/DESIGN.md` and `.impeccable/design.json` were rewritten for the new world.

Checks: lint clean, 59 tests pass, build OK, Impeccable detector clean, browser pass offline at 1440×900 and 390×844. Not checked: live API mode (no SQL Server here). `public/favicon.svg` is still Vite's default logo, not BK-88.

## 2026-12-20 · Push matchday ticket design to 10 (branch `feat/ticket-design-10`)

Follow-up polish and correctness pass on top of PR #5 (`feat/ticket-design-language`), keeping the Matchday Ticket world and fixing findings from dual independent Impeccable critiques (Assessment A design review + Assessment B detector/browser audit).

- **Live-mode correctness:**
  - `Dashboard.tsx`: `confirmBooking` now uses the `ApiBooking` returned by each `bookingsApi.addService()` call so the issued ticket displays the true total including extras; post-create failures (extras/deposit) are separated from `create` failures so users are warned instead of invited to double-book.
  - `Dashboard.tsx` & `api.ts`: `apiBookingToBooking(booking, address)` preserves pitch addresses in live `My bookings` tickets (keeping `MapLink` working). Date-change fetch failures now emit a toast instead of silently dropping to offline mode.
  - `BookingDialog.tsx`: conflict reasons are derived directly from the loaded `slots` array in both live and offline modes (so a 409-reloaded `taken` slot reports "already booked"), and duplicate `role="alert"` banners are suppressed when `apiError` is shown. Extras `+` stepper is capped at `service.stock`. Skeleton matches `sm:grid-cols-6`.
- **Signature ticket & visual consistency:**
  - `public/favicon.svg`: replaced the default Vite purple lightning icon with the BK-88 ball mark on `#161d4a`.
  - Standardized `Nº` serial placement inside the salmon guilloche stub across all three `Ticket` surfaces (`MyBookings`, `BookingDialog` issued ticket, `Login` `SampleTicket`).
  - Issued modal subtitle now reads `Ticket issued · …` when status is `PENDING` (instead of contradicting it with `Booking confirmed`).
  - `Field.tsx`: extended `Select` with `disabled`, `compact`, and `aria-label` and reused it in `AdminDashboard`, `MyBookings`, and `BookingDialog`.
  - `Dashboard.tsx`: added an inline `DayStrip` legend (`Free`, `Booked`, `Prime 17:00`) beside the pitch count and shortened the search placeholder to `Name or district` so it no longer clips at 1440px.
  - `BookingDialog.tsx`: switched `Duration` chips to a 3×2 grid on phones (no orphan `3h`) and removed the redundant giant total echoed directly below the live ticket total on desktop.
- **Offline demo lifecycle coherence:**
  - `booking.ts`: `getSlotStates` ignores `CANCELLED` and `NO_SHOW` bookings so cancelling frees the slot.
  - `Dashboard.tsx` & `AdminDashboard.tsx`: offline cancel marks `status: 'CANCELLED'` (rendering the tilted crimson `VOID` stamp in `My bookings`). Offline desk status edits persist in `Dashboard.tsx` and sync back to demo-user tickets in `My bookings`.
  - `AdminDashboard.tsx`: added stacked hairline rows on `< md` (zero horizontal clipping at 390px), a `Pending (n)` quick filter pill, hairline `Top customers` rows with `whitespace-nowrap` currency/`no-show`, and fixed empty-state copy (`"Day"`).
- **Mobile tap targets (`<44px` → `0` hits):** fixed `Login` mode toggle & show-password button, `PitchCard` `MapLink` hit area, and `Toast` dismiss button. Clarified `Login` dev sign-in copy and removed a redundant template interpolation.
- **Design docs:** updated `frontend/DESIGN.md` and regenerated `frontend/.impeccable/design.json` (added `prime-ink`, `Day Strip`, `Ticket Stamp`, and synced narrative/rules/dos/donts).

Checks: `npm run lint` clean, `npm run test` **66/66 passed**, `npm run build` OK (`dist/assets/index-CCR2WWXn.js`, 150ms), `impeccable detect --json frontend/src` clean (`[]`), headless Chrome visual + mobile audit verified `overflow: false` and `smallTaps: []` on Login, Find a pitch, and Staff & revenue plus the full issue → desk confirm → cancel `VOID` ticket lifecycle. Backend `pytest`: 8 passed, **28 skipped** (SQL Server unreachable on this machine — live API flows were checked by code review only, not executed against SQL Server).

## 2026-12-20 · New design language: Grounds Lexicon & Plate (branch `feat/grounds-lexicon-theme`)

Requested by the user ("đề xuất chủ đề thiết kế khác" → picked proposal #4 `rw-lexicon-shoulder-and-plate`, "làm cái số 4 đi"), replacing the previous **Matchday Ticket** look (navy/ultramarine/salmon stubs) with a light-only editorial grounds lexicon suited to football pitch booking and long counter shifts.

- **Visual system & Colour Quarantine:** Warm uncoated paper (`#f6f3eb`) ground and sticky header, engraving ink (`#161b18`) chrome, rules, focus rings, selection, and resting primary buttons (`hover:bg-brand-strong`), pure white `1.5px`-bordered plates (`4px` corners) with pale `#fbfaf7` interior colour frames. Turf green (`#18794e`), floodlight amber (`#c88212` for `17:00+` prime time and `Pending`), and vermilion (`#b4232c` for errors, cancellations, and no-shows) are quarantined inside plates, slot grids, status marks, alerts, and toasts.
- **Typography:** Self-hosted variable WOFF2 fonts in `frontend/src/assets/fonts/` (`Source Serif 4` 600–700 for sentence-case headings/titles/figures and `Public Sans` 400–800 for UI/body/tabular data), including full Vietnamese, latin-ext, and latin subsets. Removed `archivo-*.woff2`.
- **Layout & components:**
  - `Dashboard.tsx`: Sticky uncoated-paper header with underline tabs and live **Guide-Words Bar** (visible court span, date/ICT hours, `Live DB lock` / `Offline demo · sample data`). On `Find a pitch`, added a sticky `252px` monochrome left shoulder filter rail (`Play on`, `Search`, `Pitch format` index with counts, `Free time` index with counts, `Rate`, `Sort`, `Plate legend`) beside a 2-column (`xl+`) grid of equal-height `PitchCard` plates. Aligned `My bookings` desktop heading rule to `max-w-4xl` and removed the duplicate offline badge.
  - `components/ui/BookingPlate.tsx` (replaced deleted `Ticket.tsx`): flat bordered plate with monochrome shoulder column (day, time, `BK-xxxx` serial) and body. Cancelled/no-show plates use `border-line-strong bg-plate-tint` with full-opacity text (`>=4.5:1`) and vermilion strikethroughs instead of tilted rubber stamps.
  - `PitchCard.tsx` & `DayStrip.tsx`: interior colour frame with standard-green / prime-amber / booked-ink 30-min strip, dynamically computed `+15%` surcharge text from `PRIME_SURCHARGE`, up to 6 clickable quick-start time chips (`min-h-11` on mobile, pre-selecting the start time in `BookingDialog`), full-width wrapping `MapLink` on `< sm`, and a quiet one-line status note inside fully-booked/closed plates.
  - `BookingDialog.tsx`: accepts `initialStart`, wraps the slot grid in a quarantined `#fbfaf7` frame, removes the top-edge amber bar from prime slot buttons, raises `taken` slot contrast to `text-ink-muted` (~5.4:1), and displays `grandTotal` + standard/prime split unconditionally in the sticky footer alongside the full `BookingPlate` price summary above the fold at `1440×900`.
  - `AdminDashboard.tsx`, `Login.tsx`, `Logo.tsx`, `public/favicon.svg`, and all `components/ui/*` primitives updated to the flat `4px` engraving-ink grammar (no `guilloche`, no navy/ultramarine/salmon tokens left).
- **Design docs:** Rewrote `frontend/DESIGN.md` and regenerated `frontend/.impeccable/design.json` (schemaVersion 2) to match the implemented Grounds Lexicon & Plate system. Updated `frontend/.impeccable/surfaces/src-pages-dashboard-tsx.md` with the Direction Contract (`seed:aafd68c6857973f7`).

Checks: `npm run test` **66/66 passed**, `npm run lint` clean, `npm run build` OK (`dist/assets/index-DJ2hoeWR.js`, 182ms), `impeccable detect --json frontend/src` clean (`[]`), stale Matchday Ticket grep clean, headless Chrome audit across 10 desktop (`1440×900`) and mobile (`390×844`) views confirmed `overflow: false`, `smallTaps: []`, and both `Source Serif 4` and `Public Sans` loaded. Independent finish reviewer verdict pass scored **8/8 material fixes resolved (`disposition: ship`)**. Not checked: live API / SQL Server mode (no SQL Server running on this machine) and `impeccable concept-seed --check-seed` (engine 0.1.27 not cached locally).

### Follow-up: anti-AI-slop refinement pass (same branch / PR #7)
- Added self-hosted **Source Serif 4 italic** (`400–600`, Vietnamese + latin-ext + latin) for pitch taxonomy lines and quiet editorial notes, plus double-hairline `plate-frame` / `plate-frame-muted` CSS utilities (`2px` radius) across `PitchCard`, `BookingPlate`, `AdminDashboard` ledgers, and `Login`.
- Replaced the boxed dark-square `Logo` tile with an unboxed engraved ball mark + `BK-88 | STADIUM` hairline lockup, and replaced the rounded SaaS `StatusPill` with an unboxed `8px` square registration mark.
- Flattened `PitchCard` by turning the nested box into a full-bleed inlaid availability band and replacing the 6 boxed quick-pick chips with up to 4 inline underlined `Jump to` slot links (`min-h-11` on mobile).
- Converted desktop left-shoulder filters (`lg+`) from solid black blocks to hairline-underlined lexicon index rows, removed boilerplate subtitles under `<h1>`, made the Guide-Words Bar zero-echo (booking serial span `BK-xxxx — BK-xxxx` on `My bookings`, `Desk schedule · 06:00–23:00 (ICT)` on `Staff & revenue`), removed the duplicate live `BookingPlate` inside `BookingDialog` (single authoritative total in the sticky footer + itemized `<dl>` above), and restructured `Login`'s left panel with a hairline operational spec list while removing the decorative 6-cell preview strip and grey pill mode switch.
- Re-verified: `npm run test` **66/66**, `npm run lint` clean, `npm run build` OK (150ms, all 9 WOFF2 subsets), `impeccable detect --json frontend/src` clean (`[]`), headless Chrome 10-view audit `overflow: false` and `smallTaps: []` with both upright and italic `Source Serif 4` + `Public Sans` loaded.
