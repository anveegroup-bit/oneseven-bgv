/* Tests invites, password reset and email-code sign-in. Run with the app on BASE_URL and SMTP_URL unset. */
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const B = process.env.BASE_URL || 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('PASS:', m); };
const lastMail = async (to) => (await db.outboundEmail.findFirst({ where: { to }, orderBy: { createdAt: 'desc' } }));

async function signIn(page, email, pw) {
  await page.goto(B + '/login');
  await page.fill('#email', email); await page.fill('#password', pw);
  await page.click('form button:has-text("Sign in")'); await page.waitForURL(B + '/bgv');
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const owner = await (await browser.newContext()).newPage();
  owner.on('pageerror', (e) => errors.push(e.message));
  await signIn(owner, 'demo@oneseven.local', 'demo12345');

  // ── Invite by email
  const inviteEmail = `new.agent.${Date.now()}@example.com`;
  await owner.goto(B + '/settings/team');
  await owner.fill('#email', inviteEmail); await owner.fill('#name', 'Neha Agent');
  await owner.selectOption('#role', 'AGENT');
  await owner.click('button:has-text("Send invitation")');
  await owner.getByText(`Invitation sent to ${inviteEmail}.`).waitFor();
  ok(await owner.getByRole('cell', { name: new RegExp(inviteEmail) }).isVisible(), 'invite shows as pending');
  const inviteMail = await lastMail(inviteEmail);
  const inviteLink = inviteMail.text.match(/https?:\/\/\S+\/invite\/\S+/)[0].replace(/^https?:\/\/[^/]+/, B);
  ok(!!inviteLink, 'invitation email contains a link');
  const agent = await (await browser.newContext()).newPage();
  await agent.goto(inviteLink);
  ok(await agent.getByRole('heading', { name: /Join FreshMart Retail Pvt Ltd/ }).isVisible(), 'invite page names the organisation');
  ok((await agent.inputValue('#name')) === 'Neha Agent', 'invite page pre-fills the name');
  await agent.fill('#password', 'agentpass1');
  await agent.click('button:has-text("Join FreshMart Retail Pvt Ltd")');
  await agent.waitForURL('**/bgv?notice=welcome');
  ok(await agent.getByText('Welcome to FreshMart Retail Pvt Ltd!').isVisible(), 'new member joins and is signed in');
  await agent.goto(inviteLink);
  ok(await agent.getByRole('heading', { name: 'Invitation expired' }).isVisible(), 'invite link only works once');
  await agent.goto(B + '/settings/team');
  ok((await agent.locator('#email').count()) === 0, 'agent cannot invite people');

  // ── Password reset
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(B + '/login'); await anon.click('text=Forgot password?'); await anon.waitForURL('**/forgot-password');
  await anon.fill('#email', inviteEmail); await anon.click('button:has-text("Send reset link")');
  await anon.getByText(/we've sent a link/).waitFor();
  const unknown = await (await browser.newContext()).newPage();
  await unknown.goto(B + '/forgot-password'); await unknown.fill('#email', 'nobody@example.com');
  await unknown.click('button:has-text("Send reset link")'); await unknown.getByText(/we've sent a link/).waitFor();
  ok(!(await lastMail('nobody@example.com')), 'unknown email gets the same message and no email is sent');
  const resetLink = (await lastMail(inviteEmail)).text.match(/https?:\/\/\S+\/reset-password\/\S+/)[0].replace(/^https?:\/\/[^/]+/, B);
  await anon.goto(resetLink);
  await anon.fill('#password', 'newpass123'); await anon.fill('#confirm', 'different1');
  await anon.click('button:has-text("Save password")');
  await anon.getByText("The two passwords don't match.").waitFor();
  ok(true, 'mismatched passwords are caught');
  await anon.fill('#password', 'newpass123'); await anon.fill('#confirm', 'newpass123');
  await anon.click('button:has-text("Save password")');
  await anon.waitForURL('**/bgv?notice=reset');
  ok(true, 'password reset signs the user in');
  await agent.goto(B + '/bgv');
  ok(agent.url().endsWith('/login'), 'reset signs out the old session');
  await signIn(agent, inviteEmail, 'newpass123');
  ok(true, 'new password works');
  await anon.goto(resetLink);
  ok(await anon.getByRole('heading', { name: 'Link expired' }).isVisible(), 'reset link only works once');

  // ── Email code sign-in
  const otp = await (await browser.newContext()).newPage();
  otp.on('pageerror', (e) => errors.push(e.message));
  await otp.goto(B + '/login'); await otp.click('text=Email me a sign-in code'); await otp.waitForURL('**/login/code');
  await otp.fill('#email', inviteEmail); await otp.click('button:has-text("Send code")');
  await otp.locator('#code').waitFor();
  const code = (await lastMail(inviteEmail)).subject.slice(0, 6);
  ok(/^\d{6}$/.test(code), 'code email is sent');
  const wrong = code === '000000' ? '111111' : '000000';
  await otp.fill('#code', wrong); await otp.click('button:has-text("Sign in")');
  await otp.getByText(/That code isn't right\. 4 tries left\./).waitFor();
  ok(true, 'wrong code is rejected with tries left');
  await otp.fill('#code', code); await otp.click('button:has-text("Sign in")');
  await otp.waitForURL(B + '/bgv');
  ok(true, 'correct code signs in');
  const otp2 = await (await browser.newContext()).newPage();
  await otp2.goto(B + '/login/code'); await otp2.fill('#email', inviteEmail); await otp2.click('button:has-text("Send code")');
  await otp2.locator('#code').waitFor();
  await otp2.fill('#code', code); await otp2.click('button:has-text("Sign in")');
  await otp2.getByText(/expired|isn't right/).waitFor();
  ok(true, 'a used code cannot be reused');

  // ── Change password from profile
  await agent.goto(B + '/settings/profile');
  await agent.fill('#current', 'wrongpass'); await agent.fill('#password', 'another123'); await agent.fill('#confirm', 'another123');
  await agent.click('button:has-text("Change password")');
  await agent.getByText('Current password is incorrect.').waitFor();
  await agent.fill('#current', 'newpass123'); await agent.fill('#password', 'another123'); await agent.fill('#confirm', 'another123');
  await agent.click('button:has-text("Change password")');
  await agent.getByText(/Password changed/).waitFor();
  ok(true, 'profile password change checks the current password');

  // ── Login rate limit
  const rl = await (await browser.newContext()).newPage();
  const lockEmail = `locked.${Date.now()}@example.com`;
  for (let i = 0; i < 9; i++) {
    await rl.goto(B + '/login'); await rl.fill('#email', lockEmail); await rl.fill('#password', 'bad' + i);
    await rl.click('form button:has-text("Sign in")'); await rl.locator('p[role=alert]').waitFor();
  }
  await rl.getByText(/Too many attempts/).waitFor({ timeout: 5000 });
  ok(true, 'repeated wrong passwords are rate limited');

  ok(errors.length === 0, 'no browser errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  await browser.close(); await db.$disconnect();
})().catch(async (e) => { console.error(e.message); await db.$disconnect(); process.exit(1); });
