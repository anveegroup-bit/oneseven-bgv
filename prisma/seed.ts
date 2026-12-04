/* oneSEVEN Employee BGV demo data: run with `npm run db:seed`.
   Logins (password demo12345): demo@oneseven.local (Owner), priya@ (HR manager: decides), rahul@ (Recruiter).
   Mobile sign-in: 98220 12345 … 12347. Matches the website video: Rohan Mehta (score 22, UAN overlap to review)
   and the joiners_december.xlsx upload of 250 (231 clear, 15 to review, 4 red flags). Everything is marked demo. */
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaClient, type CheckType, type Package, type Prisma, type Verdict } from "@prisma/client";
import bcrypt from "bcryptjs";
import { CHECKS, checksFor, compareEmployment, riskScore, summaryText, verdictOf, type Job } from "../src/lib/bgv";

const db = new PrismaClient();
const DEMO_EMAILS = ["demo@oneseven.local", "priya@oneseven.local", "rahul@oneseven.local"];
const CONSENT_VERSION = "2026-12-v1";

// Deterministic randomness so the demo looks the same every time.
let seed = 17;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const between = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const at = (y: number, m: number, d: number, h = 10, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);
const plus = (d: Date, sec: number) => new Date(d.getTime() + sec * 1000);
const code = () => randomBytes(18).toString("base64url");

const FIRST = ["Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan", "Krishna", "Ishaan", "Shaurya", "Atharv", "Advik", "Pranav", "Advait", "Dhruv", "Kabir", "Ritvik", "Aniket", "Rahul", "Saanvi", "Ananya", "Aadhya", "Diya", "Pari", "Myra", "Anika", "Navya", "Kiara", "Riya", "Pooja", "Neha", "Sakshi", "Snehal", "Prachi", "Mansi", "Tanvi", "Shruti", "Farhan", "Imran", "Zoya", "Ayesha", "Joseph", "Maria", "Gurpreet", "Harleen", "Lakshmi", "Karthik", "Meenakshi", "Suresh"];
const LAST = ["Sharma", "Patil", "Joshi", "Kulkarni", "Deshpande", "Shaikh", "Khan", "Iyer", "Nair", "Menon", "Gupta", "Verma", "Singh", "Yadav", "Pawar", "Jadhav", "More", "Shinde", "Gaikwad", "Chavan", "D'Souza", "Fernandes", "Reddy", "Rao", "Mehta", "Shah", "Bhatt", "Mishra", "Pandey", "Naik"];
const ROLES = ["Store Associate", "Store Associate", "Store Associate", "Cashier", "Cashier", "Delivery Associate", "Delivery Lead", "Inventory Associate", "Shift Supervisor", "Customer Service Associate"];
const EMPLOYERS = ["Brightmart Retail", "UrbanCart", "QuickServe Foods", "DailyBasket", "CityMart Stores", "FreshKart", "Metro Superstore", "GreenGrocer Pvt Ltd", "ShopEasy", "Lifestyle Mart"];
const UNIS = ["University of Mumbai", "SNDT Women's University", "Savitribai Phule Pune University", "Maharashtra State Board", "Shivaji University"];
const AREAS = ["Andheri East", "Goregaon West", "Malad West", "Borivali East", "Kurla West", "Thane West", "Ghatkopar East", "Powai", "Vikhroli", "Mulund West", "Dadar East", "Chembur"];

type CheckSpec = { result: Verdict; summary: string; detail?: Prisma.InputJsonValue; seconds: number };
type Spec = {
  name: string; phone: string; role: string; pkg: Package; createdAt: Date; consentAt: Date | null; joining: Date;
  batchId?: string; dl?: boolean; overrides?: Partial<Record<CheckType, CheckSpec>>; cv: Job[]; epfo: Job[];
  edu: { degree: string; university: string; year: string }; address: { line: string; city: string; pincode: string; lat?: number; lng?: number };
  reference?: { name: string; phone: string; company: string; designation: string };
  status?: "INVITED"; decision?: "CLEARED"; reminders?: number; facePct?: number; laterHours?: Partial<Record<CheckType, number>>;
};

