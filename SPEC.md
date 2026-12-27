# Project Specification: Football Field Booking and Management System (`BK-88 Stadium`)

## 1. Project Overview

### 1.1 Project Description
The **Football Field Booking and Management System** (branded in the UI as **BK-88 Stadium**) is a full-stack web application developed as a Database Lab final project. It serves **one venue only: the BK-88 Arena pitch complex**. It is not a marketplace of venues. It streamlines the reservation, scheduling, billing, and administration of that complex's pitches (5-a-side, 7-a-side, and 11-a-side fields). Every pitch shares the venue's single address and is identified by its code, `BK-88 Arena – Court N` (see section 8.2).

Customers can browse the courts' availability in real time, book time slots, order add-on matchday services (equipment rental, refreshments, refereeing), and manage their reservations. The venue's administrators can manage its courts, configure dynamic time-slot pricing (peak vs. off-peak), process check-ins and payments, and view occupancy and revenue reports.

### 1.2 Objectives
- **Eliminate Double Bookings:** Enforce strict schedule integrity at the database level so overlapping time slots on the same pitch cannot be double-booked.
- **Centralize Matchday Operations:** Provide a unified command centre for customers and stadium managers.
- **Demonstrate Relational Database Design:** Apply core database engineering concepts including normalization (3NF/BCNF), transactional integrity (ACID), indexing, views, triggers/constraints, and analytical SQL queries.

### 1.3 How the Product Is Judged
The app is judged in **two equally important contexts**:
- **Grading for the Database Lab course:** the demo must run smoothly, and the database design must be visible through the product: the trigger that blocks overlapping bookings, transactions, analytical reports.
- **As a real product** for the BK-88 Arena complex: it replaces holding a pitch by phone or text message with an accurate availability schedule.

Both roles use the app mainly on a **computer**. Mobile only needs to work; it is not a priority.

Success means:
- a customer can book a slot in a few steps and is never double-booked;
- the admin can see at a glance who is playing on which pitch today and whether they have paid a deposit;
- the owner can see revenue and occupancy;
- the lecturer can clearly see the database concepts at work in a real flow.

### 1.4 Positioning
**Never double-booked.** The database guarantees this: an overlap trigger (`THROW 50001`) and `UPDLOCK, HOLDLOCK` locks inside the transaction, so the frontend does not have to check for itself. Prices are computed by the server from `PRICING_RULES` (prime time from 17:00, weekend prices different from weekdays), and an amount sent by the client is never used.

---

## 2. Current Implementation Status

The repository is structured as a monorepo with `frontend/` and `backend/` directories:

| Layer | Current State | Key Files |
| :--- | :--- | :--- |
| **Frontend (`frontend/`)** | **Implemented** — login, pitch search, booking dialog, My bookings, Admin & revenue | `frontend/src/` |
| **Backend (`backend/`)** | **Implemented** — auth, fields, pricing, maintenance, bookings, payments and reports API over SQL Server | `backend/app/`, `backend/sql/` |

**Built:**
- Sign-in & profile: Clerk (email/password or Google) when its keys are configured, or the local dev-fallback when Clerk is off and `DEV_AUTH_ENABLED=true`, plus profile editing (`PATCH /api/auth/me`) for full name, phone number, and team name.
- Browsing pitches, with filters for price and for pitches that still have free slots.
- Free times by date.
- Booking a pitch with services and a deposit request (with follow-up recovery in "My bookings" if extras or deposit fail).
- The "My bookings" list: cancelling a booking, adding matchday extras to `PENDING`/`CONFIRMED` bookings, sending or retrying a deposit request, seeing `Deposit pending` / paid status, inspecting payment history, and viewing/printing live invoices and receipts (`Invoice`).
- The admin tab: a booking table with status changes, search by guest/phone/serial/court, any-date lookup (including past dates), walk-in desk booking (`New walk-in`, immediately confirmed and allowing the running slot), post-booking extras management (`Extras`), per-booking payment ledger (`Confirm deposit`, `Record payment`, and Admin-only `Refund` with confirmation), and printable invoices/receipts (`Invoice`), plus a 7/30/90-day analytics view with daily revenue (`vw_revenue_daily`) and court utilization (`vw_field_utilization`) charts, maintenance schedule management (blocking bookings in both directions and showing reasons to players), court and weekly pricing management (`Courts & pricing` + `PricingRulesModal` with overlap validation), top pitches and top customers (ADMIN only).

