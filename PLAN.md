# Plan

> **Finished.** This is the original scope and what was delivered for it. For the current state and open problems read [CURRENT.md](CURRENT.md).

Build the `backend/` REST API using **Python 3.12 + FastAPI** connected to a **Microsoft SQL Server** database, and integrate **Clerk + Google OAuth** authentication across the React frontend and FastAPI backend to replace the mock data in [data.ts](frontend/src/lib/data.ts) and stubbed auth in [auth.ts](frontend/src/lib/auth.ts).

> **Requirement change (2026-11-09):** the database was switched from **MySQL 8.0+ (InnoDB)** to **Microsoft SQL Server** (2019 or later). All schema, driver, locking, and documentation work below reflects SQL Server / T-SQL.

## Scope

- **In:**
  - **SQL Server Schema & Triggers (`backend/sql/`):** Normalized T-SQL DDL for `USERS`, `FIELDS`, `PRICING_RULES`, `BOOKINGS`, `SERVICES`, `BOOKING_SERVICES`, `PAYMENTS`, and `MAINTENANCE_LOGS`, including `CHECK` constraints (also replacing MySQL ENUM/SET domains), `AFTER INSERT`/`AFTER UPDATE` triggers with `ROLLBACK TRANSACTION; THROW 50001` to block overlapping time slots, computed columns for invoice totals, and seed data for the 8 stadium pitches.
  - **Python 3.12 + FastAPI Backend (`backend/app/`):** Clerk RS256 JWT/JWKS authentication & user synchronization (`clerk_user_id` → `USERS`), RBAC dependencies (`CUSTOMER`, `STAFF`, `ADMIN`), ACID transactional booking/service/payment endpoints (`UPDLOCK, HOLDLOCK` locking replaces MySQL `FOR UPDATE`), and SQL analytical reports.
  - **React + Clerk Frontend (`frontend/src/`):** `@clerk/clerk-react` integration with Google OAuth sign-in in [Login.tsx](frontend/src/pages/Login.tsx), typed API client (`frontend/src/lib/api.ts`), live pitch/slot/booking integration in [Dashboard.tsx](frontend/src/pages/Dashboard.tsx), [BookingDialog.tsx](frontend/src/components/BookingDialog.tsx), and [MyBookings.tsx](frontend/src/components/MyBookings.tsx), plus Staff/Admin management & revenue views.
  - **Testing:** `pytest` backend test suite (including overlap-trigger and transaction rollback verification) and frontend unit tests ([booking.test.ts](frontend/src/lib/booking.test.ts), [format.test.ts](frontend/src/lib/format.test.ts)).
- **Out:**
  - External payment gateway merchant settlement (deposits and full payments are recorded directly in the SQL Server `PAYMENTS` table).
  - Native mobile applications.

## Action Items

