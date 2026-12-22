# AGENTS.md

BK-88 Stadium: football pitch booking app, final project for a Database Lab course.
React 19 + TypeScript + Tailwind v4 (`frontend/`), Python 3.12 + FastAPI (`backend/`), Microsoft SQL Server.
The stack is final. Do not propose replacing it.

## Commands

Setup is in `README.md` (SQL Server runs in Docker on every OS; SQL Server Express on Windows is an alternative). Run these from the directory shown.

| Directory | Command | Purpose |
| :--- | :--- | :--- |
| `backend/` | `python -m uvicorn app.main:app --reload` | API on :8000, docs at `/docs` |
| `backend/` | `python -m pytest` | Tests |
| `backend/` | `python -m app.db.init_db` | Create the database if missing, then apply schema + seed (`--seed-only` applies only the seed to an existing database) |
| `frontend/` | `npm run dev` | App on :5173 |
| `frontend/` | `npm run test` | Vitest |
| `frontend/` | `npm run lint` | ESLint |
| `frontend/` | `npm run build` | Type-check + production build |

Activate `backend/.venv` first. Before finishing, run the tests for the side you changed, plus lint and build for the frontend.

- DB-backed tests **skip** when SQL Server is unreachable. Skipped is not passed: report it. If Docker is available, start SQL Server as in `README.md` instead of settling for skipped tests.
- pytest **drops and recreates** the database named in `BK88_TEST_DATABASE_URL` (default `BK88_STADIUM_TEST`). Never point it at the app database, and keep every DB test inside `backend/tests/` so `conftest.py` loads before `app`.

## Where things live

- `backend/app/routers/`: one file per resource. Register new routers in `app/main.py`.
- `backend/app/db/scheduling.py`: slot grid, pricing, maintenance overlap.
- `backend/app/core/security.py`: token verification, `get_current_user`, `require_role(...)`.
- `backend/sql/`: schema, seed, and the design rationale (`DESIGN.md`).
- `frontend/src/lib/`: pure logic and the API client, no React. Tests sit beside it as `*.test.ts`.
- `frontend/src/components/ui/`: shared primitives. Reuse them before adding new ones.
- `frontend/src/pages/Dashboard.tsx`: owns most of the app state. There is no router.

## Backend rules

- No ORM. Use parameterized SQL through `text()` with `:named` params; never interpolate user input.
- Do writes inside `engine.begin()`. Lock rows you check before writing with `WITH (UPDLOCK, HOLDLOCK)`.
- The server computes prices. Never trust an amount for a booking sent by the client.
- "Today" and "now" mean `Asia/Ho_Chi_Minh`. `datetime.now()`, `date.today()` and `GETDATE()` use the host's clock, so do not use them for business time. In Python use `now_vn()`; in SQL use `DATEADD(HOUR, 7, SYSUTCDATETIME())`.
- Status codes: slot conflict or insufficient stock is 409, invalid slot grid is 422, wrong role or owner is 403.

## Database rules

- T-SQL only. The project started on MySQL; ignore MySQL advice in old commits.
- `01_schema.sql` and `02_seed.sql` must stay safe to re-run: guard with `IF OBJECT_ID` / `COL_LENGTH` / `IF NOT EXISTS`, and use `CREATE OR ALTER` for triggers and views.
- A new column needs both the `CREATE TABLE` entry and a guarded `ALTER TABLE` for existing databases.
- `init_db.py` runs only `01` and `02`, and the tests run only `01`. A new `.sql` file must be wired into both.
- `total_amount` and `subtotal` are computed columns, and triggers maintain `service_amount`. Do not write to them.
- `OUTPUT INSERTED` fails on tables with triggers (error 334). Re-select the row, as `create_booking` does.
- Overlap triggers roll back the whole transaction and throw 50001.
- `UNIQUE` allows only one NULL in SQL Server. Use a filtered index for optional unique columns.
- Use `NVARCHAR` for text and `DECIMAL(12,2)` for money (VND). `day_of_week` is 0 = Sunday.

## Frontend rules

- The app has two modes: live API when there is a session token, and mock data (`lib/data.ts`) when offline. Keep both working.
- Call the backend only through `lib/api.ts`, and map responses there to the types in `lib/types.ts`.
- Booking rules are duplicated between frontend and backend. Change both sides together:
  - Quarter-hour starts, 1h to 3h long: `lib/booking.ts` (`SLOT_MINUTES`, `MIN_BOOKING_HOURS`, `MAX_BOOKING_HOURS`) and the matching constants in `backend/app/db/scheduling.py`.
  - Prices: `lib/booking.ts` (`PRIME_START_HOUR`, `PRIME_SURCHARGE`) and the `PRICING_RULES` rows seeded by `backend/sql/02_seed.sql`. The seed also has weekend rates (+10%, +25% from 17:00) that the frontend constants do not know. In live mode show the server's `price_per_hour`, not a price computed from the constants.
