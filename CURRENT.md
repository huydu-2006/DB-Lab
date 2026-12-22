# CURRENT: where the project stands

Last checked: 2026-12-22. Read this before starting work. Older notes are in the git history and the PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 8 tables, 6 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth, fields, bookings, payments, services and reports. Auth requires Clerk configuration or an explicit local dev opt-in.
- **Frontend:** Find a pitch, booking dialog, My bookings, Staff & revenue. The current look is "Grounds Lexicon & Plate" (`frontend/DESIGN.md`).
- **Not built:** see "In this spec but not in the UI yet" in `SPEC.md` section 2.
- **No CI.** The checks in `AGENTS.md` only run if you run them.

Last full check (2026-12-22, SQL Server in Docker): backend 54 passed with 0 skipped, frontend 80 passed, lint and build clean.

## Known issues

Reproduced against a real SQL Server on 2026-12-20, unless marked otherwise. Remove a line when you fix it.

1. `PRICING_RULES` accepts overlapping time windows for the same pitch and day.

**Low**

2. `vw_customer_stats.lifetime_value` counts cancelled bookings.
3. The seeded 1.5-hour booking is priced 483,000 ₫; the pricing rules give 724,500 ₫ on a weekday.
4. `init_db` does not create the database. `ensure_database()` in `session.py` does, but nothing calls it.
5. SQL seed dates and legacy SQL timestamp defaults still follow the database host clock.

**Database design**

- `FIELDS` is not in 3NF: `address` determines `district` and the coordinates, and all 8 courts repeat the same venue values. `amenities` is a comma-separated list. `backend/sql/DESIGN.md` §1 explains why; the draw.io ERD on Google Drive still says 3NF/BCNF.
- `rating` and `review_count` have no source table.
- Status changes are not recorded anywhere; only the latest status is kept.
- Deleting a booking also deletes its payments.

## Recent work

Newest first.

### 2026-12-22 · Payment management UI (branch `feat/payment-management`)

- Staff & Admin: added a per-booking **Payments** modal (`PaymentLedgerModal`) showing total, net paid, remaining balance, pending deposit confirmation, payment history, and a **Record payment** form (pre-filled with remaining balance, choosing payment method and sending `FULL` or `REMAINDER`).
- Admin: added a two-step **Refund** flow with explicit confirmation inside the Payments modal (allowed up to net paid amount, including on cancelled/no-show bookings).
- Customers: mapped `pending_deposit_amount` / `pending_deposit_method` so `My bookings` displays **Deposit pending** instead of **Unpaid**, and added an expandable **Payment history** ledger on every booking plate.
- Offline demo: `BookingDialog` deposit requests, staff deposit confirmation, settlement recording, refunds, and customer payment history now run on a shared offline ledger (`lib/payments.ts`) synced across `My bookings`, `Staff & revenue`, and the sample revenue report.
- Checked: frontend vitest 92/92, ESLint, Vite production build, and `DESIGN.md` tokens-only check clean.
- Not checked on this machine: live SQL Server API flow (no local Docker/SQL Server) and live Chrome walkthrough at `1440×900` / `390×844` (`chrome_devtools` MCP unavailable in session). Left: PR 2 (post-booking extras & deposit retry), PR 3 (admin charts), PR 4 (maintenance), PR 5 (walk-in desk).

### 2026-12-22 · Staff deposit confirmation and SQL Server verification

- Staff can verify receipt and confirm pending deposits from the dashboard. Confirmation updates the existing payment and its booking balance.
- Direct SQL tests cover booking inserts and updates against maintenance and maintenance inserts and updates against bookings.
- Live Clerk sign-in remains unverified.
- Merged with `fix/frontend-bugs`: Clerk tokens are fetched per request (`setSessionTokenProvider`), which replaces that branch's 45-second refresh (`ClerkSessionBridge`).

### 2026-12-21 · Authentication, booking integrity, and payments