### 2.1 Operating Context
- A booking starts on any quarter hour and lasts 1 to 3 hours in 15-minute steps, priced by the minute at each rate. A free gap under 1 hour cannot be booked and is not shown as free. Pitches open from about 06:00 to 23:00. "Today" follows `Asia/Ho_Chi_Minh` time.
- Payments are only recorded; they do not go through a payment gateway. A customer can pay a 30% deposit first and the rest later.
- The venue has one address, which opens through a Google Maps link.
- The app runs in two modes: the live API when signed in, and offline sample data (`frontend/src/lib/data.ts`) when there is no backend. Both must work, because the demo may have to use offline mode.
- There is no router. `frontend/src/pages/Dashboard.tsx` holds most of the state.

---

## 3. Target User Roles & Functional Requirements

This section is the target. What is built today is listed in section 2.

### 3.1 User Roles
1. **Customer (Player / Team Captain):** A player or team captain in Hanoi who plays at BK-88 Arena. Registers an account, compares the venue's courts, searches available courts by date/time/type, creates and cancels bookings, adds extra services (ball, bibs, water, referee), pays a deposit, and views booking/payment history.
2. **Administrator (Stadium Owner / Manager):** The owner or manager of BK-88 Arena. Runs the day (match schedule, check-in, walk-in bookings, extras, payments, booking statuses) and manages the court inventory, maintenance windows, pricing tiers, and financial/occupancy analytics: revenue, and the pitches and customers that bring in the most.

Use cases available in the app today (source: [docs/use-case.puml](docs/use-case.puml)):

![Use case diagram](docs/use-case.png)

### 3.2 Core Functional Modules

#### A. Authentication & User Management
- Authentication via **Clerk** (supporting **Google OAuth** social sign-in as well as email/password) plus a local user synchronization table (`USERS` keyed by `clerk_user_id`).
- Role-based access control (`CUSTOMER`, `ADMIN`) verified via Clerk JWT tokens (`Authorization: Bearer <token>`) and database role lookup.
- Profile management (contact phone number, team name, booking history).

#### B. Pitch & Pricing Management
- CRUD operations for the venue's courts, each named by its code (`BK-88 Arena – Court N`): field type (`5v5`, `7v7`, `11v11`), surface type (artificial turf, natural grass), floodlight availability, and status (`ACTIVE`, `MAINTENANCE`, `INACTIVE`).
- Dynamic time-slot pricing rules based on day of week (weekday vs. weekend) and time of day (off-peak vs. peak evening hours).

#### C. Real-Time Booking & Scheduling Engine
- Interactive timetable showing free, reserved, and maintenance slots per pitch and date.
- Single-match booking creation.
- Automatic price calculation combining base slot rate + duration + add-on services.
- Concurrency-safe booking validation (preventing overlapping reservations for the same pitch).
- Booking lifecycle transitions: `PENDING` → `CONFIRMED` → `COMPLETED` (or `CANCELLED` / `NO_SHOW`).

#### D. Add-On Services & Inventory
- Extra matchday items/services: ball rental, bibs/vests, bottled water, energy drinks, referee booking, lighting surcharge.
- Line-item attachment to any active booking with automatic invoice recalculation.

#### E. Billing, Deposits & Payments
- Support for deposit payment (e.g., 30% upfront) and full settlement upon check-out.
- Multiple payment methods (`CASH`, `BANK_TRANSFER`).
- Automated invoice and receipt generation.

#### F. Analytics & Reporting (Database Lab Focus)
- Daily/monthly revenue breakdown by pitch and field type.
- Court utilization rate.
- Top customers and cancellation/no-show statistics.

---

## 4. Relational Database Schema Specification

The full schema is in [`backend/sql/01_schema.sql`](backend/sql/01_schema.sql) and the reasons behind it in [`backend/sql/DESIGN.md`](backend/sql/DESIGN.md). If this diagram and the SQL ever differ, the SQL is right.

