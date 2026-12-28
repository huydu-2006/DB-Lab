# BK-88 Stadium — Database Design (Microsoft SQL Server 2019+/Express, T-SQL)

Implementation: [`01_schema.sql`](./01_schema.sql). This document records the design decisions and how they map to the spec ([SPEC.md](../../SPEC.md)) and the frontend data model ([types.ts](../../frontend/src/lib/types.ts), [booking.ts](../../frontend/src/lib/booking.ts)).

> **Change record (2026-11-09):** the requirement changed from MySQL 8.0+ (InnoDB) to **Microsoft SQL Server**. Translation notes are inline in the schema header; the MySQL `SIGNAL SQLSTATE '45000'` overlap design became `AFTER` triggers with `ROLLBACK TRANSACTION; THROW 50001`, and `ENUM`/`SET`/generated-column/`AUTO_INCREMENT` constructs became `CHECK` constraints, the `FIELD_AMENITIES` table, `PERSISTED` computed columns, and `IDENTITY(1,1)`.

## 1. Entity-Relationship Model

```
USERS ||--o{ BOOKINGS : places
VENUES ||--o{ FIELDS : contains
FIELDS ||--o{ FIELD_AMENITIES : offers
FIELDS ||--o{ PRICING_RULES : has
FIELDS ||--o{ BOOKINGS : hosts
FIELDS ||--o{ MAINTENANCE_LOGS : undergoes
BOOKINGS ||--o{ BOOKING_SERVICES : includes
SERVICES ||--o{ BOOKING_SERVICES : "used in"
BOOKINGS ||--o{ PAYMENTS : "paid via"
USERS ||--o{ PAYMENTS : "records (admin)"   (recorded_by, nullable)
```

The schema is in 3NF, apart from the two computed columns below. `FIELDS` was not until 2026-12-27:

- **3NF:** it held `address`, `district`, `latitude` and `longitude`. `field_id → address → district, latitude, longitude` is a transitive dependency, so all 8 courts repeated the same values. They now live once in `VENUES`, and `FIELDS` keeps `venue_id`. Moving the venue is a one-row update.
- **1NF:** `amenities` was a comma-separated list. `FIELD_AMENITIES` now holds one row per court and amenity.

`01_schema.sql` moves the data of an older database and then drops the old columns.

Redundancy that remains on purpose:

- `BOOKINGS.total_amount` and `BOOKING_SERVICES.subtotal` depend on other columns of the same row. They are computed columns, so SQL Server keeps them right and nobody can write to them.
- `BOOKINGS.service_amount` is a stored sum over another table, kept in sync by triggers. It does not break 3NF.
- `FIELDS.rating` and `review_count` are sample figures with no source table.

Elsewhere:

- The amount actually billed per service is snapshotted (a historical fact), not duplicated from `SERVICES`.
- `PRICING_RULES` holds one row per `(field_id, day_of_week, time window)` (`trg_pricing_no_overlap` rejects overlapping windows), so weekday/weekend and peak/off-peak price tiers never repeat across booking rows.
- M:N between bookings and services resolves through the `BOOKING_SERVICES` junction (with `UNIQUE(booking_id, service_id)` — one consolidated line item per service per booking).

## 2. Table Notes

