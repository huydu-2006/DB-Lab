# CURRENT: where the project stands

Last checked: 2026-12-22 (after PR #21 `921a5ca`). Read this before starting work. Older notes are in the git history and the PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 8 tables, 7 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth, fields and pricing (Admin writes), maintenance, bookings, payments, services and reports. Auth requires Clerk configuration or explicit `DEV_AUTH_ENABLED=true`.
- **Frontend:** Find a pitch, booking dialog, My bookings (payment history, pending deposits, post-booking extras & deposit retry), Staff & revenue (`PaymentLedgerModal`, `BookingExtrasModal`, `AdminAnalyticsPanel` 7/30/90-day SVG/CSS charts, record payment & Admin refunds). Look: "Grounds Lexicon & Plate" (`frontend/DESIGN.md`).
- **No CI.** Run the checks in `AGENTS.md` locally before opening a PR.

Last full check (2026-12-22): backend 84 passed (0 skipped, SQL Server); frontend 109 passed, lint and build clean.

## Incomplete features & agreed scope changes (To Do)

1. **Reduce payment methods from 4 to 2 (`CASH` & `BANK_TRANSFER` only):** Remove `E_WALLET` and `CARD` across `01_schema.sql` (`CHK_PAYMENTS_method` + idempotent migration), `payments.py:20`, frontend (`lib/payments.ts`, `lib/types.ts`, `lib/api.ts`, `BookingDialog.tsx`, `PaymentLedgerModal.tsx`), tests, and docs. Keep only **Pay by Cash (`CASH`)** and **Transfer Money (`BANK_TRANSFER`)**.
2. **Remove `STAFF` role (keep only `ADMIN` and `CUSTOMER`):** Remove `STAFF` across `01_schema.sql` (`CHK_USERS_role` + idempotent migration), `02_seed.sql` (`staff@bk88.vn`), `security.py`, `bookings.py`, `payments.py`, frontend (`lib/api.ts`, `lib/payments.ts`, `Dashboard.tsx`, `AdminDashboard.tsx`, `PaymentLedgerModal.tsx`, `BookingDialog.tsx` — rename `Staff & revenue` / `Staff` to `Admin & revenue` / `Admin`), tests, and docs.
3. **Pitch management UI:** the API exists (`POST`/`PATCH /api/fields`, `PUT /api/fields/{id}/pricing`, `/api/maintenance`; see `SPEC.md` §5). No Admin screen uses it yet.
4. **Remaining UI (`SPEC.md` §2):** maintenance schedule (PR 4), walk-in desk booking (PR 5), pricing rules, weekly recurring bookings, invoices/receipts. The API for all of these exists (`SPEC.md` §5).

## Known issues & bugs

Reproduced against live SQL Server. Remove a line when you fix it.

**High / Medium**

1. `Login.tsx:305-320` displays offline demo credentials (`manager@bk88.vn · matchday`) and `Fill demo credentials` even when the live API is running (signs into a `CUSTOMER` row or hits `404` on live DB).
2. Live Clerk sign-in (`CLERK_JWKS_URL` + `VITE_CLERK_PUBLISHABLE_KEY`) remains unverified with a real Clerk account (`test_clerk_auth.py` covers RS256/JWKS checks against a local server); local dev-fallback skips password verification by design.
3. PR #21 (`PaymentLedgerModal` & `PaymentHistoryList`) has not yet been verified against live SQL Server or in a browser at `1440×900` / `390×844`.

**Low / UI & UX**

4. `Dashboard.tsx` hides the signed-in user's name and role below `lg` (`<1024px`).
5. Input UX: `BookingDialog.tsx` extras only allow `−/+` clicks (no direct numeric input); `AdminDashboard.tsx` has no search filter by customer or booking serial.

**Database design**

- `FIELDS` is not in 3NF: `address` determines `district` and coordinates, and all 8 courts repeat venue fields; `amenities` is comma-separated (`backend/sql/DESIGN.md` §1).
- `rating` and `review_count` in `FIELDS` have no source table and are unused in the business spec.
- Booking status changes are not audited; only the latest status is stored.
- Deleting a booking cascades to delete its `PAYMENTS` rows.

## Recent work

Newest first.

### 2026-12-22 · Walk-in, weekly bookings and invoice API (branch `feat/desk-recurring-invoice`)

- Walk-in: `walk_in: {name, phone}` on a booking (Staff/Admin only) stores the guest in two new `BOOKINGS` columns, confirms at once, may take the running slot, and stays out of customer stats and the desk user's own list.
- Weekly: `POST /api/bookings/recurring`, all weeks or none. Staff/Admin up to 12 weeks; customers stay inside the 14-day window (2 weeks).
- Invoice: `GET /api/bookings/{id}/invoice` returns everything a printed invoice needs. Nothing is stored, so it follows the live booking.
- Existing databases need one `python -m app.db.init_db` **before** running this backend. Not done: UI.

### 2026-12-22 · Management API and late-booking fixes (branch `feat/pitch-management-api`)

- API for Admin: add/edit/deactivate pitches, replace a pitch's price table, list/add/remove maintenance windows. Closing a pitch or shortening its hours is refused while upcoming bookings conflict.
- Fixed: customers could add services after their match had ended (Staff/Admin still can); a customer could not request a deposit again after a full refund.
- Re-running the seed no longer adds rules to pitches that already have some, so edited prices survive.
- Tests refuse to clear any database other than the test one. Keep DB test files in `backend/tests/`: a file run from elsewhere can import `app` first and use the real `DATABASE_URL`.
- Not done: any UI for this. The offline demo (`lib/payments.ts`) still blocks a second deposit after a full refund.

### 2026-12-22 · Admin revenue & utilization charts (branch `feat/admin-analytics-charts`)

- Admin analytics (`AdminAnalyticsPanel`, `lib/analytics.ts`): added a 7 / 30 / 90-day period switcher calling `GET /api/reports/revenue?days=7|30|90`, a pure-SVG daily net revenue bar chart (`vw_revenue_daily`, densifying quiet days to 0 and supporting hover/keyboard inspection and negative refund days), and CSS court utilization bars (`vw_field_utilization`, showing `avg_utilization_pct` and `booked_hours`), with zero chart libraries.
- Fixed `Top pitches by revenue` amount wrapping (`shrink-0 whitespace-nowrap`).
- Offline demo: added `samplePeriodReport` (`lib/sampleAdmin.ts`) so 7 / 30 / 90-day reports reconcile daily/field revenue and court utilization while reflecting live offline payment mutations on the active day.
- Checked: frontend vitest 109/109, ESLint, Vite build, and `DESIGN.md` tokens-only check clean. Not yet checked: live SQL Server API flow and Chrome walkthrough (`1440×900` / `390×844`).

### 2026-12-22 · Backend known issues (branch `fix/backend-known-issues`, PR #23)

- Database: `trg_pricing_no_overlap` rejects overlapping price windows; `vw_customer_stats.lifetime_value` excludes `CANCELLED`/`NO_SHOW`; `created_at` defaults use Vietnam time on any host (existing databases migrate on the next `init_db`).
- Setup: `init_db` creates the database itself. Seeded bookings are priced from `PRICING_RULES`, and re-running the seed no longer fails when another customer holds a sample slot.
- Existing databases need one `python -m app.db.init_db`. Sample bookings already seeded at `483,000 ₫` are left as they are.
- Checked: backend tests, upgrade of an old-schema database, and creation from nothing. Not checked: SQL Server Express on Windows, frontend (no frontend change).

### 2026-12-22 · Post-booking extras & deposit retry (branch `feat/post-booking-edits`, PR #22)

- Customer & Staff/Admin: added post-booking extras (`AddServiceForm`, `BookingExtrasModal`, `lib/bookingEdits.ts`) for `PENDING` and `CONFIRMED` bookings, hiding services already attached to the booking so `UQ_BOOKING_SERVICE` duplicates are prevented.
- Customer deposit retry: added an inline **Request deposit** flow on unpaid `PENDING`/`CONFIRMED` plates in `MyBookings` (30% of `pitchAmount`, matching the server), and surfaced partial post-create extras/deposit warnings on the `BookingDialog` confirmation plate.
- Offline demo: seeded the 4 matchday services (`sampleServices`) with stock deduction on add and restoration on cancel across `BookingDialog`, `MyBookings`, and `AdminDashboard`.
- Checked: frontend vitest 100/100, ESLint, Vite build, and `DESIGN.md` tokens-only check clean. Not yet checked: live SQL Server API flow and Chrome walkthrough (`1440×900` / `390×844`).

### 2026-12-22 · Payment management UI (branch `feat/payment-management`, PR #21)

- Staff & Admin: added a per-booking **Payments** modal (`PaymentLedgerModal`) showing total, net paid, remaining balance, pending deposit confirmation, payment history, and a **Record payment** form (`FULL` or `REMAINDER`).
- Admin: added a two-step **Refund** flow with explicit confirmation inside the Payments modal (allowed up to net paid amount, including on cancelled/no-show bookings).
- Customers: mapped `pending_deposit_amount` / `pending_deposit_method` so `My bookings` displays **Deposit pending** instead of **Unpaid**, and added an expandable **Payment history** ledger on every booking plate.
- Offline demo: deposit requests, confirmation, settlement, refunds, and customer payment history run on a shared offline ledger (`lib/payments.ts`) synced with the sample revenue report.
- Checked: frontend vitest 92/92, ESLint, Vite build, and `DESIGN.md` tokens-only check clean. Not yet checked: live SQL Server API flow and browser check at `1440×900` / `390×844`.

### 2026-12-22 · Live QA audit & open backlog refresh

- Audited all 12 feature flows against live SQL Server and consolidated open scope items (2 payment methods: `CASH` & `BANK_TRANSFER`; 2 roles: `ADMIN` & `CUSTOMER`; `FIELDS` CRUD) and verified bugs in `CURRENT.md` and `report.docx`.
