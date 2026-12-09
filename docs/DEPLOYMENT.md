# Deployment readiness and remaining acceptance work

The repository contains a runnable local implementation. Local test success is not a claim that every non-functional SRS release gate has been met.

## Production configuration

1. Use a separate PostgreSQL database, Redis, private S3-compatible bucket and production secrets. Do not deploy the local database or demo accounts.
2. Set `ENVIRONMENT=production`, `SEED_DEMO=false`, `COOKIE_SECURE=true`, an HTTPS `FRONTEND_URL`, PostgreSQL `DATABASE_URL`, and `REDIS_URL`. Terminate HTTPS at a trusted reverse proxy. Keep API/database/Redis private.
3. Run Alembic migrations with a migration role. Use a restricted application database role; retain append-only audit and ledger protections.
4. Configure SMTP and run Celery worker and beat. Verify real signup, recovery, staff invitations, retry behavior and failed-delivery handling with test inboxes.
5. Set `STORAGE_BACKEND=s3`, the private bucket/endpoint/credentials, encryption and access policies. Configure ClamAV. Test clean, oversized, invalid and malicious uploads plus unauthorized downloads. Local files labelled `development_unscanned` are not production scan evidence.
6. Create the first owner after migration using `python -m app.bootstrap_admin --email owner@example.com --name 'Agency Owner'`. The CLI reads a password interactively; verify email and enroll MFA on first sign-in. Invite subsequent staff through the owner console.
7. Replace the demo payment instructions with verified agency bank/wallet instructions and versioned commission policy. Confirm commercial cancellation, replacement, refund and adjustment rules with the agency.
8. Build the frontend with the correct internal API URL. Docker Compose is a local development definition; its default password and `ENVIRONMENT=development` must not be reused as production configuration.

## Explicitly not enabled

- Automatic WhatsApp Business sending, inbound provider webhooks and payment gateway processing. MVP sharing copies public listing text; payment proofs are reviewed manually.
- A live LLM provider. Extraction is a conservative, editable English/Roman-Urdu/limited-Urdu rules fallback. Unknown values require human clarification. Ranking is deterministic and is not a probability of placement success.
- Full Urdu RTL screens, optional PostGIS distance calculations, offline data synchronization, advanced analytics and scheduled owner reports.
- Autonomous financial changes, automatic placement confirmation or automatic publication from extracted messages.

## Acceptance work before real users

- Agency approval of terms/privacy wording, exact consent practices, retention periods, safeguarding routes and data-rights procedures. The included policy pages are clearly labelled drafts.
- Real-device Safari/iOS/Android and screen-reader testing; automated desktop Chrome emulation is not equivalent to every device.
- A 100-concurrent-user load test with the SRS p95 target, external uptime monitoring, alerts, log retention and an incident/rollback runbook.
- Encrypted scheduled database/object-store backups and a staging restore drill. The stated RPO/RTO targets have not been certified.
- An independent security review covering object/region access, session/CSRF handling, invitation/MFA recovery, uploads, export injection and deployment configuration.
- Reconciliation against actual provider statements, dual-control adjustment policy, finance review of receipt format, and agency UAT sign-off.
- Requests currently represent one explicit tutor slot each. Grouped multi-slot requests, automatic document retention/deletion, richer meeting/rescheduling integrations and full assigned-coordinator CRM ownership remain incomplete. Reporting can filter by publishing coordinator; this is not a full staff workload assignment system.
- Bulk application shortlisting/rejection and date/area/subject/status report filters are implemented. Reports explicitly use request-creation or commission-creation cohorts, with current balances and lifetime credits for those cohorts. A provider statement cash-flow report by transaction date is separate acceptance work.

## Backup and rollback approach

Use `pg_dump` with encrypted storage and managed retention for production. Restore into a separate staging database first and verify row counts, balances, receipts and private document references. Do not overwrite the live database to test backups. Roll back application releases against compatible migrations; destructive Alembic downgrades are intentionally disabled.

## Useful references

- Next.js installation and runtime requirements: https://nextjs.org/docs/app/getting-started/installation
- FastAPI authentication guidance: https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/
- shadcn/ui installation: https://ui.shadcn.com/docs/installation/manual

The final deployment destination, domain, mail sender, WhatsApp account, payment provider and production credentials must be supplied and validated separately.
