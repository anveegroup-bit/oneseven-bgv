import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import type { Candidate, Check, CheckType, EmploymentRecord, Prisma } from "@prisma/client";
import { db } from "./db";
import { CHECKS, checksFor, compareEmployment, riskScore, summaryText, verdictOf, type Job, type Verdict } from "./bgv";
import { aiSummary } from "./ai-summary";

/**
 * Where check results come from:
 *  - demo:   DEMO_MODE=1. Results are simulated (and marked "simulated"); instant checks finish in seconds.
 *  - relay:  BGV_PROVIDER_URL is set. We POST {type, candidate data} to it; your relay calls the
 *            verification partner (DigiLocker / NSDL / EPFO / eCourts …) and returns {result, summary, detail}.
 *  - manual: neither. Checks wait in the "Checks" queue for HR to verify and record the evidence.
 */
export const providerMode = (): "demo" | "relay" | "manual" =>
  process.env.DEMO_MODE === "1" ? "demo" : process.env.BGV_PROVIDER_URL ? "relay" : "manual";

export const newConsentCode = () => randomBytes(18).toString("base64url");

type Outcome = { result: Verdict; summary: string; detail?: Prisma.InputJsonValue; seconds: number };
type CandidateFull = Candidate & { employment: EmploymentRecord[] };

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const jobs = (c: CandidateFull, source: string): Job[] =>
  c.employment.filter((e) => e.source === source).map((e) => ({ employer: e.employer, fromMonth: e.fromMonth, toMonth: e.toMonth }));

/** Simulated results for the demo site. Deterministic per candidate so pages don't flicker. */
function demoOutcome(type: CheckType, c: CandidateFull): Outcome {
  const h = hash(c.id + type);
  switch (type) {
    case "AADHAAR": return { result: "CLEAR", summary: "Verified", seconds: 3 };
    case "PAN": return { result: "CLEAR", summary: "Valid · linked to Aadhaar", seconds: 3 };
    case "FACE_MATCH": {
      const pct = 92 + (h % 8);
      return { result: "CLEAR", summary: `${pct}% match`, detail: { matchPct: pct }, seconds: 4 };
    }
    case "DRIVING_LICENCE": return { result: "CLEAR", summary: `Valid till ${2030 + (h % 8)}`, seconds: 4 };
    case "UAN_EMPLOYMENT": {
      const cv = jobs(c, "CV");
      const epfo = jobs(c, "EPFO");
      const cmp = compareEmployment(cv, epfo, ym(new Date()));
      return {
        result: cmp.result,
        summary: epfo.length ? `${epfo.length} ${epfo.length === 1 ? "employer" : "employers"} found` : "No PF history (first job)",
        detail: { findings: cmp.findings, flags: cmp.flags } as Prisma.InputJsonValue,
        seconds: 5,
      };
    }
    case "COURT": return { result: "CLEAR", summary: "No cases found", seconds: 7 };
    case "EDUCATION": {
      const e = (c.education ?? {}) as { degree?: string; university?: string; year?: string };
      return { result: "CLEAR", summary: e.degree ? `${e.degree} ${e.year ?? ""}, ${e.university ?? ""} · verified`.replace(/\s+,/, ",") : "Verified", seconds: 20 };
    }
    case "ADDRESS": {
      const a = (c.address ?? {}) as { line?: string; city?: string };
      return { result: "CLEAR", summary: `${a.line ? a.line.split(",")[0] : "Address"} · geo-tagged photo matches`, seconds: 25 };
    }
    case "REFERENCE": {
      const r = (c.reference ?? {}) as { name?: string; designation?: string; company?: string };
      return { result: "CLEAR", summary: r.name ? `${r.name}, ${r.designation ?? "manager"} at ${r.company ?? "previous employer"} · positive` : "Positive", seconds: 30 };
    }
  }
}

/** Calls the verification relay. Any failure leaves the check for HR to verify by hand. */
async function relayOutcome(type: CheckType, c: CandidateFull): Promise<Omit<Outcome, "seconds"> | null> {
  const url = process.env.BGV_PROVIDER_URL;
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", ...(process.env.BGV_PROVIDER_TOKEN ? { authorization: `Bearer ${process.env.BGV_PROVIDER_TOKEN}` } : {}) },
      body: JSON.stringify({
        type,
        candidate: {
          name: c.name, dob: c.dob, pan: c.pan, aadhaarLast4: c.aadhaarLast4, dlNumber: c.dlNumber, uan: c.uan,
          education: c.education, address: c.address, reference: c.reference, consentAt: c.consentAt, consentVersion: c.consentVersion,
          cv: jobs(c, "CV"),
        },
      }),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { result?: string; summary?: string; detail?: Prisma.InputJsonValue };
    if (j.result !== "CLEAR" && j.result !== "REVIEW" && j.result !== "RED_FLAG") return null;
    return { result: j.result, summary: String(j.summary ?? "").slice(0, 200) || "Checked", detail: j.detail };
  } catch {
    return null;
  }
}

