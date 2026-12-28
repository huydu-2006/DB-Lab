# CURRENT: where the project stands

Last checked: 2026-12-27 (branch `fix/service-inventory`). Read this before starting work. Older notes are in the git history and the PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 10 tables, 7 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth (including `PATCH /api/auth/me` profile edits), fields and pricing (Admin writes), maintenance, bookings, payments, services and reports. Auth requires Clerk configuration or explicit `DEV_AUTH_ENABLED=true`.
- **Frontend:** Find a pitch (with maintenance slots & reasons), booking dialog, header `ProfileModal` (desktop & mobile), My bookings (payment history, pending deposits, post-booking extras, deposit retry & printable `InvoiceModal`), Admin & revenue (search, past-date lookup, `WalkInBookingModal`, `PaymentLedgerModal`, `InvoiceModal`, `BookingExtrasModal`, `AdminAnalyticsPanel` 7/30/90-day SVG/CSS charts, `MaintenancePanel`, `PitchManagementPanel`, `PricingRulesModal`, record payment & Admin refunds). Look: "Grounds Lexicon & Plate" (`frontend/DESIGN.md`).
- **No CI.** Run the checks in `AGENTS.md` locally before opening a PR.

Last full check (2026-12-27): backend 106 passed (0 skipped, Microsoft SQL Server 2019 in Docker). Frontend 156 passed, lint and build clean.

## Known issues & bugs

Reproduced against live SQL Server. Remove a line when you fix it.

**High / Medium**

1. Live Clerk sign-in (`CLERK_JWKS_URL` + `VITE_CLERK_PUBLISHABLE_KEY`) works with a real Clerk development app, and the account syncs into `USERS`. Not checked: a Clerk production app (`test_clerk_auth.py` covers RS256/JWKS checks against a local server); local dev-fallback skips password verification by design.

**Database design**

- `rating` and `review_count` in `FIELDS` have no source table and are unused in the business spec.
- Booking status changes are not audited; only the latest status is stored.
- Deleting a booking cascades to delete its `PAYMENTS` rows.

## Recent work

Newest first.

### 2026-12-27 · Matchday service inventory (branch `fix/service-inventory`)

- Cancellation and no-show release all reserved extras. Completion releases reusable extras using the classification captured when they were added. Admin can manage the catalogue and adjust stock in live and offline modes.
- Apply the updated schema to migrate an existing database. The migration and seed preserve stock counts. For services depleted before the fix, reconcile available stock against a physical count or staff capacity, subtract outstanding reservations already held, and apply the difference with **Stock adjustment**. Reusable stock stays reserved until the booking reaches a terminal status.
- Regression coverage includes legacy migration, reruns, repeated status updates, disabled services, unchanged booking prices, admin permissions, concurrent restocking, and rebooking returned stock. PR #55 follow-up keeps the booking ledger first and sends only edited catalogue fields. A live browser regression verified that a stale restock preserves a price changed while the form was open. Chrome smoke checks passed in live and offline mode at 1440×900 and 390×844.

### 2026-12-27 · No debt on cancelled bookings (branch `fix/void-balance`)

- Cancelled and no-show bookings showed `… due` in the Admin rows, `PaymentLedgerModal` and My bookings while their invoice said 0. `describeBookingPayment` now needs the booking status and never shows a balance for them.
- `TimePicker` labels the day bar every six hours on phones; `06:00` and `09:00` touched.
- Found by a Playwright run of `fix/ui-polish` in live mode on a scratch database: booking, row actions, deposit, cancel and refund all passed. Not checked: a real Clerk account, Firefox, Safari.

### 2026-12-27 · UI polish: phone tabs, revenue chart, admin rows (branch `fix/ui-polish`)

