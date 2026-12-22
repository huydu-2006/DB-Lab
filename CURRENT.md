# CURRENT: where the project stands

Last checked: 2026-12-22 (branch `fix/pr1-pr4-followups`). Read this before starting work. Older notes are in the git history and the PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 8 tables, 7 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth, fields and pricing (Admin writes), maintenance, bookings, payments, services and reports. Auth requires Clerk configuration or explicit `DEV_AUTH_ENABLED=true`.
- **Frontend:** Find a pitch (with maintenance slots & reasons), booking dialog, My bookings (payment history, pending deposits, post-booking extras & deposit retry), Admin & revenue (search, past-date lookup, `WalkInBookingModal`, `PaymentLedgerModal`, `BookingExtrasModal`, `AdminAnalyticsPanel` 7/30/90-day SVG/CSS charts, `MaintenancePanel`, record payment & Admin refunds). Look: "Grounds Lexicon & Plate" (`frontend/DESIGN.md`).
- **No CI.** Run the checks in `AGENTS.md` locally before opening a PR.

Last full check (2026-12-22): backend 95 passed (0 skipped, SQL Server); frontend 127 passed, lint and build clean.

## Incomplete features & agreed scope changes (To Do)

1. **Pitch & pricing management UI:** the API exists (`POST`/`PATCH /api/fields`, `PUT /api/fields/{id}/pricing`; see `SPEC.md` §5). No Admin screen uses it yet.
2. **Remaining UI (`SPEC.md` §2):** weekly recurring bookings, invoices/receipts. The API for these exists (`SPEC.md` §5).

## Known issues & bugs

Reproduced against live SQL Server. Remove a line when you fix it.

**High / Medium**

1. Live Clerk sign-in (`CLERK_JWKS_URL` + `VITE_CLERK_PUBLISHABLE_KEY`) remains unverified with a real Clerk account (`test_clerk_auth.py` covers RS256/JWKS checks against a local server); local dev-fallback skips password verification by design.

**Low / UI & UX**

2. `Dashboard.tsx` hides the signed-in user's name and role below `lg` (`<1024px`).
3. Input UX: `BookingDialog.tsx` extras only allow `−/+` clicks (no direct numeric input).

**Database design**

- `FIELDS` is not in 3NF: `address` determines `district` and coordinates, and all 8 courts repeat venue fields; `amenities` is comma-separated (`backend/sql/DESIGN.md` §1).
- `rating` and `review_count` in `FIELDS` have no source table and are unused in the business spec.
- Booking status changes are not audited; only the latest status is stored.
- Deleting a booking cascades to delete its `PAYMENTS` rows.

## Recent work

Newest first.

### 2026-12-22 · Header bar copy (branch `fix/header-bar-copy`)

- The bar under the header now speaks to players: courts with free time, next match, opening hours. `Live DB lock`, court ranges and serial ranges are gone; the right side only speaks up while connecting or in demo mode.
- Fixed a stray `0` under bookings without a pending deposit in the Admin table.

### 2026-12-22 · Login left panel (branch `feat/login-ground-plan`)

- Replaced the spec table and sample booking plate with plain copy for players, the venue map link and `GroundPlan` (SVG of the eight courts, layout is illustrative and hard-coded). Only the local login form has this panel; the Clerk screen is unchanged.

### 2026-12-22 · PR 1–4 follow-ups & live walkthrough (branch `fix/pr1-pr4-followups`)

