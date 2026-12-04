"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, getSession, hashPassword, verifyPassword } from "@/lib/auth";
import { sendMail, sendSms } from "@/lib/mailer";
import { demoMode, normalizeMobile } from "@/lib/mobile";
import { appUrl } from "@/lib/app-url";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { newCode, newToken, safeEqualHex, sha256 } from "@/lib/tokens";

export type FormState = { error?: string; ok?: number; info?: string } | undefined;

const email = z.string().trim().toLowerCase().email("Enter a valid email address.");
const password = z.string().min(8, "Password must be at least 8 characters.").max(200);

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() ?? h.get("x-real-ip") ?? "local";
}

/** First organisation the user belongs to, for signing in. */
async function firstOrg(userId: string) {
  const m = await db.membership.findFirst({ where: { userId }, orderBy: { createdAt: "asc" } });
  return m?.organizationId ?? null;
}

// ───────────── Password sign-in ─────────────

const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password.") });

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const ip = await clientIp();
  const key = `login:${parsed.data.email}:${ip}`;
  const rl = rateLimit(key, 8, 15 * 60_000);
  if (!rl.ok) return { error: `Too many attempts. Try again in ${Math.ceil(rl.retryInSec / 60)} minutes, or reset your password.` };
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: "Email or password is incorrect." };
  }
  resetRateLimit(key);
  const org = await firstOrg(user.id);
  if (!org) return { error: "This account is not part of any organisation yet." };
  await createSession(user.id, org);
  redirect("/bgv");
}

const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name."),
  email,
  phone: z.string().trim().regex(/^[0-9+()\s-]{10,20}$/, "Enter a valid phone number.").optional().or(z.literal("")),
  organisation: z.string().trim().min(2, "Enter your organisation name."),
  password,
});

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!rateLimit(`signup:${await clientIp()}`, 10, 60 * 60_000).ok) return { error: "Too many sign-ups from this network. Try again later." };
  if (await db.user.findUnique({ where: { email: d.email } })) {
    return { error: "An account with this email already exists. Sign in instead." };
  }
  const passwordHash = await hashPassword(d.password);
  const { user, org } = await db.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: d.organisation } });
    const user = await tx.user.create({ data: { name: d.name, email: d.email, phone: d.phone || null, passwordHash } });
    await tx.membership.create({ data: { userId: user.id, organizationId: org.id, role: "OWNER" } });
    await tx.subscription.create({ data: { organizationId: org.id, appKey: "bgv", status: "TRIAL" } });
    return { user, org };
  });
  await createSession(user.id, org.id);
  redirect("/bgv");
}

export async function logout() {
  await destroySession();
  redirect("/welcome");
}

// ───────────── Email sign-in code (OTP) ─────────────

const CODE_TTL_MIN = 10;
const CODE_MAX_ATTEMPTS = 5;
const SAME_ANSWER = "If an account exists for that email, we've sent a 6-digit code. It expires in 10 minutes.";

export async function requestLoginCode(_: FormState, fd: FormData): Promise<FormState> {
  const p = email.safeParse(fd.get("email"));
  if (!p.success) return { error: p.error.issues[0].message };
  const ip = await clientIp();
  if (!rateLimit(`otp-send:${p.data}`, 3, 10 * 60_000).ok || !rateLimit(`otp-send-ip:${ip}`, 10, 10 * 60_000).ok) {
    return { error: "Too many codes requested. Wait a few minutes and try again." };
  }
  const user = await db.user.findUnique({ where: { email: p.data } });
  if (user && (await firstOrg(user.id))) {
    const code = newCode();
    await db.loginCode.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await db.loginCode.create({ data: { userId: user.id, codeHash: sha256(`${user.id}:${code}`), expiresAt: new Date(Date.now() + CODE_TTL_MIN * 60_000) } });
    await sendMail(
      user.email,
      `${code} is your oneSEVEN sign-in code`,
      `Hello ${user.name.split(" ")[0]},\n\nYour oneSEVEN sign-in code is ${code}.\nIt expires in ${CODE_TTL_MIN} minutes and can be used once.\n\nIf you didn't ask for this, you can ignore this email.\n\noneSEVEN Technologies`,
    );
  }
  // Same answer either way, so the form can't be used to check who has an account.
  return { ok: Date.now(), info: SAME_ANSWER };
}

