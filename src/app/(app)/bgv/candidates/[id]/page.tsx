/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Check } from "@prisma/client";
import { requireSession, canManage } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Notice } from "@/components/bits";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionButton } from "@/components/action-button";
import { CopyLink } from "@/components/client-buttons";
import { ShareWhatsApp } from "@/components/share-whatsapp";
import { CHECKS, PACKAGES, duration, monthText, riskLevel, type JobFinding } from "@/lib/bgv";
import { isDone, settle, statusLabel, verdictChip } from "@/lib/bgv-db";
import { date, dateTime } from "@/lib/format";
import { formatMobile } from "@/lib/mobile";
import { appUrl } from "@/lib/app-url";
import { cancelCandidate, decideCandidate, remindCandidate, verifyCheck } from "../../actions";
import { VerifyForm } from "./verify-form";
import { DecisionForm } from "./decision-form";

export const metadata = { title: "Candidate" };

const secs = (k: Check) => (k.startedAt && k.completedAt ? Math.max(1, Math.round((k.completedAt.getTime() - k.startedAt.getTime()) / 1000)) : 0);

function Result({ k, now }: { k: Check; now: Date }) {
  if (k.status === "PENDING") return <span className="text-muted-2">Waiting for consent</span>;
  if (k.status === "MANUAL") return <span className="chip-muted">To verify by HR</span>;
  if (!isDone(k, now)) return <span className="inline-flex items-center gap-2 text-focus"><span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-focus border-t-transparent" />Running</span>;
  return <span className={k.result === "CLEAR" ? "text-ok" : k.result === "REVIEW" ? "text-amber-200" : "text-bad"}>{k.result === "CLEAR" ? "✓ " : "! "}{k.summary}</span>;
}