| Table | Key decisions |
|---|---|
| `USERS` | Sync target of Clerk. Natural keys (`clerk_user_id`, `email`, `phone`) are unique; `phone` is nullable, so its uniqueness is a filtered index (`WHERE phone IS NOT NULL`): a SQL Server UNIQUE constraint would allow only one NULL. Roles (`CUSTOMER/ADMIN`) and providers (`CLERK/GOOGLE`) are CHECK-constrained domains. |
| `FIELDS` | Enriched beyond the spec's minimal ERD to serve the frontend `Pitch` card: `rating`, `review_count`, `open_time`/`close_time`. `base_price_per_hour` is the fallback when no `PRICING_RULES` row covers a slot. |
| `FIELD_AMENITIES` | The multivalued attribute of a court, keyed by `(field_id, amenity)`. A CHECK limits `amenity` to the 8 codes the API knows (`AMENITIES` in `routers/fields.py`); a new code needs both. |
| `VENUES` | One row per address (`UNIQUE`). The app serves one venue, so a new court joins the first row. No index on `FIELDS.venue_id`: with one venue it would select every court. `latitude`/`longitude` are nullable WGS-84 `DECIMAL(9,6)` rather than a Google Maps URL or place ID, so any map provider can use them; links are built only in `frontend/src/lib/maps.ts`, which falls back to the address text when coordinates are missing. |
| `PRICING_RULES` | Time-local windows per field per `day_of_week` (0=Sun..6=Sat), matching the frontend's prime-time concept (≥17:00 → `PEAK`). `CHECK (end_time > start_time)` guards window sanity and `trg_pricing_no_overlap` rejects overlapping windows (`THROW 50001`). The seed fills only pitches that have no rules. |
| `BOOKINGS` | Central integrity point. `total_amount` = **computed `(pitch_amount + service_amount) PERSISTED`** — desynchronization is structurally impossible. Lifecycle: `PENDING → CONFIRMED → COMPLETED` / `CANCELLED` / `NO_SHOW`. |
| `SERVICES` | Catalogue with `is_consumable` and available stock. The booking transaction deducts stock and a CHECK enforces non-negative quantities. |
| `BOOKING_SERVICES` | `unit_price_snapshot` preserves historical pricing. `is_consumable_snapshot` controls which items return on completion. `subtotal` is computed. Invoice recalculation (spec §3.2-D) happens automatically via triggers. |
| `PAYMENTS` | Deposit (30%), full, remainder, refund flows. `recorded_by` → `USERS` (SET NULL on delete) identifies the admin who processed it. `REFUND` rows are positive amounts with type `REFUND`. |
| `MAINTENANCE_LOGS` | Datetime windows (not date+time) because maintenance routinely crosses midnight. Drives the "unavailable" state in the admin UI and availability queries. |

**Note on `updated_at`:** MySQL's `ON UPDATE CURRENT_TIMESTAMP` has no SQL Server equivalent as a column default, so the only audit column is `created_at`. Status changes overwrite the old value; no history is stored. Every table except `PRICING_RULES` and `FIELD_AMENITIES` carries `created_at DATETIME2`, defaulting to Vietnam time; `updated_at` was removed rather than left untrustworthy.

Cancellation and no-show return all reserved stock. Completion returns only reusable stock. Returns are part of the status-change transaction.

## 3. Integrity Strategy (defense in depth)

1. **Application:** `SELECT ... WITH (UPDLOCK, HOLDLOCK)` inside an explicit transaction serializes slot checks per pitch range — the SQL Server pattern that replaces MySQL's `SELECT ... FOR UPDATE` row locking.
2. **Triggers:** `trg_bookings_no_overlap_ins` / `trg_bookings_no_overlap_upd`
   SQL Server has no BEFORE triggers; the AFTER triggers detect half-open interval overlap (`i.start_time < b.end_time AND i.end_time > b.start_time`) among `PENDING`/`CONFIRMED` bookings on the same `(field_id, booking_date)`, then `ROLLBACK TRANSACTION; THROW 50001` — cancelling the statement and surfacing the same "Slot conflict…" error the old `SIGNAL SQLSTATE '45000'` produced. The UPDATE trigger checks changes to slot-defining columns and transitions from inactive to active statuses. Booking triggers also reject maintenance conflicts. A maintenance trigger checks the inverse when a maintenance window is added or changed. `CANCELLED`/`NO_SHOW` rows free their slots.
3. **CHECKs:** `end_time > start_time` on BOOKINGS/PRICING_RULES, `end_datetime > start_datetime` on MAINTENANCE_LOGS, `quantity > 0`, non-negative prices/amounts/costs/stock, day-of-week range, and every ENUM-replacement domain list.
4. **Computed columns:** `BOOKINGS.total_amount`, `BOOKING_SERVICES.subtotal` — derived data cannot drift.
5. **Cascade policy:** booking artifacts (`BOOKING_SERVICES`, `PAYMENTS`) cascade-delete with their booking; `VENUES`, `FIELDS` and `SERVICES` use `NO ACTION` (≈ RESTRICT) while referenced — a pitch with bookings cannot be deleted by mistake, although deleting a booking does delete its payments; `MAINTENANCE_LOGS`/`PRICING_RULES`/`FIELD_AMENITIES` cascade with their field (SQL Server allows only one cascading path, which this graph respects).

### Invoice sync triggers

