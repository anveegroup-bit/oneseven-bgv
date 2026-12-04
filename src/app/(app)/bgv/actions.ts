"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Package, Prisma } from "@prisma/client";
import readXlsxFile from "read-excel-file/node";
import { db } from "@/lib/db";
import { audit } from "@/lib/auth";
import { act, ADMINS, DECIDERS, RECRUITERS, UserError, type ActionState } from "@/lib/act";
import { normalizeMobile, demoMode, formatMobile } from "@/lib/mobile";
import { sendMail, sendSms } from "@/lib/mailer";
import { appUrl } from "@/lib/app-url";
import { parseCsv } from "@/lib/csv-parse";
import { cleanRows, type BulkRow } from "@/lib/bgv";
import { CONSENT_VERSION, finishIfDone, newConsentCode, sendWebhook, startChecks } from "@/lib/bgv-db";

const LINK_DAYS = 7;
const PACKAGES = ["INSTANT_ID", "STANDARD", "COMPREHENSIVE"] as const;

/** Sends the consent link by SMS (and email if we have it). Returns whether an SMS provider took it. */
async function sendLink(c: { name: string; phone: string; email: string | null; code: string }, orgName: string, reminder = false) {
  const url = `${await appUrl()}/c/${c.code}`;
  const first = c.name.split(" ")[0];
  const text = reminder
    ? `Reminder from ${orgName}: ${first}, please complete your background verification so we can confirm your joining. It takes about 3 minutes: ${url}`
    : `${orgName}: Hi ${first}, please verify your profile for your new role. Share your documents from DigiLocker, take a selfie and sign consent (about 3 minutes): ${url}`;
  const sms = await sendSms(c.phone, text);
  if (c.email) await sendMail(c.email, reminder ? `Reminder: complete your background verification for ${orgName}` : `${orgName}: verify your profile`, `${text}\n\nThe link is valid for ${LINK_DAYS} days.`).catch(() => {});
  return sms;
}