const candidates: Prisma.CandidateCreateManyInput[] = [];
const checks: Prisma.CheckCreateManyInput[] = [];
const records: Prisma.EmploymentRecordCreateManyInput[] = [];

function defaultOutcome(type: CheckType, s: Spec): CheckSpec {
  switch (type) {
    case "AADHAAR": return { result: "CLEAR", summary: "Verified", seconds: between(2, 4) };
    case "PAN": return { result: "CLEAR", summary: "Valid · linked to Aadhaar", seconds: between(2, 4) };
    case "FACE_MATCH": { const pct = s.facePct ?? between(88, 99); return { result: "CLEAR", summary: `${pct}% match`, detail: { matchPct: pct }, seconds: between(3, 5) }; }
    case "DRIVING_LICENCE": return { result: "CLEAR", summary: `Valid till ${between(2029, 2036)}`, seconds: between(3, 6) };
    case "UAN_EMPLOYMENT": {
      const cmp = compareEmployment(s.cv, s.epfo, "2026-12");
      return { result: cmp.result, summary: s.epfo.length ? `${s.epfo.length} ${s.epfo.length === 1 ? "employer" : "employers"} found` : "No PF history (first job)", detail: { findings: cmp.findings, flags: cmp.flags }, seconds: between(4, 6) };
    }
    // ~4% of court searches take longer than a minute (court sites are slow).
    case "COURT": return { result: "CLEAR", summary: "No cases found", seconds: rnd() < 0.04 ? between(70, 240) : between(5, 9) };
    case "EDUCATION": return { result: "CLEAR", summary: `${s.edu.degree} ${s.edu.year}, ${s.edu.university} · verified`, seconds: (s.laterHours?.EDUCATION ?? between(8, 30)) * 3600 };
    case "ADDRESS": return { result: "CLEAR", summary: `${s.address.line.split(",").slice(-1)[0].trim()} · geo-tagged photo matches`, seconds: (s.laterHours?.ADDRESS ?? between(10, 34)) * 3600 };
    case "REFERENCE": return { result: "CLEAR", summary: s.reference ? `${s.reference.name}, ${s.reference.designation} at ${s.reference.company} · positive` : "Positive", seconds: (s.laterHours?.REFERENCE ?? between(6, 28)) * 3600 };
  }
}

function add(orgId: string, s: Spec, createdById: string) {
  const id = randomUUID();
  const types = checksFor(s.pkg, !!s.dl);
  const base: Prisma.CandidateCreateManyInput = {
    id, organizationId: orgId, batchId: s.batchId ?? null, name: s.name, phone: s.phone, email: null, role: s.role, joiningDate: s.joining,
    package: s.pkg, code: code(), linkExpiresAt: plus(s.createdAt, 7 * 86400), createdById, createdAt: s.createdAt, demo: true,
    reminders: s.reminders ?? 0, remindedAt: s.reminders ? plus(s.createdAt, 86400 * s.reminders) : null,
  };
  if (!s.consentAt || s.status === "INVITED") {
    candidates.push({ ...base, status: "INVITED" });
    return id;
  }
  const done: { type: CheckType; result: Verdict; summary: string; detail?: Prisma.InputJsonValue; completedAt: Date }[] = [];
  for (const type of types) {
    const o = s.overrides?.[type] ?? defaultOutcome(type, s);
    const completedAt = plus(s.consentAt, o.seconds);
    done.push({ type, result: o.result, summary: o.summary, detail: o.detail, completedAt });
    checks.push({ id: randomUUID(), candidateId: id, type, source: CHECKS[type].source, status: "DONE", result: o.result, summary: o.summary, detail: o.detail, startedAt: s.consentAt, completedAt, demo: true, createdAt: s.consentAt });
  }
  for (const j of s.cv) records.push({ candidateId: id, source: "CV", ...j });
  for (const j of s.epfo) records.push({ candidateId: id, source: "EPFO", ...j });
  const scored = done.map((d) => ({ ...d, detail: d.detail as { matchPct?: number; flags?: string[] } | undefined }));
  const flags = scored.flatMap((d) => d.detail?.flags ?? []);
  const completedAt = new Date(Math.max(...done.map((d) => d.completedAt.getTime())));
  candidates.push({
    ...base, status: "COMPLETED", consentAt: s.consentAt, consentIp: "demo", consentAgent: "demo", consentName: s.name, consentVersion: CONSENT_VERSION,
    digilocker: true, aadhaarLast4: String(between(1000, 9999)), dlNumber: s.dl ? `MH02 ${between(2010, 2022)}00${between(10000, 99999)}` : null,
    uan: s.epfo.length ? `10${between(10000000, 99999999)}${between(10, 99)}` : null, liveness: "PASSED",
    education: s.edu, address: s.address, reference: s.reference, riskScore: riskScore(scored), verdict: verdictOf(scored.map((d) => d.result)),
    summary: summaryText(scored, flags), completedAt,
    ...(s.decision ? { decision: s.decision, decidedAt: plus(completedAt, 3600 * 3) } : {}),
  });
  return id;
}

