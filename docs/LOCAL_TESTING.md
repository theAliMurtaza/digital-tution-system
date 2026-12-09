# Local testing before deployment

## 1. Start the system

1. Open Docker Desktop and wait for the engine to run.
2. Open PowerShell and run:

```powershell
cd 'D:\Digital-tution system'
.\start-local.ps1
```

3. Visit http://localhost:3000. Use this hostname consistently so your session cookie stays on the same origin.
4. Check http://localhost:8000/health and http://localhost:8000/docs.

If ports 3000 or 8000 are already in use by this app, run `.\stop-local.ps1` first. Startup logs are in `.tmp/api-error.log` and `.tmp/web-error.log`.

## 2. Test each account separately

Use separate browser profiles or sign out between roles. All demo passwords are `DemoPass!2026`. Start with `parent@tutorconnect.pk`, `tutor@tutorconnect.pk` and `admin@tutorconnect.pk`.

For staff MFA, run the following immediately before signing in:

```powershell
cd 'D:\Digital-tution system\backend'
.\.venv\Scripts\python.exe -m app.demo_mfa
```

Expand the staff authenticator field on sign-in and enter the printed code. For another demo staff account, append `--email finance@tutorconnect.pk` or the desired seeded email.

## 3. Manual acceptance journey

### Public and account flows

- Open the landing page, switch the parent/tutor how-it-works tabs, expand FAQs and browse tutors.
- Search opportunities by subject/area; filter Lahore versus Islamabad, select curriculum and change sorting.
- Open a listing. Check its fee, schedule, default commission explanation and approximate area. No parent phone or exact address should be shown.
- Register a new guardian with a unique email, a `+92` phone number and a password of at least 10 characters. Use the local verification code shown on the verification page. Refresh that page and finish verification.
- Sign out and use **Forgot password** with this new test account. Verify the reset code and sign in with the changed password.

### Guardian request → tutor application → placement

1. As the guardian, add a student and submit a tuition request. Supply grade, curriculum, subjects, area, private address, days, exact time range and fee.
2. Expect status **Review**. Edit it and confirm the changes persist after refresh.
3. As admin, open **Tuitions**, review the request, and publish it.
4. Sign in as `tutor@tutorconnect.pk`. Open the new listing and apply. Applying twice must be rejected, and applying creates no commission.
5. As admin, shortlist the application. Schedule a future demo, or create an offer after checking the tutor's existing schedule. The seeded tutor already teaches most evenings; use an unoccupied time or a new approved test tutor.
6. As tutor and guardian, accept the demo or request a different time. Staff can cancel the old demo and schedule a replacement. Overlapping tutor demos must be rejected.
7. As admin, create an offer with monthly fee **PKR 25,000** and today's or a past start date. The offer must show **PKR 12,500** one-time commission at the default policy.
8. Accept the offer as both tutor and guardian. Staff confirmation must stay unavailable until both accept.
9. As admin, confirm the placement. No commission should exist yet. Confirm that the tuition actually started and record a reason; one commission obligation should now exist.
10. Repeat or refresh the action. It must not create a second placement or commission.
11. Contact details should remain hidden until staff chooses **Authorize contact** and records consent and purpose.

### Financial review

1. As tutor, open **Commissions & payments**, expand the ledger, and read the payment instructions. The demo has no real payment destination: do not transfer money.
2. Upload a fictional PDF/PNG/JPEG proof for **PKR 5,000**, with a unique transaction reference. Balance must remain **PKR 12,500** pending review.
3. As finance/admin, view the proof and record the reconciliation evidence. Verify only the fictional transaction for this local test.
4. The remaining balance must become **PKR 7,500**. Repeating verification must not credit it again.
5. Download the receipt and verify payer, amount, method, transaction and assignment reference.
6. A repeated transaction reference must be rejected. A proof exceeding the remaining balance must be rejected for reconciliation.
7. Request an adjustment as finance. The same officer cannot approve it. Sign in as admin to approve and confirm a separate ledger entry appears; original entries remain.

### Verification, support and privacy

