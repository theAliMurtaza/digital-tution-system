# Local validation — 8 December 2026

Project: `D:\Digital-tution system`

The core local pilot is runnable and tested. This is not a declaration that every mandatory SRS requirement or production release gate is complete.

| Check | Result |
|---|---|
| PostgreSQL integration suite | 19 passed |
| New staff workflow tests with SQLite | 2 passed |
| Next.js optimized build and TypeScript validation | Passed |
| Playwright browser journeys | 14 passed; 4 intentionally skipped |
| Viewports | Desktop 1440 × 1000; tablet 768 × 1024; mobile 360 × 800 |
| Public landing accessibility scan | No serious or critical axe violations in tested WCAG tags |
| Windows start/stop/restart | Passed; both app ports released by stop script |
| API health | Healthy, development environment |

The four browser skips are the duplicate tablet/mobile runs of full staff operations and registration/recovery. Those run on desktop. Public browsing, tutor navigation, parent request creation, staff bulk-review controls, report filtering and CSV downloads run at all three viewport sizes. Desktop, mobile assignment and report screenshots were also inspected.

The API tests cover ownership and regional access, private listing fields and documents, staff MFA/CSRF, duplicate application protection, offer acceptance and start-triggered commissions, integer money calculations, partial payments and retries, independent adjustments, replacement privacy, moderated feedback, follow-ups, eligibility/schedule filtering, atomic bulk review and scoped report exports. API tests reset a separate `tutorconnect_test` database; browser tests create fictional records in the local application database.

One non-failing Starlette/httpx deprecation warning remains in the Python test run. The demo authenticator uses a publicly documented sample secret and can print a key-length warning; real staff enrollment generates a fresh secret. Demo accounts must not be used in production.

## Changes completed during local validation

- Corrected registration and recovery navigation and verification-state persistence.
- Fixed accessible form-label associations.
- Tightened matching eligibility and excluded incompatible or already-applied listings from recommendations before pagination.
- Removed past demos from upcoming dashboard items.
- Added placement feedback and follow-up workflows.
- Added atomic, confirmed bulk application review with individual audit events.
- Added report filters, grouped counts, overdue/adjustment totals, generation time and safe CSV filter metadata.
- Added first-owner setup and development staff-code helpers.
- Fixed Windows process tracking and child-process shutdown.

## Remaining scope and release gates

See `DEPLOYMENT.md` for details. Grouped multi-slot requests, automatic retention/deletion and full assigned-coordinator CRM ownership are not complete. Reports identify the publishing coordinator, not a full workload owner. Provider-statement cash-flow reports, live provider integrations, full Urdu RTL and richer meeting integrations are also outside the current implementation.

Production additionally needs approved agency policies, real provider configuration, TLS/secrets/storage/scanning setup, backup/restore testing, load testing, independent security review, real-device/browser and screen-reader acceptance, and agency UAT sign-off. Automated Chrome viewport tests do not certify every device or full WCAG 2.2 AA compliance.

No production deployment was performed. The local app is left running for acceptance testing at http://localhost:3000.