/** After consent: creates the package's checks and runs them through the provider. */
export async function startChecks(candidateId: string, now = new Date()) {
  const c = await db.candidate.findUniqueOrThrow({ where: { id: candidateId }, include: { employment: true } });
  const types = checksFor(c.package, !!c.dlNumber);
  const mode = c.demo ? "demo" : providerMode();
  for (const type of types) {
    const base = { candidateId: c.id, type, source: CHECKS[type].source, startedAt: now, demo: mode === "demo" };
    let data: Omit<Prisma.CheckUncheckedCreateInput, "candidateId" | "type" | "source">;
    if (mode === "demo") {
      const o = demoOutcome(type, c);
      data = { ...base, status: "RUNNING", result: o.result, summary: o.summary, detail: o.detail, completedAt: new Date(now.getTime() + o.seconds * 1000) };
    } else {
      const o = mode === "relay" ? await relayOutcome(type, c) : null;
      data = o
        ? { ...base, status: "DONE", result: o.result, summary: o.summary, detail: o.detail, completedAt: new Date() }
        : { ...base, status: "MANUAL", summary: "Waiting for HR to verify" };
    }
    await db.check.upsert({ where: { candidateId_type: { candidateId: c.id, type } }, create: { ...base, ...data }, update: data });
  }
  await db.candidate.update({ where: { id: c.id }, data: { status: "CHECKING" } });
  if (mode !== "demo") await finishIfDone(c.id);
}

/** Demo checks finish on their own clock: mark the ones whose time has come as done, then finish candidates. */
export async function settle(orgId: string, now = new Date()) {
  const due = await db.check.findMany({
    where: { status: "RUNNING", completedAt: { lte: now }, candidate: { organizationId: orgId } },
    select: { id: true, candidateId: true },
  });
  if (!due.length) return;
  await db.check.updateMany({ where: { id: { in: due.map((d) => d.id) } }, data: { status: "DONE" } });
  for (const id of new Set(due.map((d) => d.candidateId))) await finishIfDone(id);
}

/** Visible state of a check: a RUNNING demo check doesn't show its result until its time is up. */
export const isDone = (c: Pick<Check, "status" | "completedAt">, now = new Date()) =>
  c.status === "DONE" || (c.status === "RUNNING" && !!c.completedAt && c.completedAt <= now);

/** When every check has a result: score, verdict, summary, webhook. */
export async function finishIfDone(candidateId: string) {
  const c = await db.candidate.findUniqueOrThrow({ where: { id: candidateId }, include: { checks: true } });
  if (c.status === "COMPLETED" || c.status === "CANCELLED") return;
  if (!c.checks.length || c.checks.some((k) => k.status !== "DONE" || !k.result)) return;
  const scored = c.checks.map((k) => ({ type: k.type, result: k.result, summary: k.summary, detail: k.detail as { matchPct?: number; flags?: string[] } | null }));
  const flags = scored.flatMap((k) => k.detail?.flags ?? []);
  const score = riskScore(scored);
  const verdict = verdictOf(scored.map((k) => k.result));
  let summary = summaryText(scored, flags);
  let byAi = false;
  const ai = await aiSummary(scored, flags, score);
  if (ai) { summary = ai; byAi = true; }
  const completedAt = c.checks.reduce((m, k) => (k.completedAt && k.completedAt > m ? k.completedAt : m), new Date(0));
  await db.candidate.update({ where: { id: c.id }, data: { status: "COMPLETED", riskScore: score, verdict, summary, summaryByAi: byAi, completedAt } });
  await sendWebhook(c.organizationId, "candidate.completed", c.id).catch(() => {});
}

/** Signed webhook: X-OneSeven-Signature: sha256=<HMAC of the raw body with your secret>. */
export async function sendWebhook(orgId: string, event: string, candidateId: string | null) {
  const s = await db.bgvSettings.findUnique({ where: { organizationId: orgId } });
  if (!s?.webhookUrl || !s.webhookSecret) return { sent: false, status: 0 };
  const c = candidateId ? await db.candidate.findUnique({ where: { id: candidateId }, include: { checks: true } }) : null;
  const body = JSON.stringify({
    event,
    sentAt: new Date().toISOString(),
    candidate: c && {
      id: c.id, name: c.name, phone: c.phone, email: c.email, role: c.role, joiningDate: c.joiningDate, package: c.package,
      status: c.status, riskScore: c.riskScore, verdict: c.verdict, decision: c.decision, summary: c.summary, completedAt: c.completedAt,
      checks: c.checks.map((k) => ({ type: k.type, status: k.status, result: k.result, summary: k.summary, completedAt: k.completedAt })),
    },
  });
  const sig = createHmac("sha256", s.webhookSecret).update(body).digest("hex");
  const res = await fetch(s.webhookUrl, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { "content-type": "application/json", "x-oneseven-event": event, "x-oneseven-signature": `sha256=${sig}` },
    body,
  }).catch(() => null);
  return { sent: !!res?.ok, status: res?.status ?? 0 };
}

export const consentText = (orgName: string) =>
  `I authorise ${orgName} and its verification partners to verify my identity, employment, education, address, court records and references for employment purposes, using the documents and details I share here and authorised public sources. I understand why each is needed, that my data will be used only for this verification and kept only as long as required, and that I can withdraw consent by writing to ${orgName}.`;
export const CONSENT_VERSION = "2026-12-v1";

export const statusLabel = (c: Pick<Candidate, "status" | "verdict">) =>
  c.status === "INVITED" ? "Awaiting candidate" : c.status === "CHECKING" ? "Checks running" : c.status === "CANCELLED" ? "Cancelled" : c.verdict === "RED_FLAG" ? "Red flag" : c.verdict === "REVIEW" ? "Needs review" : "Clear";

export const verdictChip = (v: Verdict | null | undefined) => (v === "CLEAR" ? "chip-ok" : v === "REVIEW" ? "chip-wait" : v === "RED_FLAG" ? "chip-bad" : "chip-muted");