- "Today" and "now" use `APP_TIME_ZONE` (`Asia/Ho_Chi_Minh`, defined in `lib/booking.ts`) through `todayISOIn` / `nowHourIn` in `lib/format.ts`.
- Build map links only with `lib/maps.ts` and `MapLink`.
- Use the color tokens in `index.css` (`bg-surface`, `text-ink`, `bg-brand`). The theme is light only.
- Style: no semicolons, single quotes, 2-space indent.

## UI design

All frontend UI work (new screens, restyling, copy, layout, accessibility) follows the same written visual system, whichever agent or person does it. No design tool or skill is required.

- **Sources of truth, in order:**
  1. `frontend/DESIGN.md`: the visual system. Its YAML frontmatter holds the normative tokens (colors, type, radius, spacing, components); the prose holds the named rules and the Do's and Don'ts. Visual decisions follow it.
  2. `SPEC.md` sections 1.3 and 8: users, voice and product principles. Product and copy decisions follow it.
  3. `frontend/src/index.css` (`@theme` tokens) and `frontend/src/components/ui/`: the implementation. Use these tokens and primitives; never hard-code a hex value or a raw Tailwind color that has a token.
- **Before a UI edit,** read the `DESIGN.md` sections for what you touch (the component under "Components", plus "Colors" and its named rules).
- **Check your result** in the browser with `npm run dev`, at 1440×900 and 390×844, against the checklist at the end of `frontend/DESIGN.md`. Then run the usual frontend test, lint and build.
- **Keep the design docs in sync.** If you change a token in `index.css` or a shared primitive's look, update the `DESIGN.md` frontmatter and prose in the same commit. The frontmatter values must match `index.css`.
- **Do not redesign without the user asking.** A new look, a dark theme, or a different accent color is a redesign; refinements must keep the identity in `DESIGN.md`. A redesign the user asks for replaces `DESIGN.md` rather than patching it.

## Auth

With `CLERK_JWKS_URL` empty, authentication is disabled by default. For local development, explicitly set `DEV_AUTH_ENABLED=true` and set a random `DEV_AUTH_SECRET` of at least 32 bytes in `backend/.env`. The local dev endpoints sign users in **without checking a password**. Never deploy that mode. To use Clerk, configure `CLERK_JWKS_URL` and `CLERK_ISSUER` on the backend and `VITE_CLERK_PUBLISHABLE_KEY` on the frontend.

## Working alongside other agents

Several agents (Claude Code, Codex, Antigravity, ...) and people work on this repo, sometimes at the same time and on different machines. Your branch is your space; `main` is shared.

1. **Start from fresh `main`.** `git fetch` and branch from `origin/main`. Name the branch `<type>/<short-topic>`, for example `feat/recurring-bookings`.
2. **One task, one branch.** Never commit to `main` directly, and never commit to a branch you did not create. If another agent runs in the same checkout at the same time, work in your own `git worktree` (it needs its own `backend/.venv`, `frontend/node_modules` and `.env` files).
3. **Stay in scope.** Change only what your task needs. Do not reformat, rename or "clean up" files outside it; that is how parallel branches collide.
4. **Shared hot spots.** These files are touched by most tasks: `frontend/src/pages/Dashboard.tsx`, `frontend/src/lib/api.ts`, `frontend/src/lib/types.ts`, `backend/sql/01_schema.sql`, `backend/sql/02_seed.sql`, `backend/app/main.py`, `CURRENT.md`. Keep edits there small and additive, and merge `origin/main` into your branch before opening a PR.
5. **Finish with a PR, not a merge.** Run the checks from the Commands section, push your branch, and open a PR that says what changed, what you ran, and what you did not check. Merge only when the user asks. Never force-push a branch someone else uses, and never delete another branch.
6. **Leave a handoff.** For significant work, update `CURRENT.md`: fix any line your change made wrong, and add a dated entry under "Recent work" saying what was done, what is left, and what you did not check. Keep the file under about 100 lines by deleting the oldest entries; git history and the PRs keep them. On a merge conflict in `CURRENT.md`, keep both entries.
7. **Do not touch agents' local folders** (`.claude/`, `.agents/`, `.codex/`, `.opencode/`, `.agent/`). They are gitignored and machine-local. This includes your own tool's folder, unless the user asks.

## Git and docs

- Never commit `.env`. Add new variables to the matching `.env.example`.
- Commit messages use a type prefix: `feat:`, `fix:`, `refactor:`, `chore:`.
- `SPEC.md` is the functional spec and product context (users, what is built, principles, voice), `CURRENT.md` the current state, known issues and handoff notes.
- `frontend/DESIGN.md` holds the visual system; read it before UI work.