- Local dev authentication is opt-in. Registration creates customer accounts and Clerk-backed requests use refreshed session tokens.
- Booking and maintenance now check full time intervals. The API enforces the Vietnam booking window and lifecycle. Cancellation returns stock and closes pending deposits.
- Customer deposit requests stay pending until staff verifies receipt and confirms them from the Staff dashboard or through the API. Follow the deposit confirmation steps in [README.md](README.md#confirm-a-customer-deposit). Refunds reduce balances and revenue. Manual refunds require an administrator.
- The review follow-up adds the Windows time zone dependency, clarifies disabled local sign-in, and aligns the frontend slot grid and cancellation cutoff with the API.
- Reapply `01_schema.sql` on existing databases. Live Clerk sign-in, SQL Server regressions, and concurrent database behavior still need verification. Review existing overlaps and historical payments before release.

### 2026-12-21 · Frontend bug fixes & live pricing (branch `fix/frontend-bugs`)

- Live weekend & prime pricing: `GET /api/fields/availability` now returns per-slot `prices`, so `PitchCard`, `BookingDialog`, filters, and sorting use the server's `price_per_hour` in live mode instead of weekday constants / hardcoded `+15%` (resolves Known Issue #7).
- `Jump to` & `BookingDialog`: isolated 30-minute quick-start gaps default to `0.5h`, and loading live slots no longer flashes `"Selection cannot be booked"` or a conflict banner.
- Live state sync & auth: initial dashboard fetch loads in parallel with no duplicate availability call or offline-demo flash, `401` signs out cleanly, booking/cancelling/admin status changes refresh bookings, availability, and service stock, and Clerk auth now uses `routing="hash"`, avoids a sync retry loop, refreshes JWTs, and signs out cleanly.
- Single-venue & `My bookings` polish: shared BK-88 Arena `MapLink` shown once under `Find a pitch`, search covers court/surface/amenity, `My bookings` shows payment/deposit, extras, and GPS `MapLink`, post-cancel focus waits until commit, `AdminDashboard` labels live top customers `(all time)`, and `Login` copy updated.
- Checked: backend pytest 36/36 (0 skipped), frontend vitest 72/72, ESLint, Vite build, tokens-only grep, and live browser walkthrough at `1440×900` & `390×844`. Not checked: live Clerk OAuth flow (no `VITE_CLERK_PUBLISHABLE_KEY` set locally; build and lazy chunk split verified).

### 2026-12-21 · Single venue: BK-88 Arena Courts 1–8 (branch `chore/single-venue-spec`)

- `SPEC.md` now describes one venue, BK-88 Arena, with every pitch coded `BK-88 Arena – Court N`.
- `02_seed.sql` and `data.ts`: the six outside pitches became Courts 3–8 (same field_id, type, price and hours) at 88 Phan Đăng Lưu. The seed renames them in place on databases seeded earlier, so their bookings and pricing rules stay attached. Checked on SQL Server: an upgrade from the old seed, a re-run, and a fresh seed all end with 8 courts, 112 rules and 1 address.

### 2026-12-21 · PRODUCT.md merged into SPEC.md (branch `chore/merge-product-into-spec`)

- `project_specification.md` renamed to `SPEC.md`, matching the other upper-case root documents.
- `PRODUCT.md` deleted. Its content moved into `SPEC.md`: judging context and positioning (1.3, 1.4), what is built and operating context (2), role details (3.1), and principles, brand, voice and evidence rules (8).
- References updated in `AGENTS.md`, `README.md`, `CURRENT.md` and `backend/sql/DESIGN.md`. Older entries below still name the old files.

### 2026-12-21 · Impeccable dropped (branch `chore/drop-impeccable`)

- The repo no longer uses the Impeccable skill. Deleted `frontend/.impeccable/design.json` and the Impeccable marker in `PRODUCT.md`; `.gitignore` now ignores any leftover `.impeccable/` folder.
- `AGENTS.md` "UI design" no longer needs a tool: `frontend/DESIGN.md` stays the visual source of truth, kept in sync with `index.css` by hand.
- `frontend/DESIGN.md` gained "How to use this document" and a "Checking UI work" checklist that replaces the detector.
- Deleted `docs/history.md`: the old log was mostly obsolete (MySQL, past designs) and git history keeps it. The one decision not recorded elsewhere, why `FIELDS` stores coordinates, moved to `backend/sql/DESIGN.md`.
- Deleted `PLAN.md`: its scope was finished and is covered by `project_specification.md` and `PRODUCT.md`. References in docs and code comments removed.
