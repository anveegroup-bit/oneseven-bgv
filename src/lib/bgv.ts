/**
 * Employee BGV rules: check packages, employment-history comparison (CV vs EPFO/UAN), risk score, verdict,
 * plain-words summary and bulk-upload cleaning. Pure functions, so they can be unit-tested and used anywhere.
 */
import { normalizeMobile } from "./mobile";

export type CheckType = "AADHAAR" | "PAN" | "FACE_MATCH" | "DRIVING_LICENCE" | "UAN_EMPLOYMENT" | "COURT" | "EDUCATION" | "ADDRESS" | "REFERENCE";
export type PackageKey = "INSTANT_ID" | "STANDARD" | "COMPREHENSIVE";
export type Verdict = "CLEAR" | "REVIEW" | "RED_FLAG";

export const CHECKS: Record<CheckType, { label: string; source: string; instant: boolean; group: "identity" | "employment" | "court" | "education" | "address" | "reference" }> = {
  AADHAAR: { label: "Aadhaar", source: "DigiLocker", instant: true, group: "identity" },
  PAN: { label: "PAN", source: "Income Tax records", instant: true, group: "identity" },
  FACE_MATCH: { label: "Face match", source: "Selfie vs ID photo", instant: true, group: "identity" },
  DRIVING_LICENCE: { label: "Driving licence", source: "Transport records", instant: true, group: "identity" },
  UAN_EMPLOYMENT: { label: "UAN employment", source: "EPFO records", instant: true, group: "employment" },
  COURT: { label: "Court records", source: "District & high courts", instant: true, group: "court" },
  EDUCATION: { label: "Education", source: "University / DigiLocker", instant: false, group: "education" },
  ADDRESS: { label: "Address", source: "Digital check · geo-tagged photo", instant: false, group: "address" },
  REFERENCE: { label: "Reference", source: "Former manager", instant: false, group: "reference" },
};

export const PACKAGES: Record<PackageKey, { name: string; hint: string; checks: CheckType[]; covers: string[] }> = {
  INSTANT_ID: {
    name: "Instant ID", hint: "Identity in under a minute",
    checks: ["AADHAAR", "PAN", "FACE_MATCH"],
    covers: ["Identity: Aadhaar via DigiLocker, PAN, face match"],
  },
  STANDARD: {
    name: "Standard", hint: "Most hires",
    checks: ["AADHAAR", "PAN", "FACE_MATCH", "UAN_EMPLOYMENT", "COURT", "EDUCATION", "ADDRESS"],
    covers: ["Identity: Aadhaar via DigiLocker, PAN, face match", "UAN employment history and court records", "Education and address"],
  },
  COMPREHENSIVE: {
    name: "Comprehensive", hint: "Senior and cash-handling roles",
    checks: ["AADHAAR", "PAN", "FACE_MATCH", "DRIVING_LICENCE", "UAN_EMPLOYMENT", "COURT", "EDUCATION", "ADDRESS", "REFERENCE"],
    covers: ["Everything in Standard", "Driving licence", "Reference from a former manager"],
  },
};

/** The checks a candidate gets: the package, plus a driving-licence check whenever they share a licence. */
export function checksFor(pkg: PackageKey, hasLicence: boolean): CheckType[] {
  const list = [...PACKAGES[pkg].checks];
  if (hasLicence && !list.includes("DRIVING_LICENCE") && pkg !== "INSTANT_ID") list.splice(3, 0, "DRIVING_LICENCE");
  return list;
}

// ───────────── Employment history ─────────────

export type Job = { employer: string; fromMonth: string; toMonth: string | null };
export type JobFinding = Job & { status: "MATCH" | "NOT_IN_CV" | "OVERLAP" | "DATES_DIFFER"; note?: string };

