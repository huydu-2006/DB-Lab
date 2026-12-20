# Project Specification: Football Field Booking and Management System (`BK-88 Stadium`)

## 1. Project Overview

### 1.1 Project Description
The **Football Field Booking and Management System** (branded in the UI as **BK-88 Stadium**) is a full-stack web application developed as a Database Lab final project. It streamlines the reservation, scheduling, billing, and administration of football pitches (5-a-side, 7-a-side, and 11-a-side fields).

Customers can browse pitch availability in real time, book time slots, order add-on matchday services (equipment rental, refreshments, refereeing), and manage their reservations. Venue administrators and staff can manage pitches, configure dynamic time-slot pricing (peak vs. off-peak), process check-ins and payments, and view occupancy and revenue reports.

### 1.2 Objectives
- **Eliminate Double Bookings:** Enforce strict schedule integrity at the database level so overlapping time slots on the same pitch cannot be double-booked.
- **Centralize Matchday Operations:** Provide a unified command centre for customers, staff, and stadium managers.
- **Demonstrate Relational Database Design:** Apply core database engineering concepts including normalization (3NF/BCNF), transactional integrity (ACID), indexing, views, triggers/constraints, and analytical SQL queries.

---

## 2. Current Implementation Status

The repository is structured as a monorepo with `frontend/` and `backend/` directories:

| Layer | Current State | Key Files |
| :--- | :--- | :--- |
| **Frontend (`frontend/`)** | **Implemented** — login, pitch search, booking dialog, My bookings, Staff & revenue | `frontend/src/` |
| **Backend (`backend/`)** | **Implemented** — auth, fields, bookings, payments and reports API over SQL Server | `backend/app/`, `backend/sql/` |

Not built yet: see "Có trong spec nhưng chưa có trên UI" in [PRODUCT.md](PRODUCT.md).

---

## 3. Target User Roles & Functional Requirements

This section is the target. What is built today is listed in [PRODUCT.md](PRODUCT.md).

### 3.1 User Roles
1. **Customer (Player / Team Captain):** Registers an account, searches available pitches by date/time/type, creates and cancels bookings, adds extra services, and views booking/payment history.
2. **Staff (Receptionist / Field Coordinator):** Views daily match schedules, checks in teams on arrival, records on-site walk-in bookings, adds post-match consumables/rentals, and processes payments.
3. **Administrator (Stadium Owner / Manager):** Manages pitch inventory, maintenance windows, pricing tiers, staff accounts, promotions, and financial/occupancy analytics.

### 3.2 Core Functional Modules

#### A. Authentication & User Management
- Authentication via **Clerk** (supporting **Google OAuth** social sign-in as well as email/password) plus a local user synchronization table (`USERS` keyed by `clerk_user_id`).
- Role-based access control (`CUSTOMER`, `STAFF`, `ADMIN`) verified via Clerk JWT tokens (`Authorization: Bearer <token>`) and database role lookup.
- Profile management (contact phone number, team name, booking history).

#### B. Pitch & Pricing Management
- CRUD operations for football fields (`5v5`, `7v7`, `11v11`), surface type (artificial turf, natural grass), floodlight availability, and status (`ACTIVE`, `MAINTENANCE`, `INACTIVE`).
- Dynamic time-slot pricing rules based on day of week (weekday vs. weekend) and time of day (off-peak vs. peak evening hours).

#### C. Real-Time Booking & Scheduling Engine
- Interactive timetable showing free, reserved, and maintenance slots per pitch and date.
- Single-match and recurring (weekly) booking creation.
- Automatic price calculation combining base slot rate + duration + add-on services.
- Concurrency-safe booking validation (preventing overlapping reservations for the same pitch).
- Booking lifecycle transitions: `PENDING` → `CONFIRMED` → `COMPLETED` (or `CANCELLED` / `NO_SHOW`).

#### D. Add-On Services & Inventory
- Extra matchday items/services: ball rental, bibs/vests, bottled water, energy drinks, referee booking, lighting surcharge.
- Line-item attachment to any active booking with automatic invoice recalculation.

#### E. Billing, Deposits & Payments
- Support for deposit payment (e.g., 30% upfront) and full settlement upon check-out.
- Multiple payment methods (`CASH`, `BANK_TRANSFER`, `E_WALLET`, `CARD`).
- Automated invoice and receipt generation.