- On phones the section tabs stay at the top while the header scrolls away, and `Play on` and `Search` share a row. Changing tab now starts at the top of the page.
- The daily revenue chart is drawn at real pixel size (`ResizeObserver`): labels were about 5px on phones. It also fills its plate, and the axis says `10M ₫` instead of `10tr ₫`.
- Admin booking rows: Payments, Invoice, Extras and status changes are in one `Actions…` select (`rowActions`, shared by the table and the phone list).
- Checked: vitest, ESLint, build, and Chrome in offline demo at 1440×900, 768 and 390×844 (each action, cancel confirmation, 7/30/90 days). Not checked: live mode in the browser. Left: the Admin page is still one long page; splitting it into tabs was suggested, not done.

### 2026-12-27 · Profile edits survive sign-in; full browser walkthrough (branch `fix/keep-profile-name`)

- `/api/auth/sync` no longer overwrites a name or phone edited in `ProfileModal`. Clerk sets the name on the first sign-in and fills a missing phone; the email still follows Clerk.
- Checked: pytest 100/100, and the app in a browser on a scratch database: booking, deposit, extras, profile edit, settlement, receipt, walk-in, maintenance (refused on a clash), adding and editing a court, no sideways scroll at 390px. The receipt printed to PDF fits one A4 page. Not checked: this fix with a real Clerk account (the test sends the same kind of token), refunds, offline demo.

### 2026-12-27 · 3NF: `VENUES` and `FIELD_AMENITIES` (branch `feat/venues-3nf`)

- Address, district and coordinates moved from `FIELDS` to `VENUES`; the comma-separated `amenities` became rows in `FIELD_AMENITIES`. `01_schema.sql` moves existing data, then drops the old columns. **After pulling, run `python -m app.db.init_db`**; older code does not run on the migrated database.
- The API returns the same fields, so the frontend is unchanged. Amenities now come in one fixed order. A new court takes its address from the database, not from a constant.
- Checked: pytest 100/100 on SQL Server (with a legacy migration test), and the migration on a copy of a real local database and on an empty one. Not checked: SQL Server 2022 and Express (ran on Azure SQL Edge).

### 2026-12-26 · Scope cut: weekly bookings, promotions, heatmap (branch `chore/drop-unbuilt-features`)

- The three features that never reached the UI are out of `SPEC.md`. `POST /api/bookings/recurring` and its tests are removed; nothing in the frontend called it. No schema change. Do not add them back unless the user asks.
- `test_desk_and_recurring_api.py` is now `test_desk_api.py`, with a new test for the 14-day booking window (only the weekly tests covered it).
- Checked: pytest 99/99 on SQL Server. The frontend is unchanged, so its checks were not re-run.

### 2026-12-26 · Fixes from a full browser test (branch `fix/e2e-findings`)