`trg_bsvc_recalc_ins/upd/del` on `BOOKING_SERVICES` recompute `BOOKINGS.service_amount = SUM(subtotal)` after every line-item change, using the `inserted` (or `deleted`) pseudo-tables. Because the recalc is an `UPDATE ... FROM` join against pseudo-tables — not against the statement's source tables — the MySQL 1442 restriction ("can't update BOOKINGS when the invoking statement reads it") is **gone**: even `INSERT INTO BOOKING_SERVICES ... SELECT ... FROM BOOKINGS` recalculates correctly (verified live).

### Trigger rollback semantics (verified live)

`ROLLBACK` inside an AFTER trigger voids the **whole transaction**, not just the statement (unlike MySQL SIGNAL). Application code must therefore treat an overlap error as a transaction-abort: re-begin, re-check, retry. The pytest suite and trigger smoke checks run each scenario in a fresh transaction for exactly this reason.

### Walk-in bookings

`BOOKINGS.walk_in_name` / `walk_in_phone` hold a guest without an account, because `USERS` requires a sign-in identity and an email. `user_id` is then the person at the desk, and `vw_customer_stats` skips these rows.

## 4. Index Strategy

Principles: equality columns before range columns, cover foreign keys, do not over-index.

| Index | Serves |
|---|---|
| `BOOKINGS (field_id, booking_date, start_time, end_time)` | Availability lookups, trigger probes, `UPDLOCK/HOLDLOCK` range locks. Equality columns first, range columns last. |
| `BOOKINGS (user_id, booking_date)` | `GET /api/bookings` ("my bookings", newest first). |
| `BOOKINGS (status)` | Low-cardinality but used by the admin queue / reports filters. |
| `FIELDS (field_type, status)` | Frontend pitch filters (type + availability). |
| `PRICING_RULES (field_id, day_of_week)` | Price computation per pitch per weekday. |
| `BOOKING_SERVICES` PK/unique | Line-item lookup and duplicate protection. |
| `PAYMENTS (booking_id)`, `PAYMENTS (created_at)` | Invoice detail; payments by creation date. `vw_revenue_daily` groups by `paid_at`, so it does not use the second index. |
| `MAINTENANCE_LOGS (field_id, start_datetime, end_datetime)` | Availability blocking windows per field/date. |

All UNIQUE keys are backed by indexes automatically; CHECK-constrained `NVARCHAR` domains avoid free-text drift on every domain value (roles, statuses, payment types).

## 5. Currency & Encoding

- **VND amounts:** `DECIMAL(12,2)` — exact arithmetic, no float drift. Amounts are whole-VND at the application layer.
- **Encoding:** `NVARCHAR` (UTF-16) for Vietnamese names/addresses (`Lê Thanh Nghị`, `Bạch Mai`); string comparisons follow the database's case-insensitive collation (emails are matched case-insensitively — the dev-register duplicate test relies on it).
- **Time:** `DATE` + `TIME` for bookings (matches frontend slot grid), `DATETIME2` for payments/maintenance. App business timezone is `Asia/Ho_Chi_Minh` (frontend `APP_TIME_ZONE`); the DB stores wall-clock times. Defaults and seed dates use `DATEADD(HOUR, 7, SYSUTCDATETIME())` (Vietnam is UTC+7 without DST), so the host's time zone does not matter.

## 6. Analytical Read Models (spec §3.2-F)

| View | Feeds |
|---|---|
| `vw_revenue_daily` | Revenue by date/pitch/field type (PAID payments only). |
| `vw_field_utilization` | Occupancy % — booked hours ÷ opening hours per field per day. Only days with bookings have a row, so `GET /api/reports/revenue` divides by the whole period. |
| `vw_customer_stats` | Top customers, lifetime value (excludes `CANCELLED` and `NO_SHOW`), cancellation & no-show counts. |

Views are pure aggregate read models with no security/ownership filtering — the backend's Admin RBAC guards `GET /api/reports/*` access.

## 7. Deliberate Non-Choices

- **No JSON columns** — every domain is structured and enumerable; amenities are rows in `FIELD_AMENITIES`.
- **No soft deletes** — operational actions are status transitions (`CANCELLED`, `INACTIVE`), so rows are kept without `deleted_at` flags on every table.
- **No denormalized aggregates on hot paths** — booking volume for a single-stadium lab scale is trivially aggregatable; premature counters would add write-path complexity for no measurable gain.
- **No `updated_at` triggers** — maintaining them via an extra AFTER UPDATE trigger per table was judged noise over signal for this project.