export async function verifyLoginCode(_: FormState, fd: FormData): Promise<FormState> {
  const e = email.safeParse(fd.get("email"));
  const code = String(fd.get("code") ?? "").replace(/\s/g, "");
  if (!e.success) return { error: "Enter your email again." };
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from the email." };
  const user = await db.user.findUnique({ where: { email: e.data } });
  return checkCode(user, code);
}

// ───────────── Mobile number sign-in code (OTP) ─────────────

/** The account for a 10-digit mobile number (phone numbers are stored as typed, so compare normalised). */
async function userByMobile(mobile: string) {
  const candidates = await db.user.findMany({ where: { phone: { contains: mobile.slice(-4) } }, orderBy: { createdAt: "asc" }, take: 50 });
  return candidates.find((u) => normalizeMobile(u.phone) === mobile) ?? null;
}

export async function requestPhoneCode(_: FormState, fd: FormData): Promise<FormState> {
  const mobile = normalizeMobile(String(fd.get("mobile") ?? ""));
  if (!mobile) return { error: "Enter your 10-digit mobile number." };
  const ip = await clientIp();
  if (!rateLimit(`otp-send:m:${mobile}`, 3, 10 * 60_000).ok || !rateLimit(`otp-send-ip:${ip}`, 10, 10 * 60_000).ok) {
    return { error: "Too many codes requested. Wait a few minutes and try again." };
  }
  const user = await userByMobile(mobile);
  let hint = "";
  if (user && (await firstOrg(user.id))) {
    const code = newCode();
    await db.loginCode.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await db.loginCode.create({ data: { userId: user.id, codeHash: sha256(`${user.id}:${code}`), expiresAt: new Date(Date.now() + CODE_TTL_MIN * 60_000) } });
    const text = `${code} is your oneSEVEN Employee BGV sign-in code. It expires in ${CODE_TTL_MIN} minutes. Don't share it with anyone.`;
    try {
      const bySms = await sendSms(mobile, text);
      // Until an SMS provider is connected, the code also goes to the account's email.
      if (!bySms) await sendMail(user.email, `${code} is your oneSEVEN sign-in code`, `Hello ${user.name.split(" ")[0]},\n\n${text}\n\noneSEVEN Technologies`);
    } catch (e) {
      return { error: e instanceof Error ? e.message : "We couldn't send the code. Try again." };
    }
    // Demo site only: the seeded demo accounts have no real phone or inbox, so show their code.
    if (demoMode() && user.email.endsWith("@oneseven.local")) hint = ` Demo account code: ${code}`;
  }
  return { ok: Date.now(), info: `If this number is registered, we've sent a 6-digit code by SMS${process.env.SMS_WEBHOOK_URL ? "" : " (and to the account's email)"}.${hint}` };
}

export async function verifyPhoneCode(_: FormState, fd: FormData): Promise<FormState> {
  const mobile = normalizeMobile(String(fd.get("mobile") ?? ""));
  const code = String(fd.get("code") ?? "").replace(/\s/g, "");
  if (!mobile) return { error: "Enter your mobile number again." };
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };
  if (!rateLimit(`otp-verify-ip:${await clientIp()}`, 30, 10 * 60_000).ok) return { error: "Too many attempts. Wait a few minutes." };
  const user = await userByMobile(mobile);
  return checkCode(user, code);
}

/** Shared by email and mobile code sign-in. */
async function checkCode(user: { id: string } | null, code: string): Promise<FormState> {
  const rec = user
    ? await db.loginCode.findFirst({ where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } })
    : null;
  if (!user || !rec) return { error: "That code has expired. Request a new one." };
  if (rec.attempts >= CODE_MAX_ATTEMPTS) return { error: "Too many wrong codes. Request a new one." };
  if (!safeEqualHex(rec.codeHash, sha256(`${user.id}:${code}`))) {
    await db.loginCode.update({ where: { id: rec.id }, data: { attempts: { increment: 1 } } });
    const left = CODE_MAX_ATTEMPTS - rec.attempts - 1;
    return { error: left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Request a new one." };
  }
  await db.loginCode.update({ where: { id: rec.id }, data: { usedAt: new Date() } });
  const org = await firstOrg(user.id);
  if (!org) return { error: "This account is not part of any organisation yet." };
  await createSession(user.id, org);
  redirect("/bgv");
}