- Clerk not loading (no internet) left a blank page. It now shows `Loading sign-in…`, then after about 15s (Clerk's own timeout) `Sign-in is unavailable` with `Try again` and `Open offline demo`.
- Offline demo had lost its sample bookings since `9265234`: `offlineFieldToPitch` (`lib/management.ts`) restores the catalogue's `takenSlots`.
- Court utilization counted future matches and averaged only days with bookings. It now covers the chosen period, with idle days and courts as 0%, in the API and in `samplePeriodReport`.
- Phone numbers are validated on both sides (`PhoneStr` in `core/validation.py`, `phoneError` in `lib/auth.ts`) for profile, dev sign-up and walk-in. Rows already in the database are not changed.
- Checked: pytest, vitest, ESLint, build, and Chromium against a scratch SQL Server database (all four fixes; the Clerk page also at 390px). Not checked: a Clerk outage that starts after sign-in.

### 2026-12-25 · Clerk form inside the login page (branch `feat/clerk-login-spread`)

- With a Clerk key set, the login page keeps its brand panel and plate (`LoginSpread` in `Login.tsx`) and shows Clerk's form restyled with our tokens. The local form is unchanged.
- Replaced the deprecated `@clerk/clerk-react` 5 with `@clerk/react` 6: Clerk refuses sign-in from the old package. Run `npm install` and restart `npm run dev` after pulling.
- Checked: vitest, ESLint, build, and Chrome at `1440×900` / `390×844` (Clerk sign-in, sign-up and field error; local form at desktop width). A real account signed in and synced into `USERS`. Not checked: email and Google sign-in separately, and the sync error state.

### 2026-12-22 · Court management, weekly pricing editor & user profile (branch `feat/pitch-pricing-profile`)

- Backend: added `PATCH /api/auth/me` (`auth.py`) to update `full_name`, `phone`, and `team_name` inside `engine.begin()` with `UPDLOCK, HOLDLOCK` (clearing blank optional fields to `NULL`, returning `409` on duplicate phone, `422` on empty/forbidden payloads), plus 2 DB-backed tests in `test_auth_api.py`.
- Frontend: added `authApi.me`/`updateProfile` and `fieldsApi.create`/`update`/`listPricing`/`replacePricing` (`lib/api.ts`), pure validation/overlap/offline helpers (`lib/management.ts` + 7 unit tests), Admin `PitchManagementPanel` & `PricingRulesModal` (day filter, overlap blocking matching `trg_pricing_no_overlap`, reset standard tiers, 409 upcoming-booking conflict handling), and header `ProfileModal` (accessible on desktop `lg+` and mobile `< lg` via compact `Profile` button, resolving the mobile header visibility gap).
- Checked: backend pytest 98/98 (0 skipped, SQL Server), frontend vitest 147/147, ESLint, Vite build, `DESIGN.md` tokens-only check, and live Chrome walkthrough at `1440×900` & `390×844` against SQL Server (customer profile edit + 409 duplicate phone + restore, Admin court create/edit/deactivate + 409 booking conflict on Court 2 + weekly pricing overlap blocking & save + mobile header/modal layout). Not checked: offline demo mode in the browser (covered by `management.test.ts`).

### 2026-12-22 · Printable invoices & receipts (branch `feat/printable-invoice`)

- Frontend: added `bookingsApi.invoice` (`lib/api.ts`), pure invoice helpers & offline builders (`lib/invoice.ts`), `InvoiceModal` / `InvoiceSheet` (reusing PR 1 payment ledger data, classifying `Receipt` / `Invoice` / `Voided record`, with a portal-based `@media print` stylesheet in `index.css` so printing hides the app chrome), and wired `Invoice` buttons into `MyBookings`, `AdminDashboard` (desktop + mobile), and `PaymentLedgerModal`'s footer.
- Checked: frontend vitest 140/140, ESLint, Vite build, `DESIGN.md` tokens-only check, and live Chrome walkthrough at `1440×900` & `390×844` against SQL Server (customer `My bookings`, Admin `PaymentLedgerModal` handoff, voided/refunded `BK-22` with vermilion refund line, mobile bottom-sheet stacked charges). Not checked: native browser print preview / `@media print` emulation (unsupported by DevTools MCP) and offline demo mode in the browser (covered by `invoice.test.ts`).

### 2026-12-22 · Any quarter-hour start (branch `feat/flexible-times`)

- A booking starts on any quarter hour and lasts 1h to 3h in 15-minute steps, on both sides. Replaces the closed PR #36 (whole hours only). No schema change; older bookings stay valid.
- `TimePicker` replaces the slot grid and `DurationPicker` in both booking dialogs: day bar, free times, start selects, duration stepper, and a hint when the choice strands a gap under 1h. Gaps under 1h no longer count as free.
- `slot_rates` reads a day's prices in one query instead of one per slot. Refusals now show in the dialog footer and clear when the time changes.
- Checked: backend pytest 96/96 (0 skipped), vitest 135/135, lint, build. Chrome at `1440×900` / `390×844` against an API on the test database: booking, limits, gap hint, 409 race, maintenance, walk-in in the running quarter hour; also a booking in offline demo mode.

### 2026-12-22 · Start first, then duration; typed quantities (branch `feat/dialog-court-picker`)

- `BookingDialog` and `WalkInBookingModal`: any free slot can be picked, then `DurationPicker` offers the lengths that fit from it and says why longer ones do not. Changing the duration no longer clears the chosen start.
- Matchday extras quantities can be typed (`ui/QuantityInput`), in the dialog and in `AddServiceForm`.
