# TutorConnect PK

A responsive tuition agency application based on the supplied SRS and Stitch screens. The public site and tutor, guardian and staff workspaces use the same navy/indigo identity.

## Run on this Windows machine

Start Docker Desktop and wait for its engine to be ready. In PowerShell:

```powershell
cd 'D:\Digital-tution system'
.\start-local.ps1
```

Open **http://localhost:3000**. API documentation is at **http://localhost:8000/docs**. The startup script starts this project's PostgreSQL and Redis containers, migrates the database, and launches the API and web app in the background.

For a production frontend build on your local machine:

```powershell
.\stop-local.ps1
.\start-local.ps1 -Production
```

`-Production` changes the frontend build mode only. The backend deliberately remains in **development mode** with fictional demo users. It is not a deployment command.

On another Windows machine, install Node.js 22+ and Python 3.11, then run `start-local.ps1 -Install`. The included `.env.example` provides a SQLite quick-start fallback; use PostgreSQL or Docker Compose for stack integration and concurrency testing.

## Demo accounts

All seeded accounts use **`DemoPass!2026`**. These are fictional, local-only credentials.

| Account | Email | Access |
|---|---|---|
| Tutor | `tutor@tutorconnect.pk` | Approved tutor, applications, active assignments and commissions |
| Guardian | `parent@tutorconnect.pk` | Students, requests, candidates, demos and placements |
| Owner | `admin@tutorconnect.pk` | All regional operations and administration |
| Coordinator | `coordinator@tutorconnect.pk` | Lahore operations |
| Finance | `finance@tutorconnect.pk` | Lahore and Islamabad financial review |
| Verification | `verification@tutorconnect.pk` | Identity and credential review |
| Pending tutor | `pending@tutorconnect.pk` | Verification-required application state |

Staff sign-in requires MFA. Generate the current **demo** authenticator code:

```powershell
cd 'D:\Digital-tution system\backend'
.\.venv\Scripts\python.exe -m app.demo_mfa
```

On the sign-in page, expand **Agency staff? Enter your authenticator code**, enter the code immediately, and sign in. The code rotates every 30 seconds. This helper refuses non-development environments and non-demo accounts. Real staff enroll their own authenticator.

## Stack

- Next.js App Router, React, TypeScript, Tailwind CSS and shadcn-style Radix components.
- FastAPI, Pydantic, SQLAlchemy and Alembic.
- PostgreSQL 17; integer paisa arithmetic, transactional writes and unique constraints for placement and financial integrity.
- Redis and Celery worker/beat with a transactional notification outbox.
- Private local storage for development; S3-compatible storage and ClamAV scanning hooks for production.
- Pytest integration tests, Playwright browser tests, axe accessibility checks and GitHub Actions.

## Implemented workflows

Public landing, tutor directory, filtered/paginated opportunity search and detailed terms; tutor/parent registration, verification, recovery, secure cookie sessions and staff MFA; tutor profiles and document upload/review; guardian student records and request intake/editing; regional publication controls; applications and shortlisting; explainable deterministic matching and conservative message extraction; demo scheduling and responses; offer acceptance by both parties, staff confirmation and start confirmation; one-time 50% commission snapshots, proof upload, partial payments, idempotent verification, downloadable receipts, independent adjustment approval and ledger history; private contact authorization; support, safety and replacement cases; follow-ups and moderated placement feedback; notifications, reporting/CSV exports, scoped staff invitations, catalogs, policies and audit history.

Bulk application review includes explicit confirmation and atomic updates. Reports include region, area, subject, status, publishing coordinator and date filters, with filter metadata in CSV exports.

Read [the local testing guide](docs/LOCAL_TESTING.md) for a complete manual walkthrough and test commands. Read [deployment readiness](docs/DEPLOYMENT.md) for remaining SRS gaps, production setup and release gates. The core local pilot is implemented; this repository is not a certification that every mandatory SRS requirement has been met.

## Repository

```text
frontend/src/app/          Public, authentication and portal routes
frontend/src/components/  Reusable UI and domain screens
frontend/tests/           Browser journeys and responsive checks
backend/app/              Auth, marketplace, placement, finance and operations modules
backend/migrations/       Database migrations and immutable audit/ledger triggers
backend/tests/            Isolated API business-rule and access-control tests
compose.yaml              Web, API, PostgreSQL, Redis, worker, beat and optional ClamAV
docs/                     Local acceptance guide and deployment notes
```

## Stop

```powershell
cd 'D:\Digital-tution system'
.\stop-local.ps1
docker compose stop db redis
```

Stopping containers preserves the database volume. Do not use `docker compose down -v` unless you deliberately want to erase your local database.

## Integration boundaries

Local development displays verification codes instead of delivering real email/SMS. SMTP must be configured and workers started for production email. WhatsApp group sharing is staff-driven by copying a public listing summary; automatic WhatsApp delivery, payment gateways and provider-backed LLM extraction are not enabled. Intake uses an explicitly labelled deterministic fallback. Urdu communication preference is stored; the complete RTL interface is not implemented. PostGIS distance calculations are optional and are not active. See `docs/DEPLOYMENT.md` for other production acceptance limits.