- As `pending@tutorconnect.pk`, attempt to apply: verification is required.
- Upload fictional identity and qualification evidence in **My profile**. As verification officer, review both documents, record reasons, then approve the tutor. Rejected documents can be resubmitted.
- Create a replacement case for an active placement. Confirm the case is linked, the placement changes status, and the original commission remains traceable. Contact disclosure is disabled while replacement is pending.
- Create a Safety case. It must be restricted from ordinary coordinators and visible to authorized managers/owner.
- Test follow-up creation and failed-contact/completion outcomes as admin.
- Submit placement feedback as guardian. Private comments must not be exposed to the tutor. Staff must moderate the rating before tutor visibility.
- Sign in as the Lahore coordinator. Islamabad records and reports must be denied.
- Open Notifications and mark items read. Change messaging preferences and confirm they survive refresh.
- Export the report CSV and compare financial totals with the ledger.
- As admin, select applications in **Application pipeline**, choose **Shortlist selected** or **Reject selected**, review the confirmation, enter a reason and confirm. Every selected record gets its own history. A changed status or an out-of-region record rejects the entire batch without partial changes.
- In **Reports & insights**, apply area, subject, request status, publishing coordinator and date filters. Compare request-creation versus commission-creation date bases. Balances are current, and the displayed note explains the cohort totals. The CSV must retain active filters and its generation timestamp.

## 4. Responsive and accessibility checks

Use browser DevTools responsive mode at **360 × 800**, **768 × 1024**, and **1440 × 1000**. Check the landing page, registration, opportunity detail, dashboard, tuition cards, request form, payment dialog and calendar.

Confirm there is no horizontal page scrolling, mobile navigation opens/closes, forms remain usable, dialogs fit the screen, labels are readable, and buttons can be reached with Tab. Press Escape to close dialogs and confirm focus returns to the trigger. Automated checks do not replace real Safari/iPhone/Android and screen-reader testing.

## 5. Run automated checks

Backend tests use an isolated database. Never point `TEST_DATABASE_URL` at your application database.

```powershell
cd 'D:\Digital-tution system\backend'
.\.venv\Scripts\python.exe -m pytest -q
```

This defaults to a disposable SQLite test file. For PostgreSQL:

```powershell
cd 'D:\Digital-tution system'
docker compose up -d --wait db redis
docker compose exec -T db createdb -U tutorconnect tutorconnect_test
cd backend
$env:TEST_DATABASE_URL='postgresql+psycopg://tutorconnect:local-development-only@127.0.0.1:55432/tutorconnect_test'
.\.venv\Scripts\python.exe -m pytest -q
Remove-Item Env:TEST_DATABASE_URL
```

Skip `createdb` if that test database already exists. The tests reset only their test schema.

With the local application running and Google Chrome installed:

```powershell
cd 'D:\Digital-tution system\frontend'
npm.cmd run typecheck
npm.cmd run test:e2e
```

Playwright covers desktop/tablet/mobile journeys. It creates fictional local test accounts and requests. The HTML report is `frontend/playwright-report/index.html`. Screenshots and traces are in `frontend/test-results`.

Before testing the optimized frontend, stop the app and run `start-local.ps1 -Production` from the project root. This builds first and then serves the standalone frontend.

## 6. Common problems

| Symptom | What to do |
|---|---|
| Docker engine unavailable | Open Docker Desktop, wait for the engine, rerun startup. |
| Port 3000/8000 already in use | Run `stop-local.ps1`. If another application owns the port, stop or reconfigure that application yourself. |
| Incorrect staff MFA code | Generate a new code and enter it immediately. Ensure the Windows clock is correct. |
| Account session expired | Sign in again; sessions last 12 hours. |
| Verification email is not delivered locally | Use the clearly labelled development code. Production requires SMTP and a running worker. |
| Apply is denied | Use an approved tutor account, an open listing and a listing without an existing application from this tutor. |
| Offer conflicts with existing schedule | Use another time/day or another tutor. Do not bypass the conflict. |
| Upload remains quarantined in production | Configure and verify ClamAV. Quarantined files cannot be downloaded or approved. |
| Rate-limit message during repeated tests | Allow the limit window to expire; do not disable production protections. |
| Data seems missing after switching hosts | Use `localhost:3000` consistently. `127.0.0.1` has a separate browser cookie scope. |

After the manual journey passes, use the deployment readiness document before exposing the app to real users.
