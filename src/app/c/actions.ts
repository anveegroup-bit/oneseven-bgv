"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { CONSENT_VERSION, startChecks } from "@/lib/bgv-db";
import type { ActionState } from "@/lib/act";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

const schema = z.object({
  digilocker: z.literal("on").optional(),
  pan: z.string().trim().toUpperCase().optional(),
  aadhaarLast4: z.string().trim().optional(),
  dob: z.string().optional(),
  uan: z.string().optional(),
  dlNumber: z.string().trim().toUpperCase().max(20).optional(),
  degree: z.string().trim().max(60).optional(),
  university: z.string().trim().max(100).optional(),
  year: z.string().trim().optional(),
  addressLine: z.string().trim().min(5, "Enter your current address.").max(200),
  city: z.string().trim().min(2, "Enter your city.").max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code."),
  lat: z.string().optional(),
  lng: z.string().optional(),
  refName: z.string().trim().max(80).optional(),
  refPhone: z.string().trim().max(20).optional(),
  refCompany: z.string().trim().max(80).optional(),
  refDesignation: z.string().trim().max(60).optional(),
  consentName: z.string().trim().min(2, "Type your full name to sign."),
  agree: z.literal("on", { message: "Tick the box to give consent." }),
});

const IMAGE = (b: Buffer) =>
  b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b.subarray(0, 4).toString("hex") === "89504e47" ? "image/png" : b.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;

/** The candidate shares documents, a selfie and signed consent. Checks start straight away. */
export async function submitConsent(code: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() ?? h.get("x-real-ip") ?? "local";
  // Per link, plus a looser per-network limit (many joiners can share an office Wi-Fi).
  if (!rateLimit(`consent:${code}`, 8, 10 * 60_000).ok || !rateLimit(`consent-ip:${ip}`, 60, 10 * 60_000).ok) return { error: "Too many attempts. Please wait a few minutes." };
  const c = await db.candidate.findUnique({ where: { code }, include: { organization: true } });
  if (!c || c.status !== "INVITED") return { error: "This link has already been used or was cancelled." };
  if (c.linkExpiresAt < new Date()) return { error: `This link has expired. Ask ${c.organization.name} to send a new one.` };

  const p = schema.safeParse(Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const viaDigiLocker = c.demo && d.digilocker === "on";
  if (!viaDigiLocker) {
    if (!d.pan || !PAN.test(d.pan)) return { error: "Enter your PAN, like ABCDE1234F." };
    if (!d.aadhaarLast4 || !/^\d{4}$/.test(d.aadhaarLast4)) return { error: "Enter the last 4 digits of your Aadhaar." };
    if (!d.dob) return { error: "Enter your date of birth." };
  }
  if (d.consentName.toLowerCase().replace(/\s+/g, " ") !== c.name.toLowerCase().replace(/\s+/g, " ") && !c.name.toLowerCase().includes(d.consentName.toLowerCase().split(" ")[0])) {
    return { error: `Type your name as ${c.name} to sign.` };
  }
  const uan = (d.uan ?? "").replace(/\D/g, "");
  if (uan && uan.length !== 12) return { error: "Your UAN has 12 digits. Leave it empty if you've never had PF." };
  const needsEducation = c.package !== "INSTANT_ID";
  if (needsEducation && (!d.degree || !d.university || !/^\d{4}$/.test(d.year ?? ""))) return { error: "Enter your highest qualification, university and year." };
  if (c.package === "COMPREHENSIVE" && (!d.refName || !d.refPhone || !d.refCompany)) return { error: "Add a reference: a former manager's name, mobile and company." };

  const jobs: { employer: string; fromMonth: string; toMonth: string | null }[] = [];
  for (let i = 0; i < 4; i++) {
    const employer = String(fd.get(`job${i}Employer`) ?? "").trim().slice(0, 80);
    const from = String(fd.get(`job${i}From`) ?? "");
    const to = String(fd.get(`job${i}To`) ?? "");
    if (!employer) continue;
    if (!MONTH.test(from) || (to && !MONTH.test(to))) return { error: `Enter the months you worked at ${employer}.` };
    if (to && to < from) return { error: `The end month at ${employer} is before the start month.` };
    jobs.push({ employer, fromMonth: from, toMonth: to || null });
  }

  const selfie = fd.get("selfie");
  if (!(selfie instanceof File) || !selfie.size) return { error: "Take a selfie so we can match it with your ID photo." };
  if (selfie.size > 4_000_000) return { error: "The photo is too large. Take it again at a lower resolution." };
  const bytes = Buffer.from(await selfie.arrayBuffer());
  const type = IMAGE(bytes);
  if (!type) return { error: "The selfie must be a JPEG, PNG or WebP photo." };

  const lat = Number(d.lat), lng = Number(d.lng);
  const year = Number(d.year);
  await db.$transaction([
    db.employmentRecord.deleteMany({ where: { candidateId: c.id } }),
    db.candidate.update({
      where: { id: c.id },
      data: {
        consentAt: new Date(), consentIp: ip.slice(0, 64), consentAgent: (h.get("user-agent") ?? "").slice(0, 300), consentName: d.consentName, consentVersion: CONSENT_VERSION,
        digilocker: viaDigiLocker,
        pan: viaDigiLocker ? null : d.pan, aadhaarLast4: viaDigiLocker ? null : d.aadhaarLast4, dob: d.dob ? new Date(d.dob) : null,
        uan: uan || null, dlNumber: d.dlNumber || null,
        selfie: bytes, selfieType: type, liveness: c.demo ? "PASSED" : "CAPTURED",
        education: needsEducation ? { degree: d.degree, university: d.university, year: Number.isFinite(year) ? String(year) : null } : undefined,
        address: { line: d.addressLine, city: d.city, pincode: d.pincode, ...(Number.isFinite(lat) && Number.isFinite(lng) && d.lat ? { lat, lng } : {}) },
        reference: d.refName ? { name: d.refName, phone: d.refPhone, company: d.refCompany, designation: d.refDesignation || null } : undefined,
        employment: {
          create: [
            ...jobs.map((j) => ({ source: "CV", ...j })),
            // Demo only: EPFO returns the same history the candidate declared.
            ...(c.demo && uan ? jobs.map((j) => ({ source: "EPFO", ...j })) : []),
          ],
        },
      },
    }),
  ]);
  await startChecks(c.id);
  revalidatePath(`/c/${code}`);
  return { ok: Date.now() };
}
