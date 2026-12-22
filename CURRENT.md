# CURRENT: where the project stands

Last checked: 2026-12-22 (on `main` `2b94ee5`). Read this before starting work. Older notes are in git history and PRs.

## State

- **Stack:** React 19 + TypeScript + Tailwind v4, FastAPI, Microsoft SQL Server.
- **Database:** 8 tables, 6 triggers, 3 views. Schema and seed are safe to re-run.
- **Backend:** auth, fields (read-only), bookings, payments, services and reports. Auth requires Clerk configuration or explicit `DEV_AUTH_ENABLED=true`.
- **Frontend:** Find a pitch, booking dialog, My bookings, Staff & revenue ("Grounds Lexicon & Plate", `frontend/DESIGN.md`).
- **No CI.** Run the checks in `AGENTS.md` locally before opening a PR.

Last full check (2026-12-22, SQL Server in Docker): backend 54 passed (0 skipped), frontend 80 passed, lint and build clean.

## Incomplete features & agreed scope changes (To Do)

1. **Complete the Payments UI (`AdminDashboard`, `MyBookings`):** Backend `POST /api/payments` and `GET /api/bookings/{id}/payments` already support `DEPOSIT`, `REMAINDER`, `FULL`, `REFUND` and transaction history, but `AdminDashboard` only exposes a `Confirm deposit` button for pending deposits. Still missing in UI:
   - Recording `REMAINDER` (70% + extras), `FULL` settlement, direct walk-in `DEPOSIT`, and `REFUND` (including on cancelled paid bookings) in live and offline demo modes.
   - Viewing a booking's payment history (`paymentsApi.listForBooking` is unused).
   - Showing pending deposits (`pending_deposit_amount` / `pending_deposit_method` not mapped in `apiBookingToBooking`) and allowing late 30% deposit requests in `MyBookings`.
2. **Reduce payment methods from 4 to 2 (`CASH` & `BANK_TRANSFER` only):** Remove `E_WALLET` and `CARD` across `01_schema.sql` (`CHK_PAYMENTS_method` + idempotent migration), `payments.py:20`, frontend (`BookingDialog.tsx`, `AdminDashboard.tsx`, `api.ts`, `Dashboard.tsx`), tests, and docs. Keep only **Pay by Cash (`CASH`)** and **Transfer Money (`BANK_TRANSFER`)**.
3. **Remove `STAFF` role (keep only `ADMIN` and `CUSTOMER`):** Remove `STAFF` across `01_schema.sql` (`CHK_USERS_role` + idempotent migration), `02_seed.sql` (`staff@bk88.vn`), `security.py`, `bookings.py`, `payments.py`, frontend (`api.ts`, `Dashboard.tsx`, `AdminDashboard.tsx`, `BookingDialog.tsx` — rename `Staff & revenue` / `Staff` to `Admin & revenue` / `Admin`), tests, and docs.
4. **Pitch management CRUD (`FIELDS`):** No Admin UI or write routes (`POST /api/fields` returns `405`) to add, edit, or deactivate courts.
5. **Remaining spec items (`SPEC.md` §2):** Dynamic pricing rules CRUD, maintenance schedule UI, weekly recurring bookings, invoices/receipts, occupancy heatmap.

## Known issues & bugs

Reproduced against live SQL Server (`main` `2b94ee5`). Remove a line when you fix it.

**High / Medium**

1. `PRICING_RULES` accepts overlapping time windows for the same pitch and day (`01_schema.sql`).
2. `vw_customer_stats.lifetime_value` counts `CANCELLED` and `NO_SHOW` bookings (`01_schema.sql:477`).
3. `Login.tsx:305-320` displays offline demo credentials (`manager@bk88.vn · matchday`) and `Fill demo credentials` even when the live API is running (signs into a `CUSTOMER` row or hits `404` on live DB).
4. Live Clerk sign-in (`CLERK_JWKS_URL` + `VITE_CLERK_PUBLISHABLE_KEY`) remains unverified; local dev-fallback skips password verification by design.

**Low / UI & UX**

5. `AdminDashboard.tsx:265` (`Top pitches by revenue`) is missing `shrink-0 whitespace-nowrap`, wrapping `₫` onto a second line on narrower viewports.
6. `Dashboard.tsx:661` hides the signed-in user's name and role below `lg` (`<1024px`).
7. Input UX: `BookingDialog.tsx:557-583` extras only allow `−/+` clicks (no direct numeric input); `AdminDashboard.tsx` has no search filter by customer or booking serial.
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

### 2026-12-22 · Live QA audit & open backlog refresh

- Audited all 12 feature flows against live SQL Server and reconciled remaining gaps against `main` (`2b94ee5`, after PR #16 and PR #17).
- Documented incomplete payment UI (`REMAINDER`/`FULL`/`REFUND`/history/pending deposit display), agreed scope reductions (2 payment methods: `CASH` & `BANK_TRANSFER`; 2 roles: `ADMIN` & `CUSTOMER`), missing `FIELDS` CRUD, and verified UI/DB bugs in `CURRENT.md` (and `report.docx`).
- Not changed: no application code or schema modified in this update.

### 2026-12-22 · Staff deposit confirmation and SQL Server verification

- Added `Confirm deposit` on the dashboard (updates existing `PENDING` deposit to `PAID` and recalculates booking balance) and direct SQL trigger tests for booking/maintenance overlaps.
- Merged `fix/frontend-bugs`: live weekend/prime pricing on pitch cards, `refreshServices()` stock sync, `MyBookings` payment/extras display, start-time cancellation cutoff, and per-request Clerk token provider (`setSessionTokenProvider`). Live Clerk sign-in still unverified.

### 2026-12-21 · Single venue: BK-88 Arena Courts 1–8 & docs consolidation

- Unified all 8 courts under BK-88 Arena (`88 Phan Đăng Lưu, Bình Thạnh`) in `02_seed.sql`, `data.ts`, and `SPEC.md` (merged `PRODUCT.md` into `SPEC.md`).
- Dropped Impeccable skill; `frontend/DESIGN.md` is the standalone visual source of truth.