- Fixed post-refund deposit parity: `canRequestDeposit` (`lib/bookingEdits.ts`) and `applyOfflinePayment` (`lib/payments.ts`) now allow requesting a new deposit once a prior deposit has been fully refunded (`net paid === 0`), matching `POST /api/payments` (PR #25).
- Fixed post-match customer extras parity: added `canCustomerAddBookingServices` (`lib/bookingEdits.ts`) and wired it in `MyBookings.tsx` + offline `Dashboard.tsx` so `Add extras` is hidden/rejected for customers once a match ends (Admin can still add extras via `BookingExtrasModal`).
- Checked: backend pytest 95/95 (0 skipped, SQL Server), frontend vitest 127/127, ESLint, Vite build, `DESIGN.md` tokens-only check, and full live Chrome walkthrough at `1440×900` & `390×844` covering PR 1 (book → deposit request → confirm → settle remainder → Admin refund), PR 2 (duplicate-hiding extras + live post-refund repeat deposit), PR 3 (7/30/90-day SVG/CSS charts), and PR 4 (409 maintenance-onto-booking conflict + customer slot reason + cleanup). Not checked: offline demo mode in the browser (covered by unit tests).

### 2026-12-22 · Admin desk search, past dates & walk-in booking (branch `feat/admin-desk-walkin`)

- Backend: added optional `include_running=true` on `GET /api/fields/{id}/availability` (`scheduling.py`, `fields.py`) so walk-in desk booking exposes the slot currently in progress (matching `POST /api/bookings` walk-in rules).
- Frontend: replaced the Admin 14-day dropdown with a native `<input type="date">` + `Today` reset so past dates can be inspected; added desk search (guest name, phone digits, `BK-xxxx` serial, court, date) with cross-date `Show all dates` hint; built `WalkInBookingModal` (`New walk-in`, immediately confirmed, `Walk-in` badge + phone on rows, shortcuts to `Record payment` / `Add extras`) plus offline support in `lib/desk.ts` and `lib/sampleAdmin.ts` (excluding walk-ins from `top_customers`).
- Checked: backend pytest 95/95 (0 skipped, SQL Server), frontend vitest 126/126, ESLint, Vite build, `DESIGN.md` tokens-only check, and live Chrome walkthrough at `1440×900` & `390×844` (past dates, walk-in create + running slot + payment shortcut, search, isolation from `My bookings`, mobile layout). Not checked: offline demo mode in the browser (covered by unit tests).

### 2026-12-22 · Two roles, two payment methods: UI (branch `fix/two-roles-two-methods-ui`)

- Removed `STAFF`, `E_WALLET` and `CARD` from the frontend; the tab is now `Admin & revenue` / `Admin`.
- The login page shows the offline demo account only when the API is unreachable. In live mode sign in as `admin@bk88.vn` (seeded Admin, any password of 6+ characters in dev auth).
- Checked: vitest 115/115, lint, build, and Chrome at `1440×900` / `390×844` in live and offline mode (login, admin tab, payment method list). Not checked: submitting a payment in the browser.

### 2026-12-22 · Two roles, two payment methods: backend (branch `refactor/two-roles-two-methods`)

- `STAFF`, `E_WALLET` and `CARD` are gone from the schema, seed, API, tests and docs. `init_db` migrates existing databases: `STAFF` accounts become `CUSTOMER` (promote to `ADMIN` by hand if needed), and old `E_WALLET`/`CARD` payments become `BANK_TRANSFER`.

### 2026-12-22 · Maintenance schedule UI & slot reasons (branch `feat/maintenance-schedule`)

- Backend: separated slot state `"maintenance"` (with optional `reason`) from `"taken"` in `scheduling.py`, included the maintenance reason in `409` booking refusals (`bookings.py`), and wired against the Admin `/api/maintenance` endpoints merged in PR #25.
- Frontend: added `MaintenancePanel` in `AdminDashboard` (Admin only, create/filter/remove with confirmation), separated `maintenance` bars in `DayStrip` / `PitchCard`, and added a clear maintenance reason notice box + slot cells in `BookingDialog` (live + offline via `lib/maintenance.ts`).
- Checked after merging `main`: backend pytest 91 passed / 0 skipped on SQL Server, frontend vitest 115/115, ESLint, Vite build, and `DESIGN.md` tokens-only check clean. Not yet checked: Chrome walkthrough (`1440×900` / `390×844`).

### 2026-12-22 · Walk-in, weekly bookings and invoice API (branch `feat/desk-recurring-invoice`)

- Walk-in: `walk_in: {name, phone}` on a booking (Admin only) stores the guest in two new `BOOKINGS` columns, confirms at once, may take the running slot, and stays out of customer stats and the desk user's own list.
- Weekly: `POST /api/bookings/recurring`, all weeks or none. Admin up to 12 weeks; customers stay inside the 14-day window (2 weeks).
- Invoice: `GET /api/bookings/{id}/invoice` returns everything a printed invoice needs. Nothing is stored, so it follows the live booking.
- Existing databases need one `python -m app.db.init_db` **before** running this backend. Not done: UI.

### 2026-12-22 · Management API and late-booking fixes (branch `feat/pitch-management-api`, PR #25)

- API for Admin: add/edit/deactivate pitches, replace a pitch's price table, list/add/remove maintenance windows. Closing a pitch or shortening its hours is refused while upcoming bookings conflict.
- Fixed: customers could add services after their match had ended (Admin still can); a customer could not request a deposit again after a full refund.
- Re-running the seed no longer adds rules to pitches that already have some, so edited prices survive.
- Tests refuse to clear any database other than the test one. Keep DB test files in `backend/tests/`: a file run from elsewhere can import `app` first and use the real `DATABASE_URL`.
- Not done: UI for pitch/pricing management.

### 2026-12-22 · Admin revenue & utilization charts (branch `feat/admin-analytics-charts`, PR #24)

- Admin analytics (`AdminAnalyticsPanel`, `lib/analytics.ts`): added a 7 / 30 / 90-day period switcher calling `GET /api/reports/revenue?days=7|30|90`, a pure-SVG daily net revenue bar chart (`vw_revenue_daily`, densifying quiet days to 0 and supporting hover/keyboard inspection and negative refund days), and CSS court utilization bars (`vw_field_utilization`, showing `avg_utilization_pct` and `booked_hours`), with zero chart libraries.
- Fixed `Top pitches by revenue` amount wrapping (`shrink-0 whitespace-nowrap`).
- Offline demo: added `samplePeriodReport` (`lib/sampleAdmin.ts`) so 7 / 30 / 90-day reports reconcile daily/field revenue and court utilization while reflecting live offline payment mutations on the active day.
- Checked: frontend vitest 109/109, ESLint, Vite build, and `DESIGN.md` tokens-only check clean. Not yet checked: live SQL Server API flow and Chrome walkthrough (`1440×900` / `390×844`).