- [x] **Scaffold Python 3.12 FastAPI backend:** `backend/requirements.txt`, `backend/.env.example`, and `backend/app/main.py` with `fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pyodbc`, `cryptography`, `PyJWT`, `httpx`, `pydantic-settings`, `email-validator`, and `pytest`.
- [x] **Write SQL Server DDL schema and overlap triggers:** `backend/sql/01_schema.sql` defining the 8 tables (`USERS` with `clerk_user_id`, `FIELDS`, `PRICING_RULES`, `BOOKINGS`, `SERVICES`, `BOOKING_SERVICES`, `PAYMENTS`, `MAINTENANCE_LOGS`), `CHECK` constraints, composite indexes on `(field_id, booking_date, start_time, end_time)`, `PERSISTED` computed columns (`total_amount`, `subtotal`), and `trg_bookings_no_overlap_ins` / `trg_bookings_no_overlap_upd` triggers raising `THROW 50001` (with `ROLLBACK TRANSACTION`) on slot conflicts. Verified live against SQL Server 2025 Express.
- [x] **Write seed data script:** Created `backend/sql/02_seed.sql` (idempotent, single GO batch) and `backend/app/db/init_db.py` (`python -m app.db.init_db --seed-only`). Seeded live DB: 8 pitches matching data.ts, 112 PRICING_RULES (weekday/weekend peak multipliers), 4 SERVICES, 4 sample users (admin@bk88.vn, staff@bk88.vn, ron@bk88.vn, charles@bk88.vn), 2 sample bookings + 1 deposit.
- [x] **Implement Clerk JWT verification & database user sync:** `backend/app/core/security.py` and `backend/app/routers/auth.py` (`POST /api/auth/sync`, `GET /api/auth/me`) validate Clerk Bearer tokens against Clerk's JWKS endpoint (supporting Google OAuth logins), upsert the user in the `USERS` table with role guards (`CUSTOMER`, `STAFF`, `ADMIN`); dev-fallback endpoints (`POST /api/auth/dev/register`, `POST /api/auth/dev/login`) provide the same flow without a Clerk account.
- [x] **Implement pitch & availability routers:** Created `backend/app/routers/fields.py` (GET /api/fields, GET /api/fields/availability?date=, GET /api/fields/{id}/availability?date=, GET /api/services via services_router) using 30-min slot grid, PRICING_RULES day-of-week matching, and maintenance-window blocking.
- [x] **Implement transactional booking, add-on service & payment routers:** Created `backend/app/routers/bookings.py` (POST /api/bookings with UPDLOCK/HOLDLOCK, overlap or maintenance -> 409, invalid grid -> 422; GET /api/bookings?scope=mine|all with RBAC; PATCH /api/bookings/{id}/status; POST /api/bookings/{id}/services with stock lock, insufficient stock -> 409) and `backend/app/routers/payments.py` (POST /api/payments, GET /api/bookings/{id}/payments).
- [x] **Implement SQL analytical reporting router:** Created `backend/app/routers/reports.py` (GET /api/reports/revenue?days=, ADMIN only) aggregating over vw_revenue_daily, vw_field_utilization, vw_customer_stats plus status counts and top customers.
- [x] **Integrate Clerk & Google OAuth in the React frontend:** Installed `@clerk/clerk-react`; `main.tsx` conditionally wraps `<ClerkProvider>` when VITE_CLERK_PUBLISHABLE_KEY is set, new `ClerkAuth.tsx` (SignIn -> getToken -> POST /api/auth/sync), `Login.tsx` dispatches between ClerkAuth and DevLogin.
- [x] **Wire frontend components to FastAPI endpoints:** Extended `api.ts` (fieldsApi/servicesApi/bookingsApi/paymentsApi/reportsApi + type mappers onto existing domain types) and rewrote `Dashboard.tsx`, `BookingDialog.tsx`, and MyBookings flow for live mode with full mock fallback when no session token.
- [x] **Add Staff/Admin operations & revenue analytics UI:** Created `frontend/src/components/AdminDashboard.tsx`: bookings table with status dropdown (STAFF/ADMIN), revenue cards, top pitches and top customers (ADMIN), wired into Dashboard as an admin tab.
- [x] **Court location on Google Maps:** `FIELDS` gained provider-agnostic WGS-84 `latitude`/`longitude` columns (nullable; guarded idempotent migration in `01_schema.sql`, coordinate backfill in `02_seed.sql`), exposed by the fields API and mapped onto the frontend `Pitch` model. All map links are generated in a single swap point — `frontend/src/lib/maps.ts` (`buildMapsUrl`, keyless Google Maps Search API URL) + the `MapLink` component — so a future embedded-map or provider change touches one file. Pitch card and My Bookings addresses open Google Maps in a new tab; address-text fallback covers rows without coordinates.
- [x] **Run backend & frontend validation suites:** `python -m pytest` in backend/ passes (overlap triggers, rollback, RBAC, stock, payments, reports against auto-created BK88_STADIUM_TEST DB; no env vars needed). `npm run test` passes, `npm run lint` -> 0 errors, `npm run build` -> success. Live E2E smoke test on running uvicorn passed: booking create, overlap 409, add-on service, 30% deposit, admin revenue report 200, customer 403, cancel cleanup.
- [x] **Document setup and commit:** [README.md](README.md) with SQL Server setup, Clerk environment variables, and FastAPI + Vite startup commands.

## Open Questions

- None — stack decisions (**SQL Server**, **Python 3.12 + FastAPI**, and **Clerk + Google OAuth**) are finalized.