const SUFFIX = /\b(pvt|private|ltd|limited|llp|inc|co|company|india|the)\b/g;
export const employerKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(SUFFIX, " ").replace(/\s+/g, " ").trim();

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
const fmt = (i: number) => new Date(Math.floor(i / 12), i % 12, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
export const monthText = (m: string | null) => (m ? fmt(monthIndex(m)) : "Present");

/** Months two jobs have in common, or null. `now` closes open-ended jobs. */
export function overlap(a: Job, b: Job, now: string): [string, string] | null {
  const s = Math.max(monthIndex(a.fromMonth), monthIndex(b.fromMonth));
  const e = Math.min(monthIndex(a.toMonth ?? now), monthIndex(b.toMonth ?? now));
  if (s > e) return null;
  const m = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
  return [m(s), m(e)];
}

/**
 * Compares EPFO (UAN) records with the CV. One month of overlap at a job change is normal (PF for the last
 * and first month); two or more months paid by two employers is flagged as possible dual employment.
 */
export function compareEmployment(cv: Job[], epfo: Job[], now: string) {
  const findings: JobFinding[] = epfo.map((j) => {
    const c = cv.find((x) => employerKey(x.employer) === employerKey(j.employer));
    if (!c) return { ...j, status: "NOT_IN_CV" as const };
    const off = Math.abs(monthIndex(c.fromMonth) - monthIndex(j.fromMonth)) + Math.abs(monthIndex(c.toMonth ?? now) - monthIndex(j.toMonth ?? now));
    return { ...j, status: off <= 2 ? ("MATCH" as const) : ("DATES_DIFFER" as const) };
  });
  const flags: string[] = [];
  for (let i = 0; i < epfo.length; i++) {
    for (let k = i + 1; k < epfo.length; k++) {
      const o = overlap(epfo[i], epfo[k], now);
      if (!o || monthIndex(o[1]) - monthIndex(o[0]) < 1) continue;
      const inCv = (j: Job) => cv.some((x) => employerKey(x.employer) === employerKey(j.employer));
      const listed = [epfo[i], epfo[k]].filter(inCv).map((j) => j.employer);
      // Mark the record that disagrees with the CV; if both agree with it, mark both.
      const odd = [i, k].filter((idx) => findings[idx].status !== "MATCH");
      for (const idx of odd.length ? odd : [i, k]) findings[idx] = { ...findings[idx], status: "OVERLAP", note: `${monthText(o[0])}–${monthText(o[1])}` };
      flags.push(`Possible dual employment: PF was paid by two employers from ${monthText(o[0])} to ${monthText(o[1])}.${listed.length === 1 ? ` The CV lists only ${listed[0]} for this period.` : ""} Ask the candidate to explain before clearing.`);
    }
  }
  const missing = cv.filter((c) => !epfo.some((j) => employerKey(j.employer) === employerKey(c.employer)));
  for (const m of missing) flags.push(`No PF record for ${m.employer} (${monthText(m.fromMonth)}–${monthText(m.toMonth)}). Small firms may not be PF-registered: confirm with the employer.`);
  return { findings, flags, result: (flags.length ? "REVIEW" : "CLEAR") as Verdict };
}

// ───────────── Risk score and verdict ─────────────

export type ScoredCheck = { type: CheckType; result: Verdict | null; detail?: { matchPct?: number } | null };

/** 0–100. Each item to review adds 20, each red flag 65; a weak face match adds a little. */
export function riskScore(checks: ScoredCheck[]) {
  let score = 0;
  for (const c of checks) {
    if (c.result === "REVIEW") score += 20;
    if (c.result === "RED_FLAG") score += 65;
    if (c.type === "FACE_MATCH" && typeof c.detail?.matchPct === "number") score += Math.ceil((100 - c.detail.matchPct) / 2);
  }
  return Math.min(100, score);
}

export function riskLevel(score: number) {
  if (score <= 15) return "Low";
  if (score <= 40) return "Low–medium";
  if (score <= 60) return "Medium";
  return "High";
}

export function verdictOf(results: (Verdict | null)[]): Verdict {
  if (results.includes("RED_FLAG")) return "RED_FLAG";
  if (results.includes("REVIEW")) return "REVIEW";
  return "CLEAR";
}

export const VERDICT_LABEL: Record<Verdict, string> = { CLEAR: "Clear", REVIEW: "Needs review", RED_FLAG: "Red flag" };

/** The four rows of the report: identity & face match, court records, employment, education & address. */
export function reportRows(checks: { type: CheckType; result: Verdict | null }[]) {
  const rows: { label: string; types: CheckType[] }[] = [
    { label: "Identity & face match", types: ["AADHAAR", "PAN", "FACE_MATCH", "DRIVING_LICENCE"] },
    { label: "Court records", types: ["COURT"] },
    { label: "Employment", types: ["UAN_EMPLOYMENT", "REFERENCE"] },
    { label: "Education & address", types: ["EDUCATION", "ADDRESS"] },
  ];
  return rows
    .map((r) => ({ label: r.label, checks: checks.filter((c) => r.types.includes(c.type)) }))
    .filter((r) => r.checks.length)
    .map((r) => ({ label: r.label, result: r.checks.some((c) => !c.result) ? null : verdictOf(r.checks.map((c) => c.result)) }));
}

/** Plain-words summary written from the check results (used when no AI model is configured). */
export function summaryText(checks: { type: CheckType; result: Verdict | null; summary?: string | null }[], flags: string[]) {
  const name = (t: CheckType) => ({ AADHAAR: "identity", PAN: "PAN", FACE_MATCH: "face match", DRIVING_LICENCE: "licence", UAN_EMPLOYMENT: "employment", COURT: "court", EDUCATION: "education", ADDRESS: "address", REFERENCE: "reference" })[t];
  const clear = checks.filter((c) => c.result === "CLEAR").map((c) => name(c.type)).filter((v, i, a) => a.indexOf(v) === i);
  const issues = checks.filter((c) => c.result && c.result !== "CLEAR");
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const parts: string[] = [];
  if (clear.length) parts.push(`${list(clear).replace(/^./, (c) => c.toUpperCase())} ${clear.length === 1 ? "check is" : "checks are"} clear.`);
  for (const c of issues) parts.push(`${CHECKS[c.type].label}: ${c.summary ?? (c.result === "RED_FLAG" ? "red flag" : "needs review")}.`);
  if (flags.length) parts.push(flags[0]);
  if (!issues.length && !flags.length) parts.push("Nothing to review.");
  return parts.join(" ");
}

// ───────────── Durations ─────────────

/** "14 seconds", "18 min", "1 day 4 hours" */
export function duration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s} ${s === 1 ? "second" : "seconds"}`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"}`;
  const d = Math.floor(h / 24), rh = h % 24;
  return `${d} ${d === 1 ? "day" : "days"}${rh ? ` ${rh} ${rh === 1 ? "hour" : "hours"}` : ""}`;
}