export default async function CandidatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const s = await requireSession({ app: "bgv" });
  await settle(s.org.id);
  const { id } = await params;
  const { sent } = await searchParams;
  const c = await db.candidate.findFirst({ where: { id, organizationId: s.org.id }, include: { checks: true, batch: true } });
  if (!c) notFound();
  const now = new Date();
  const order = Object.keys(CHECKS);
  const checks = [...c.checks].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const instant = checks.filter((k) => CHECKS[k.type].instant);
  const later = checks.filter((k) => !CHECKS[k.type].instant);
  const instantDone = instant.filter((k) => isDone(k, now));
  const instantSpan = instantDone.length ? Math.round((Math.max(...instantDone.map((k) => k.completedAt!.getTime())) - Math.min(...instantDone.map((k) => k.startedAt!.getTime()))) / 1000) : 0;
  const running = checks.some((k) => k.status === "RUNNING" && !isDone(k, now));
  const uan = checks.find((k) => k.type === "UAN_EMPLOYMENT");
  const uanDetail = uan && isDone(uan, now) ? (uan.detail as { findings?: JobFinding[]; flags?: string[] } | null) : null;
  const link = `${await appUrl()}/c/${c.code}`;
  const msg = `Hi ${c.name.split(" ")[0]}, please verify your profile for your new role at ${s.org.name}. It takes about 3 minutes: ${link}`;
  const decider = canManage(s.role);
  const edu = c.education as { degree?: string; university?: string; year?: string } | null;
  const addr = c.address as { line?: string; city?: string; pincode?: string; lat?: number; lng?: number } | null;
  const ref = c.reference as { name?: string; company?: string; designation?: string } | null;
  const consentToDone = c.completedAt && c.consentAt ? duration(c.completedAt.getTime() - c.consentAt.getTime()) : null;

  return (
    <>
      {(running || c.status === "INVITED") && <AutoRefresh seconds={running ? 2 : 15} />}
      <PageHeader
        crumbs={[{ href: "/bgv/candidates", label: "Candidates" }, ...(c.batch ? [{ href: `/bgv/bulk/${c.batch.id}`, label: c.batch.fileName }] : [])]}
        title={c.name}
        subtitle={`${c.role}${c.joiningDate ? ` · joining ${date(c.joiningDate)}` : ""} · ${formatMobile(c.phone)} · ${PACKAGES[c.package].name}`}
        actions={
          <>
            <span className={c.status === "COMPLETED" ? verdictChip(c.verdict) : c.status === "CHECKING" ? "chip-wait" : "chip-muted"}>{statusLabel(c)}</span>
            {c.status === "COMPLETED" && <Link href={`/bgv/candidates/${c.id}/report`} className="btn-primary">View report</Link>}
          </>
        }
      />
      {sent && c.status === "INVITED" && <div className="mb-5"><Notice>Consent link sent to {formatMobile(c.phone)}{c.email ? ` and ${c.email}` : ""}.</Notice></div>}

      {c.status === "INVITED" && (
        <section className="card mb-6 space-y-4 p-6" aria-labelledby="await">
          <h2 id="await" className="text-xl">Waiting for {c.name.split(" ")[0]}</h2>
          <p className="text-[15px] text-muted">
            They&apos;ll share Aadhaar and PAN from DigiLocker, take a selfie with a liveness check, add their UAN and sign consent.
            Link valid till {date(c.linkExpiresAt)}. {c.reminders ? `${c.reminders} ${c.reminders === 1 ? "reminder" : "reminders"} sent, last ${dateTime(c.remindedAt!)}.` : "We remind them automatically every day, up to 3 times."}
          </p>
          <CopyLink url={link} label="Consent link" />
          <div className="flex flex-wrap gap-3">
            <ShareWhatsApp phone={c.phone} text={msg} />
            <ActionButton action={remindCandidate.bind(null, c.id)}>Send reminder</ActionButton>
            <ActionButton action={cancelCandidate.bind(null, c.id)} className="btn text-muted hover:text-bad" confirm={`Cancel checks for ${c.name}? The link will stop working.`}>Cancel</ActionButton>
          </div>
        </section>
      )}

      {instant.length > 0 && (
        <section className="card mb-6 overflow-x-auto" aria-labelledby="instant">
          <h2 id="instant" className="px-5 pt-5 text-xl">Instant checks</h2>
          <table className="mt-3 w-full min-w-[620px]">
            <thead><tr className="border-b border-line"><th className="th">Check</th><th className="th">Source</th><th className="th">Result</th><th className="th num">Time</th></tr></thead>
            <tbody>
              {instant.map((k) => (
                <tr key={k.id} className="border-b border-line last:border-0">
                  <td className="td text-ink">{CHECKS[k.type].label}{k.demo && <span className="ml-2 text-xs text-muted-2">simulated</span>}</td>
                  <td className="td">{k.source}</td>
                  <td className="td"><Result k={k} now={now} />{k.status === "MANUAL" && decider && c.consentAt && <VerifyForm action={verifyCheck.bind(null, k.id)} label={CHECKS[k.type].label} />}{k.evidence && <span className="block text-xs text-muted-2">HR: {k.evidence}</span>}</td>
                  <td className="td num">{isDone(k, now) && k.status !== "MANUAL" && !k.verifiedById ? `${secs(k)}s` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {instantDone.length > 0 && <p className="border-t border-line px-5 py-3 text-[15px] text-muted">{instantDone.length} {instantDone.length === 1 ? "check" : "checks"} done in {duration(instantSpan * 1000)}{instantDone.length < instant.length ? " so far" : ""}</p>}
        </section>
      )}

      {uanDetail?.findings && (
        <section className="card mb-6 p-6" aria-labelledby="uan">
          <h2 id="uan" className="text-xl">UAN employment history</h2>
          <p className="mt-1 text-sm text-muted">From EPFO records{uan?.demo ? " (simulated)" : ""}, compared with what {c.name.split(" ")[0]} declared.</p>
          <ol className="mt-4 space-y-2">
            {uanDetail.findings.map((j, i) => (
              <li key={i} className={`flex flex-wrap items-center gap-3 rounded-[12px] border p-3.5 ${j.status === "OVERLAP" ? "border-amber-300/40 bg-amber-400/10" : "border-line"}`}>
                <span className="flex-1 text-ink">{j.employer}</span>
                <span className="text-[15px] text-muted">{monthText(j.fromMonth)} – {monthText(j.toMonth)}</span>
                <span className={j.status === "MATCH" ? "chip-ok" : j.status === "OVERLAP" ? "chip-wait" : "chip-muted"}>{j.status === "MATCH" ? "Matches CV" : j.status === "OVERLAP" ? "Overlap" : j.status === "NOT_IN_CV" ? "Not in CV" : "Dates differ"}</span>
              </li>
            ))}
          </ol>
          {(uanDetail.flags ?? []).map((f) => <p key={f} className="mt-3 rounded-[10px] border border-amber-300/30 bg-amber-400/10 px-4 py-2.5 text-[15px] text-amber-200">{f} <strong className="font-normal text-ink">Sent to HR for review.</strong></p>)}
        </section>
      )}

      {later.length > 0 && (
        <section className="mb-6 grid gap-4 md:grid-cols-3" aria-label="Other checks">
          {later.map((k) => (
            <div key={k.id} className="card p-5">
              <p className="text-sm text-muted">{CHECKS[k.type].label}</p>
              <p className="mt-1 text-ink">
                {k.type === "EDUCATION" && edu?.degree ? `${edu.degree} ${edu.year ?? ""}, ${edu.university ?? ""}` : k.type === "ADDRESS" && addr?.line ? `${addr.line}, ${addr.city ?? ""}` : k.type === "REFERENCE" && ref?.name ? `${ref.name}, ${ref.designation ?? ""} at ${ref.company ?? ""}` : "—"}
              </p>
              {k.type === "ADDRESS" && addr?.lat && <p className="text-xs text-muted-2">Location shared: {addr.lat}, {addr.lng}</p>}
              <div className="mt-3 text-[15px]"><Result k={k} now={now} /></div>
              {k.status === "MANUAL" && decider && c.consentAt && <VerifyForm action={verifyCheck.bind(null, k.id)} label={CHECKS[k.type].label} />}
              {k.evidence && <p className="mt-1 text-xs text-muted-2">HR: {k.evidence}</p>}
            </div>
          ))}
        </section>
      )}
      {consentToDone && <p className="mb-6 text-[15px] text-ok">All checks complete in {consentToDone}.</p>}

      {c.status === "COMPLETED" && (
        <section className="card mb-6 grid gap-6 p-6 md:grid-cols-[220px_1fr]" aria-labelledby="dec">
          <div>
            <p className="text-sm text-muted">Risk score</p>
            <p className="text-[48px] leading-none font-light">{c.riskScore}</p>
            <p className="mt-1 text-muted">{riskLevel(c.riskScore ?? 0)}</p>
          </div>
          <div>
            <h2 id="dec" className="text-xl">Decision</h2>
            {c.decision && <p className="mt-1 text-[15px] text-muted">{c.decision === "CLEARED" ? "Cleared to join" : c.decision === "ON_HOLD" ? "On hold" : "Not cleared"} · {dateTime(c.decidedAt!)}{c.decisionNote ? ` · “${c.decisionNote}”` : ""}</p>}
            {decider ? <div className="mt-3"><DecisionForm action={decideCandidate.bind(null, c.id)} current={c.decision} /></div> : <p className="mt-2 text-[15px] text-muted">An HR manager decides once the report is ready.</p>}
          </div>
        </section>
      )}

      {c.consentAt && (
        <section className="card flex flex-wrap items-center gap-5 p-5" aria-labelledby="consent">
          {c.selfie && <img src={`/bgv/candidates/${c.id}/selfie`} alt={`Selfie shared by ${c.name}`} className="h-16 w-16 rounded-full border border-line object-cover" />}
          <div className="flex-1 text-[15px] text-muted">
            <h2 id="consent" className="text-ink">Consent signed by “{c.consentName}”</h2>
            {dateTime(c.consentAt)} · IP {c.consentIp} · version {c.consentVersion} · {c.digilocker ? "documents from DigiLocker" : "details typed by candidate"} · liveness {c.liveness?.toLowerCase() ?? "—"}{c.demo ? " (simulated)" : ""}
            {c.aadhaarLast4 && <> · Aadhaar ····{c.aadhaarLast4}</>}
          </div>
        </section>
      )}
    </>
  );
}
