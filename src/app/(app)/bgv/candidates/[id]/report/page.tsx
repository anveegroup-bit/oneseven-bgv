import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PrintButton } from "@/components/client-buttons";
import { CHECKS, PACKAGES, VERDICT_LABEL, reportRows, riskLevel } from "@/lib/bgv";
import { verdictChip } from "@/lib/bgv-db";
import { date, dateTime } from "@/lib/format";

export const metadata = { title: "BGV report" };

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession({ app: "bgv" });
  const { id } = await params;
  const c = await db.candidate.findFirst({ where: { id, organizationId: s.org.id }, include: { checks: true } });
  if (!c) notFound();
  if (c.status !== "COMPLETED") return <p className="card p-6">The report is ready once every check is complete. <Link className="link" href={`/bgv/candidates/${c.id}`}>Back</Link></p>;
  const rows = reportRows(c.checks);
  const toReview = c.checks.filter((k) => k.result && k.result !== "CLEAR").length;
  const decider = c.decidedById ? await db.user.findUnique({ where: { id: c.decidedById }, select: { name: true } }) : null;
  const order = Object.keys(CHECKS);
  return (
    <div className="mx-auto max-w-[820px]">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/bgv/candidates/${c.id}`} className="link">‹ {c.name}</Link>
        <PrintButton label="Download PDF" className="btn-primary" />
      </div>
      <article className="card p-6 sm:p-8 print:border-0 print:bg-white print:text-black">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div>
            <p className="eyebrow print:text-black">Background verification report</p>
            <h1 className="mt-2 text-3xl">{c.name}</h1>
            <p className="mt-1 text-muted print:text-black">{c.role}{c.joiningDate ? ` · joining ${date(c.joiningDate)}` : ""} · {PACKAGES[c.package].name}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted print:text-black">Risk score</p>
            <p className="text-[52px] leading-none font-light">{c.riskScore}</p>
            <p className="text-muted print:text-black">{riskLevel(c.riskScore ?? 0)} · {toReview} {toReview === 1 ? "item" : "items"} to review</p>
          </div>
        </header>
        <section className="border-b border-line py-5" aria-labelledby="sum">
          <h2 id="sum" className="text-lg">Summary</h2>
          <p className="mt-2 text-[17px] leading-relaxed text-ink-2 print:text-black">{c.summary}</p>
          <p className="mt-1 text-xs text-muted-2">{c.summaryByAi ? "Summary written by AI from the check results; check the details below." : "Summary generated from the check results."}</p>
        </section>
        <table className="mt-4 w-full">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-line last:border-0">
                <td className="py-3.5 text-[17px]">{r.label}</td>
                <td className="py-3.5 text-right"><span className={verdictChip(r.result)}>{r.result === "REVIEW" ? "Review" : r.result ? VERDICT_LABEL[r.result] : "Pending"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <section className="mt-6" aria-labelledby="det">
          <h2 id="det" className="text-lg">Check details</h2>
          <table className="mt-2 w-full text-[15px]">
            <thead><tr className="border-b border-line"><th className="th pl-0">Check</th><th className="th">Source</th><th className="th">Result</th><th className="th pr-0 text-right">Completed</th></tr></thead>
            <tbody>
              {[...c.checks].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)).map((k) => (
                <tr key={k.id} className="border-b border-line last:border-0 align-top">
                  <td className="py-2.5 pr-3">{CHECKS[k.type].label}</td>
                  <td className="py-2.5 pr-3 text-muted print:text-black">{k.source}{k.verifiedById ? " · verified by HR" : ""}{k.demo ? " · simulated" : ""}</td>
                  <td className="py-2.5 pr-3">{k.summary}{k.evidence && <span className="block text-xs text-muted-2">Evidence: {k.evidence}</span>}</td>
                  <td className="py-2.5 text-right text-muted print:text-black">{k.completedAt ? date(k.completedAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {c.decision && <p className="mt-6 rounded-[10px] border border-line p-4 text-[15px]">Decision: <strong className="font-normal">{c.decision === "CLEARED" ? "Cleared to join" : c.decision === "ON_HOLD" ? "On hold" : "Not cleared"}</strong> by {decider?.name ?? "HR"} on {date(c.decidedAt!)}{c.decisionNote ? `. ${c.decisionNote}` : ""}</p>}
        <footer className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-muted-2 print:text-black">
          {s.org.name} · Consent signed by {c.consentName} on {c.consentAt ? dateTime(c.consentAt) : "—"} (version {c.consentVersion}). Completed {c.completedAt ? dateTime(c.completedAt) : "—"}.
          Checks run only with the candidate&apos;s consent, using authorised sources, in line with India&apos;s Digital Personal Data Protection Act, 2023. This report supports, and does not replace, the employer&apos;s own hiring decision.
          {c.demo && " Demo data: results are simulated."}
        </footer>
      </article>
    </div>
  );
}