#### F. Analytics & Reporting (Database Lab Focus)
- Daily/monthly revenue breakdown by pitch and field type.
- Peak-hour utilization rate and occupancy heatmaps.
- Top customers and cancellation/no-show statistics.

---

## 4. Relational Database Schema Specification

The full schema is in [`backend/sql/01_schema.sql`](backend/sql/01_schema.sql) and the reasons behind it in [`backend/sql/DESIGN.md`](backend/sql/DESIGN.md). If this diagram and the SQL ever differ, the SQL is right.

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : places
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
        nvarchar role "CUSTOMER | STAFF | ADMIN"
        nvarchar team_name "nullable"
        datetime2 created_at
    }

    FIELDS {
        int field_id PK
        nvarchar name UK
        nvarchar address
        nvarchar district
        decimal latitude "nullable"
        decimal longitude "nullable"
        nvarchar field_type "5v5 | 7v7 | 11v11"
        nvarchar surface_type "ARTIFICIAL_TURF | NATURAL_GRASS"
        decimal base_price_per_hour
        decimal rating
        int review_count
        nvarchar amenities
        time open_time
        time close_time
        nvarchar status "ACTIVE | MAINTENANCE | INACTIVE"
        datetime2 created_at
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
        datetime2 created_at
    }

    SERVICES {
        int service_id PK
        nvarchar name UK
        nvarchar unit "BOTTLE | MATCH | HOUR | PIECE"
        decimal unit_price
        int stock_quantity
        bit is_active
        datetime2 created_at
    }

    BOOKING_SERVICES {
        int booking_service_id PK
        int booking_id FK,UK
        int service_id FK,UK
        int quantity
        decimal unit_price_snapshot
        decimal subtotal "computed"
        datetime2 created_at
    }

    PAYMENTS {
        int payment_id PK
        int booking_id FK
        int recorded_by FK "USERS.user_id, nullable"
        decimal amount
        nvarchar payment_type "DEPOSIT | FULL | REMAINDER | REFUND"
        nvarchar payment_method "CASH | BANK_TRANSFER | E_WALLET | CARD"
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
| `GET` | `/api/auth/me` | Get current user profile and DB role (`CUSTOMER`/`STAFF`/`ADMIN`) | Authenticated |
| `POST` | `/api/auth/dev/register`, `/api/auth/dev/login` | Sign up / sign in without Clerk. Only mounted in dev-fallback mode | Public |
| `GET` | `/api/fields` | List all pitches with filtering by type/status | Public |
| `GET` | `/api/fields/availability?date=` | Free/total slot counts for every active pitch on a date | Public |
| `GET` | `/api/fields/{id}/availability?date=` | Slot grid with states and prices for one pitch on a date | Public |
| `GET` | `/api/services` | List active add-on services | Public |
| `POST` | `/api/bookings` | Create a new field reservation (transactional) | Authenticated |
| `GET` | `/api/bookings` | List own bookings, or all with `?scope=all` (Staff/Admin only) | Authenticated |
| `PATCH` | `/api/bookings/{id}/status` | Confirm, complete, mark no-show, or cancel a booking | Staff / Admin; owners can only cancel their own |
| `POST` | `/api/bookings/{id}/services` | Add matchday services/rentals to a booking | Owner / Staff / Admin |
| `POST` | `/api/payments` | Record a deposit, settlement or refund | Owner / Staff / Admin |
| `GET` | `/api/bookings/{id}/payments` | List a booking's payments | Owner / Staff / Admin |
| `GET` | `/api/reports/revenue` | Aggregate revenue & utilization analytics | Admin |
| `GET` | `/api/health` | Service status and auth mode | Public |

---

## 6. Technology Stack

### 6.1 Frontend (Implemented in [frontend/package.json](frontend/package.json))
- **Core Framework:** React `^19.2.8` with React DOM `^19.2.8`
- **Authentication:** `@clerk/clerk-react` (Clerk authentication with Google OAuth social login)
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
- **Responsive Design:** Desktop first; phones must work but are not the priority (see [PRODUCT.md](PRODUCT.md)).
- **Theme:** Light only.
- **Data Integrity & Concurrency:** SQL Server ACID transactions + `AFTER INSERT`/`AFTER UPDATE` overlap triggers preventing race conditions when two users attempt to book the same pitch slot simultaneously.
- **Security:** Clerk + Google OAuth RS256 JWT validation in production (dev-fallback mode checks no password and must never be deployed), parameterized SQL queries to prevent SQL injection, and RBAC route dependencies.
