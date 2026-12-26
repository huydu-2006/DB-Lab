# CURRENT: where the project stands

Last checked: 2026-12-26 (branch `chore/drop-unbuilt-features`). Read this before starting work. Older notes are in the git history and the PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 8 tables, 7 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth (including `PATCH /api/auth/me` profile edits), fields and pricing (Admin writes), maintenance, bookings, payments, services and reports. Auth requires Clerk configuration or explicit `DEV_AUTH_ENABLED=true`.
- **Frontend:** Find a pitch (with maintenance slots & reasons), booking dialog, header `ProfileModal` (desktop & mobile), My bookings (payment history, pending deposits, post-booking extras, deposit retry & printable `InvoiceModal`), Admin & revenue (search, past-date lookup, `WalkInBookingModal`, `PaymentLedgerModal`, `InvoiceModal`, `BookingExtrasModal`, `AdminAnalyticsPanel` 7/30/90-day SVG/CSS charts, `MaintenancePanel`, `PitchManagementPanel`, `PricingRulesModal`, record payment & Admin refunds). Look: "Grounds Lexicon & Plate" (`frontend/DESIGN.md`).
- **No CI.** Run the checks in `AGENTS.md` locally before opening a PR.

Last full check (2026-12-26): backend 99 passed (0 skipped, SQL Server); frontend 149 passed, lint and build clean.

## Known issues & bugs

Reproduced against live SQL Server. Remove a line when you fix it.

**High / Medium**

1. Live Clerk sign-in (`CLERK_JWKS_URL` + `VITE_CLERK_PUBLISHABLE_KEY`) works with a real Clerk development app, and the account syncs into `USERS`. Not checked: a Clerk production app (`test_clerk_auth.py` covers RS256/JWKS checks against a local server); local dev-fallback skips password verification by design.

**Database design**

- `FIELDS` is not in 3NF: `address` determines `district` and coordinates, and all 8 courts repeat venue fields; `amenities` is comma-separated (`backend/sql/DESIGN.md` §1).
- `rating` and `review_count` in `FIELDS` have no source table and are unused in the business spec.
- Booking status changes are not audited; only the latest status is stored.
- Deleting a booking cascades to delete its `PAYMENTS` rows.

## Recent work

Newest first.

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
- Known gap: `/api/auth/sync` overwrites `full_name` with the Clerk name on each sign-in, so a name edited in `ProfileModal` does not last in Clerk mode.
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

### 2026-12-22 · Header bar copy (branch `fix/header-bar-copy`)

- The bar under the header now speaks to players: courts with free time, next match, opening hours. `Live DB lock`, court ranges and serial ranges are gone; the right side only speaks up while connecting or in demo mode.
- Fixed a stray `0` under bookings without a pending deposit in the Admin table.

### 2026-12-22 · Login left panel (branch `feat/login-ground-plan`)

- Replaced the spec table and sample booking plate with plain copy for players, the venue map link and `GroundPlan` (SVG of the eight courts, layout is illustrative and hard-coded). Only the local login form has this panel; the Clerk screen is unchanged.

### 2026-12-22 · PR 1–4 follow-ups & live walkthrough (branch `fix/pr1-pr4-followups`)

- Fixed post-refund deposit parity: `canRequestDeposit` (`lib/bookingEdits.ts`) and `applyOfflinePayment` (`lib/payments.ts`) now allow requesting a new deposit once a prior deposit has been fully refunded (`net paid === 0`), matching `POST /api/payments` (PR #25).
- Fixed post-match customer extras parity: added `canCustomerAddBookingServices` (`lib/bookingEdits.ts`) and wired it in `MyBookings.tsx` + offline `Dashboard.tsx` so `Add extras` is hidden/rejected for customers once a match ends (Admin can still add extras via `BookingExtrasModal`).
- Checked: backend pytest 95/95 (0 skipped, SQL Server), frontend vitest 127/127, ESLint, Vite build, `DESIGN.md` tokens-only check, and full live Chrome walkthrough at `1440×900` & `390×844` covering PR 1 (book → deposit request → confirm → settle remainder → Admin refund), PR 2 (duplicate-hiding extras + live post-refund repeat deposit), PR 3 (7/30/90-day SVG/CSS charts), and PR 4 (409 maintenance-onto-booking conflict + customer slot reason + cleanup). Not checked: offline demo mode in the browser (covered by unit tests).