// ───────────── Password reset ─────────────

const RESET_TTL_MIN = 60;

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const p = email.safeParse(fd.get("email"));
  if (!p.success) return { error: p.error.issues[0].message };
  if (!rateLimit(`reset:${p.data}`, 3, 30 * 60_000).ok || !rateLimit(`reset-ip:${await clientIp()}`, 10, 30 * 60_000).ok) {
    return { error: "Too many requests. Wait a few minutes and try again." };
  }
  const user = await db.user.findUnique({ where: { email: p.data } });
  if (user) {
    const token = newToken();
    await db.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await db.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MIN * 60_000) } });
    const link = `${await appUrl()}/reset-password/${token}`;
    await sendMail(
      user.email,
      "Reset your oneSEVEN password",
      `Hello ${user.name.split(" ")[0]},\n\nUse this link to choose a new password. It expires in 1 hour and works once:\n${link}\n\nIf you didn't ask for this, ignore this email. Your password won't change.\n\noneSEVEN Technologies`,
    );
  }
  return { ok: Date.now(), info: "If an account exists for that email, we've sent a link to reset the password. It expires in 1 hour." };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const pw = password.safeParse(fd.get("password"));
  if (!pw.success) return { error: pw.error.issues[0].message };
  if (fd.get("password") !== fd.get("confirm")) return { error: "The two passwords don't match." };
  const rec = await db.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) return { error: "This link has expired. Ask for a new one." };
  await db.$transaction([
    db.user.update({ where: { id: rec.userId }, data: { passwordHash: await hashPassword(pw.data) } }),
    db.passwordReset.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    db.session.deleteMany({ where: { userId: rec.userId } }), // sign out everywhere
  ]);
  const org = await firstOrg(rec.userId);
  if (org) await createSession(rec.userId, org);
  redirect(org ? "/bgv?notice=reset" : "/login");
}

// ───────────── Accept invite ─────────────

export async function acceptInvite(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const inv = await db.invite.findUnique({ where: { tokenHash: sha256(token) } });
  if (!inv || inv.acceptedAt || inv.expiresAt < new Date()) return { error: "This invitation has expired or was already used." };
  const existing = await db.user.findUnique({ where: { email: inv.email } });
  let userId: string;
  if (existing) {
    // Someone who already has a oneSEVEN login proves it with their password (or is already signed in as them).
    const s = await getSession();
    const ok = s?.user.id === existing.id || (await verifyPassword(String(fd.get("password") ?? ""), existing.passwordHash));
    if (!ok) return { error: "Password is incorrect." };
    userId = existing.id;
  } else {
    const name = z.string().trim().min(2, "Enter your full name.").safeParse(fd.get("name"));
    if (!name.success) return { error: name.error.issues[0].message };
    const pw = password.safeParse(fd.get("password"));
    if (!pw.success) return { error: pw.error.issues[0].message };
    const u = await db.user.create({ data: { name: name.data, email: inv.email, passwordHash: await hashPassword(pw.data) } });
    userId = u.id;
  }
  await db.$transaction([
    db.membership.upsert({
      where: { userId_organizationId: { userId, organizationId: inv.organizationId } },
      create: { userId, organizationId: inv.organizationId, role: inv.role },
      update: {},
    }),
    db.invite.update({ where: { id: inv.id }, data: { acceptedAt: new Date() } }),
    db.auditLog.create({ data: { organizationId: inv.organizationId, userId, action: "invite.accept", entity: "user", entityId: userId } }),
  ]);
  await createSession(userId, inv.organizationId);
  redirect("/bgv?notice=welcome");
}