const candidateSchema = z.object({
  name: z.string().trim().min(2, "Enter the candidate's full name.").max(80),
  phone: z.string().transform((v, ctx) => normalizeMobile(v) ?? (ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." }), z.NEVER)),
  email: z.string().trim().toLowerCase().email("Enter a valid email, or leave it empty.").or(z.literal("")).optional(),
  role: z.string().trim().min(2, "Enter the role they're joining as.").max(60),
  joiningDate: z.string().optional(),
  package: z.enum(PACKAGES),
});

export async function createCandidate(_: ActionState, fd: FormData) {
  let id = "";
  const r = await act(RECRUITERS, async (s) => {
    const p = candidateSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new UserError(p.error.issues[0].message);
    const d = p.data;
    const dup = await db.candidate.findFirst({ where: { organizationId: s.org.id, phone: d.phone, status: { in: ["INVITED", "CHECKING"] } } });
    if (dup) throw new UserError(`${dup.name} with this mobile already has checks in progress.`);
    const c = await db.candidate.create({
      data: {
        organizationId: s.org.id, name: d.name, phone: d.phone, email: d.email || null, role: d.role,
        joiningDate: d.joiningDate ? new Date(d.joiningDate) : null, package: d.package,
        code: newConsentCode(), linkExpiresAt: new Date(Date.now() + LINK_DAYS * 864e5), createdById: s.user.id, demo: demoMode(),
      },
    });
    await sendLink(c, s.org.name);
    await audit(s, "candidate.invite", "Candidate", c.id, { name: c.name, package: c.package });
    id = c.id;
  });
  if (id) redirect(`/bgv/candidates/${id}?sent=1`);
  return r;
}

export async function remindCandidate(id: string) {
  return act(RECRUITERS, async (s) => {
    const c = await db.candidate.findFirst({ where: { id, organizationId: s.org.id } });
    if (!c || c.status !== "INVITED") throw new UserError("This candidate has already responded.");
    const fresh = c.linkExpiresAt < new Date() ? { code: newConsentCode(), linkExpiresAt: new Date(Date.now() + LINK_DAYS * 864e5) } : {};
    const u = await db.candidate.update({ where: { id }, data: { ...fresh, remindedAt: new Date(), reminders: { increment: 1 } } });
    const sms = await sendLink(u, s.org.name, true);
    revalidatePath(`/bgv/candidates/${id}`);
    return { info: sms ? `Reminder sent to ${formatMobile(c.phone)}.` : "Reminder recorded. SMS isn't connected, so send it on WhatsApp too." };
  });
}

export async function cancelCandidate(id: string) {
  return act(RECRUITERS, async (s) => {
    const c = await db.candidate.findFirst({ where: { id, organizationId: s.org.id } });
    if (!c || c.status === "COMPLETED") throw new UserError("Completed checks can't be cancelled.");
    await db.candidate.update({ where: { id }, data: { status: "CANCELLED", linkExpiresAt: new Date() } });
    await audit(s, "candidate.cancel", "Candidate", id);
    revalidatePath(`/bgv/candidates/${id}`);
  });
}

const decisionSchema = z.object({ decision: z.enum(["CLEARED", "ON_HOLD", "NOT_CLEARED"]), note: z.string().trim().max(500).optional() });

/** HR's decision on a finished report. Clearing someone with items to review needs a note. */
export async function decideCandidate(id: string, _: ActionState, fd: FormData) {
  return act(DECIDERS, async (s) => {
    const p = decisionSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new UserError("Choose a decision.");
    const c = await db.candidate.findFirst({ where: { id, organizationId: s.org.id } });
    if (!c || c.status !== "COMPLETED") throw new UserError("Decide once every check is complete.");
    if (p.data.decision !== "CLEARED" || c.verdict !== "CLEAR") {
      if (!p.data.note || p.data.note.length < 5) throw new UserError("Add a short note on what you reviewed (it's kept in the report).");
    }
    await db.candidate.update({ where: { id }, data: { decision: p.data.decision, decisionNote: p.data.note || null, decidedById: s.user.id, decidedAt: new Date() } });
    await audit(s, "candidate.decide", "Candidate", id, { decision: p.data.decision });
    await sendWebhook(s.org.id, "candidate.decided", id).catch(() => {});
    revalidatePath(`/bgv/candidates/${id}`);
    return { info: "Decision saved." };
  });
}

const verifySchema = z.object({
  result: z.enum(["CLEAR", "REVIEW", "RED_FLAG"]),
  summary: z.string().trim().min(2, "Write what you found, e.g. “Verified with the university”.").max(200),
  evidence: z.string().trim().min(5, "Say how you verified it (who, which document or site).").max(500),
});

/** HR verifies a check by hand (no provider for it, or a re-check) and records the evidence. */
export async function verifyCheck(checkId: string, _: ActionState, fd: FormData) {
  return act(DECIDERS, async (s) => {
    const p = verifySchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new UserError(p.error.issues[0].message);
    const k = await db.check.findFirst({ where: { id: checkId, candidate: { organizationId: s.org.id } }, include: { candidate: true } });
    if (!k) throw new UserError("Check not found.");
    if (!k.candidate.consentAt) throw new UserError("The candidate hasn't given consent yet.");
    await db.check.update({
      where: { id: k.id },
      data: { status: "DONE", result: p.data.result, summary: p.data.summary, evidence: p.data.evidence, verifiedById: s.user.id, completedAt: new Date(), startedAt: k.startedAt ?? new Date() },
    });
    if (k.candidate.status === "COMPLETED") {
      await db.candidate.update({ where: { id: k.candidateId }, data: { status: "CHECKING" } }); // re-score with the new result
    }
    await finishIfDone(k.candidateId);
    await audit(s, "check.verify", "Check", k.id, { type: k.type, result: p.data.result });
    revalidatePath(`/bgv/candidates/${k.candidateId}`);
    revalidatePath("/bgv/checks");
    return { info: "Saved." };
  });
}

// ───────────── Bulk upload ─────────────

async function readSheet(file: File): Promise<unknown[][]> {
  const buf = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    try {
      return (await readXlsxFile(buf)) as unknown[][];
    } catch {
      throw new UserError("We couldn't read that Excel file. Save it as .xlsx or .csv and try again.");
    }
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) return parseCsv(buf.toString("utf8"));
  throw new UserError("Upload an Excel (.xlsx) or CSV file.");
}

export async function uploadBatch(_: ActionState, fd: FormData) {
  let id = "";
  const r = await act(RECRUITERS, async (s) => {
    const started = Date.now();
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Choose the spreadsheet of joiners.");
    if (file.size > 5_000_000) throw new UserError("The file is over 5 MB. Split it into smaller files.");
    const pkg = z.enum(PACKAGES).safeParse(fd.get("package"));
    if (!pkg.success) throw new UserError("Choose a package.");
    const cleaned = cleanRows(await readSheet(file));
    if (!cleaned.candidates.length) throw new UserError(cleaned.skipped[0]?.reason ?? "No candidates found in the file.");
    if (cleaned.candidates.length > 1000) throw new UserError("Up to 1,000 candidates per file.");
    const simulate = demoMode() && fd.get("simulate") === "on";
    const batch = await db.batch.create({
      data: { organizationId: s.org.id, fileName: file.name.slice(0, 120), package: pkg.data, rows: cleaned.rows, fixed: cleaned.fixed, skipped: cleaned.skipped, createdById: s.user.id },
    });
    const expires = new Date(Date.now() + LINK_DAYS * 864e5);
    let sent = 0;
    for (const row of cleaned.candidates) {
      const c = await db.candidate.create({
        data: {
          organizationId: s.org.id, batchId: batch.id, name: row.name, phone: row.phone, email: row.email, role: row.role,
          joiningDate: row.joiningDate, package: pkg.data, code: newConsentCode(), linkExpiresAt: expires, createdById: s.user.id, demo: demoMode(),
        },
      });
      if (simulate) await simulateConsent(c.id, row);
      else await sendLink(c, s.org.name);
      sent++;
    }
    await db.batch.update({ where: { id: batch.id }, data: { linksSent: sent, seconds: Math.max(1, Math.round((Date.now() - started) / 1000)) } });
    await audit(s, "batch.upload", "Batch", batch.id, { file: file.name, candidates: sent });
    id = batch.id;
  });
  if (id) redirect(`/bgv/bulk/${id}`);
  return r;
}

/** Demo only: acts as if the candidate opened the link and shared their documents. */
async function simulateConsent(candidateId: string, row: BulkRow) {
  const year = 2016 + (row.name.length % 6);
  await db.candidate.update({
    where: { id: candidateId },
    data: {
      consentAt: new Date(), consentIp: "demo", consentAgent: "demo", consentName: row.name, consentVersion: CONSENT_VERSION,
      digilocker: true, aadhaarLast4: String(1000 + (row.phone.charCodeAt(9) * 97) % 9000).slice(0, 4), pan: "DEMO" + row.phone.slice(-5) + "X",
      liveness: "PASSED", education: { degree: "B.Com", university: "University of Mumbai", year: String(year) },
      address: { line: "Demo address", city: "Mumbai", pincode: "400069" },
      employment: { create: [{ source: "CV", employer: "Previous Retail Co", fromMonth: `${year}-07`, toMonth: "2026-10" }, { source: "EPFO", employer: "Previous Retail Co", fromMonth: `${year}-07`, toMonth: "2026-10" }] },
    },
  });
  await startChecks(candidateId);
}

// ───────────── Integrations ─────────────

const settingsSchema = z.object({
  defaultPackage: z.enum(PACKAGES),
  webhookUrl: z.string().trim().url("Enter the full URL, starting with https://").refine((u) => u.startsWith("https://") || u.startsWith("http://localhost"), "Webhooks must use https://").or(z.literal("")),
});

export async function saveIntegrations(_: ActionState, fd: FormData) {
  return act(ADMINS, async (s) => {
    const p = settingsSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new UserError(p.error.issues[0].message);
    const cur = await db.bgvSettings.findUnique({ where: { organizationId: s.org.id } });
    const data: Prisma.BgvSettingsUncheckedCreateInput = {
      organizationId: s.org.id, defaultPackage: p.data.defaultPackage as Package, webhookUrl: p.data.webhookUrl || null,
      webhookSecret: cur?.webhookSecret ?? (p.data.webhookUrl ? `whsec_${randomBytes(24).toString("base64url")}` : null),
    };
    await db.bgvSettings.upsert({ where: { organizationId: s.org.id }, create: data, update: data });
    await audit(s, "settings.integrations", "BgvSettings", s.org.id);
    revalidatePath("/bgv/integrations");
    return { info: "Saved." };
  });
}

export async function rotateSecret() {
  return act(ADMINS, async (s) => {
    await db.bgvSettings.upsert({
      where: { organizationId: s.org.id },
      create: { organizationId: s.org.id, webhookSecret: `whsec_${randomBytes(24).toString("base64url")}` },
      update: { webhookSecret: `whsec_${randomBytes(24).toString("base64url")}` },
    });
    await audit(s, "settings.rotate_secret", "BgvSettings", s.org.id);
    revalidatePath("/bgv/integrations");
    return { info: "New signing secret created. Update it in your HRMS." };
  });
}

export async function testWebhook() {
  return act(ADMINS, async (s) => {
    const last = await db.candidate.findFirst({ where: { organizationId: s.org.id, status: "COMPLETED" }, orderBy: { completedAt: "desc" } });
    const r = await sendWebhook(s.org.id, "test", last?.id ?? null);
    if (!r.status) throw new UserError("Add a webhook URL first, or check that it's reachable.");
    return r.sent ? { info: `Delivered (HTTP ${r.status}).` } : { error: `Your endpoint answered HTTP ${r.status}.` };
  });
}
