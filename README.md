# Football Field Booking and Management System

**BK-88 Stadium** — a full-stack web application for reserving and managing football pitches (5-a-side, 7-a-side, 11-a-side). Final project for the Database Lab course.

Built with **React 19 + TypeScript + Tailwind CSS v4** (frontend), **Python 3.12 + FastAPI** (backend REST API), and **Microsoft SQL Server** (relational database with triggers, CHECK constraints, computed columns, views, and ACID transactions).

- Database design: [`backend/sql/01_schema.sql`](backend/sql/01_schema.sql) (T-SQL) with rationale in [`backend/sql/DESIGN.md`](backend/sql/DESIGN.md)
- Functional spec: [`SPEC.md`](SPEC.md), including the [ERD and table definitions](SPEC.md#4-relational-database-schema-specification) and the [API list](SPEC.md#rest-api-endpoints)
- Current state, known issues & handoff notes: [`CURRENT.md`](CURRENT.md)

## Features

- **Customers:** browse pitches with filters, see free 30-minute slots by date, book a pitch with extra services and a deposit request, view and cancel their bookings.
- **Staff:** see all bookings, change their status, and confirm deposits after checking the receipt.
- **Admins:** everything staff can do, plus the revenue report, top pitches and top customers.
- **Database:** triggers reject overlapping bookings and maintenance, and keep service totals correct. Prices come from pricing rules by weekday and time.
- **Offline demo:** the frontend runs on sample data when the backend is not available.

Payments are recorded only; there is no payment gateway. Planned features that are not built yet are listed in [`SPEC.md`](SPEC.md#2-current-implementation-status).

---

## How to run this project

Follow the steps below in order after cloning the repository. They take you from a fresh clone to a running app with a working, database-backed sign-up / sign-in.

### 0. Prerequisites

| Tool | Version | Check |
| :--- | :--- | :--- |
| Git | any recent | `git --version` |
| Python | 3.12+ | `python --version` |
| Node.js | 20.19+, 22.13+ or 24+ (required by Vite 8 and ESLint 10) | `node --version` |
| SQL Server | 2019+ (Express is fine) | `sqlcmd -?` — and the service running |

You also need the **Microsoft ODBC Driver 18 for SQL Server** (installed with SQL Server Management tools; otherwise download from Microsoft) and permission to connect — the Windows steps use Windows Authentication, so no passwords are stored in the repo. On macOS or Linux, follow [SQL Server in Docker](#macos--linux-sql-server-in-docker) instead of steps 2 and 3.

### 1. Clone the repository

```bash
git clone https://github.com/huydu-2006/DB-Lab.git
cd DB-Lab
```

### 2. Create the database

Deploy the schema (creates the `BK88_STADIUM` database, 8 tables, 6 triggers, 3 views, indexes and CHECK constraints — the script is idempotent, safe to re-run). Adjust `-S` to your server/instance; `-C` trusts the server's self-signed certificate, `-E` uses Windows Authentication:

```bash
sqlcmd -S localhost\SQLEXPRESS -E -C -i backend/sql/01_schema.sql
```

> No `sqlcmd`? Open **SSMS**, connect to your local server, and execute the file `backend/sql/01_schema.sql`.

Verify:

```bash
sqlcmd -S localhost\SQLEXPRESS -E -C -Q "USE BK88_STADIUM; SELECT name FROM sys.tables;"
```

### 3. Seed sample data (optional, recommended)

Populates the 8 courts of BK-88 Arena (including GPS coordinates for the Google Maps location links), pricing rules, services, sample users and bookings (idempotent, safe to re-run):

```bash
sqlcmd -S localhost\SQLEXPRESS -E -C -I -f 65001 -i backend/sql/02_seed.sql
```

Keep both extra flags: `-I` turns on quoted identifiers, which the filtered index on `USERS` requires, and `-f 65001` reads the file as UTF-8 so Vietnamese names are stored correctly.

> Alternative after creating `backend/.env` (step 4): `cd backend && python -m app.db.init_db` (applies schema + seed together; `--seed-only` skips the schema). The database must already exist.

Seeded accounts, for signing in at step 6: `admin@bk88.vn` (ADMIN), `staff@bk88.vn` (STAFF), `ron@bk88.vn` and `charles@bk88.vn` (CUSTOMERs).

### macOS / Linux: SQL Server in Docker

Use this instead of steps 2 and 3. Pick your own password: at least 8 characters, with upper case, lower case and digits. Use letters and digits only, so it needs no escaping in the connection string.

```bash
docker run -d --name bk88-sql -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD='<password>' -e TZ=Asia/Ho_Chi_Minh -p 127.0.0.1:1433:1433 -v bk88-sql-data:/var/opt/mssql mcr.microsoft.com/azure-sql-edge:latest
```

`azure-sql-edge` runs natively on Apple Silicon. On an Intel machine you can use `mcr.microsoft.com/mssql/server:2022-latest` instead. The API uses Vietnam time by itself; `TZ` keeps the seed dates and the `GETDATE()` column defaults on Vietnam time too. The `bk88-sql-data` volume holds the databases, so they survive `docker rm`; recreate the container with the same `-v` to keep them.

Install the ODBC driver (macOS; for Linux see Microsoft's instructions). `HOMEBREW_ACCEPT_EULA=Y` accepts Microsoft's licence for the driver:

```bash
brew tap microsoft/mssql-release https://github.com/Microsoft/homebrew-mssql-release
HOMEBREW_ACCEPT_EULA=Y brew install msodbcsql18
```

Do steps 4a to 4c (stop before "Start the API"), using this `DATABASE_URL` in `backend/.env`:

```dotenv
DATABASE_URL=mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server%7D%3BSERVER%3Dlocalhost%2C1433%3BDATABASE%3Dbk88_stadium%3BUID%3Dsa%3BPWD%3D<password>%3BTrustServerCertificate%3Dyes
```

Then create the database and load the schema and sample data, from `backend/` with the virtual environment active:

```bash
python -c "from app.db.session import ensure_database; ensure_database()"
python -m app.db.init_db
```

Then go back to step 4 and start the API.

The tests need the same string with the scratch database name. They drop and recreate it:

```bash
export BK88_TEST_DATABASE_URL='mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server%7D%3BSERVER%3Dlocalhost%2C1433%3BDATABASE%3DBK88_STADIUM_TEST%3BUID%3Dsa%3BPWD%3D<password>%3BTrustServerCertificate%3Dyes'
```

### 4. Set up and start the backend (FastAPI)

```bash
cd backend

# 4a. (recommended) create an isolated environment
python -m venv .venv          # macOS / Linux: python3 -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS / Linux

# 4b. install dependencies
python -m pip install -r requirements.txt

# 4c. configure the environment
copy .env.example .env        # macOS / Linux: cp .env.example .env
```

Edit `backend/.env` and point `DATABASE_URL` at your SQL Server. The connection uses the `mssql+pyodbc` dialect with an URL-encoded ODBC connection string (`Trusted_Connection=yes` for Windows Authentication; swap in `UID=...;PWD=...` for SQL logins if your server uses them):

```dotenv
DATABASE_URL=mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server%7D%3BSERVER%3Dlocalhost%5CSQLEXPRESS%3BDATABASE%3Dbk88_stadium%3BTrusted_Connection%3Dyes%3BTrustServerCertificate%3Dyes
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
DEV_AUTH_ENABLED=true
DEV_AUTH_SECRET=<random-secret>
```

Without `DEV_AUTH_ENABLED=true`, sign-up and sign-in do not work unless Clerk is configured. This mode does not check passwords, so use it only on your own machine. Generate the secret (at least 32 bytes) with:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Start the API:

```bash
python -m uvicorn app.main:app --reload
```

If you see a JSON response with `"status":"ok"` at **http://127.0.0.1:8000/api/health** — the backend is up. The interactive API documentation is at **http://127.0.0.1:8000/docs**.

> **Auth modes** — With no auth configuration, authenticated endpoints reject requests. On a local machine, opt in to dev auth explicitly. For a shared deployment, configure `CLERK_JWKS_URL`, `CLERK_ISSUER`, and the frontend's `VITE_CLERK_PUBLISHABLE_KEY`. Configure the Clerk session token to include the user's primary email, then use `POST /api/auth/sync` to sync verified accounts. Provision staff and manager roles through the database after their Clerk identities are synced.

### 5. Set up and start the frontend (React + Vite)

In a **new terminal**, from the repository root:

```bash
cd frontend

npm install

copy .env.example .env       # macOS / Linux: cp .env.example .env
npm run dev
```

Open **http://localhost:5173**.

### 6. Sign up and sign in

1. On the login page, switch to the **Sign up** tab, enter your name + email (+ any password ≥ 6 chars — the local dev API does not check passwords; that is Clerk's job in production), and create the account.
2. Switch to **Sign in** and sign in with the same email.
3. Your profile is now stored in the `USERS` table — verify with:

```bash
sqlcmd -S localhost\SQLEXPRESS -E -C -Q "USE BK88_STADIUM; SELECT user_id, full_name, email, role FROM dbo.USERS;"
```

With SQL Server in Docker, run this from `backend/` with the virtual environment active instead:

```bash
python -c "from sqlalchemy import text; from app.db.session import engine; print(*engine.connect().execute(text('SELECT user_id, full_name, email, role FROM USERS')), sep='\n')"
```

> If the backend isn't running, the login page automatically falls back to an offline demo account: `manager@bk88.vn` / `matchday`.

#### Confirm a customer deposit

A deposit request from the booking dialog stays `PENDING` until staff verifies receipt. In **Staff & revenue**, find the booking, check the amount and method against the receipt, and select **Confirm deposit**. The paid balance updates after confirmation.

For API use, authorize a Staff or Admin session in `/docs`. Look up the pending request with `GET /api/bookings/{booking_id}/payments`, then call `POST /api/payments` with its `booking_id` and `payment_type: "DEPOSIT"`. Omitting the amount and method uses the stored request. The same payment record becomes `PAID`.

### 7. Run the tests

Backend — unit + database-backed tests. The suite creates and rebuilds the scratch database `BK88_STADIUM_TEST` from `01_schema.sql` itself. The defaults in `tests/conftest.py` point at `localhost\SQLEXPRESS`; for any other server set `BK88_TEST_DATABASE_URL`. If SQL Server is unreachable the database tests are **skipped**, not passed:

```bash
cd backend
python -m pytest
```

Frontend:

```bash
cd frontend
npm run test     # unit tests
npm run build    # type-check + production build
npm run lint     # ESLint
```

### Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `Data source name not found and no default driver specified` | ODBC Driver 18 not installed, or the driver name in `DATABASE_URL` doesn't match an installed driver (check `sqlcmd -?` / ODBC Data Sources). |
| `certificate chain was issued by an authority that is not trusted` | Add `TrustServerCertificate=yes` to the ODBC connect string (or use the `-C` flag with sqlcmd). |
| `Login failed for user ...` | Server uses SQL logins: replace `Trusted_Connection%3Dyes` with `UID%3D<user>%3BPWD%3D<password>` in `DATABASE_URL`. |
| Sign-up or sign-in returns `Not Found` | Set `DEV_AUTH_ENABLED=true` and `DEV_AUTH_SECRET` in `backend/.env` (step 4) and restart the backend. |
| `INSERT failed because the following SET options have incorrect settings: 'QUOTED_IDENTIFIER'` | Run the seed with the `-I` flag, as in step 3. |
| `Cannot open database "bk88_stadium"` | Step 2 was skipped — apply `backend/sql/01_schema.sql` again, and check the `DATABASE=` part of `DATABASE_URL`. |
| Frontend shows "Could not reach the API backend" | Backend not running (`uvicorn`, step 4) or `VITE_API_URL` in `frontend/.env` doesn't match the API host/port. |
| Port 8000 already in use | Start uvicorn on another port: `python -m uvicorn app.main:app --reload --port 8001`, and update `VITE_API_URL`. |
| `CORS policy` errors in the browser console | Add your frontend origin to `CORS_ORIGINS` in `backend/.env` and restart the backend. |

### Project structure

```
DB-Lab/
├── backend/
│   ├── app/                  # FastAPI application (auth, fields, bookings, payments, reports)
│   ├── sql/01_schema.sql     # SQL Server (T-SQL) schema, triggers, indexes, views
│   ├── sql/02_seed.sql       # idempotent sample data (pitches, rules, users)
│   ├── sql/DESIGN.md         # database design rationale
│   ├── tests/                # pytest suites (unit + DB-backed)
│   └── .env.example          # backend environment template
├── frontend/
│   ├── src/                  # React app (Login, Dashboard, booking logic)
│   ├── DESIGN.md             # visual system
│   └── .env.example          # frontend environment template
├── AGENTS.md                 # rules for anyone (or any agent) changing the code
├── SPEC.md                   # functional spec, ERD, API list, product principles
└── CURRENT.md                # current state, known issues, handoff notes
```