function person(createdAt: Date, consentAt: Date | null, extra: Partial<Spec> = {}): Spec {
  const name = `${pick(FIRST)} ${pick(LAST)}`;
  const y = between(2014, 2022);
  const emp = pick(EMPLOYERS);
  const first = rnd() < 0.15;
  const job: Job = { employer: emp, fromMonth: `${y + 1}-${String(between(1, 12)).padStart(2, "0")}`, toMonth: `2026-${String(between(8, 11)).padStart(2, "0")}` };
  return {
    name, phone: `9${between(100000000, 999999999)}`.slice(0, 10), role: pick(ROLES), pkg: "STANDARD", createdAt, consentAt,
    joining: at(2027, 1, 5), cv: first ? [] : [job], epfo: first ? [] : [job],
    edu: { degree: pick(["B.Com", "B.A.", "B.Sc.", "HSC", "BMS"]), university: pick(UNIS), year: String(y) },
    address: { line: `${between(1, 40)}, ${pick(["Shanti Nagar", "Gokul Dham", "Sai Krupa CHS", "Om Apartments", "Ram Nagar Chawl"])}, ${pick(AREAS)}`, city: "Mumbai", pincode: `4000${between(10, 99)}` },
    ...extra,
  };
}

async function main() {
  const existing = await db.user.findUnique({ where: { email: DEMO_EMAILS[0] } });
  if (existing && process.env.SEED_IF_MISSING === "1") {
    console.log("Demo data already present, skipping.");
    return;
  }
  if (existing) {
    const m = await db.membership.findFirst({ where: { userId: existing.id } });
    if (m) await db.organization.delete({ where: { id: m.organizationId } });
  }
  await db.user.deleteMany({ where: { email: { in: DEMO_EMAILS } } });

  const hash = await bcrypt.hash("demo12345", 12);
  const org = await db.organization.create({ data: { name: "FreshMart Retail Pvt Ltd", city: "Mumbai", gstin: "27AAFCF7731M1Z4" } });
  const user = (name: string, email: string, phone: string) => db.user.create({ data: { name, email, phone, passwordHash: hash } });
  const owner = await user("Vikram Joshi", DEMO_EMAILS[0], "+91 98220 12345");
  const hr = await user("Priya Kulkarni", DEMO_EMAILS[1], "+91 98220 12346");
  const recruiter = await user("Rahul Patil", DEMO_EMAILS[2], "+91 98220 12347");
  await db.membership.createMany({
    data: [
      { userId: owner.id, organizationId: org.id, role: "OWNER" },
      { userId: hr.id, organizationId: org.id, role: "MANAGER" },
      { userId: recruiter.id, organizationId: org.id, role: "AGENT" },
    ],
  });
  await db.subscription.create({ data: { organizationId: org.id, appKey: "bgv", status: "ACTIVE", plan: "PROFESSIONAL" } });
  await db.bgvSettings.create({ data: { organizationId: org.id, defaultPackage: "STANDARD" } });

  // ── November: 180 hires checked, nearly all clear and cleared.
  for (let i = 0; i < 180; i++) {
    const day = between(2, 28);
    const created = at(2026, 11, day, between(9, 17), between(0, 59));
    const consent = plus(created, between(1, 30) * 3600);
    const s = person(created, consent, { joining: at(2026, 12, 1) });
    if (i % 30 === 7) s.overrides = { EDUCATION: { result: "REVIEW", summary: "Year of passing differs from the certificate", seconds: 30 * 3600 } };
    add(org.id, s, recruiter.id);
    if (i % 30 !== 7) candidates[candidates.length - 1].decision = "CLEARED";
  }

  // ── December, individual hires (Dec 1, 3, 4) — some still waiting for the candidate.
  for (let i = 0; i < 26; i++) {
    const day = pick([1, 1, 3, 3, 4]);
    const created = at(2026, 12, day, between(9, 12), between(0, 59));
    const waiting = i < 11;
    add(org.id, person(created, waiting ? null : plus(created, between(20, 100) * 60), { status: waiting ? "INVITED" : undefined, reminders: waiting && day === 1 ? 2 : 0, joining: at(2027, 1, 5) }), recruiter.id);
  }

  // ── Rohan Mehta (the video): Comprehensive with a licence; UAN shows a 4-month PF overlap → review.
  const rohanConsent = at(2026, 12, 2, 9, 12, 5);
  const rohan: Spec = {
    name: "Rohan Mehta", phone: "9820031457", role: "Store Manager", pkg: "COMPREHENSIVE", dl: true,
    createdAt: at(2026, 12, 2, 9, 4), consentAt: rohanConsent, joining: at(2027, 1, 5), facePct: 97,
    cv: [
      { employer: "Brightmart Retail", fromMonth: "2019-06", toMonth: "2022-02" },
      { employer: "UrbanCart", fromMonth: "2022-03", toMonth: "2024-06" },
      { employer: "QuickServe Foods", fromMonth: "2024-07", toMonth: "2026-11" },
    ],
    epfo: [
      { employer: "Brightmart Retail Pvt Ltd", fromMonth: "2019-06", toMonth: "2022-02" },
      { employer: "UrbanCart", fromMonth: "2022-03", toMonth: "2024-06" },
      { employer: "QuickServe Foods Pvt Ltd", fromMonth: "2024-03", toMonth: "2026-11" },
    ],
    edu: { degree: "B.Com", university: "University of Mumbai", year: "2019" },
    address: { line: "B-204, Sai Darshan CHS, Andheri East", city: "Mumbai", pincode: "400069", lat: 19.1136, lng: 72.8697 },
    reference: { name: "Priya Nair", phone: "9820044120", company: "UrbanCart", designation: "Store Head" },
    overrides: {
      AADHAAR: { result: "CLEAR", summary: "Verified", seconds: 3 },
      PAN: { result: "CLEAR", summary: "Valid · linked to Aadhaar", seconds: 3 },
      FACE_MATCH: { result: "CLEAR", summary: "97% match", detail: { matchPct: 97 }, seconds: 4 },
      DRIVING_LICENCE: { result: "CLEAR", summary: "Valid till 2034", seconds: 4 },
      COURT: { result: "CLEAR", summary: "No cases found", seconds: 14 },
    },
    laterHours: { EDUCATION: 22, REFERENCE: 26, ADDRESS: 28 },
  };

  // ── joiners_december.xlsx: 250 candidates, all consented and checked on 2–3 Dec.
  const batch = await db.batch.create({
    data: { organizationId: org.id, fileName: "joiners_december.xlsx", package: "STANDARD", rows: 250, fixed: 3, skipped: [], linksSent: 250, seconds: 48, createdById: recruiter.id, createdAt: at(2026, 12, 2, 9, 0) },
  });
  const bStart = at(2026, 12, 2, 9, 0, 48);
  const named: Spec[] = [
    { ...rohan, batchId: batch.id, createdAt: bStart },
    { ...person(bStart, plus(bStart, 1500), { batchId: batch.id }), name: "Sneha Kulkarni", role: "Cashier", facePct: 89 },
    { ...person(bStart, plus(bStart, 2400), { batchId: batch.id }), name: "Imran Shaikh", role: "Delivery Lead", facePct: 83 },
    {
      ...person(bStart, plus(bStart, 3100), { batchId: batch.id }), name: "Kavya Iyer", role: "Store Associate", facePct: 88,
      overrides: { COURT: { result: "RED_FLAG", summary: "1 case found · cheque bounce (Sec. 138 NI Act), pending in Borivali court", seconds: 9 } },
    },
    { ...person(bStart, plus(bStart, 900), { batchId: batch.id }), name: "Arjun Patil", role: "Store Associate", facePct: 93 },
  ];
  const reviews: CheckSpec[] = [
    { result: "REVIEW", summary: "Year of passing differs from the certificate", seconds: 26 * 3600 },
    { result: "REVIEW", summary: "Candidate not at home on visit; neighbour confirmed", seconds: 30 * 3600 },
    { result: "REVIEW", summary: "University hasn't replied in 2 days", seconds: 40 * 3600 },
  ];
  const redFlags: { type: CheckType; spec: CheckSpec }[] = [
    { type: "PAN", spec: { result: "RED_FLAG", summary: "Name on PAN doesn't match Aadhaar", seconds: 3 } },
    { type: "EDUCATION", spec: { result: "RED_FLAG", summary: "University has no record of this degree", seconds: 31 * 3600 } },
    { type: "FACE_MATCH", spec: { result: "RED_FLAG", summary: "41% match · selfie doesn't match ID photo", detail: { matchPct: 41 }, seconds: 4 } },
  ];
  const specs: Spec[] = [...named];
  for (let i = specs.length; i < 250; i++) {
    const consent = plus(bStart, between(5, 32 * 60) * 60);
    const s = person(bStart, consent, { batchId: batch.id });
    const r = i - 5;
    if (r < 14) {
      // 14 more to review (15 with Rohan): mostly education/address, a few EPFO gaps.
      if (r % 4 === 3) { s.cv = [...s.cv, { employer: pick(["Sai Provision Stores", "Om General Traders"]), fromMonth: "2013-01", toMonth: "2014-06" }]; }
      else s.overrides = r % 2 ? { ADDRESS: reviews[r % 3] } : { EDUCATION: reviews[r % 3] };
    } else if (r < 17) {
      s.overrides = { [redFlags[r - 14].type]: redFlags[r - 14].spec } as Spec["overrides"];
    }
    specs.push(s);
  }
  for (const s of specs) add(org.id, s, recruiter.id);

  await db.candidate.createMany({ data: candidates });
  for (let i = 0; i < checks.length; i += 1000) await db.check.createMany({ data: checks.slice(i, i + 1000) });
  await db.employmentRecord.createMany({ data: records });

  const count = await db.candidate.groupBy({ by: ["batchId", "verdict"], where: { batchId: batch.id }, _count: true });
  console.log("Batch results:", count.map((c) => `${c.verdict}: ${c._count}`).join(", "));
  const r = await db.candidate.findFirst({ where: { organizationId: org.id, name: "Rohan Mehta" } });
  console.log(`Rohan: score ${r?.riskScore}, ${r?.verdict}`);
  console.log(`Seeded ${candidates.length} candidates, ${checks.length} checks. Logins: ${DEMO_EMAILS.join(", ")} / demo12345`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