Each `FIELDS` row is one court of BK-88 Arena. `name` holds the court code, and `venue_id` points to the single `VENUES` row that holds the address, district and coordinates.

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : places
    VENUES ||--o{ FIELDS : contains
    FIELDS ||--o{ FIELD_AMENITIES : offers
    FIELDS ||--o{ PRICING_RULES : has
    FIELDS ||--o{ BOOKINGS : hosts
    FIELDS ||--o{ MAINTENANCE_LOGS : undergoes
    BOOKINGS ||--o{ BOOKING_SERVICES : includes
    SERVICES ||--o{ BOOKING_SERVICES : "used in"
    BOOKINGS ||--o{ PAYMENTS : "paid via"
    USERS |o--o{ PAYMENTS : "records (recorded_by)"

    USERS {
        int user_id PK
        nvarchar clerk_user_id UK
        nvarchar full_name
        nvarchar email UK
        nvarchar phone UK "unique when not NULL, nullable"
        nvarchar auth_provider "CLERK | GOOGLE"
        nvarchar role "CUSTOMER | ADMIN"
        nvarchar team_name "nullable"
        datetime2 created_at
    }

    VENUES {
        int venue_id PK
        nvarchar address UK
        nvarchar district
        decimal latitude "nullable"
        decimal longitude "nullable"
        datetime2 created_at
    }

    FIELDS {
        int field_id PK
        int venue_id FK
        nvarchar name UK
        nvarchar field_type "5v5 | 7v7 | 11v11"
        nvarchar surface_type "ARTIFICIAL_TURF | NATURAL_GRASS"
        decimal base_price_per_hour
        decimal rating
        int review_count
        time open_time
        time close_time
        nvarchar status "ACTIVE | MAINTENANCE | INACTIVE"
        datetime2 created_at
    }

    FIELD_AMENITIES {
        int field_id PK,FK
        nvarchar amenity PK "FLOODLIGHTS | PARKING | CAFE | ..."
    }

    PRICING_RULES {
        int rule_id PK
        int field_id FK
        tinyint day_of_week "0=Sun .. 6=Sat"
        time start_time
        time end_time
        decimal price_per_hour
        nvarchar label "OFF_PEAK | PEAK | WEEKEND"
    }

    BOOKINGS {
        int booking_id PK
        int user_id FK
        int field_id FK
        date booking_date
        time start_time
        time end_time
        nvarchar status "PENDING | CONFIRMED | COMPLETED | CANCELLED | NO_SHOW"
        decimal pitch_amount
        decimal service_amount
        decimal total_amount "computed"
        nvarchar notes "nullable"
        nvarchar walk_in_name "nullable, guest without an account"
        nvarchar walk_in_phone "nullable"
        datetime2 created_at
    }

    SERVICES {
        int service_id PK
        nvarchar name UK
        nvarchar unit "BOTTLE | MATCH | HOUR | PIECE"
        decimal unit_price
        int stock_quantity
        bit is_consumable
        bit is_active
        datetime2 created_at
    }

    BOOKING_SERVICES {
        int booking_service_id PK
        int booking_id FK,UK
        int service_id FK,UK
        int quantity
        decimal unit_price_snapshot
        bit is_consumable_snapshot
        decimal subtotal "computed"
        datetime2 created_at
    }

    PAYMENTS {
        int payment_id PK
        int booking_id FK
        int recorded_by FK "USERS.user_id, nullable"
        decimal amount
        nvarchar payment_type "DEPOSIT | FULL | REMAINDER | REFUND"
        nvarchar payment_method "CASH | BANK_TRANSFER"
        nvarchar payment_status "PENDING | PAID | FAILED"
        datetime2 paid_at "nullable"
        datetime2 created_at
    }

    MAINTENANCE_LOGS {
        int maintenance_id PK
        int field_id FK
        datetime2 start_datetime
        datetime2 end_datetime
        nvarchar description "nullable"
        decimal cost
        datetime2 created_at
    }
```

> [!IMPORTANT]
> **Key Database Integrity Constraints & Features for DB Lab (Microsoft SQL Server)**
> - **Overlap Prevention:** `AFTER INSERT` and `AFTER UPDATE` T-SQL triggers on `BOOKINGS` (using `ROLLBACK TRANSACTION; THROW 50001`) ensuring no two `CONFIRMED`/`PENDING` bookings on the same `field_id` and `booking_date` have overlapping `[start_time, end_time)` intervals, paired with `SELECT ... WITH (UPDLOCK, HOLDLOCK)` locking in transactions.
> - **Check Constraints:** `CHECK (end_time > start_time)`, `CHECK (pitch_amount >= 0 AND service_amount >= 0)`, `CHECK (quantity > 0)` (CHECK constraints also replace MySQL ENUM domains for roles, statuses, and payment types; `total_amount`/`subtotal` are `PERSISTED` computed columns).
> - **Service stock:** Adding an extra reserves its quantity. Cancellation and no-show return all extras, while completion returns only extras recorded as reusable.
> - **Transactions:** Creating a booking, adding a service (with its stock deduction) and recording a payment each run in their own SQL Server transaction.

---

## 5. System Architecture & REST API Design

```mermaid
flowchart LR
    subgraph Client["Frontend (React 19 + Vite + Clerk)"]
        UI["Login (Clerk / Google OAuth) & Dashboard UI"]
        State["React State / Fetch Client"]
    end

    subgraph Server["Backend REST API (Python 3.12 + FastAPI)"]
        Auth["Clerk JWT / JWKS & RBAC Dependency"]
        Controllers["Booking / Field / Payment Routers"]
    end

    subgraph DB["Relational Database"]
        RDBMS[("Microsoft SQL Server")]
    end

    UI --> State
    State <-->|"HTTP / JSON (Bearer JWT)"| Auth
    Auth --> Controllers
    Controllers <-->|"SQL / ACID Transactions"| RDBMS
```

### REST API Endpoints
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/sync` | Sync authenticated Clerk / Google OAuth user into the SQL Server `USERS` table | Authenticated |
| `GET` | `/api/auth/me` | Get current user profile and DB role (`CUSTOMER`/`ADMIN`) | Authenticated |
| `PATCH` | `/api/auth/me` | Update current user's full name, phone, or team name (409 on duplicate phone, 422 when it is not a phone number) | Authenticated |
| `POST` | `/api/auth/dev/register`, `/api/auth/dev/login` | Sign up / sign in without Clerk. Only mounted in dev-fallback mode | Public |
| `GET` | `/api/fields` | List all pitches with filtering by type/status | Public |
| `GET` | `/api/fields/availability?date=` | Free/total slot counts for every active pitch on a date | Public |
| `GET` | `/api/fields/{id}/availability?date=&include_running=` | Slot grid with states and prices for one pitch on a date (`include_running=true` exposes the slot in progress for walk-ins) | Public |
| `POST` | `/api/fields` | Add a pitch with the venue address and standard price tiers | Admin |
| `PATCH` | `/api/fields/{id}` | Edit or deactivate a pitch. A new base price scales its price rules. 409 while upcoming bookings conflict | Admin |
| `GET` | `/api/fields/{id}/pricing` | Weekly price windows of one pitch | Public |
| `PUT` | `/api/fields/{id}/pricing` | Replace the pitch's whole price table. 422 if windows overlap | Admin |
| `GET` | `/api/maintenance?field_id=` | List maintenance windows | Admin |
| `POST` | `/api/maintenance` | Close a pitch for a period (Vietnam wall-clock times). 409 if an active booking overlaps | Admin |
| `DELETE` | `/api/maintenance/{id}` | Remove a maintenance window | Admin |
| `GET` | `/api/services` | List active add-on services with stock and classification. Use `?active_only=false` to include inactive services | Public |
| `POST` | `/api/services` | Create an add-on service with a unit, price, initial stock and classification | Admin |
| `PATCH` | `/api/services/{id}` | Update service details or availability. Use `stock_delta` to add or remove stock | Admin |
| `POST` | `/api/bookings` | Create a new field reservation (transactional). `walk_in: {name, phone}` records a confirmed desk booking for a guest | Authenticated; `walk_in` Admin |
| `GET` | `/api/bookings/{id}/invoice` | Invoice data: customer, pitch, services, payments, balance due | Owner / Admin |
| `GET` | `/api/bookings` | List own bookings, or all with `?scope=all` (Admin only) | Authenticated |
| `PATCH` | `/api/bookings/{id}/status` | Confirm, complete, mark no-show, or cancel a booking | Admin; owners can only cancel their own |
| `POST` | `/api/bookings/{id}/services` | Add matchday services/rentals to a booking | Owner (until the match ends) / Admin |
| `POST` | `/api/payments` | Request or confirm a deposit, record settlement, or refund | Owner requests deposits. Admin confirms deposits, records settlement and issues refunds. |
| `GET` | `/api/bookings/{id}/payments` | List a booking's payments | Owner / Admin |
| `GET` | `/api/reports/revenue` | Aggregate revenue & utilization analytics | Admin |
| `GET` | `/api/health` | Service status and auth mode | Public |

---

## 6. Technology Stack

### 6.1 Frontend (Implemented in [frontend/package.json](frontend/package.json))
- **Core Framework:** React `^19.2.8` with React DOM `^19.2.8`
- **Authentication:** `@clerk/react` (Clerk authentication with Google OAuth social login)
- **Language:** TypeScript `~6.0.2` (strict type checking via `tsc -b`)
- **Build Tool & Dev Server:** Vite `^8.3.0` (`@vitejs/plugin-react` `^6.1.1`)
- **Styling:** Tailwind CSS `^4.3.3` with `@tailwindcss/vite` `^4.3.3`
  - Light theme only. Tokens and utilities live in [index.css](frontend/src/index.css).
- **Code Quality & Linting:** ESLint `^10.10.0`, `typescript-eslint` `^8.69.0`, `eslint-plugin-react-hooks`, and `eslint-plugin-react-refresh`.

### 6.2 Backend & Database (`backend/`)
- **Language & Runtime:** Python `3.12`
- **Web Framework:** FastAPI + Uvicorn + Pydantic v2
- **Database Driver / SQL Layer:** `pyodbc` (ODBC Driver 18) + SQLAlchemy 2.0 Core/Engine (executing explicit parameterized SQL & ACID transactions for Database Lab requirements)
- **Authentication Verification:** `PyJWT` + `cryptography` (verifying Clerk RS256 session JWTs via Clerk JWKS endpoint)
- **Relational Database:** **Microsoft SQL Server** (2019+; Express edition is sufficient)

---

## 7. Non-Functional Requirements
- **Responsive Design:** Desktop first; phones must work but are not the priority (see section 1.3).
- **Theme:** Light only.
- **Data Integrity & Concurrency:** SQL Server ACID transactions + `AFTER INSERT`/`AFTER UPDATE` overlap triggers preventing race conditions when two users attempt to book the same pitch slot simultaneously.
- **Security:** Clerk + Google OAuth RS256 JWT validation in production (dev-fallback mode checks no password and must never be deployed), parameterized SQL queries to prevent SQL injection, and RBAC route dependencies.

---

## 8. Product Principles, Brand and Content Rules

Product and copy decisions follow this section.

### 8.1 Principles
1. **Certainty is the product.** A slot shown as free must be bookable. When a booking is refused, say exactly why: the time is taken, the pitch is under maintenance, or the time is off the slot grid.
2. **Transparent prices.** Always show where a price comes from (prime time, weekend, extra services, deposit) before the user confirms.
3. **Each role sees its own work.** Customers see what they need to book, and admins see what they need to run the day and make decisions.
4. **It can be demonstrated in any conditions.** Offline mode and live mode must both be complete, and a connection error must be reported clearly instead of breaking the screen.
5. **The database must be visible.** The constraints and reports behind the app should show up as a clear experience for the user, not stay hidden.

### 8.2 Brand and Voice
- Product name: **BK-88 Stadium**. The venue is **BK-88 Arena**, one pitch complex at one address. Every pitch is named by its code, "BK-88 Arena – Court N" (N = 1, 2, 3, ...). There are no pitches from other venues.
- There is a logo (`frontend/src/Logo.tsx`) and a favicon (`frontend/public/favicon.svg`).
- UI text stays in **English**, short and direct, for example "Bring the team. We’ve got the pitch." Pitch names, addresses and VND amounts (`₫`) keep their Vietnamese form.

### 8.3 Evidence on Hand
- The project's real seed data (`backend/sql/02_seed.sql`): 8 courts (`BK-88 Arena – Court 1` to `Court 8`) at the venue's address and GPS coordinates, 112 pricing rules, 4 services, 3 sample accounts and a few sample bookings.
- The ratings (`rating`) and review counts in `data.ts` are **sample data, not real reviews**. Do not present them as customer endorsements.
- There are currently **no** testimonials, real pitch photos, real customers or real business figures. Do not make any up.
