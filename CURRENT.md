# CURRENT: where the project stands

Last checked: 2026-12-22 (after PR #21 `921a5ca`). Read this before starting work. Older notes are in the git history and the PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 8 tables, 6 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth, fields (read-only), bookings, payments, services and reports. Auth requires Clerk configuration or explicit `DEV_AUTH_ENABLED=true`.
- **Frontend:** Find a pitch, booking dialog, My bookings (payment history, pending deposits, post-booking extras & deposit retry), Staff & revenue (`PaymentLedgerModal`, `BookingExtrasModal`, `AdminAnalyticsPanel` 7/30/90-day SVG/CSS charts, record payment & Admin refunds). Look: "Grounds Lexicon & Plate" (`frontend/DESIGN.md`).
- **No CI.** Run the checks in `AGENTS.md` locally before opening a PR.

Last full check (2026-12-22): backend 54 passed (0 skipped, SQL Server), frontend 92 passed, lint and build clean.

## Incomplete features & agreed scope changes (To Do)

1. **Reduce payment methods from 4 to 2 (`CASH` & `BANK_TRANSFER` only):** Remove `E_WALLET` and `CARD` across `01_schema.sql` (`CHK_PAYMENTS_method` + idempotent migration), `payments.py:20`, frontend (`lib/payments.ts`, `lib/types.ts`, `lib/api.ts`, `BookingDialog.tsx`, `PaymentLedgerModal.tsx`), tests, and docs. Keep only **Pay by Cash (`CASH`)** and **Transfer Money (`BANK_TRANSFER`)**.
2. **Remove `STAFF` role (keep only `ADMIN` and `CUSTOMER`):** Remove `STAFF` across `01_schema.sql` (`CHK_USERS_role` + idempotent migration), `02_seed.sql` (`staff@bk88.vn`), `security.py`, `bookings.py`, `payments.py`, frontend (`lib/api.ts`, `lib/payments.ts`, `Dashboard.tsx`, `AdminDashboard.tsx`, `PaymentLedgerModal.tsx`, `BookingDialog.tsx` — rename `Staff & revenue` / `Staff` to `Admin & revenue` / `Admin`), tests, and docs.
3. **Pitch management CRUD (`FIELDS`):** No Admin UI or write routes (`POST /api/fields` returns `405`) to add, edit, or deactivate courts.
4. **Remaining roadmap & spec items (`SPEC.md` §2):** Maintenance schedule UI (PR 4), walk-in desk booking (PR 5), dynamic pricing rules CRUD, weekly recurring bookings, invoices/receipts.

## Known issues & bugs

Reproduced against live SQL Server. Remove a line when you fix it.

**High / Medium**

1. `PRICING_RULES` accepts overlapping time windows for the same pitch and day (`01_schema.sql`).
2. `vw_customer_stats.lifetime_value` counts `CANCELLED` and `NO_SHOW` bookings (`01_schema.sql:477`).
3. `Login.tsx:305-320` displays offline demo credentials (`manager@bk88.vn · matchday`) and `Fill demo credentials` even when the live API is running (signs into a `CUSTOMER` row or hits `404` on live DB).
4. Live Clerk sign-in (`CLERK_JWKS_URL` + `VITE_CLERK_PUBLISHABLE_KEY`) remains unverified; local dev-fallback skips password verification by design.
5. PR #21 (`PaymentLedgerModal` & `PaymentHistoryList`) has not yet been verified against live SQL Server or in a browser at `1440×900` / `390×844`.

**Low / UI & UX**

6. `Dashboard.tsx` hides the signed-in user's name and role below `lg` (`<1024px`).
7. Input UX: `BookingDialog.tsx` extras only allow `−/+` clicks (no direct numeric input); `AdminDashboard.tsx` has no search filter by customer or booking serial.
8. The seeded 1.5-hour booking is priced `483,000 ₫`; the pricing rules give `724,500 ₫` on a weekday (`02_seed.sql:192`).
9. `init_db` does not create the database (`ensure_database()` in `session.py` is unused by it).
10. SQL seed dates and legacy `GETDATE()` defaults follow the database host clock instead of `Asia/Ho_Chi_Minh`.

**Database design**

- `FIELDS` is not in 3NF: `address` determines `district` and coordinates, and all 8 courts repeat venue fields; `amenities` is comma-separated (`backend/sql/DESIGN.md` §1).
- `rating` and `review_count` in `FIELDS` have no source table and are unused in the business spec.
- Booking status changes are not audited; only the latest status is stored.
- Deleting a booking cascades to delete its `PAYMENTS` rows.

## Recent work

Newest first.

### 2026-12-22 · Admin revenue & utilization charts (branch `feat/admin-analytics-charts`)

- Admin analytics (`AdminAnalyticsPanel`, `lib/analytics.ts`): added a 7 / 30 / 90-day period switcher calling `GET /api/reports/revenue?days=7|30|90`, a pure-SVG daily net revenue bar chart (`vw_revenue_daily`, densifying quiet days to 0 and supporting hover/keyboard inspection and negative refund days), and CSS court utilization bars (`vw_field_utilization`, showing `avg_utilization_pct` and `booked_hours`), with zero chart libraries.
- Fixed `Top pitches by revenue` amount wrapping (`shrink-0 whitespace-nowrap`, former Low #6).
- Offline demo: added `samplePeriodReport` (`lib/sampleAdmin.ts`) so 7 / 30 / 90-day reports reconcile daily/field revenue and court utilization while reflecting live offline payment mutations on the active day.
- Checked: frontend vitest 109/109, ESLint, Vite build, and `DESIGN.md` tokens-only check clean. Not yet checked: live SQL Server API flow and Chrome walkthrough (`1440×900` / `390×844`).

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

### 2026-12-22 · Staff deposit confirmation and SQL Server verification

- Added `Confirm deposit` on the dashboard, SQL trigger tests for booking/maintenance overlaps, and merged `fix/frontend-bugs` (live weekend/prime pricing, `refreshServices()` stock sync, start-time cancel cutoff, per-request Clerk token provider).
