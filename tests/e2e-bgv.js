/* The Employee BGV journey from the website video. Run against a fresh seed with DEMO_MODE=1:
   BASE_URL=http://localhost:3200 node tests/e2e-bgv.js   (SHOTS=dir saves screenshots) */
const http = require('node:http');
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const B = process.env.BASE_URL || 'http://localhost:3000';
const SHOTS = process.env.SHOTS;
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('PASS:', m); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };

// 1×1 PNG for the selfie.
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf00000301010018dd8db00000000049454e44ae426082', 'hex');

async function signIn(page, email) {
  await page.goto(B + '/login');
  await page.fill('#email', email); await page.fill('#password', 'demo12345');
  await page.click('form button:has-text("Sign in")'); await page.waitForURL(B + '/bgv');
}

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const errors = [];
  const ctx = () => browser.newContext({ viewport: { width: 1360, height: 900 } });
  const hr = await (await ctx()).newPage();
  hr.on('pageerror', (e) => errors.push(e.message));

  // ── Dashboard
  await signIn(hr, 'rahul@oneseven.local');
  ok(await hr.getByRole('heading', { name: /Background checks · December/ }).isVisible(), 'dashboard: Background checks · December');
  const tiles = await hr.locator('section[aria-label="This month"]').innerText();
  ok(/Checks this month[\s\S]*vs November/.test(tiles), 'dashboard compares with November');
  ok(/done in under 1 minute/.test(tiles) && /Average turnaround/.test(tiles), 'dashboard shows instant % and turnaround');
  const results = await hr.locator('section[aria-labelledby="results"]').innerText();
  ok(/Needs review\s*1[56]/.test(results) && /Red flags\s*4/.test(results) && /Awaiting candidate\s*11/.test(results), 'dashboard counts clear / review / red / awaiting');
  ok(await hr.getByRole('img', { name: /Checks started per day/ }).isVisible(), 'checks-per-day chart');
  await shot(hr, '01-dashboard');

  // ── Rohan from the video: UAN overlap, score 22
  await hr.goto(B + '/bgv/candidates?q=Rohan');
  await hr.getByRole('link', { name: 'Rohan Mehta' }).click();
  await hr.getByRole('heading', { name: 'Instant checks' }).waitFor();
  const instant = await hr.locator('section[aria-labelledby="instant"]').innerText();
  ok(/Aadhaar[\s\S]*Verified/.test(instant) && /Valid · linked to Aadhaar/.test(instant) && /97% match/.test(instant) && /Valid till 2034/.test(instant), 'Rohan: Aadhaar, PAN, face match, licence');
  ok(/3 employers found/.test(instant) && /No cases found/.test(instant), 'Rohan: UAN and court');
  ok(/6 checks done in 14 seconds/.test(instant), '6 checks done in 14 seconds');
  const uan = await hr.locator('section[aria-labelledby="uan"]').innerText();
  ok(/QuickServe Foods[\s\S]*Overlap/.test(uan) && /Possible dual employment/.test(uan) && /Sent to HR for review/.test(uan), 'UAN history flags the overlap for HR');
  ok(await hr.getByText('All checks complete in 1 day 4 hours.').isVisible(), 'all checks complete in 1 day 4 hours');
  ok(await hr.getByText(/Priya Nair, Store Head at UrbanCart/).first().isVisible(), 'reference from UrbanCart');
  ok(await hr.getByText('An HR manager decides once the report is ready.').isVisible(), 'recruiter cannot decide');
  await shot(hr, '03-rohan-checks');
  await hr.getByRole('link', { name: 'View report' }).click();
  const report = await hr.locator('article').innerText();
  ok(/Risk score\s*22/.test(report) && /Low–medium · 1 item to review/.test(report), 'report: 22, low–medium, 1 item to review');
  ok(/Employment\s*Review/.test(report) && /Identity & face match\s*Clear/.test(report), 'report rows');
  ok(await hr.getByRole('button', { name: 'Download PDF' }).isVisible(), 'report can be saved as PDF');
  await shot(hr, '04-report');

  // ── New candidate → consent link
  await hr.goto(B + '/bgv/candidates/new');
  await hr.fill('#name', 'Meera Joshi'); await hr.fill('#phone', '+91 98200 31499'); await hr.fill('#role', 'Cashier');
  await hr.fill('#jd', '2027-01-05');
  await hr.check('input[name=package][value=COMPREHENSIVE]');
  await shot(hr, '02-new-candidate');
  await hr.click('button:has-text("Send consent link")');
  await hr.waitForURL(/\/bgv\/candidates\/[^/]+\?sent=1/);
  ok(await hr.getByText(/Consent link sent to \+91 98200 31499/).isVisible(), 'consent link sent');
  const link = (await hr.inputValue('input[readonly]')).replace(/^https?:\/\/[^/]+/, B);
  ok(/\/c\/[\w-]{20,}$/.test(link), 'unguessable consent link');
  const sms = await db.outboundEmail.findFirst({ where: { to: 'sms:+919820031499' }, orderBy: { createdAt: 'desc' } });
  ok(sms && sms.text.includes('/c/'), 'SMS with the link is recorded (no SMS provider configured)');
  await hr.click('button:has-text("Send reminder")');
  await hr.getByText(/Reminder (sent|recorded)/).waitFor();
  ok(true, 'reminder can be sent');
  const candidateUrl = hr.url().replace(/\?.*$/, '');

  // ── Candidate on their phone
  const phone = await (await browser.newContext({ ...require('playwright').devices['Pixel 7'] })).newPage();
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto(link);
  ok(await phone.getByRole('heading', { name: 'Meera, verify your profile' }).isVisible(), 'candidate: “Meera, verify your profile”');
  ok(await phone.getByText('Share from DigiLocker').isVisible(), 'DigiLocker share');
  await phone.setInputFiles('input[name=selfie]', { name: 'selfie.png', mimeType: 'image/png', buffer: PNG });
  await phone.fill('#uan', '100912345678');
  await phone.fill('#j0', 'DailyBasket'); await phone.fill('#j0f', '2021-04'); await phone.fill('#j0t', '2026-10');
  await phone.fill('#deg', 'B.Com'); await phone.fill('#uni', 'University of Mumbai'); await phone.fill('#yr', '2020');
  await phone.fill('#rn', 'Sunil Rao'); await phone.fill('#rp', '9820012345'); await phone.fill('#rc', 'DailyBasket'); await phone.fill('#rd', 'Store Head');
  await phone.fill('#ad', '12, Gokul Dham, Goregaon East'); await phone.fill('#ct', 'Mumbai'); await phone.fill('#pc', '400063');
  await phone.fill('#sig', 'Meera Joshi');
  await phone.click('button:has-text("Submit")');
  await phone.getByText('Tick the box to give consent.').waitFor({ timeout: 8000 }).catch(async (e) => { console.log('ALERT:', await phone.getByRole('alert').allInnerTexts(), await phone.locator('form').evaluate((f) => [...f.querySelectorAll(':invalid')].map((x) => x.name))); throw e; });
  ok(await phone.inputValue('#deg') === 'B.Com', 'consent must be ticked; answers are kept');
  await phone.check('input[name=agree]');
  await shot(phone, '05-candidate-consent');
  await phone.click('button:has-text("Submit")');
  await phone.getByRole('heading', { name: /Thanks, Meera/ }).waitFor().catch(async (e) => { console.log('ALERT:', await phone.getByRole('alert').allInnerTexts()); throw e; });
  ok(true, 'candidate submits and sees confirmation');
  await phone.goto(link);
  ok(await phone.getByRole('heading', { name: /Thanks, Meera/ }).isVisible(), 'link cannot be reused to change answers');

  // ── Instant checks run (Running → Done)
  await hr.bringToFront(); // the page refreshes itself only while visible
  await hr.goto(candidateUrl);
  await hr.getByText('Running').first().waitFor({ timeout: 5000 });
  ok(true, 'checks show Running');
  await hr.getByText(/6 checks done in \d+ seconds$/).waitFor({ timeout: 20000 }).catch(async (e) => { console.log(await hr.locator('main').innerText()); throw e; });
  ok(true, 'instant checks finish within seconds');
  await shot(hr, '06-instant-checks');
  await hr.getByText(/All checks complete in/).waitFor({ timeout: 60000 });
  ok(await hr.getByRole('link', { name: 'View report' }).isVisible(), 'report ready once every check is done');
  const c = await db.candidate.findFirst({ where: { name: 'Meera Joshi' } });
  ok(c.consentName === 'Meera Joshi' && c.consentVersion && c.consentIp && c.selfie && !c.pan, 'consent recorded with time, IP, version and selfie');

  // ── HR manager decides
  const mgr = await (await ctx()).newPage();
  await mgr.bringToFront();
  await signIn(mgr, 'priya@oneseven.local');
  await mgr.goto(B + '/bgv/checks');
  ok(await mgr.getByRole('link', { name: 'Rohan Mehta' }).isVisible(), 'Rohan waits in HR review queue');
  await mgr.getByRole('link', { name: 'Rohan Mehta' }).click();
  await mgr.check('input[name=decision][value=CLEARED]');
  await mgr.click('button:has-text("Save decision")');
  await mgr.getByText(/Add a short note/).waitFor();
  ok(true, 'clearing a flagged report needs a note');
  await mgr.fill('#note', 'Weekend part-time role at QuickServe while at UrbanCart; confirmed with offer letter.');
  await mgr.click('button:has-text("Save decision")');
  await mgr.getByText('Decision saved.').waitFor();
  ok(await mgr.getByText(/Cleared to join ·/).isVisible(), 'decision saved');

  // ── Bulk upload: fixes mobiles, merges duplicates, skips bad rows
  const csv = 'Name,Mobile,Email,Role,Joining date\nAsha Pawar,+91 98200-11111,asha@example.com,Cashier,05/01/2027\nVijay More,09820011112,,Store Associate,05/01/2027\nVijay More,9820011112,,Store Associate,05/01/2027\nNo Phone,,,,\nBad Number,12345,,Cashier,\nLeela Nair,98200 11113,,Delivery Lead,2027-01-05\n';
  await hr.bringToFront();
  await hr.goto(B + '/bgv/bulk');
  await hr.setInputFiles('#file', { name: 'joiners_test.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await hr.click('button:has-text("Upload and send links")');
  await hr.waitForURL(/\/bgv\/bulk\/[^/]+$/);
  const stats = await hr.locator('section[aria-label="Upload"]').innerText();
  ok(/Rows read\s*6/.test(stats) && /3 fixed/.test(stats), 'bulk: rows read; +91 and 0 prefixes repaired and the duplicate merged (3 fixed)');
  ok(/Consent links sent\s*3\/3/.test(stats), 'bulk: links sent 3/3');
  ok(await hr.getByText('2 rows skipped').isVisible(), 'bulk: bad rows listed');
  await hr.getByText(/Instant results in$/).waitFor({ timeout: 20000 });
  ok(/Checks started\s*21/.test(await hr.locator('section[aria-label="Upload"]').innerText()), 'bulk: demo consent starts 7 checks each');
  const dl = await Promise.all([hr.waitForEvent('download'), hr.click('text=Download results (CSV)')]);
  const out = fs.readFileSync(await dl[0].path(), 'utf8');
  ok(out.includes('Asha Pawar') && out.includes('Risk score'), 'bulk: results CSV');
  await hr.goto(B + '/bgv/bulk');
  await hr.getByRole('link', { name: 'joiners_december.xlsx' }).click();
  const big = await hr.locator('section[aria-label="Results"]').innerText();
  ok(/Clear\s*231/.test(big) && /Needs review\s*15/.test(big) && /Red flags\s*4/.test(big), 'joiners_december.xlsx: 231 / 15 / 4');
  const tbl = await hr.locator('table').innerText();
  ok(/Kavya Iyer\s*Store Associate\s*71\s*Red flag/.test(tbl) && /Rohan Mehta\s*Store Manager\s*22\s*Review/.test(tbl), 'batch table: Kavya 71 red flag, Rohan 22 review');
  await shot(hr, '07-bulk-results');

  // ── Integrations: signed webhook
  let received = null;
  const server = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { received = { body: b, sig: req.headers['x-oneseven-signature'] }; res.end('ok'); }); });
  await new Promise((r) => server.listen(4555, r));
  const owner = await (await ctx()).newPage();
  await signIn(owner, 'demo@oneseven.local');
  await owner.goto(B + '/bgv/integrations');
  await owner.fill('#url', 'http://localhost:4555/hook');
  await owner.click('button:has-text("Save")');
  await owner.getByText('Signing secret').waitFor();
  const secret = await owner.locator('code').first().innerText();
  await owner.click('button:has-text("Send a test")');
  await owner.getByText(/Delivered \(HTTP 200\)/).waitFor();
  ok(received && received.sig === 'sha256=' + createHmac('sha256', secret).update(received.body).digest('hex'), 'webhook is signed with HMAC-SHA256');
  await shot(owner, '08-integrations');
  server.close();

  // ── Security basics
  const anon = await (await ctx()).newPage();
  const r1 = await anon.request.get(B + '/api/cron/reminders');
  ok(r1.status() === 401, 'reminder cron needs the secret');
  const r2 = await anon.request.get(candidateUrl + '/selfie');
  ok(r2.status() === 404, 'selfie is not public');
  const r3 = await anon.request.get(B + '/c/not-a-real-code');
  ok(r3.status() === 404, 'unknown consent link is 404');

  ok(errors.length === 0, 'no browser errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  await db.$disconnect();
  console.log('All BGV checks passed.');
})().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
