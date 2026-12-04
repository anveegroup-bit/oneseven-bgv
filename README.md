# oneSEVEN Employee BGV

Background verification for Indian employers: instant ID, employment, education, address and court checks for one candidate or hundreds, with the candidate's consent. A standalone oneSEVEN app with its own login, team and database.

## What it does (as in the website video)

- **Dashboard · "Background checks · December":** checks this month vs last month, % of instant checks done in under a minute, average turnaround (consent to full report), checks per day, and Clear / Needs review / Red flags / Awaiting candidate.
- **New candidate:** name, mobile, role, joining date and a package — *Instant ID* (Aadhaar, PAN, face match), *Standard* (+ UAN employment, court, education, address) or *Comprehensive* (+ driving licence, reference). **Send consent link** texts (and emails) an unguessable link valid for 7 days; it can also be sent on WhatsApp. Reminders go out daily, up to 3 times.
- **Candidate page (`/c/<link>`, no login, phone-first):** "Rohan, verify your profile" — share from DigiLocker, selfie with liveness check, UAN and work history, education, address with location, reference, and a signed digital consent (typed name, time, IP, device and consent version are stored). Only the last 4 Aadhaar digits are ever kept.
- **Instant checks:** Check / Source / Result / Time, updating live from *Running* to *Done* ("6 checks done in 14 seconds").
- **UAN employment history:** EPFO records compared with the CV. Two or more months of PF from two employers is flagged as possible dual employment and **sent to HR for review**; CV employers with no PF record are flagged too.
- **Education, address, reference**, then "All checks complete in 1 day 4 hours".
- **Report:** risk score (0–100, Low → High), items to review, a plain-words summary, Identity & face match / Court records / Employment / Education & address, full check details and consent record. **Download PDF** (print to PDF). An HR manager records the decision (Cleared / On hold / Not cleared); clearing a flagged report needs a note.
- **Bulk checks:** upload `joiners_december.xlsx` (.xlsx or .csv). Mobiles written with +91/0 are repaired, duplicates merged, bad rows listed; every consent link is sent. Results page: rows, fixes, links sent, checks started, time taken, Clear / Needs review / Red flags, and a CSV of results.
- **Checks:** HR's queue of reports to review and checks to verify by hand (with evidence).
- **Reports:** by month, by check and by package; CSV of every candidate.
- **Integrations:** signed webhook (`X-OneSeven-Signature: sha256=HMAC`) to your HRMS and Payroll when a report completes or HR decides; test button and secret rotation.
- **Roles:** Owner/Admin (settings), Manager = HR manager (decides, verifies), Agent = recruiter (adds candidates, uploads, reminds), Viewer.

Scoring (in `src/lib/bgv.ts`, unit-tested): each item to review +20, each red flag +65, plus half the face-match shortfall. Rohan in the video: UAN overlap (+20) and a 97% face match (+2) = 22, Low–medium.

## Run it locally

Requires Node 22 and PostgreSQL 16.

```bash
cp .env.example .env          # set DATABASE_URL
npm install
npm run db:migrate
DEMO_MODE=1 npm run db:seed   # optional demo data
DEMO_MODE=1 npm run dev       # http://localhost:3000
```

Demo company *FreshMart Retail Pvt Ltd*, Mumbai (password `demo12345` for all): `demo@oneseven.local` (owner), `priya@oneseven.local` (HR manager), `rahul@oneseven.local` (recruiter). Mobile sign-in: 98220 12345 … 12347. Includes Rohan Mehta (score 22, UAN overlap to review), the `joiners_december.xlsx` upload of 250 (231 clear, 15 to review, 4 red flags), November's checks for comparison, and candidates still to respond. All demo results are marked "simulated".

## Settings (`.env`)

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `APP_URL` | Public address used in consent links and emails |
| `SMTP_URL`, `MAIL_FROM` | Email delivery. Empty = emails are stored in the `OutboundEmail` table |
| `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN` | SMS for consent links, reminders and OTPs: we POST `{"to","text"}`. Empty = logged only (send on WhatsApp from the candidate page) |
| `BGV_PROVIDER_URL`, `BGV_PROVIDER_TOKEN` | Your verification partner relay (see below) |
| `CRON_SECRET` | Protects `/api/cron/reminders` (daily via `vercel.json`) |
| `BGV_AI_SUMMARY`, `ANTHROPIC_API_KEY` | Optional: Claude writes the report summary. Only check results are sent — no name, phone, PAN, Aadhaar or address. Off by default |
| `DEMO_MODE` | `1` on the demo site only: check results, DigiLocker, liveness and SMS are simulated. Never for real candidates |

## Where check results come from

1. **Demo** (`DEMO_MODE=1`): simulated, clearly labelled.
2. **Partner relay** (`BGV_PROVIDER_URL`): for each check we POST `{type, candidate}` and expect `{result: "CLEAR"|"REVIEW"|"RED_FLAG", summary, detail}`. For UAN, return `detail.findings`/`detail.flags` (or the EPFO jobs, compared with `compareEmployment`).
3. **Manual** (neither set): checks wait in **Checks** for HR to verify and record the evidence. The app is usable this way today.

## Tests

```bash
npm run test:unit                 # packages, CV vs EPFO comparison, risk score, report rows, bulk cleaning
node tests/e2e-bgv.js             # the video journey; app with DEMO_MODE=1, demo data freshly seeded
node tests/e2e-features.js        # invites, password reset, email codes
```

## Deploy

`render.yaml` (Render Blueprint) or Vercel with a Neon database — `scripts/vercel-build.sh` migrates and seeds during the build. `/api/health` reports status. See `docs/DEPLOY.md`.

## Needs partners (not included yet)

Real automated checks need licensed sources; until connected the app runs them as manual checks:

- **DigiLocker** sharing (Aadhaar/PAN documents) needs a DigiLocker requester partner.
- **PAN, driving licence, UAN/EPFO, court records** need a KYC/BGV provider (via `BGV_PROVIDER_URL`).
- **Face match and liveness** need a face-verification provider; today the selfie is stored and HR compares.
- **Address visits, education and references** need a field/verification partner, or HR verifies by hand.
- **WhatsApp messages** from your business number need a WhatsApp Business API provider; today the app opens WhatsApp with the message ready.

Checks run only with the candidate's consent, using authorised sources, in line with India's Digital Personal Data Protection Act, 2023.
