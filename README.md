# Football Field Booking and Management System

**BK-88 Stadium** — a full-stack web application for reserving and managing football pitches (5-a-side, 7-a-side, 11-a-side). Final project for the Database Lab course.

Built with **React 19 + TypeScript + Tailwind CSS v4** (frontend), **Python 3.12 + FastAPI** (backend REST API), and **Microsoft SQL Server** (relational database with triggers, CHECK constraints, computed columns, views, and ACID transactions).

- Database design: [`backend/sql/01_schema.sql`](backend/sql/01_schema.sql) (T-SQL) with rationale in [`backend/sql/DESIGN.md`](backend/sql/DESIGN.md)
- Functional spec: [`SPEC.md`](SPEC.md), including the [ERD and table definitions](SPEC.md#4-relational-database-schema-specification) and the [API list](SPEC.md#rest-api-endpoints)
- Current state, known issues & handoff notes: [`CURRENT.md`](CURRENT.md)

## Features

- **Customers:** browse pitches with filters, see free times by date, book a pitch with extra services and a deposit request, view and cancel their bookings.
- **Admins:** see all bookings, change their status, record payments and refunds, and view the revenue report, top pitches and top customers.
- **Database:** triggers reject overlapping bookings and maintenance, and keep service totals correct. Prices come from pricing rules by weekday and time.
- **Offline demo:** the frontend runs on sample data when the backend is not available.

Payments are recorded only; there is no payment gateway. Planned features that are not built yet are listed in [`SPEC.md`](SPEC.md#2-current-implementation-status).

---

## How to run this project

Follow the steps below in order after cloning the repository. They take you from a fresh clone to a running app with a working, database-backed sign-up / sign-in.

### 0. Prerequisites

The steps are the same on Windows, macOS and Linux. SQL Server runs in Docker, so you do not install it yourself.

| Tool | Version | Check |
| :--- | :--- | :--- |
| Git | any recent | `git --version` |
| Docker | Docker Desktop (Windows, macOS) or Docker Engine (Linux), running | `docker info` |
| Python | 3.12+ | `python --version` (macOS / Linux: `python3 --version`) |
| Node.js | 20.19+, 22.13+ or 24+ (required by Vite 8 and ESLint 10) | `node --version` |
| Microsoft ODBC Driver for SQL Server | 18 | see below |

Install the ODBC driver, which the backend uses to connect to SQL Server:

- **Windows:** run the installer from [Microsoft's download page](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server).
- **macOS** (`HOMEBREW_ACCEPT_EULA=Y` accepts Microsoft's licence for the driver):

  ```bash
  brew tap microsoft/mssql-release https://github.com/Microsoft/homebrew-mssql-release
  HOMEBREW_ACCEPT_EULA=Y brew install msodbcsql18
  ```

- **Linux:** follow [Microsoft's instructions](https://learn.microsoft.com/sql/connect/odbc/linux-mac/installing-the-microsoft-odbc-driver-for-sql-server) for your distribution.

> Already have SQL Server Express on Windows and do not want Docker? See [SQL Server Express instead of Docker](#sql-server-express-instead-of-docker-windows).

### 1. Clone the repository

```bash
git clone https://github.com/huydu-2006/DB-Lab.git
cd DB-Lab
```

### 2. Start SQL Server

Run the command for your machine. Everyone uses the same local database password, `Bk88Stadium2026`, which `backend/.env.example` already contains. It is public, so use it only for this local container: the command accepts connections from your own machine only.

Windows, Linux and Intel Macs:

```bash
docker run -d --name bk88-sql -e ACCEPT_EULA=Y -e "MSSQL_SA_PASSWORD=Bk88Stadium2026" -e TZ=Asia/Ho_Chi_Minh -p 127.0.0.1:1433:1433 -v bk88-sql-data:/var/opt/mssql mcr.microsoft.com/mssql/server:2022-latest
```

Macs with Apple Silicon (M1 or later):

```bash
docker run -d --name bk88-sql -e ACCEPT_EULA=Y -e "MSSQL_SA_PASSWORD=Bk88Stadium2026" -e TZ=Asia/Ho_Chi_Minh -p 127.0.0.1:1433:1433 -v bk88-sql-data:/var/opt/mssql mcr.microsoft.com/azure-sql-edge:latest
```

You run this once. Afterwards use `docker start bk88-sql` and `docker stop bk88-sql`. The `bk88-sql-data` volume keeps the databases even if you remove the container.

### 3. Set up the backend

Create a virtual environment and activate it.

Windows:

```bat
cd backend
python -m venv .venv
.venv\Scripts\activate
copy .env.example .env
```

macOS / Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
cp .env.example .env
```

Install the dependencies, then generate a random secret for local sign-in:

```bash
python -m pip install -r requirements.txt
python -c "import secrets; print(secrets.token_hex(32))"
```

Edit `backend/.env`:

1. Set `DEV_AUTH_ENABLED=true`.
2. Set `DEV_AUTH_SECRET=` to the secret you just generated.

> **Auth modes:** with `DEV_AUTH_ENABLED=true` the API signs users in **without checking a password**, so use it only on your own machine. With no auth configuration, sign-up and sign-in do not work. For a shared deployment, configure `CLERK_JWKS_URL`, `CLERK_ISSUER`, and the frontend's `VITE_CLERK_PUBLISHABLE_KEY`. Configure the Clerk session token to include the user's primary email, then use `POST /api/auth/sync` to sync verified accounts. Provision admin roles through the database after their Clerk identities are synced.

### 4. Create the database

From `backend/`, with the virtual environment active:

```bash
python -m app.db.init_db
```

This creates the database if it does not exist, with 10 tables, 7 triggers and 3 views, then loads the 8 courts of BK-88 Arena, pricing rules, services, sample users and bookings. It ends with `Seed complete:` and the row counts. It is safe to run again.

### 5. Start the backend

```bash
python -m uvicorn app.main:app --reload
```

Open **http://127.0.0.1:8000/api/health**. It should show `{"status":"ok","auth_mode":"dev-fallback"}`. If `auth_mode` is `disabled`, check step 3. The interactive API documentation is at **http://127.0.0.1:8000/docs**.

### 6. Start the frontend

In a **new terminal**, from the repository root, create the frontend's `.env`.

Windows:

```bat
cd frontend
copy .env.example .env
```

macOS / Linux:

```bash
cd frontend
cp .env.example .env
```

The copied values work with the backend above, so you do not need to edit them:

| Variable | Value | Change it when |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:8000` | The backend runs on another host or port |
| `VITE_CLERK_PUBLISHABLE_KEY` | empty | You use Clerk instead of the local sign-in |

Install the dependencies and start the app:

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. For how the `.env` files work, see [Environment files](#environment-files).

### 7. Sign in

Sign in with a sample account and any password of at least 6 characters, or create your own customer account on the **Sign up** tab.

| Email | Role |
| :--- | :--- |
| `ron@bk88.vn`, `charles@bk88.vn` | Customer |
| `admin@bk88.vn` | Admin |

New accounts are stored in the `USERS` table. To check, from `backend/` with the virtual environment active:

```bash
python -c "from sqlalchemy import text; from app.db.session import engine; print(engine.connect().execute(text('SELECT user_id, full_name, email, role FROM USERS')).all())"
```

To browse the database in SSMS or another client, connect to `localhost,1433` with SQL Server Authentication, login `sa`, password `Bk88Stadium2026`, and "Trust server certificate" on.

> If the backend isn't running, the login page automatically falls back to an offline demo account: `manager@bk88.vn` / `matchday`.

#### Confirm a customer deposit

A deposit request from the booking dialog stays `PENDING` until an admin verifies receipt. In **Admin & revenue**, find the booking, check the amount and method against the receipt, and select **Confirm deposit**. The paid balance updates after confirmation.

For API use, authorize an Admin session in `/docs`. Look up the pending request with `GET /api/bookings/{booking_id}/payments`, then call `POST /api/payments` with its `booking_id` and `payment_type: "DEPOSIT"`. Omitting the amount and method uses the stored request. The same payment record becomes `PAID`.

### 8. Run the tests

The backend tests **drop and recreate** the scratch database `BK88_STADIUM_TEST`; they do not touch the app database. Point them at the Docker server first.

Windows (PowerShell):

```powershell
$env:BK88_TEST_DATABASE_URL = 'mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server%7D%3BSERVER%3Dlocalhost%2C1433%3BDATABASE%3DBK88_STADIUM_TEST%3BUID%3Dsa%3BPWD%3DBk88Stadium2026%3BTrustServerCertificate%3Dyes'
```

macOS / Linux:

```bash
export BK88_TEST_DATABASE_URL='mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server%7D%3BSERVER%3Dlocalhost%2C1433%3BDATABASE%3DBK88_STADIUM_TEST%3BUID%3Dsa%3BPWD%3DBk88Stadium2026%3BTrustServerCertificate%3Dyes'
```

Then, in the same terminal, from `backend/` with the virtual environment active:

```bash
python -m pytest
```

If SQL Server is unreachable the database tests are **skipped**, not passed.

Frontend, from `frontend/`:

```bash
npm run test     # unit tests
npm run build    # type-check + production build
npm run lint     # ESLint
```

### SQL Server Express instead of Docker (Windows)

Use this only if you already have a local SQL Server and prefer Windows Authentication. Follow the steps above with these changes:

- **Step 2:** skip it. Make sure the SQL Server service is running.
- **Step 3:** use this `DATABASE_URL` in `backend/.env`, with your own instance name if it is not `SQLEXPRESS`:

  ```dotenv
  DATABASE_URL=mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server%7D%3BSERVER%3Dlocalhost%5CSQLEXPRESS%3BDATABASE%3Dbk88_stadium%3BTrusted_Connection%3Dyes%3BTrustServerCertificate%3Dyes
  ```

- **Step 8:** do not set `BK88_TEST_DATABASE_URL`; the tests use `localhost\SQLEXPRESS` by default.

### Environment files

`.env` holds the real settings of one machine. `.env.example` is the template that lists which variables exist. The app reads only `.env`.

| | `.env` | `.env.example` |
| :--- | :--- | :--- |
| Contents | Real values, including secrets | Variable names, comments and local defaults |
| In Git | No, ignored by `.gitignore` | Yes, shared by everyone |

- **`backend/.env` is required** for the Docker setup. Without it, the backend looks for SQL Server Express on Windows, and local sign-in stays off.
- **`frontend/.env` is created in step 6.** If it is missing, the app still runs with the same defaults: it calls `http://localhost:8000` and uses the backend's local sign-in.
- Restart the backend or `npm run dev` after editing its `.env`.
- System environment variables override the values in `.env`.
- `VITE_*` values are bundled into the JavaScript sent to the browser. Never put a secret in `frontend/.env`.
- The two files do not sync. Add a new variable to both, and leave it empty in `.env.example` if it is a secret.

### Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `Data source name not found and no default driver specified` or `Can't open lib 'ODBC Driver 18 for SQL Server'` | Install the ODBC Driver 18 (step 0). |
| `Login timeout expired` or connection refused | SQL Server is not running or still starting. Run `docker start bk88-sql`, wait about 30 seconds and try again. If the container stops by itself, read `docker logs bk88-sql`. |
| `Login failed for user 'sa'` | The password in `DATABASE_URL` is not the one the container was created with. A volume keeps its first password, so if you created `bk88-sql` earlier with your own password, keep that one in `backend/.env` and `BK88_TEST_DATABASE_URL`. |
| `port is already allocated` on 1433 | Another SQL Server uses the port. Remove the new container with `docker rm bk88-sql`, repeat step 2 with `-p 127.0.0.1:14330:1433`, and use `localhost%2C14330` in `DATABASE_URL`. |
| `Cannot open database "bk88_stadium"` | Step 4 was skipped. |
| Sign-up or sign-in returns `Not Found` | Set `DEV_AUTH_ENABLED=true` and `DEV_AUTH_SECRET` in `backend/.env` (step 3) and restart the backend. |
| Frontend shows "Could not reach the API backend" | Backend not running (step 5), or `VITE_API_URL` in `frontend/.env` doesn't match the API host/port. |
| Port 8000 already in use | Start uvicorn on another port: `python -m uvicorn app.main:app --reload --port 8001`, and set `VITE_API_URL=http://localhost:8001` in `frontend/.env`. |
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