// ───────────── Bulk upload ─────────────

export type BulkRow = { name: string; phone: string; email: string | null; role: string; joiningDate: Date | null };

const HEAD: Record<keyof BulkRow, string[]> = {
  name: ["name", "fullname", "candidate", "candidatename"],
  phone: ["mobile", "phone", "mobilenumber", "phonenumber", "whatsapp", "contact"],
  email: ["email", "emailid", "mail"],
  role: ["role", "designation", "position", "jobtitle"],
  joiningDate: ["joiningdate", "joining", "doj", "dateofjoining", "startdate"],
};

function parseDate(v: unknown): Date | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
  const s = String(v ?? "").trim();
  if (!s) return null;
  let m = /^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{4})$/.exec(s); // 05/01/2027 (Indian day-first)
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Reads spreadsheet rows (first row = headings). Repairs mobile numbers written with +91, 0, spaces or
 * dashes, merges duplicate candidates (same mobile), and lists rows that can't be used.
 */
export function cleanRows(rows: unknown[][]) {
  if (!rows.length) return { candidates: [] as BulkRow[], fixed: 0, skipped: [{ row: 1, reason: "The file is empty." }], rows: 0 };
  const head = rows[0].map((h) => String(h ?? "").toLowerCase().replace(/[^a-z]/g, ""));
  const col = Object.fromEntries(Object.entries(HEAD).map(([k, names]) => [k, head.findIndex((h) => names.includes(h))])) as Record<keyof BulkRow, number>;
  if (col.name < 0 || col.phone < 0) return { candidates: [], fixed: 0, skipped: [{ row: 1, reason: "The first row needs column names, including Name and Mobile." }], rows: 0 };
  const out: BulkRow[] = [];
  const seen = new Map<string, number>();
  const skipped: { row: number; reason: string }[] = [];
  let fixed = 0, count = 0;
  rows.slice(1).forEach((r, i) => {
    const rowNo = i + 2;
    const cell = (k: keyof BulkRow) => (col[k] >= 0 ? r[col[k]] : "");
    const name = String(cell("name") ?? "").replace(/\s+/g, " ").trim();
    const rawPhone = String(cell("phone") ?? "").trim();
    if (!name && !rawPhone) return;
    count++;
    if (!name) { skipped.push({ row: rowNo, reason: "Name is missing." }); return; }
    const phone = normalizeMobile(rawPhone);
    if (!phone) { skipped.push({ row: rowNo, reason: rawPhone ? `“${rawPhone}” isn't a valid mobile number.` : "Mobile number is missing." }); return; }
    if (rawPhone.replace(/\D/g, "") !== phone) fixed++;
    if (seen.has(phone)) { fixed++; return; }
    seen.set(phone, out.length);
    const email = String(cell("email") ?? "").trim().toLowerCase();
    out.push({ name, phone, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null, role: String(cell("role") ?? "").trim() || "—", joiningDate: parseDate(cell("joiningDate")) });
  });
  return { candidates: out, fixed, skipped, rows: count };
}
